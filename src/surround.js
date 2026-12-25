// Surround view (around view monitor). Four fisheye cameras (equidistant, ~190 deg) are rendered from the
// scene through five rectilinear faces each, warped to fisheye frames, metered and tone mapped like a camera ISP,
// then stitched in one shader onto a ground plane (top view) or a bowl (3D view) with seams, blend and exposure balance.
// Guide lines are drawn on a 2D overlay from the steering angle and from ultrasonic style distances.
import * as T from 'three'
import {rearOffset,wheelbase,dimensions,variant} from './catalog.js'
import {bodyOf} from './lidar-models.js'
import {surroundDefaults,cameraFrame,fisheyeFocal,topMapping,trajectory,trajectoryColor,ultrasonicReadings,ultrasonicSensors,pdcColor} from './surround-math.js'
const {PI,sin,cos,tan,atan2,hypot,min,max,abs}=Math
const rad=d=>d*PI/180

const vertex=`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`
const common=`
 float lum(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
 vec3 toLin(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
 vec3 toSrgb(vec3 c){c=clamp(c,0.,1.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
 const mat3 ACESIn=mat3(vec3(.59719,.07600,.02840),vec3(.35458,.90834,.13383),vec3(.04823,.01566,.83777));
 const mat3 ACESOut=mat3(vec3(1.60475,-.10208,-.00327),vec3(-.53108,1.10813,-.07276),vec3(-.07367,-.00605,1.07602));
 vec3 aces(vec3 c){c*=1./.6;c=ACESIn*c;vec3 a=c*(c+.0245786)-.000090537,b=c*(.983729*c+.4329510)+.238081;c=a/b;c=ACESOut*c;return clamp(c,0.,1.);}
 float hash(vec3 p){p=fract(p*vec3(.1031,.103,.0973));p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
`
// Warp five rectilinear faces into one equidistant fisheye image (linear HDR).
const warpFragment=common+`
 varying vec2 vUv;
 uniform sampler2D f0,f1,f2,f3,f4;
 uniform vec2 size;uniform float focal,thetaMax,tanFace;
 vec4 face(int k,vec3 d,float fw,vec3 ra,vec3 ua){
  float s=dot(d,ra)/fw,t=dot(d,ua)/fw;
  vec2 uv=vec2(s,t)/tanFace*.5+.5;
  if(k==0)return texture2D(f0,uv);if(k==1)return texture2D(f1,uv);if(k==2)return texture2D(f2,uv);if(k==3)return texture2D(f3,uv);return texture2D(f4,uv);
 }
 void main(){
  vec2 p=(vUv-.5)*size;float r=length(p),th=r/focal;
  if(th>thetaMax){gl_FragColor=vec4(0.);return;}
  float sn=r>0.?sin(th)/r:0.;
  vec3 d=vec3(p*sn,cos(th));
  // Faces: front +z, left -x, right +x, up +y, down -y (camera frame x right, y up, z forward).
  float best=d.z;int k=0;vec3 ra=vec3(1,0,0),ua=vec3(0,1,0),fa=vec3(0,0,1);
  if(-d.x>best){best=-d.x;k=1;fa=vec3(-1,0,0);ra=vec3(0,0,1);ua=vec3(0,1,0);}
  if(d.x>best){best=d.x;k=2;fa=vec3(1,0,0);ra=vec3(0,0,-1);ua=vec3(0,1,0);}
  if(d.y>best){best=d.y;k=3;fa=vec3(0,1,0);ra=vec3(-1,0,0);ua=vec3(0,0,1);}
  if(-d.y>best){best=-d.y;k=4;fa=vec3(0,-1,0);ra=vec3(1,0,0);ua=vec3(0,0,1);}
  gl_FragColor=vec4(face(k,d,best,ra,ua).rgb,1.);
 }
`
// Meter: geometric mean luminance of the image circle, per camera, into one texel each.
const meterFragment=common+`
 uniform sampler2D h0,h1,h2,h3;uniform vec2 size;uniform float focal,thetaMax,target;
 vec3 pick(int i,vec2 uv){if(i==0)return texture2D(h0,uv).rgb;if(i==1)return texture2D(h1,uv).rgb;if(i==2)return texture2D(h2,uv).rgb;return texture2D(h3,uv).rgb;}
 void main(){
  int cam=int(gl_FragCoord.x);
  float sum=0.,wt=0.;
  for(int j=0;j<12;j++)for(int i=0;i<16;i++){
   vec2 uv=vec2((float(i)+.5)/16.,(float(j)+.5)/12.);
   vec2 p=(uv-.5)*size;
   if(length(p)/focal>thetaMax*.97)continue;
   // The lower half sees the ground, the upper half sky and facades: weight the ground.
   float w=.6+.8*(1.-uv.y);
   sum+=w*log2(max(lum(pick(cam,uv)),.0005));wt+=w;
  }
  float ev=log2(target)-sum/max(wt,1.);
  gl_FragColor=vec4(clamp(ev,-7.,6.),0.,0.,1.);
 }
`
// ISP: exposure, vignette, noise, tone map, sRGB.
const ispFragment=common+`
 varying vec2 vUv;
 uniform sampler2D hdr,meter;
 uniform float camIndex,sens,vignette,noise,seed,autoGain,thetaMax,focal;uniform vec2 size;
 void main(){
  vec4 s=texture2D(hdr,vUv);
  if(s.a<.5){gl_FragColor=vec4(0.,0.,0.,1.);return;}
  vec2 p=(vUv-.5)*size;float r=length(p),th=r/focal;
  float ev=texelFetch(meter,ivec2(int(camIndex),0),0).r*autoGain;
  vec3 c=s.rgb*exp2(ev)*sens;
  // cos^4 law plus lens shading.
  float c4=pow(max(cos(th),.05),2.);
  c*=mix(1.,c4,vignette)*(1.-vignette*.25*th*th);
  vec2 q=floor(vUv*size);
  float n=hash(vec3(q,seed))+hash(vec3(q+17.,seed*1.7))-1.;
  c+=n*noise*.012*sqrt(max(c,vec3(.01)));
  gl_FragColor=vec4(toSrgb(aces(max(c,0.))),1.);
 }
`
const stitchFragment=common+`
 varying vec2 vUv;
 uniform sampler2D raw0,raw1,raw2,raw3,meter,iconTex,overlayTex;
 uniform vec3 cpos[4],cright[4],cup[4],cfwd[4];
 uniform vec2 csize;uniform float focal,thetaMax,edgeFade;
 uniform float mode,scale,cx,cy;
 uniform vec2 outSize;
 uniform vec3 vpos,vright,vup,vfwd;uniform vec2 vtan;
 uniform float bowlFlat,bowlK,bowlR,seam,blend,balance,gain,hasIcon,hasOverlay;
 uniform vec2 carHalf;
 vec4 camTex(int i,vec2 uv){if(i==0)return texture2D(raw0,uv);if(i==1)return texture2D(raw1,uv);if(i==2)return texture2D(raw2,uv);return texture2D(raw3,uv);}
 float bowlZ(float d){float e=max(d-bowlFlat,0.);return bowlK*e*e;}
 // Linear colour and validity of camera i looking at car-frame point g.
 vec4 camSample(int i,vec3 g){
  vec3 d=g-cpos[i];
  float x=dot(d,cright[i]),y=dot(d,cup[i]),z=dot(d,cfwd[i]);
  float rho=length(vec2(x,y)),th=atan(rho,z);
  if(th>thetaMax)return vec4(0.);
  float k=focal*th/max(rho,1e-5);
  vec2 uv=vec2(.5+x*k/csize.x,.5+y*k/csize.y);
  if(uv.x<.005||uv.x>.995||uv.y<.005||uv.y>.995)return vec4(0.);
  float fade=smoothstep(thetaMax,thetaMax*(1.-edgeFade),th);
  vec3 c=toLin(camTex(i,uv).rgb);
  float ev=texelFetch(meter,ivec2(i,0),0).r;
  float mean=(texelFetch(meter,ivec2(0,0),0).r+texelFetch(meter,ivec2(1,0),0).r+texelFetch(meter,ivec2(2,0),0).r+texelFetch(meter,ivec2(3,0),0).r)*.25;
  c*=exp2(balance*(mean-ev));
  return vec4(c,fade);
 }
 float sector(int i,vec3 g){
  float a=degrees(atan(g.y,g.x)),aa=abs(a),b=blend*.5;
  if(i==0)return 1.-smoothstep(seam-b,seam+b,aa);
  if(i==2)return smoothstep(180.-seam-b,180.-seam+b,aa);
  float side=i==1?a:-a;
  if(side<=0.)return 0.;
  return smoothstep(seam-b,seam+b,side)*(1.-smoothstep(180.-seam-b,180.-seam+b,side));
 }
 void main(){
  vec3 g;float ok=1.;
  vec2 px=vUv*outSize;
  if(mode<.5){
   g=vec3((cy-(outSize.y-px.y))/scale,(cx-px.x)/scale,0.);
  }else{
   vec2 ndc=vUv*2.-1.;
   vec3 rd=normalize(vright*ndc.x*vtan.x+vup*ndc.y*vtan.y+vfwd);
   float t=0.,prevT=0.;bool hit=false;
   for(int s=0;s<120;s++){
    vec3 p=vpos+rd*t;
    if(p.z<=bowlZ(length(p.xy))){hit=true;break;}
    prevT=t;t+=.18+t*.025;
    if(t>90.)break;
   }
   if(hit){
    float lo=prevT,hi=t;
    for(int s=0;s<8;s++){float m=(lo+hi)*.5;vec3 p=vpos+rd*m;if(p.z<=bowlZ(length(p.xy)))hi=m;else lo=m;}
    g=vpos+rd*hi;
    if(length(g.xy)>bowlR)ok=0.;
   }else{ok=0.;g=vec3(0.);}
  }
  vec3 col=vec3(.045,.05,.055);
  if(ok>.5){
   vec3 sum=vec3(0.);float wsum=0.;
   for(int i=0;i<4;i++){
    float sw=sector(i,g)+.004;
    vec4 s=camSample(i,g);
    float w=sw*s.a;
    sum+=s.rgb*w;wsum+=w;
   }
   if(wsum>1e-4)col=toSrgb(sum/wsum*gain);
   // Fade out towards the rim of the bowl.
   if(mode>.5)col=mix(vec3(.045,.05,.055),col,1.-smoothstep(bowlR*.82,bowlR,length(g.xy)));
   if(hasIcon>.5&&abs(g.x)<carHalf.x&&abs(g.y)<carHalf.y&&g.z<.3){
    vec2 iuv=vec2(.5-g.y/carHalf.y*.5,.5+g.x/carHalf.x*.5);
    vec4 ic=texture2D(iconTex,iuv);
    col=mix(col,ic.rgb,ic.a);
   }
  }
  if(hasOverlay>.5){vec4 o=texture2D(overlayTex,vUv);col=mix(col,o.rgb,o.a);}
  gl_FragColor=vec4(col,1.);
 }
`
const iconFragment=common+`
 varying vec2 vUv;uniform sampler2D src;uniform float sens;
 void main(){vec4 s=texture2D(src,vUv);vec3 c=s.a>.001?s.rgb/s.a:vec3(0.);gl_FragColor=vec4(toSrgb(aces(c*sens)),smoothstep(.03,.2,s.a));}
`
const blitFragment=`varying vec2 vUv;uniform sampler2D src;void main(){gl_FragColor=texture2D(src,vUv);}`

function pass(fragment,uniforms,transparent=false){
 const m=new T.ShaderMaterial({vertexShader:vertex,fragmentShader:fragment,uniforms,depthTest:false,depthWrite:false,blending:T.NoBlending,toneMapped:false})
 const mesh=new T.Mesh(new T.PlaneGeometry(2,2),m);mesh.frustumCulled=false
 const scene=new T.Scene();scene.add(mesh)
 return scene
}
const rtOpts=(type)=>({type,format:T.RGBAFormat,minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:false,generateMipmaps:false})
const U=v=>({value:v})

export function makeSurround(view,initial={}){
 const renderer=view.renderer,scene=view.scene
 const gl=renderer.getContext()
 const config=structuredClone({...surroundDefaults(initial.model||'q4'),...initial})
 let egoModel=config.model
 const ortho=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const half=renderer.extensions.has('EXT_color_buffer_half_float')||renderer.extensions.has('EXT_color_buffer_float')
 // GPU resources
 let faceSize=0,faces=[],hdr=[],raw=[],meterRT=null,stitchRT=null,camSize=[0,0],outSize=[0,0],iconTex=null,iconKey='',overlay=null,overlayTex=null
 const unis={
  warp:{f0:U(null),f1:U(null),f2:U(null),f3:U(null),f4:U(null),size:U(new T.Vector2()),focal:U(1),thetaMax:U(1),tanFace:U(1)},
  meter:{h0:U(null),h1:U(null),h2:U(null),h3:U(null),size:U(new T.Vector2()),focal:U(1),thetaMax:U(1),target:U(.18)},
  isp:{hdr:U(null),meter:U(null),camIndex:U(0),sens:U(1),vignette:U(.3),noise:U(.4),seed:U(0),autoGain:U(1),thetaMax:U(1),focal:U(1),size:U(new T.Vector2())},
  stitch:{raw0:U(null),raw1:U(null),raw2:U(null),raw3:U(null),meter:U(null),iconTex:U(null),overlayTex:U(null),
   cpos:U([0,1,2,3].map(()=>new T.Vector3())),cright:U([0,1,2,3].map(()=>new T.Vector3())),cup:U([0,1,2,3].map(()=>new T.Vector3())),cfwd:U([0,1,2,3].map(()=>new T.Vector3())),
   csize:U(new T.Vector2()),focal:U(1),thetaMax:U(1),edgeFade:U(.12),mode:U(0),scale:U(1),cx:U(0),cy:U(0),outSize:U(new T.Vector2()),
   vpos:U(new T.Vector3()),vright:U(new T.Vector3()),vup:U(new T.Vector3()),vfwd:U(new T.Vector3()),vtan:U(new T.Vector2()),
   bowlFlat:U(5),bowlK:U(.08),bowlR:U(14),seam:U(45),blend:U(14),balance:U(.85),gain:U(1),hasIcon:U(0),hasOverlay:U(0),carHalf:U(new T.Vector2(2,1))},
  icon:{src:U(null),sens:U(1)},blit:{src:U(null)}
 }
 const passes={warp:pass(warpFragment,unis.warp),meter:pass(meterFragment,unis.meter),isp:pass(ispFragment,unis.isp),stitch:pass(stitchFragment,unis.stitch),icon:pass(iconFragment,unis.icon),blit:pass(blitFragment,unis.blit)}
 const stats={ms:0,gpuMs:0}

 function allocate(){
  const cc=config.camera,vv=config.view
  const type=half?T.HalfFloatType:T.UnsignedByteType
  if(faceSize!==cc.face){
   for(const f of faces)f.dispose()
   faces=[0,1,2,3,4].map(()=>new T.WebGLRenderTarget(cc.face,cc.face,{type,format:T.RGBAFormat,minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:true,generateMipmaps:false}))
   faceSize=cc.face
  }
  if(camSize[0]!==cc.width||camSize[1]!==cc.height||!hdr.length){
   for(const r of [...hdr,...raw])r.dispose()
   hdr=[0,1,2,3].map(()=>new T.WebGLRenderTarget(cc.width,cc.height,rtOpts(type)))
   raw=[0,1,2,3].map(()=>new T.WebGLRenderTarget(cc.width,cc.height,rtOpts(T.UnsignedByteType)))
   camSize=[cc.width,cc.height]
  }
  if(!meterRT)meterRT=new T.WebGLRenderTarget(4,1,{type:T.FloatType,format:T.RGBAFormat,minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:false,generateMipmaps:false})
  if(!stitchRT||outSize[0]!==vv.width||outSize[1]!==vv.height){
   stitchRT?.dispose()
   stitchRT=new T.WebGLRenderTarget(vv.width,vv.height,rtOpts(T.UnsignedByteType))
   outSize=[vv.width,vv.height]
   overlay=document.createElement('canvas');overlay.width=vv.width;overlay.height=vv.height
   overlayTex?.dispose();overlayTex=new T.CanvasTexture(overlay);overlayTex.colorSpace=T.NoColorSpace;overlayTex.minFilter=T.LinearFilter;overlayTex.generateMipmaps=false
  }
 }

 // --- camera placement in the world ---------------------------------------------------------
 // Car frame (x fwd, y left, z up, origin body centre) to ego mesh local (x right, y up, z back).
 const loc=v=>new T.Vector3(-v[1],v[2],-v[0])
 const faceBases=[ // fa, ra, ua of the five faces in the camera frame (right, up, forward)
  [[0,0,1],[1,0,0],[0,1,0]],[[-1,0,0],[0,0,1],[0,1,0]],[[1,0,0],[0,0,-1],[0,1,0]],[[0,1,0],[-1,0,0],[0,0,1]],[[0,-1,0],[1,0,0],[0,0,1]]]
 function camWorld(car,c,fa,ra,ua){
  const fr=cameraFrame(c)
  // camera-frame vector (a=right,b=up,c=forward) to car frame
  const toCar=v=>[0,1,2].map(i=>fr.right[i]*v[0]+fr.up[i]*v[1]+fr.forward[i]*v[2])
  const m=new T.Matrix4().makeBasis(loc(toCar(ra)),loc(toCar(ua)),loc(toCar(fa).map(x=>-x)))
  m.setPosition(-fr.pos[1],fr.pos[2],-fr.pos[0])
  return new T.Matrix4().multiplyMatrices(car.matrixWorld,m)
 }

 function drawFace(sim,w,M,rt,fov){
  const cam=view.cam
  cam.matrixAutoUpdate=false
  cam.matrixWorld.copy(M);cam.matrix.copy(M);cam.matrixWorldInverse.copy(M).invert()
  cam.matrixWorld.decompose(cam.position,cam.quaternion,cam.scale)
  cam.near=.05;cam.far=config.camera.far;cam.fov=fov;cam.aspect=1;cam.updateProjectionMatrix()
  cam.matrixAutoUpdate=true
  rt.viewport.set(0,0,rt.width,rt.height);rt.scissor.set(0,0,rt.width,rt.height);rt.scissorTest=false
  renderer.toneMappingExposure=1
  if(view.draw)view.draw(w,rt.width,rt.height,rt)
  else{renderer.setRenderTarget(rt);renderer.render(scene,cam)}
 }

 // A face can contribute to the ground picture only if some of its rays point below the horizon.
 function worldBelowHorizon(c,f){
  const fr=cameraFrame(c),fa=faceBases[f][0]
  const z=fr.right[2]*fa[0]+fr.up[2]*fa[1]+fr.forward[2]*fa[2]
  return Math.asin(Math.max(-1,Math.min(1,z)))<rad(58)
 }
 function setupUniforms(sim){
  const cc=config.camera,st=config.stitch,vv=config.view
  const focal=fisheyeFocal({width:cc.width,fov:cc.fov}),thetaMax=rad(cc.fov)/2
  unis.warp.size.value.set(cc.width,cc.height);unis.warp.focal.value=focal;unis.warp.thetaMax.value=thetaMax;unis.warp.tanFace.value=tan(rad(92)/2)
  unis.meter.size.value.set(cc.width,cc.height);unis.meter.focal.value=focal;unis.meter.thetaMax.value=thetaMax
  unis.isp.size.value.set(cc.width,cc.height);unis.isp.focal.value=focal;unis.isp.thetaMax.value=thetaMax
  unis.isp.vignette.value=cc.vignette;unis.isp.noise.value=cc.noise
  const s=unis.stitch
  s.csize.value.set(cc.width,cc.height);s.focal.value=focal;s.thetaMax.value=thetaMax;s.edgeFade.value=st.fade
  config.cameras.forEach((c,i)=>{
   const fr=cameraFrame(c)
   s.cpos.value[i].set(...fr.pos);s.cright.value[i].set(...fr.right);s.cup.value[i].set(...fr.up);s.cfwd.value[i].set(...fr.forward)
  })
  s.seam.value=st.seam;s.blend.value=st.blend;s.balance.value=st.balance;s.gain.value=1
  s.outSize.value.set(vv.width,vv.height)
  const body=bodyOf(egoModel),map=topMapping(body,vv)
  s.scale.value=map.scale;s.cx.value=map.cx;s.cy.value=map.cy
  s.carHalf.value.set(dimensions[egoModel]?.[2]/2||body.l/2,(dimensions[egoModel]?.[0]??body.w)/2)
  const b3=bowl()
  s.mode.value=vv.mode==='bowl'?1:0
  s.bowlFlat.value=vv.bowlFlat;s.bowlR.value=vv.bowlRadius;s.bowlK.value=b3.k
  const cam=virtualCamera()
  s.vpos.value.set(...cam.pos);s.vright.value.set(...cam.right);s.vup.value.set(...cam.up);s.vfwd.value.set(...cam.forward)
  s.vtan.value.set(cam.tanH,cam.tanV)
  return {map,cam,body}
 }
 // Bowl: flat inside bowlFlat, then a parabola reaching about 3.5 m at the rim.
 function bowl(){const vv=config.view,wall=3.5;return {k:wall/max(.5,vv.bowlRadius-vv.bowlFlat)**2,flat:vv.bowlFlat,R:vv.bowlRadius}}
 const bowlZ=(d)=>{const b=bowl();return d<=b.flat?0:b.k*(d-b.flat)**2}
 // Virtual camera of the 3D view: orbits the car at `distance3d`, azimuth yaw3d (180 = behind), height and tilt.
 function virtualCamera(){
  const vv=config.view
  const a=rad(vv.yaw3d),R=vv.distance3d,h=vv.height3d
  // yaw3d 180: behind the car looking forward.
  const pos=[cos(a)*R,sin(a)*R,h]
  const target=[0,0,.2],f0=[target[0]-pos[0],target[1]-pos[1],target[2]-pos[2]],n=hypot(...f0),forward=f0.map(v=>v/n)
  const tilt=rad(vv.tilt3d)
  // Use the explicit tilt: pitch down by tilt from the horizontal direction towards the target.
  const hz=hypot(forward[0],forward[1])||1,dir=[forward[0]/hz,forward[1]/hz]
  const f=[dir[0]*cos(tilt),dir[1]*cos(tilt),-sin(tilt)]
  let right=[f[1],-f[0],0];const rn=hypot(right[0],right[1])||1;right=right.map(v=>v/rn)
  const up=[right[1]*f[2]-right[2]*f[1],right[2]*f[0]-right[0]*f[2],right[0]*f[1]-right[1]*f[0]]
  const tanV=tan(rad(vv.fov3d)/2),aspect=vv.width/vv.height
  return {pos,right,up,forward:f,tanV,tanH:tanV*aspect}
 }

 // --- ego icon ------------------------------------------------------------------------------
 function renderIcon(sim,w){
  const car=view.driver.car,key=egoModel+'/'+(sim.ego.model||'concept')
  if(iconTex&&iconKey===key)return
  const dim=dimensions[sim.ego.model&&dimensions[sim.ego.model]?sim.ego.model:'concept'],hw=dim[0]/2+.02,hl=dim[2]/2+.02
  const px=256,py=Math.round(256*hl/hw)
  const src=new T.WebGLRenderTarget(px,py,{type:T.HalfFloatType,format:T.RGBAFormat,depthBuffer:true,minFilter:T.LinearFilter,magFilter:T.LinearFilter})
  iconTex?.dispose()
  iconTex=new T.WebGLRenderTarget(px,py,{...rtOpts(T.UnsignedByteType),generateMipmaps:false})
  const saved={p:car.position.clone(),q:car.quaternion.clone(),vis:scene.children.map(o=>o.visible),carVis:car.visible,bg:scene.background,fog:scene.fog,sc:car.scale.clone()}
  const kids=scene.children.slice()
  const parts=[]
  car.traverse(o=>{if(o.isMesh&&o.userData.contactPatch){parts.push([o,o.visible]);o.visible=false}})
  try{
   for(const o of kids)if(o!==car&&!o.isLight&&!(o.isObject3D&&o.type==='Object3D'))o.visible=false
   car.visible=true;car.position.set(0,.016,0);car.quaternion.identity()
   // Pose the wheels straight: the view applies its own steering during update(), so restore afterwards through update().
   scene.background=null;scene.fog=null
   car.updateMatrixWorld(true)
   const cam=new T.OrthographicCamera(-hw,hw,hl,-hl,.1,20)
   cam.position.set(0,8,0);cam.up.set(0,0,-1);cam.lookAt(0,0,0)
   renderer.setRenderTarget(src);renderer.setClearColor(0x000000,0);renderer.clear()
   renderer.render(scene,cam)
   unis.icon.src.value=src.texture;unis.icon.sens.value=.85
   renderer.setRenderTarget(iconTex);renderer.render(passes.icon,ortho)
  }finally{
   kids.forEach((o,i)=>{o.visible=saved.vis[i]})
   for(const [o,v] of parts)o.visible=v
   car.visible=saved.carVis;car.position.copy(saved.p);car.quaternion.copy(saved.q);scene.background=saved.bg;scene.fog=saved.fog
   renderer.setRenderTarget(null);src.dispose()
   car.updateMatrixWorld(true)
  }
  iconKey=key
 }

 // --- overlay --------------------------------------------------------------------------------
 function drawOverlay(sim,map,vcam,body){
  const vv=config.view,g=config.guides,ctx=overlay.getContext('2d')
  ctx.clearRect(0,0,overlay.width,overlay.height)
  ctx.lineCap='round';ctx.lineJoin='round'
  const project=vv.mode==='bowl'?bowlProject(vcam):(x,y)=>{const p=map.toPixel(x,y);return [p[0],p[1],1]}
  const poly=(pts,color,width)=>{
   ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath()
   let started=false
   for(const [x,y] of pts){
    const p=project(x,y)
    if(!p||p[2]<=0){started=false;continue}
    if(!started){ctx.moveTo(p[0],p[1]);started=true}else ctx.lineTo(p[0],p[1])
   }
   ctx.stroke()
  }
  const e=sim.ego,lw=max(2,vv.width/260)
  if(g.distance){
   const colors=['#ff453a','#ffd60a','#32d74b'],dist=g.lines
   dist.forEach((d,i)=>{
    const hl=body.l/2+d,hw=body.w/2-.1+d,r=min(.9,d*.6+.25),pts=[]
    // Rounded rectangle around the car.
    const corner=(cx,cy,a0)=>{for(let k=0;k<=8;k++){const a=a0+k/8*PI/2;pts.push([cx+r*cos(a),cy+r*sin(a)])}}
    corner(hl-r,hw-r,0);corner(-hl+r,hw-r,PI/2);corner(-hl+r,-hw+r,PI);corner(hl-r,-hw+r,PI*1.5);pts.push(pts[0])
    poly(pts,colors[min(i,2)]+'cc',lw*.8)
   })
  }
  if(g.trajectory){
   const steerLeft=-(e.steer||0),gear=e.gear<0||e.reverse?-1:1
   const tr=trajectory(body,steerLeft,gear,{length:5,wheelbase:wheelbase(e),rear:rearOffset(e)})
   const n=tr.left.length
   for(const side of [tr.left,tr.right]){
    for(let i=0;i<n-1;i++){
     const s=i*.25
     poly([side[i],side[i+1]],trajectoryColor(s),lw*1.6)
    }
   }
   // Cross ticks every metre.
   for(let i=4;i<n;i+=4)poly([tr.left[i],tr.right[i]],trajectoryColor(i*.25)+'aa',lw*.6)
  }
  if(g.ultrasonic){
   const obstacles=carObstacles(sim,body)
   const rd=ultrasonicReadings(body,obstacles,{maxRange:2.4})
   for(const r of rd){
    if(!isFinite(r.distance))continue
    // An arc across the sensor cone at the measured distance.
    const pts=[];for(let k=-6;k<=6;k++){const a=r.a+k/6*r.fov/2;pts.push([r.x+cos(a)*r.distance,r.y+sin(a)*r.distance])}
    poly(pts,pdcColor(r.distance),lw*2.2)
   }
  }
  overlayTex.needsUpdate=true
 }
 // Obstacles near the car in the car frame: other cars and people from the simulation, parked cars of the world.
 function carObstacles(sim,body){
  const e=sim.ego,s=Math.sin(e.h),c=Math.cos(e.h),out=[]
  const add=(x,z,h,size)=>{
   const dx=x-e.x,dz=z-e.z
   if(dx*dx+dz*dz>14*14)return
   // world (x east, z south) -> car frame (x forward, y left)
   const X=dx*s-dz*c,Y=-dx*c-dz*s
   out.push({x:X,y:Y,h:-(h-e.h)+0,hl:size[2]/2,hw:size[0]/2})
  }
  for(const a of [...sim.cars,...sim.people,...(sim.objects||[])]){
   const v=a.variant||variant(a.kind,a.id),size=dimensions[v]
   if(size)add(a.x,a.z,a.h,size)
  }
  for(const p of view.world?.parked||[]){
   const size=dimensions[p.c.userData.variant]||dimensions['realistic-modern-car']
   add(p.c.position.x,p.c.position.z,-p.c.rotation.y,size)
  }
  return out
 }
 function bowlProject(cam){
  const vv=config.view
  return (x,y)=>{
   const z=bowlZ(hypot(x,y))+.02
   const d=[x-cam.pos[0],y-cam.pos[1],z-cam.pos[2]]
   const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
   const zf=dot(d,cam.forward)
   if(zf<=.1)return null
   return [(dot(d,cam.right)/zf/cam.tanH*.5+.5)*vv.width,(1-(dot(d,cam.up)/zf/cam.tanV*.5+.5))*vv.height,1]
  }
 }

 // --- render ---------------------------------------------------------------------------------
 // Renders all passes into internal targets. target: {rect:{x,y,width,height}} draws into the renderer's canvas.
 // only: renews one camera and keeps the others, for a live picture at a low cost.
 let filled=''
 function render(sim,w,target=null,only=null){
  if(!half)throw Error('Surround view needs half-float render targets')
  const t0=performance.now()
  egoModel=sim.ego.model||'concept'
  config.model=egoModel
  allocate()
  const car=view.driver.car
  car.updateMatrixWorld(true)
  const prev={rt:renderer.getRenderTarget(),vp:renderer.getViewport(new T.Vector4()),sc:renderer.getScissor(new T.Vector4()),st:renderer.getScissorTest(),
   color:renderer.getClearColor(new T.Color()),alpha:renderer.getClearAlpha(),exp:renderer.toneMappingExposure,tm:renderer.toneMapping,
   cam:{p:view.cam.position.clone(),q:view.cam.quaternion.clone(),fov:view.cam.fov,asp:view.cam.aspect,near:view.cam.near,far:view.cam.far},egoVisible:car.visible}
  const cc=config.camera,autoMatrix=scene.matrixWorldAutoUpdate
  // Poses are fixed for all faces. The live picture skips the mirror pass of wet roads.
  scene.updateMatrixWorld(true);scene.matrixWorldAutoUpdate=false
  if(config.live&&w.rain>0)w={...w,rain:0}
  try{
   renderer.setScissorTest(false)
   renderer.shadowMap.needsUpdate=renderer.shadowMap.needsUpdate
   const {map,cam,body}=setupUniforms(sim)
   renderIcon(sim,w)
   car.visible=false
   const sens=(w.exposure??1)*(config.stitch.exposure??1)
   unis.isp.sens.value=sens
   const have=[config.camera.width,config.camera.height,config.camera.face,egoModel,sim.zone].join()
   if(filled!==have)only=null
   filled=have
   for(let i=0;i<4;i++){
    if(only!=null&&i!==only)continue
    const c=config.cameras[i]
    for(let f=0;f<5;f++){
     if(f>2&&!config.raw&&!worldBelowHorizon(c,f)){renderer.setRenderTarget(faces[f]);renderer.setClearColor(0x000000,0);renderer.clear();continue}
     const [fa,ra,ua]=faceBases[f]
     drawFace(sim,w,camWorld(car,c,fa,ra,ua),faces[f],92)
    }
    unis.warp.f0.value=faces[0].texture;unis.warp.f1.value=faces[1].texture;unis.warp.f2.value=faces[2].texture;unis.warp.f3.value=faces[3].texture;unis.warp.f4.value=faces[4].texture
    renderer.setRenderTarget(hdr[i]);renderer.setClearColor(0x000000,0);renderer.clear();renderer.render(passes.warp,ortho)
   }
   car.visible=prev.egoVisible
   renderer.toneMapping=T.NoToneMapping
   unis.meter.h0.value=hdr[0].texture;unis.meter.h1.value=hdr[1].texture;unis.meter.h2.value=hdr[2].texture;unis.meter.h3.value=hdr[3].texture
   unis.meter.target.value=.18
   renderer.setRenderTarget(meterRT);renderer.render(passes.meter,ortho)
   for(let i=0;i<4;i++){
    unis.isp.hdr.value=hdr[i].texture;unis.isp.meter.value=meterRT.texture;unis.isp.camIndex.value=i
    unis.isp.seed.value=(sim.tick*7+i*131)%4093
    renderer.setRenderTarget(raw[i]);renderer.render(passes.isp,ortho)
   }
   const s=unis.stitch
   s.raw0.value=raw[0].texture;s.raw1.value=raw[1].texture;s.raw2.value=raw[2].texture;s.raw3.value=raw[3].texture;s.meter.value=meterRT.texture
   s.iconTex.value=iconTex.texture;s.hasIcon.value=config.icon===false?0:1
   drawOverlay(sim,map,cam,body)
   s.overlayTex.value=overlayTex;s.hasOverlay.value=1
   renderer.setRenderTarget(stitchRT);renderer.render(passes.stitch,ortho)
   if(target?.rect){
    const size=renderer.getSize(new T.Vector2()),r=target.rect
    renderer.setRenderTarget(null)
    renderer.setViewport(r.x,size.y-r.y-r.height,r.width,r.height);renderer.setScissor(r.x,size.y-r.y-r.height,r.width,r.height);renderer.setScissorTest(true)
    unis.blit.src.value=stitchRT.texture
    renderer.render(passes.blit,ortho)
   }
  }finally{
   scene.matrixWorldAutoUpdate=autoMatrix
   renderer.setRenderTarget(prev.rt);renderer.setViewport(prev.vp);renderer.setScissor(prev.sc);renderer.setScissorTest(prev.st)
   renderer.setClearColor(prev.color,prev.alpha);renderer.toneMappingExposure=prev.exp;renderer.toneMapping=prev.tm
   const cam=view.cam;cam.position.copy(prev.cam.p);cam.quaternion.copy(prev.cam.q);cam.fov=prev.cam.fov;cam.aspect=prev.cam.asp;cam.near=prev.cam.near;cam.far=prev.cam.far;cam.updateProjectionMatrix();cam.updateMatrixWorld(true)
   car.visible=prev.egoVisible
  }
  stats.ms=performance.now()-t0
  return stitchRT.texture
 }
 // Show the last finished picture again.
 function show(r){
  if(!stitchRT)return
  const size=renderer.getSize(new T.Vector2()),vp=renderer.getViewport(new T.Vector4()),sc=renderer.getScissor(new T.Vector4()),st=renderer.getScissorTest(),tm=renderer.toneMapping,rt=renderer.getRenderTarget()
  renderer.setRenderTarget(null);renderer.toneMapping=T.NoToneMapping
  renderer.setViewport(r.x,size.y-r.y-r.height,r.width,r.height);renderer.setScissor(r.x,size.y-r.y-r.height,r.width,r.height);renderer.setScissorTest(true)
  unis.blit.src.value=stitchRT.texture;renderer.render(passes.blit,ortho)
  renderer.setViewport(vp);renderer.setScissor(sc);renderer.setScissorTest(st);renderer.toneMapping=tm;renderer.setRenderTarget(rt)
 }
 // Direct orthographic render of the world seen from above with the same mapping, for measuring the stitching error.
 let refRT=null
 function renderReference(sim,w){
  allocate()
  const vv=config.view,body=bodyOf(sim.ego.model||'concept'),map=topMapping(body,vv),car=view.driver.car
  car.updateMatrixWorld(true)
  const hdrRT=new T.WebGLRenderTarget(vv.width,vv.height,{type:T.HalfFloatType,format:T.RGBAFormat,depthBuffer:true})
  refRT??=new T.WebGLRenderTarget(vv.width,vv.height,rtOpts(T.UnsignedByteType))
  if(refRT.width!==vv.width||refRT.height!==vv.height)refRT.setSize(vv.width,vv.height)
  const pos=new T.Vector3().setFromMatrixPosition(car.matrixWorld),fw=new T.Vector3(0,0,-1).transformDirection(car.matrixWorld);fw.y=0;fw.normalize()
  const cam=new T.OrthographicCamera(-map.cx/map.scale,(vv.width-map.cx)/map.scale,map.cy/map.scale,-(vv.height-map.cy)/map.scale,1,200)
  // Inside a garage the camera sits under the deck above, outdoors high above the road.
  const top=sim.ego.parking?(sim.ego.parking.y||0)+3.1:60
  cam.near=.2;cam.far=top+20;cam.updateProjectionMatrix()
  cam.position.set(pos.x,top,pos.z);cam.up.copy(fw);cam.lookAt(pos.x,0,pos.z)
  // The shift of the centre: the camera looks at the body centre, the mapping puts it at (cx,cy).
  const vis=car.visible;car.visible=false
  const prev={rt:renderer.getRenderTarget(),tm:renderer.toneMapping}
  try{
   renderer.setRenderTarget(hdrRT);renderer.render(scene,cam)
   unis.icon.src.value=hdrRT.texture;unis.icon.sens.value=w.exposure??1
   renderer.setRenderTarget(refRT);renderer.render(passes.icon,ortho)
  }finally{renderer.setRenderTarget(prev.rt);car.visible=vis;hdrRT.dispose()}
  return refRT.texture
 }
 // Pixels (RGBA8, top row first).
 function readRT(rt){
  const data=new Uint8Array(rt.width*rt.height*4)
  renderer.readRenderTargetPixels(rt,0,0,rt.width,rt.height,data)
  const row=rt.width*4,out=new Uint8Array(data.length)
  for(let y=0;y<rt.height;y++)out.set(data.subarray((rt.height-1-y)*row,(rt.height-y)*row),y*row)
  return {width:rt.width,height:rt.height,data:out}
 }
 const frames=()=>Object.fromEntries(config.cameras.map((c,i)=>[c.name,readRT(raw[i])]))
 const readTop=()=>readRT(stitchRT)
 const readReference=()=>readRT(refRT)
 const readIcon=()=>readRT(iconTex)
 // Copies the last stitched image to a 2D canvas.
 function toCanvas(canvas){
  const {width,height,data}=readTop()
  canvas.width=width;canvas.height=height
  canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(data.buffer),width,height),0,0)
 }
 // Opaque result to JPEG bytes in the browser (for recordings).
 async function encode(image,quality=.9){
  const c=new OffscreenCanvas(image.width,image.height)
  c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(image.data.buffer),image.width,image.height),0,0)
  return new Uint8Array(await (await c.convertToBlob({type:'image/jpeg',quality})).arrayBuffer())
 }
 function setConfig(patch){
  for(const k of Object.keys(patch))config[k]=typeof patch[k]==='object'&&!Array.isArray(patch[k])?{...config[k],...patch[k]}:patch[k]
 }
 function setModel(model){egoModel=model;config.model=model;config.cameras=surroundDefaults(model).cameras;iconKey=''}
 function dispose(){
  for(const r of [...faces,...hdr,...raw,meterRT,stitchRT,iconTex])r?.dispose()
  overlayTex?.dispose()
 }
 return {config,render,show,renderReference,readReference,readIcon,frames,readTop,toCanvas,encode,setConfig,setModel,dispose,stats,
  get textures(){return {top:stitchRT?.texture,raw:raw.map(r=>r.texture)}},
  mapping:()=>topMapping(bodyOf(egoModel),config.view),
  virtualCamera,bowlProject:()=>bowlProject(virtualCamera())}
}
