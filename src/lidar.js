// GPU lidar. The scene is rendered around each sensor into float faces (range, reflectivity at the laser
// wavelength, incidence, class and actor id), then a gather pass evaluates every beam of the scan pattern
// with ego-motion distortion, beam divergence (mixed pixels), two returns, glass layer and atmosphere.
// Noise, dropouts and intensity calibration are applied on the CPU by assemble() from tick, sensor and beam.
import * as T from 'three'
import {lidars,scanPattern,beamTable,planFaces,pixelDegFor,assemble,extinction,sunLevel,saltOf,mountRotation,BEAM_COLS,defaultMounts,bodyOf} from './lidar-models.js'
import {rearOffset} from './catalog.js'
const {PI,sin,cos}=Math
const rad=d=>d*PI/180

// ---- material pass --------------------------------------------------------------------------
const KIND={diffuse:0,retro:1,road:2,foliage:3,glass:4}
const retroName=/retro|reflector|sign|plate|vest|hivis|delineator|chevron|catseye|cat-eye|marker|bollard/i
const roadName=/road|asphalt|pavement|tarmac|paint|marking|zebra|kerb|curb|sidewalk|lane/i
const glassName=/glass|windshield|windscreen|window|pane|screen/i
function describe(o,m,onRoad){
 const name=(o.name||'')+' '+(m.name||'')
 const glass=m.transmission>0||glassName.test(name)&&(m.transparent||m.opacity<1||m.metalness>.3||m.roughness<.2)
 if(glass)return {kind:KIND.glass,spec:0,scale:1}
 let kind=KIND.diffuse,scale=1,spec=0
 if(retroName.test(name)){kind=KIND.retro;scale=8}
 else if(onRoad||roadName.test(name))kind=KIND.road
 const rough=m.roughness??.8,metal=m.metalness??0
 spec=Math.min(1,Math.max(0,metal*.9+Math.max(0,.55-rough)*1.1+(m.clearcoat||0)*.4))
 return {kind,spec:Math.round(spec*15)/15,scale}
}
const lidarVertex=`varying vec3 vLp;\n`
const lidarFragment=`
 varying vec3 vLp;
 uniform vec3 lTint;
 uniform vec4 lParam; // kind, spec quant, scale, id
`
const lidarWrite=`
 vec3 alb=diffuseColor.rgb*lTint;
 float L=dot(alb,vec3(.2126,.7152,.0722));
 float kind=lParam.x;
 float rho=L;
 // Vegetation is bright at 905 nm although it looks dark green.
 float vi=(alb.g-alb.r)/(alb.g+alb.r+.02);
 if(kind<.5&&vi>.1&&alb.g>alb.b*1.05){kind=3.;rho=mix(L,.45,.75);}
 // Paint on the road carries glass beads.
 if(kind>1.5&&kind<2.5&&L>.5)rho*=1.8;
 rho=max(rho*lParam.z,.035);
 if(kind>3.5)rho=1.;
 vec3 nrm=normalize(cross(dFdx(vLp),dFdy(vLp)));
 float inc=abs(dot(nrm,normalize(vLp)));
 gl_FragColor=vec4(length(vLp),rho,inc,(kind+16.*lParam.y)*65536.+lParam.w);
`

// ---- gather pass ----------------------------------------------------------------------------
const gatherVertex=`in vec3 position;void main(){gl_Position=vec4(position.xy,0.,1.);}`
const gatherFragment=`
precision highp float;precision highp int;precision highp sampler2D;
layout(location=0) out highp vec4 outFirst;
layout(location=1) out highp vec4 outLast;
uniform sampler2D beams,atlasA,atlasB;
uniform float nBeams,useGlass,alpha,wet,vel,yawRate,tRef,sepM;
uniform int nTaps;
uniform int nFaces;
uniform vec4 faceP[4],faceQ[4];
uniform vec2 faceH[4];
uniform vec2 atlasSize,divHalf;
uniform mat3 Rm;
uniform vec3 mveh;
const float PI=3.14159265;
vec3 rotz(vec3 v,float a){float c=cos(a),s=sin(a);return vec3(c*v.x-s*v.y,s*v.x+c*v.y,v.z);}
// Locate the face and the pixel for a direction in the reference sensor frame. Returns texel and centre direction.
bool locate(vec3 d,out ivec2 texel,out vec3 centre){
 float best=-1.;int bi=0;
 for(int i=0;i<4;i++){
  if(i>=nFaces)break;
  float fw=d.x*faceP[i].x+d.y*faceP[i].y;
  if(fw>best){best=fw;bi=i;}
 }
 if(best<=.02)return false;
 float cy=faceP[bi].x,sy=faceP[bi].y;
 float u=(d.x*sy-d.y*cy)/best,v=d.z/best;
 float l=faceP[bi].z,r=faceP[bi].w,b=faceQ[bi].x,t=faceQ[bi].y,x0=faceQ[bi].z,w=faceQ[bi].w,h=faceH[bi].x;
 float px=clamp((u-l)/(r-l)*w,.5,w-.5),py=clamp((v-b)/(t-b)*h,.5,h-.5);
 texel=ivec2(int(x0+floor(px)),int(floor(py)));
 float uc=l+(floor(px)+.5)/w*(r-l),vc=b+(floor(py)+.5)/h*(t-b);
 vec3 f=vec3(cy,sy,0.),rt=vec3(sy,-cy,0.);
 centre=normalize(f+rt*uc+vec3(0.,0.,vc));
 return true;
}
// Apparent reflectivity of a texel for a beam at range rng: reflectivity, incidence, class, atmosphere.
float appRho(vec4 tx,float rng,out float isGlass){
 float cls=floor(tx.w/65536.);
 float kind=mod(cls,16.),spec=floor(cls/16.)/15.,c=clamp(tx.z,0.,1.),rho=tx.y,eff;
 isGlass=0.;
 float c2=c*c,c4=c2*c2,c8=c4*c4,c16=c8*c8,c32=c16*c16;
 if(kind<.5)eff=rho*c;
 else if(kind<1.5)eff=rho*pow(c,.35);
 else if(kind<2.5)eff=rho*(wet>0.?pow(c,1.+1.5*wet)*(1.-.45*wet):c);
 else if(kind<3.5)eff=rho*c;
 else{eff=.09*c32*c8+.004;isGlass=1.;}
 if(kind<3.5)eff+=spec*.3*c32;
 return eff*exp(-2.*alpha*rng);
}
struct Cl{float n,a,rs,e,w,be,code,cs,gl;};
void put(inout Cl c,float r,float e,float w,float code,float cs,float g){
 if(c.n<.5)c.a=r;
 c.n+=1.;c.rs+=e*r+1e-6*w*r;c.e+=e+1e-6*w;c.w+=w;
 if(e>=c.be){c.be=e;c.code=code;c.cs=cs;c.gl=g;}
}
void addHit(inout Cl c1,inout Cl c2,float r,float e,float w,float code,float cs,float g){
 if(c1.n<.5){put(c1,r,e,w,code,cs,g);return;}
 float d1=abs(r-c1.a);
 if(c2.n<.5){if(d1<sepM)put(c1,r,e,w,code,cs,g);else put(c2,r,e,w,code,cs,g);return;}
 if(d1<=abs(r-c2.a))put(c1,r,e,w,code,cs,g);else put(c2,r,e,w,code,cs,g);
}
vec2 offOf(int k){
 return k==1?vec2(1.,0.):k==2?vec2(-1.,0.):k==3?vec2(0.,1.):k==4?vec2(0.,-1.):k==5?vec2(.707,.707):k==6?vec2(-.707,.707):k==7?vec2(.707,-.707):vec2(-.707,-.707);
}
void main(){
 ivec2 p=ivec2(gl_FragCoord.xy-.5);
 int idx=p.y*${BEAM_COLS}+p.x;
 if(float(idx)>=nBeams){outFirst=vec4(0.);outLast=vec4(0.);return;}
 vec4 b=texelFetch(beams,p,0);
 float az=b.x,el=b.y,t=b.z;
 float dt=t-tRef,psi=yawRate*dt;
 mat3 Rt=transpose(Rm);
 // Sensor origin and orientation at the time of the shot, in the reference sensor frame.
 vec3 o=Rt*(vec3(vel*dt,0.,0.)+rotz(mveh,psi)-mveh);
 float ce=cos(el),se=sin(el),ca=cos(az),sa=sin(az);
 vec3 d0=Rt*rotz(Rm*vec3(ce*ca,ce*sa,se),psi);
 vec3 eaz=Rt*rotz(Rm*vec3(-sa,ca,0.),psi)*divHalf.x*.6,eel=Rt*rotz(Rm*vec3(-se*ca,-se*sa,ce),psi)*divHalf.y*.6;
 Cl c1=Cl(0.,0.,0.,0.,0.,-1.,0.,0.,0.),c2=c1;
 float rc=30.;
 for(int k=0;k<9;k++){
  if(k>=nTaps)break;
  vec2 of=k==0?vec2(0.):offOf(k);
  vec3 dref=normalize(d0+eaz*of.x+eel*of.y);
  float r=rc;
  vec4 tx=vec4(0.);
  bool got=false;
  int iters=k==0?3:1;
  for(int it=0;it<3;it++){
   if(it>=iters)break;
   vec3 P=o+dref*r;
   ivec2 tex;vec3 cen;
   if(!locate(normalize(P),tex,cen)){got=false;break;}
   tx=texelFetch(atlasA,tex,0);
   if(tx.x<=0.){got=false;break;}
   r=max(dot(cen*tx.x-o,dref),.05);
   got=true;
  }
  float w=(k==0?.204:.0995)*(nTaps==5?1.661:1.);
  if(k==0&&got)rc=r;
  float eO=0.,gO=0.;
  if(got)eO=appRho(tx,r,gO);
  if(useGlass>.5){
   vec3 P=o+dref*(got?r:rc);
   ivec2 tex;vec3 cen;
   if(locate(normalize(P),tex,cen)){
    vec4 gx=texelFetch(atlasB,tex,0);
    if(gx.x>0.){
     float rg=max(dot(cen*gx.x-o,dref),.05);
     if(!got||rg<r-.02){
      float g;
      float eg=appRho(gx,rg,g);
      // The beam continues through the glass at reduced power.
      if(got)eO*=.78;
      addHit(c1,c2,rg,w*eg,w,gx.w,clamp(gx.z,0.,1.),1.);
     }
    }
   }
  }
  if(got)addHit(c1,c2,r,w*eO,w,tx.w,clamp(tx.z,0.,1.),gO);
 }
 if(c1.n<.5){outFirst=vec4(0.);outLast=vec4(0.);return;}
 float m1=c1.rs/max(c1.e,1e-9),m2=c2.n>.5?c2.rs/max(c2.e,1e-9):1e9;
 if(c2.n>.5&&m2<m1){Cl t2=c1;c1=c2;c2=t2;float tm=m1;m1=m2;m2=tm;}
 float A1=floor(min(1.,c1.w)*255.)+256.*floor(c1.cs*255.)+65536.*c1.gl;
 float A2=floor(min(1.,c2.w)*255.)+256.*floor(c2.cs*255.)+65536.*c2.gl;
 outFirst=vec4(m1,c1.e,c1.code,A1);
 outLast=c2.n>.5?vec4(m2,c2.e,c2.code,A2):vec4(0.);
}
`

const grow=(rt,w,h,opts)=>{
 if(rt&&rt.width===w&&rt.height===h)return rt
 rt?.dispose()
 return new T.WebGLRenderTarget(w,h,opts)
}

export function makeLidar(view,{timing=false}={}){
 const renderer=view.renderer,scene=view.scene,sensors=new Map(),states=new Map(),variants=new WeakMap(),lastStats={ms:0,passes:0,meshes:0,glass:0}
 const gl=renderer.getContext()
 const supported=renderer.extensions.has('EXT_color_buffer_float')
 const timer=timing?gl.getExtension('EXT_disjoint_timer_query_webgl2'):null,queries=[]
 // Resolved GPU times (ms) of the finished scans, newest last. Call poll() until it returns data.
 function poll(){
  const done={}
  while(queries.length){
   const [name,q]=queries[0]
   if(!gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE))break
   if(!gl.getParameter(timer.GPU_DISJOINT_EXT))done[name]=(done[name]||0)+gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6
   gl.deleteQuery(q);queries.shift()
  }
  return done
 }
 const faceCam=new T.PerspectiveCamera()
 faceCam.layers.mask=view.cam.layers.mask
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),null)
 quad.frustumCulled=false
 const quadScene=new T.Scene();quadScene.add(quad)
 const ortho=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const U={
  beams:{value:null},atlasA:{value:null},atlasB:{value:null},nBeams:{value:0},nTaps:{value:9},useGlass:{value:0},alpha:{value:0},wet:{value:0},vel:{value:0},yawRate:{value:0},tRef:{value:0},sepM:{value:.6},
  nFaces:{value:1},faceP:{value:[0,1,2,3].map(()=>new T.Vector4())},faceQ:{value:[0,1,2,3].map(()=>new T.Vector4())},faceH:{value:[0,1,2,3].map(()=>new T.Vector2())},
  atlasSize:{value:new T.Vector2()},divHalf:{value:new T.Vector2()},Rm:{value:new T.Matrix3()},mveh:{value:new T.Vector3()}
 }
 const gatherMat=new T.RawShaderMaterial({glslVersion:T.GLSL3,vertexShader:gatherVertex,fragmentShader:gatherFragment,uniforms:U,depthTest:false,depthWrite:false,blending:T.NoBlending})
 quad.material=gatherMat
 const out={rt:null}

 // --- depth-like variants of every material -------------------------------------------------
 function variantFor(m,custom,code,info){
  const key=custom||m
  let byCode=variants.get(key)
  if(!byCode)variants.set(key,byCode=new Map())
  const k=code+'/'+info.kind+'/'+info.spec+'/'+info.scale
  if(byCode.has(k))return byCode.get(k)
  const d=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:m.side===T.BackSide?T.BackSide:m.side,blending:T.NoBlending,
   alphaTest:m.alphaTest,map:m.map||null,alphaMap:m.alphaTest?m.alphaMap:null})
  const hook=custom?.onBeforeCompile,tag=custom?.customProgramCacheKey?.()||'static'
  d.customProgramCacheKey=()=>tag+'-lidar'
  const tint=m.color?new T.Vector3(m.color.r,m.color.g,m.color.b):new T.Vector3(1,1,1)
  d.onBeforeCompile=(shader,ctx)=>{
   if(hook)hook.call(custom,shader,ctx)
   shader.uniforms.lTint={value:tint}
   shader.uniforms.lParam={value:new T.Vector4(info.kind,info.spec*15,info.scale,code)}
   shader.vertexShader=lidarVertex+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n vLp=mvPosition.xyz;')
   shader.fragmentShader=lidarFragment+shader.fragmentShader.replace('gl_FragColor = packDepthToRGBA( fragCoordZ );',lidarWrite)
  }
  byCode.set(k,d)
  return d
 }

 // --- sensor management --------------------------------------------------------------------
 function normalize(cfg){
  const m=lidars[cfg.model]
  if(!m)throw Error('Unknown lidar model '+cfg.model)
  const hz=cfg.hz??m.rate
  if(!m.rates.includes(hz))throw Error(m.name+' does not run at '+hz+' Hz')
  return {id:cfg.id,model:cfg.model,mount:{x:0,y:0,z:1.5,yaw:0,pitch:0,roll:0,...cfg.mount},hz,enabled:cfg.enabled!==false,mode:cfg.mode??'strongest',
   startAz:cfg.startAz??180,faceScale:cfg.faceScale??1,seeEgo:!!cfg.seeEgo,rangeCap:cfg.rangeCap??m.rangeMax}
 }
 function add(cfg){
  const c=normalize(cfg)
  sensors.set(c.id,c);dropState(c.id)
  return c
 }
 function dropState(id){
  const s=states.get(id)
  if(s){s.a?.dispose();s.b?.dispose();s.beamTex?.dispose();states.delete(id)}
 }
 const remove=id=>{sensors.delete(id);dropState(id)}
 function set(list){for(const id of [...sensors.keys()])remove(id);for(const c of list)add(c)}
 function stateFor(c){
  const key=c.model+'/'+c.hz+'/'+c.startAz+'/'+c.faceScale
  let s=states.get(c.id)
  if(s&&s.key===key)return s
  dropState(c.id)
  const m=lidars[c.model],pattern=scanPattern(m,{rate:c.hz,startAz:c.startAz})
  const plan=planFaces(pattern,{pixelDeg:pixelDegFor(m)/c.faceScale})
  const bt=beamTable(pattern)
  const beamTex=new T.DataTexture(bt.data,bt.width,bt.height,T.RGBAFormat,T.FloatType)
  beamTex.minFilter=beamTex.magFilter=T.NearestFilter;beamTex.needsUpdate=true
  s={key,model:m,pattern,plan,beamTex,rows:bt.height,a:null,b:null,pixel:pixelDegFor(m)*Math.PI/180/c.faceScale}
  states.set(c.id,s)
  return s
 }
 const atlasOpts={type:T.FloatType,format:T.RGBAFormat,minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:true,generateMipmaps:false}

 // --- scene traversal ------------------------------------------------------------------------
 function collect(){
  const solid=[],glass=[],hidden=[],roads=new Set([view.world?.roads,view.world?.ground].filter(Boolean))
  const walk=(o,onRoad)=>{
   if(!o.visible)return
   const road=onRoad||roads.has(o)
   if(o.isSprite||o.isLine||o.isPoints){hidden.push(o);return}
   if(o.isMesh){
    let m=o.material
    if(Array.isArray(m))m=m[0]
    if(m){
     const info=describe(o,m,road)
     if(info.kind===KIND.glass){if(m.opacity>.02||m.transmission>0)glass.push([o,o.material,variantFor(m.rasterSource||m,o.customDepthMaterial,o.userData.rasterId||0,info)])}
     else if(!m.visible||!m.depthWrite||!m.colorWrite||m.transparent&&m.opacity<.5)hidden.push(o)
     else solid.push([o,o.material,variantFor(m.rasterSource||m,o.customDepthMaterial,o.userData.rasterId||0,info)])
    }
   }
   for(const c of o.children)walk(c,road)
  }
  walk(scene,false)
  return {solid,glass,hidden}
 }

 // --- pose of a sensor in the world --------------------------------------------------------
 const tmp={m:new T.Matrix4(),l:new T.Matrix4()}
 function sensorMatrix(car,rear,mount){
  const R=mountRotation(mount)
  // Vehicle (x fwd, y left, z up) to ego mesh local (x right, y up, z back).
  const loc=v=>new T.Vector3(-v[1],v[2],-v[0])
  tmp.l.makeBasis(loc([R[0][0],R[1][0],R[2][0]]),loc([R[0][1],R[1][1],R[2][1]]),loc([R[0][2],R[1][2],R[2][2]])).setPosition(-mount.y,mount.z,rear-mount.x)
  car.updateMatrixWorld(true)
  return tmp.m.multiplyMatrices(car.matrixWorld,tmp.l).clone()
 }

 // --- scanning -------------------------------------------------------------------------------
 const faceBasis=(M,yaw)=>{
  const sx=new T.Vector3().setFromMatrixColumn(M,0),sy=new T.Vector3().setFromMatrixColumn(M,1),sz=new T.Vector3().setFromMatrixColumn(M,2)
  const f=sx.clone().multiplyScalar(cos(yaw)).addScaledVector(sy,sin(yaw))
  const right=sx.clone().multiplyScalar(sin(yaw)).addScaledVector(sy,-cos(yaw))
  return new T.Matrix4().makeBasis(right,sz,f.clone().negate())
 }
 function renderFaces(c,s,M,rt,farM,near){
  const origin=new T.Vector3().setFromMatrixPosition(M)
  rt.scissorTest=true
  for(const f of s.plan.faces){
   rt.viewport.set(f.x0,0,f.w,f.h);rt.scissor.set(f.x0,0,f.w,f.h)
   faceCam.position.copy(origin)
   faceCam.quaternion.setFromRotationMatrix(faceBasis(M,f.yaw))
   faceCam.near=near;faceCam.far=farM
   faceCam.updateMatrixWorld(true)
   faceCam.projectionMatrix.makePerspective(f.l*near,f.r*near,f.t*near,f.b*near,near,farM)
   faceCam.projectionMatrixInverse.copy(faceCam.projectionMatrix).invert()
   renderer.setRenderTarget(rt)
   renderer.render(scene,faceCam)
  }
 }
 // Ids of the sensors that finish a scan at this tick. With a rate: is it due?
 const due=(tick,hz)=>hz==null?[...sensors.values()].filter(c=>c.enabled&&due(tick,c.hz)).map(c=>c.id):Math.floor(tick*hz/60)>Math.floor((tick-1)*hz/60)
 // Scans every enabled sensor (or the ids given) for the current state of the view. Call view.update(sim,w) first.
 async function scan(sim,w,ids=null){
  if(!supported)throw Error('Lidar needs EXT_color_buffer_float')
  const list=[...sensors.values()].filter(c=>c.enabled&&(!ids||ids.includes(c.id)))
  if(!list.length)return {}
  const t0=performance.now()
  const e=sim.ego,rear=rearOffset(e),car=view.driver.car
  car.updateMatrixWorld(true)
  const prev={rt:renderer.getRenderTarget(),color:renderer.getClearColor(new T.Color()),alpha:renderer.getClearAlpha(),auto:renderer.autoClear,
   shadows:renderer.shadowMap.needsUpdate,bg:scene.background,fog:scene.fog,egoVisible:car.visible,tm:renderer.toneMapping}
  const lap=timing?(k=>{gl.finish();const t=performance.now();lastStats[k]=t-lapT;lapT=t}):()=>{}
  let lapT=performance.now()
  view.stage?.solid?.(true)
  const {solid,glass,hidden}=collect()
  let query=null,qname=''
  const phase=name=>{
   if(!timer)return
   if(query){gl.endQuery(timer.TIME_ELAPSED_EXT);queries.push([qname,query])}
   query=null
   if(name){qname=name;query=gl.createQuery();gl.beginQuery(timer.TIME_ELAPSED_EXT,query)}
  }
  phase('solid')
  lap('collect')
  const all=[...solid,...glass]
  const originals=all.map(a=>a[0].visible)
  const pending=[]
  const alpha=extinction(w),sun=sunLevel(w),wet=Math.min(1,w.rain||0)
  // The poses are fixed during a scan.
  scene.updateMatrixWorld(true);const autoMatrix=scene.matrixWorldAutoUpdate;scene.matrixWorldAutoUpdate=false
  try{
   renderer.shadowMap.needsUpdate=false
   renderer.setClearColor(0x000000,0);renderer.autoClear=true
   scene.background=null;scene.fog=null
   for(const o of hidden)o.visible=false
   const jobs=list.map(c=>{
    const s=stateFor(c),M=sensorMatrix(car,rear,c.mount),m=s.model
    s.a=grow(s.a,s.plan.width,s.plan.height,atlasOpts);s.b=grow(s.b,s.plan.width,s.plan.height,atlasOpts)
    return {c,s,M,m}
   })
   lap('setup')
   // Opaque pass: glass hidden.
   for(const [o,mat0,mat1] of solid){o.material=mat1}
   for(const [o] of glass)o.visible=false
   for(const j of jobs){
    car.visible=j.c.seeEgo
    renderFaces(j.c,j.s,j.M,j.s.a,Math.min(j.m.rangeMax,j.c.rangeCap)*1.05,.12)
   }
   lap('solid');phase('glass')
   // Glass pass: only glass, depth-tested among itself.
   if(glass.length){
    for(const [o] of solid)o.visible=false
    for(const [o,mat0,mat1] of glass){o.material=mat1;o.visible=true}
    car.visible=false
    for(const j of jobs)renderFaces(j.c,j.s,j.M,j.s.b,Math.min(j.m.rangeMax,j.c.rangeCap)*1.05,.12)
   }
   lap('glassPass');phase('gather')
   // Gather.
   const W=BEAM_COLS
   quad.material=gatherMat
   for(const j of jobs){
    const {c,s,m}=j,p=s.pattern
    out.rt=grow(out.rt,W,s.rows,{type:T.FloatType,format:T.RGBAFormat,minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:false,count:2,generateMipmaps:false})
    out.rt.viewport.set(0,0,W,s.rows);out.rt.scissor.set(0,0,W,s.rows);out.rt.scissorTest=false
    U.beams.value=s.beamTex;U.atlasA.value=s.a.texture;U.atlasB.value=s.b.texture
    U.nBeams.value=p.n;U.nTaps.value=m.taps||9;U.useGlass.value=glass.length?1:0;U.alpha.value=alpha;U.wet.value=wet
    U.vel.value=e.v||0;U.yawRate.value=-(e.yaw||0);U.tRef.value=p.refTime
    U.nFaces.value=s.plan.faces.length
    s.plan.faces.forEach((f,i)=>{
     U.faceP.value[i].set(cos(f.yaw),sin(f.yaw),f.l,f.r);U.faceQ.value[i].set(f.b,f.t,f.x0,f.w);U.faceH.value[i].set(f.h,0)
    })
    U.atlasSize.value.set(s.plan.width,s.plan.height)
    U.divHalf.value.set(rad(m.divergence[0])/2,rad(m.divergence[1])/2)
    const R=mountRotation(c.mount)
    U.Rm.value.set(R[0][0],R[0][1],R[0][2],R[1][0],R[1][1],R[1][2],R[2][0],R[2][1],R[2][2])
    U.mveh.value.set(c.mount.x,c.mount.y,c.mount.z)
    renderer.setRenderTarget(out.rt)
    renderer.render(quadScene,ortho)
    const n4=W*s.rows*4
    const bufA=new Float32Array(n4),bufB=new Float32Array(n4)
    const reads=Promise.all([renderer.readRenderTargetPixelsAsync(out.rt,0,0,W,s.rows,bufA,undefined,0),renderer.readRenderTargetPixelsAsync(out.rt,0,0,W,s.rows,bufB,undefined,1)])
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null)
    const ctxBase={tick:sim.tick,salt:saltOf(c.id),weather:w,mode:c.mode,p,mount:c.mount,alpha,sun,rangeMax:Math.min(m.rangeMax,c.rangeCap)}
    pending.push(reads.then(([a,b])=>{
     const cloud=assemble(m,[a,b],ctxBase)
     cloud.id=c.id;cloud.time0=sim.time;cloud.ego={x:e.x,z:e.z,h:e.h,v:e.v||0,yawRate:-(e.yaw||0),model:e.model||'concept'}
     return [c.id,cloud]
    }))
   }
   lap('gather');phase('')
   lastStats.passes=jobs.length;lastStats.meshes=solid.length;lastStats.glass=glass.length
  }finally{
   scene.matrixWorldAutoUpdate=autoMatrix
   for(const [o,m0] of all)o.material=m0
   all.forEach((a,i)=>{a[0].visible=originals[i]})
   for(const o of hidden)o.visible=true
   view.stage?.solid?.(false)
   car.visible=prev.egoVisible
   scene.background=prev.bg;scene.fog=prev.fog
   renderer.setRenderTarget(prev.rt);renderer.setClearColor(prev.color,prev.alpha);renderer.autoClear=prev.auto
   renderer.shadowMap.needsUpdate=prev.shadows
   for(const s of states.values()){for(const rt of [s.a,s.b])if(rt){rt.scissorTest=false}}
  }
  lastStats.ms=performance.now()-t0
  return Object.fromEntries(await Promise.all(pending))
 }
 function housing(c,egoModel){
  const g=lidarHousing(c.model)
  placeHousing(g,c.mount,egoModel)
  return g
 }
 function dispose(){
  for(const id of [...states.keys()])dropState(id)
  out.rt?.dispose();gatherMat.dispose()
 }
 function inspect(){
  const c=collect(),row=([o,m])=>{const g=o.geometry;g.boundingSphere??g.computeBoundingSphere();const p=g.boundingSphere.center.clone().applyMatrix4(o.matrixWorld);return [o.type,o.name,o.parent?.name,m.type,m.name,+(g.boundingSphere.radius*o.matrixWorld.getMaxScaleOnAxis()).toFixed(2),+p.x.toFixed(1),+p.y.toFixed(1),+p.z.toFixed(1),!!m.transmission,m.transparent,m.opacity]}
  return {glass:c.glass.map(row),solid:c.solid.length,hidden:c.hidden.length}
 }
 return {uniforms:U,poll,inspect,sensors,add,remove,set,get:id=>sensors.get(id),defaults:defaultMounts,due,scan,housing,dispose,supported,stats:lastStats,
  planOf:c=>stateFor(typeof c==='string'?sensors.get(c):c)}
}

export {defaultMounts as lidarDefaults} from './lidar-models.js'
// ---- housings -----------------------------------------------------------------------------
const housingMats={}
function mats(){
 return housingMats.body??=[new T.MeshStandardMaterial({color:0x1c1e22,roughness:.52,metalness:.25}),new T.MeshStandardMaterial({color:0x07090c,roughness:.1,metalness:.35}),new T.MeshStandardMaterial({color:0x8a8f96,roughness:.35,metalness:.85})]
}
// A small, accurate model in the sensor frame: x forward, y left, z up, origin at the optical centre.
export function lidarHousing(modelId){
 const m=lidars[modelId],[body,glass,metal]=mats(),g=new T.Group();g.name='lidar-'+modelId
 const [sw,sd,sh]=m.housing.size
 const add=(geo,mat,x=0,y=0,z=0)=>{const o=new T.Mesh(geo,mat);o.position.set(x,y,z);o.castShadow=true;g.add(o);return o}
 if(m.housing.shape==='box'){
  add(new T.BoxGeometry(sd,sw,sh),body,-sd*.3,0,0)
  // Window on the front face, slightly proud.
  add(new T.BoxGeometry(.004,sw*.78,sh*.64),glass,sd*.2+.001,0,0)
  add(new T.BoxGeometry(sd*.5,sw*.9,.004),metal,-sd*.3,0,sh/2+.002)
 }else{
  const d=sw,h=sh
  const base=add(new T.CylinderGeometry(d/2,d/2*1.02,h*.34,36),body,0,0,-h*.33);base.rotation.x=PI/2
  const band=add(new T.CylinderGeometry(d/2*.99,d/2*.99,h*.34,36),glass,0,0,0);band.rotation.x=PI/2
  const top=add(new T.CylinderGeometry(d/2*.96,d/2,h*.34,36),body,0,0,h*.33);top.rotation.x=PI/2
  add(new T.CylinderGeometry(d/2*.55,d/2*.55,.003,28),metal,0,0,h*.5+.0015).rotation.x=PI/2
 }
 return g
}
// Put a sensor-frame group on the ego mesh (local x right, y up, z back).
export function placeHousing(g,mount,egoModel){
 const rear=rearOffset({model:egoModel}),R=mountRotation(mount)
 const loc=v=>new T.Vector3(-v[1],v[2],-v[0])
 const M=new T.Matrix4().makeBasis(loc([R[0][0],R[1][0],R[2][0]]),loc([R[0][1],R[1][1],R[2][1]]),loc([R[0][2],R[1][2],R[2][2]]))
 g.quaternion.setFromRotationMatrix(M)
 g.position.set(-mount.y,mount.z,-(mount.x-rear))
 return g
}

// ---- point cloud viewer ---------------------------------------------------------------------
// Draws into a rectangle of the renderer's canvas (drawing-buffer pixels, origin top left), so it can sit
// next to a camera picture. View space: X right, Y up, Z back; vehicle (x fwd, y left, z up) maps to (-y, z, -x).
const cmaps=`
 vec3 turbo(float x){
  const vec4 kR=vec4(0.13572138,4.61539260,-42.66032258,132.13108234),kG=vec4(0.09140261,2.19418839,4.84296658,-14.18503333),kB=vec4(0.10667330,12.64194608,-60.58204836,110.36276771);
  const vec2 kR2=vec2(-152.94239396,59.28637943),kG2=vec2(4.27729857,2.82956604),kB2=vec2(-89.90310912,27.34824973);
  x=clamp(x,0.,1.);vec4 v4=vec4(1.,x,x*x,x*x*x);vec2 v2=v4.zw*v4.z;
  return clamp(vec3(dot(v4,kR)+dot(v2,kR2),dot(v4,kG)+dot(v2,kG2),dot(v4,kB)+dot(v2,kB2)),0.,1.);
 }
 vec3 viridis(float t){
  const vec3 c0=vec3(0.2777273272234177,0.005407344544966578,0.3340998053353061),c1=vec3(0.1050930431085774,1.404613529898575,1.384590162594685),
   c2=vec3(-0.3308618287255563,0.214847559468213,0.09509516302823659),c3=vec3(-4.634230498983486,-5.799100973351585,-19.33244095627987),
   c4=vec3(6.228269936347081,14.17993336680509,56.69055260068105),c5=vec3(4.776384997670288,-13.74514537774601,-65.35303263337234),
   c6=vec3(-5.435455855934631,4.645852612178535,26.3124352495832);
  t=clamp(t,0.,1.);
  return clamp(c0+t*(c1+t*(c2+t*(c3+t*(c4+t*(c5+t*c6))))),0.,1.);
 }
 vec3 hue(float h){return clamp(abs(mod(h*6.+vec3(0.,4.,2.),6.)-3.)-1.,0.,1.);}
`
const pointVertex=`
 attribute float aInt;attribute float aLabel;attribute float aRing;
 uniform float mode,size,scale,zMin,zMax,rMax;uniform vec3 tint;
 varying vec3 vColor;
 ${cmaps}
 void main(){
  vec3 p=vec3(-position.y,position.z,-position.x);
  vec4 mv=modelViewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*mv;
  float depth=max(-mv.z,1.);
  gl_PointSize=clamp(size*scale/depth*12.,1.6,7.);
  float rng=length(position);
  vec3 c;
  if(mode<.5)c=turbo((position.z-zMin)/(zMax-zMin));
  else if(mode<1.5)c=viridis(aInt/255.);
  else if(mode<2.5)c=turbo(rng/rMax);
  else if(mode<3.5)c=aLabel<.5?vec3(.55,.6,.66):hue(fract(aLabel*.618034))*.85+.15;
  else if(mode<4.5)c=turbo(fract(aRing/128.));
  else c=tint;
  vColor=c*(.55+.45*clamp(1.-rng/rMax*.6,0.,1.));
 }
`
const pointFragment=`
 varying vec3 vColor;
 void main(){
  vec2 q=gl_PointCoord-.5;float d=dot(q,q);
  if(d>.25)discard;
  gl_FragColor=vec4(vColor*(1.-.5*d),1.);
 }
`
export const colorModes=['height','intensity','range','actor','ring','sensor']
export function pointCloudView(renderer,{background=0x070b10}={}){
 const scene=new T.Scene();scene.background=new T.Color(background)
 const cam=new T.PerspectiveCamera(50,1,.1,2000)
 const state={yaw:0,pitch:.55,dist:26,target:new T.Vector3(0,0,-8),mode:'height',size:1,zMin:-2,zMax:4,rMax:100,rings:true,ego:true,grid:true,fov:50}
 const layers=new Map(),root=new T.Group();scene.add(root)
 const mat=tint=>new T.ShaderMaterial({vertexShader:pointVertex,fragmentShader:pointFragment,uniforms:{mode:{value:0},size:{value:1},scale:{value:1},zMin:{value:-2},zMax:{value:4},rMax:{value:100},tint:{value:new T.Color(tint)}},depthTest:true})
 const tints=[0x4fe3c1,0xffb36b,0x9bb8ff,0xf2d76b,0xd59bff]
 function layer(id){
  let l=layers.get(id)
  if(!l){
   const g=new T.BufferGeometry()
   l={geo:g,mat:mat(tints[layers.size%tints.length]),cap:0}
   l.pts=new T.Points(g,l.mat);l.pts.frustumCulled=false;root.add(l.pts);layers.set(id,l)
  }
  return l
 }
 // Static furniture: range rings with labels, grid, ego box.
 const furniture=new T.Group();root.add(furniture)
 const label=(text,x,z)=>{
  const c=document.createElement('canvas');c.width=128;c.height=48
  const g=c.getContext('2d');g.font='600 26px system-ui,Segoe UI,Arial';g.fillStyle='#8aa0b4';g.textAlign='center';g.fillText(text,64,34)
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace
  const s=new T.Sprite(new T.SpriteMaterial({map:t,transparent:true,depthTest:false,opacity:.9}));s.scale.set(5,1.9,1);s.position.set(x,.05,z);return s
 }
 const ringMat=new T.LineBasicMaterial({color:0x2a3a4a,transparent:true,opacity:.9})
 for(const r of [10,20,30,50,75,100,150,200]){
  const pts=[];for(let i=0;i<=128;i++){const a=i/128*PI*2;pts.push(new T.Vector3(cos(a)*r,0,sin(a)*r))}
  furniture.add(new T.LineLoop(new T.BufferGeometry().setFromPoints(pts),ringMat))
  const s=label(r+' m',0,-r*(r>50?1:1));s.scale.setScalar(r>50?r/20:2.4).multiplyScalar(1);s.scale.y=s.scale.x*.375;furniture.add(s)
 }
 const grid=new T.GridHelper(400,80,0x1b2733,0x121b24);grid.position.y=-.01;furniture.add(grid)
 const spokes=[]
 for(let a=0;a<360;a+=30){const r=a*PI/180;spokes.push(new T.Vector3(0,0,0),new T.Vector3(sin(r)*200,0,-cos(r)*200))}
 furniture.add(new T.LineSegments(new T.BufferGeometry().setFromPoints(spokes),new T.LineBasicMaterial({color:0x17222d,transparent:true,opacity:.8})))
 const egoGroup=new T.Group();root.add(egoGroup)
 function setEgo(model){
  egoGroup.clear()
  const b=bodyOf(model),box=new T.BoxGeometry(b.w-.18,b.h,b.l) // body without mirrors
  const edges=new T.LineSegments(new T.EdgesGeometry(box),new T.LineBasicMaterial({color:0x7be9ff}))
  const fill=new T.Mesh(box,new T.MeshBasicMaterial({color:0x2c7fa0,transparent:true,opacity:.14,depthWrite:false}))
  const g=new T.Group();g.add(edges,fill)
  g.position.set(0,b.h/2,-(b.rear)) // centre is `rear` ahead of the rear axle
  // Heading arrow on the ground.
  const arrow=new T.Mesh(new T.ConeGeometry(.35,.9,3),new T.MeshBasicMaterial({color:0x7be9ff}));arrow.rotation.x=-PI/2;arrow.position.set(0,.02,-(b.rear+b.l/2+.7))
  arrow.rotation.set(-PI/2,0,0)
  egoGroup.add(g,arrow)
 }
 setEgo('q4')
 function setCloud(id,cloud,tick=0){
  const l=layer(id),n=cloud.n
  if(l.cap<n){
   const cap=Math.ceil(n*1.25)
   l.geo.setAttribute('position',new T.BufferAttribute(new Float32Array(3*cap),3))
   for(const k of ['aInt','aLabel','aRing'])l.geo.setAttribute(k,new T.BufferAttribute(new Float32Array(cap),1))
   l.cap=cap
  }
  const pos=l.geo.attributes.position.array,ai=l.geo.attributes.aInt.array,al=l.geo.attributes.aLabel.array,ar=l.geo.attributes.aRing.array
  pos.set(cloud.xyz.subarray(0,3*n))
  for(let i=0;i<n;i++){ai[i]=cloud.intensity[i];al[i]=cloud.label?cloud.label[i]:0;ar[i]=cloud.ring?cloud.ring[i]:0}
  for(const k of ['position','aInt','aLabel','aRing'])l.geo.attributes[k].needsUpdate=true
  l.geo.setDrawRange(0,n);l.n=n
 }
 const clear=id=>{const l=layers.get(id);if(l){l.geo.setDrawRange(0,0);l.n=0}}
 const remove=id=>{const l=layers.get(id);if(l){root.remove(l.pts);l.geo.dispose();l.mat.dispose();layers.delete(id)}}
 function orient(){
  const {yaw,pitch,dist,target}=state
  cam.position.set(target.x+dist*Math.cos(pitch)*Math.sin(yaw),target.y+dist*Math.sin(pitch),target.z+dist*Math.cos(pitch)*Math.cos(yaw))
  cam.lookAt(target)
 }
 const modeIndex=()=>Math.max(0,colorModes.indexOf(state.mode))
 // Render into rect {x,y,width,height} of the drawing buffer (origin top left). `clear` also paints the background.
 function draw(rect,opts={}){
  const size=renderer.getSize(new T.Vector2()),H=size.y
  const prev={rt:renderer.getRenderTarget(),vp:renderer.getViewport(new T.Vector4()),sc:renderer.getScissor(new T.Vector4()),st:renderer.getScissorTest(),auto:renderer.autoClear,tm:renderer.toneMapping}
  Object.assign(state,opts.state||{})
  renderer.setRenderTarget(null)
  const x=rect.x,y=H-rect.y-rect.height
  renderer.setViewport(x,y,rect.width,rect.height);renderer.setScissor(x,y,rect.width,rect.height);renderer.setScissorTest(true)
  renderer.toneMapping=T.NoToneMapping
  cam.aspect=rect.width/rect.height;cam.fov=state.fov;cam.updateProjectionMatrix();orient()
  furniture.visible=state.rings;grid.visible=state.grid;egoGroup.visible=state.ego
  for(const l of layers.values()){
   const u=l.mat.uniforms;u.mode.value=modeIndex();u.size.value=state.size;u.scale.value=rect.height/900
   u.zMin.value=state.zMin;u.zMax.value=state.zMax;u.rMax.value=state.rMax
  }
  renderer.autoClear=true
  renderer.render(scene,cam)
  renderer.setViewport(prev.vp);renderer.setScissor(prev.sc);renderer.setScissorTest(prev.st);renderer.autoClear=prev.auto;renderer.toneMapping=prev.tm
  renderer.setRenderTarget(prev.rt)
 }
 // Pointer control: drag rotates, wheel zooms, shift or right drag pans on the ground plane.
 function attach(el){
  let drag=null
  const down=e=>{drag={x:e.clientX,y:e.clientY,pan:e.shiftKey||e.button===2};el.setPointerCapture?.(e.pointerId)}
  const move=e=>{
   if(!drag)return
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y;drag.x=e.clientX;drag.y=e.clientY
   if(drag.pan){
    const k=state.dist*.0016,s=Math.sin(state.yaw),c=Math.cos(state.yaw)
   state.target.x+=-dx*c*k-dy*s*k;state.target.z+=dx*s*k-dy*c*k
   }else{state.yaw-=dx*.006;state.pitch=Math.min(1.5,Math.max(.05,state.pitch+dy*.006))}
  }
  const up=()=>{drag=null}
  const wheel=e=>{e.preventDefault();state.dist=Math.min(400,Math.max(4,state.dist*Math.exp(e.deltaY*.0012)))}
  el.addEventListener('pointerdown',down);el.addEventListener('pointermove',move);addEventListener('pointerup',up);el.addEventListener('wheel',wheel,{passive:false});el.addEventListener('contextmenu',e=>e.preventDefault())
  return ()=>{el.removeEventListener('pointerdown',down);el.removeEventListener('pointermove',move);removeEventListener('pointerup',up);el.removeEventListener('wheel',wheel)}
 }
 function dispose(){for(const id of [...layers.keys()])remove(id)}
 return {state,setCloud,clear,remove,setEgo,draw,attach,dispose,scene,camera:cam,layers}
}

// Project clouds onto a camera picture (2D context of the camera canvas). cam: rig camera {width,height,fov,right,up,forward,yaw,pitch,roll,K?}.
export function overlayOnCamera(ctx,clouds,ego,cam,{rMax=80,size=2.2,alpha=.85}={}){
 const c=cameraTransformFor(ego,cam),f=cam.K?cam.K[0][0]:cam.width/(2*Math.tan(rad(cam.fov)/2))
 const cx=cam.K?cam.K[0][2]:cam.width/2,cy=cam.K?cam.K[1][2]:cam.height/2,rear=rearOffset(ego)
 const sy=Math.sin(ego.h),cyh=Math.cos(ego.h)
 const buckets=Array.from({length:24},()=>[])
 for(const cloud of Object.values(clouds)){
  for(let i=0;i<cloud.n;i++){
   const x=cloud.xyz[3*i]-rear,y=cloud.xyz[3*i+1],z=cloud.xyz[3*i+2]
   const X=ego.x+x*sy-y*cyh,Z=ego.z-x*cyh-y*sy
   const p=c(X,z,Z)
   if(p[2]<.5)continue
   const u=f*p[0]/p[2]+cx,v=f*p[1]/p[2]+cy
   if(u<0||u>=cam.width||v<0||v>=cam.height)continue
   const r=Math.hypot(cloud.xyz[3*i]-rear,y,z-1.5)
   buckets[Math.min(23,Math.floor(r/rMax*24))].push(u,v)
  }
 }
 ctx.save();ctx.globalAlpha=alpha
 buckets.forEach((b,k)=>{
  const t=k/23,r=Math.round(255*Math.min(1,Math.max(0,.13572138+t*(4.6153926+t*(-42.66032258+t*(132.13108234+t*(-152.94239396+t*59.28637943)))))))
  const g=Math.round(255*Math.min(1,Math.max(0,.09140261+t*(2.19418839+t*(4.84296658+t*(-14.18503333+t*(4.27729857+t*2.82956604)))))))
  const bl=Math.round(255*Math.min(1,Math.max(0,.1066733+t*(12.64194608+t*(-60.58204836+t*(110.36276771+t*(-89.90310912+t*27.34824973)))))))
  ctx.fillStyle='rgb('+r+','+g+','+bl+')'
  for(let i=0;i<b.length;i+=2)ctx.fillRect(b[i]-size/2,b[i+1]-size/2,size,size)
 })
 ctx.restore()
}
import {cameraTransform as cameraTransformFor} from './projection.js'
