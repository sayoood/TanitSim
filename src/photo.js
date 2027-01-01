// Photographic pipeline, build 0.110. The scene renders to a multisampled
// linear HDR target. Indirect light receives screen-space horizon occlusion,
// bright sources bloom, and a camera curve produces the display or sensor
// image. All passes are stateless: no frame history, no random seeds, so a
// repeated observation gives the same pixels.
import * as T from 'three'
import {HDRLoader} from '../vendor/HDRLoader.js'
import {direction} from './daytime.js'
import {captures,baseWidth,baseHeight,reduceBase,skyMix,lightState,harmonics,hazeColours,warpElevation,skyKey} from './atmosphere.js'

const {PI,sin,cos,max,min}=Math
const vertexShader='varying vec2 coord; void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}'
// A gentle AgX-style shoulder with the contrast of a camera JPEG. Replaces
// the unused "custom" operator, so the optical sensor pass shares it.
T.ShaderChunk.tonemapping_pars_fragment=T.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }',`
vec3 CustomToneMapping( vec3 color ) {
 color*=toneMappingExposure;
 color=LINEAR_SRGB_TO_LINEAR_REC2020*max(color,vec3(0.));
 const mat3 inset=mat3(vec3(.856627153315983,.137318972929847,.11189821299995),vec3(.0951212405381588,.761241990602591,.0767994186031903),vec3(.0482516061458583,.101439036467562,.811302368396859));
 const mat3 outset=mat3(vec3(1.1271005818144368,-.1413297634984383,-.14132976349843826),vec3(-.11060664309660323,1.157823702216272,-.11060664309660294),vec3(-.016493938717834573,-.016493938717834257,1.2519364065950405));
 color=clamp((log2(max(inset*color,vec3(1e-10)))+12.47393)/16.5,0.,1.);
 color=agxDefaultContrastApprox(color);
 // Camera look, matched to drive footage: open shadows, bright midtones.
 color=.030+.970*pow(max(color,vec3(0.)),vec3(1.20));
 float l=dot(color,vec3(.2126,.7152,.0722));
 color=l+1.30*(color-l);
 color=outset*color;
 color=pow(max(vec3(0.),color),vec3(2.2));
 return clamp(LINEAR_REC2020_TO_LINEAR_SRGB*color,0.,1.);
}`)

const skySource=`
 uniform sampler2D detail0,detail1,detail2,detail3,base0,base1,base2,base3;
 uniform vec4 skyWeight,skyCapture;
 uniform vec4 skyWarp; // simulated elevation, sun azimuth, scale, detail lod
 vec3 capture(sampler2D detail,sampler2D base,float e,float u,float top){
  float t=e<skyWarp.x?e*top/skyWarp.x:top+(e-skyWarp.x)*(90.-top)/(90.-skyWarp.x);
  vec2 q=vec2(u,clamp(t/90.,0.,1.));
  vec3 r=textureLod(detail,q,skyWarp.w).rgb;
  return textureLod(base,vec2(u,1.-q.y),0.).rgb*r*r*6.;
 }
 vec3 measuredSky(vec3 dir){
  float e=degrees(asin(clamp(dir.y,0.,1.)));
  float u=fract(.5+(atan(dir.z,dir.x)-skyWarp.y)*.15915494);
  vec3 c=skyWeight.x*capture(detail0,base0,e,u,skyCapture.x);
  if(skyWeight.y>0.)c+=skyWeight.y*capture(detail1,base1,e,u,skyCapture.y);
  if(skyWeight.z>0.)c+=skyWeight.z*capture(detail2,base2,e,u,skyCapture.z);
  if(skyWeight.w>0.)c+=skyWeight.w*capture(detail3,base3,e,u,skyCapture.w);
  return c*skyWarp.z;
 }
`
// Sky, sun, haze and remote relief in one direction. Both the dome and the
// veil that far geometry dissolves into evaluate this same function.
const domeSource=`
 uniform vec3 sunDir,sunColour,hazeSun,hazeAway;
 uniform float rural,fogginess,daySky,moonGlow,moonDisc; uniform vec3 moonDir,moonSun;
 float ridge(float a,float k){
  return .5+.22*sin(a*3.+k)+.15*sin(a*7.+2.3*k)+.09*sin(a*17.+k*5.1)+.045*sin(a*41.+k*1.7)+.02*sin(a*97.+k*9.);
 }
 vec3 remote(vec3 dir,float disc){
  vec3 c=measuredSky(dir);
  float mu=dot(dir,sunDir);
  vec2 flat2=normalize(dir.xz+vec2(1e-5));
  float toward=pow(.5+.5*dot(flat2,normalize(sunDir.xz)),3.);
  vec3 haze=mix(hazeAway,hazeSun,toward);
  c+=sunColour*(disc*smoothstep(.9999855,.9999925,mu)*46.+.10*pow(max(mu,0.),900.)+.012*pow(max(mu,0.),60.));
  if(moonGlow>0.&&dir.y>0.){
   // Moon of half a degree, lit from where the sun really is, with its dark plains.
   float mm=dot(dir,moonDir);c+=vec3(.62,.70,.86)*moonGlow*(.020*pow(max(mm,0.),1400.)+.0035*pow(max(mm,0.),70.));
   if(disc>0.&&mm>.99997){
    vec3 mx=normalize(cross(vec3(0.,1.,0.),moonDir)),my=cross(moonDir,mx);vec2 q=vec2(dot(dir,mx),dot(dir,my))/.0052;float r2=dot(q,q);
    if(r2<1.){
     vec3 n=normalize(mx*q.x+my*q.y-moonDir*sqrt(1.-r2));float lit=smoothstep(-.03,.10,dot(n,moonSun));
     float sea=smoothstep(.42,.70,.5+.5*sin(q.x*4.1+1.3+1.7*sin(q.y*2.7))*sin(q.y*3.6-.6+1.4*sin(q.x*3.1)));
     c=mix(c,c+vec3(1.,.97,.90)*moonDisc*(.05+.95*lit)*(1.-.42*sea),smoothstep(1.,.90,r2)*step(.02,lit+.02));
    }
   }
  }
  c=mix(c,haze,fogginess*exp(-max(dir.y,0.)*mix(15.,2.6,fogginess)));
  // Remote hills a few kilometres away close the open countryside.
  float a=atan(dir.z,dir.x),e=degrees(asin(clamp(dir.y,-1.,1.)));
  float aa=max(.012,fwidth(e));
  float far=1.55*ridge(a,1.3)+.30,near=1.02*ridge(a*1.37,4.1)+.07;
  vec3 tone=vec3(dot(haze,vec3(.24,.5,.26)));
  vec3 distant=mix(tone*vec3(.36,.47,.50),haze,.70+.28*fogginess),closer=mix(tone*vec3(.27,.36,.29),haze,.48+.5*fogginess);
  c=mix(c,distant,rural*(1.-smoothstep(far-aa,far+aa,e)));
  c=mix(c,closer,rural*(1.-smoothstep(near-aa,near+aa,e)));
  if(dir.y<0.)c=mix(c,haze,smoothstep(0.,-.01,dir.y));
  // Driving cameras expose for the road, so real footage shows a daylight sky
  // near the top of the scale (blue channel 210 to 250 of 255) and keeps its hue.
  float lift=daySky*smoothstep(.0,.30,dir.y),grey=dot(c,vec3(.2126,.7152,.0722));
  c=max(vec3(0.),mix(vec3(grey),c,1.+.34*lift))*(1.+.12*daySky+.62*lift*exp(-.12*grey));
  return min(c,vec3(480.));
 }
`
function pass(fragmentShader,uniforms,toneMapped=false,blending=T.NoBlending){
 const material=new T.ShaderMaterial({vertexShader,fragmentShader,uniforms,depthTest:false,depthWrite:false,toneMapped,blending})
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),material)
 quad.frustumCulled=false
 const scene=new T.Scene();scene.add(quad)
 return scene
}
const val=value=>({value})
const smooth=(a,b,v)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t)}

export async function skyAssets(){
 const loader=new T.TextureLoader()
 const [details,base]=await Promise.all([
  Promise.all(captures.map(async([name])=>{
   const t=await loader.loadAsync('public/sky-'+name+'.jpg')
   t.colorSpace=T.NoColorSpace;t.wrapS=T.RepeatWrapping;t.wrapT=T.ClampToEdgeWrapping
   t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=1
   return t
  })),
  new HDRLoader().setDataType(T.FloatType).loadAsync('public/sky-base.hdr')
 ])
 const pixels=base.image.data
 if(base.image.width!==baseWidth||base.image.height!==baseHeight*captures.length)throw Error('Unexpected sky base')
 const bases=captures.map((_,i)=>{
  const n=baseWidth*baseHeight*4,half=new Uint16Array(n)
  for(let k=0;k<n;k++)half[k]=T.DataUtils.toHalfFloat(min(65000,pixels[i*n+k]))
  const t=new T.DataTexture(half,baseWidth,baseHeight,T.RGBAFormat,T.HalfFloatType)
  t.wrapS=T.RepeatWrapping;t.minFilter=t.magFilter=T.LinearFilter;t.needsUpdate=true
  return t
 })
 base.dispose()
 return {details,bases,reduced:captures.map((_,i)=>reduceBase(pixels,i))}
}

// Dome, panorama, reflection probe and light probe from one sky state.
export function photoSky(renderer,scene,sky){
 const black=new T.DataTexture(new Uint8Array([0,0,0,255]),1,1);black.needsUpdate=true
 const shared={
  skyWeight:val(new T.Vector4()),skyCapture:val(new T.Vector4()),
  detail0:val(black),detail1:val(black),detail2:val(black),detail3:val(black),
  base0:val(black),base1:val(black),base2:val(black),base3:val(black)
 }
 const domeUniforms={...shared,skyWarp:val(new T.Vector4()),sunDir:val(new T.Vector3()),sunColour:val(new T.Vector3()),
  hazeSun:val(new T.Vector3()),hazeAway:val(new T.Vector3()),rural:val(0),fogginess:val(0),daySky:val(0),moonDir:val(new T.Vector3(0,-1,0)),moonSun:val(new T.Vector3(0,-1,0)),moonGlow:val(0),moonDisc:val(0)}
 const dome=new T.Mesh(new T.SphereGeometry(3,40,28),new T.ShaderMaterial({
  uniforms:domeUniforms,depthTest:true,depthWrite:false,fog:false,side:T.BackSide,toneMapped:false,
  vertexShader:`varying vec3 skyDir; void main(){skyDir=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}`,
  fragmentShader:skySource+domeSource+`
   varying vec3 skyDir;
   void main(){
    vec3 dir=normalize(skyDir);
    gl_FragColor=vec4(remote(dir,1.),1.);
   }`
 }))
 dome.frustumCulled=false;dome.renderOrder=-9998;dome.visible=false;scene.add(dome)

 const veil=new T.WebGLRenderTarget(768,128,{type:T.HalfFloatType,depthBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter})
 veil.texture.wrapS=T.RepeatWrapping
 const veilPass=pass(skySource+domeSource+`
  varying vec2 coord;
  void main(){
   float a=(coord.x-.5)*6.2831853,e=coord.y*.78539816;
   gl_FragColor=vec4(remote(vec3(cos(e)*cos(a),sin(e),cos(e)*sin(a)),0.),1.);
  }`,domeUniforms)
 const panoUniforms={...shared,skyWarp:val(new T.Vector4()),ground:val(new T.Vector3()),wall:val(new T.Vector3()),urban:val(0),sunU:val(0)}
 const panoPass=pass(skySource+`
  varying vec2 coord;
  uniform vec3 ground,wall; uniform float urban;
  float cell(float x){return fract(sin(floor(x)*78.233)*437.585);}
  void main(){
   float a=(coord.x-.5)*6.2831853,e=(coord.y-.5)*3.14159265;
   vec3 dir=vec3(cos(e)*cos(a),sin(e),cos(e)*sin(a));
   vec3 sky=measuredSky(dir);
   // The mean street skyline occludes low sky in reflections.
   float skyline=mix(.05,.23+.20*cell(coord.x*34.)+.09*cell(coord.x*13.+5.),urban);
   float block=1.-smoothstep(skyline-.02,skyline+.03,e);
   sky=mix(sky,mix(sky*.55,wall*(.66+.5*cell(coord.x*34.+3.)),urban),block*mix(.35,.93,urban));
   vec3 below=ground*(1.-.35*smoothstep(.0,-.35,e));
   gl_FragColor=vec4(mix(below,sky,smoothstep(-.012,.012,e)),1.);
  }`,panoUniforms)
 const ortho=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const pano=new T.WebGLRenderTarget(1024,512,{type:T.HalfFloatType,depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter})
 pano.texture.mapping=T.EquirectangularReflectionMapping
 pano.texture.wrapS=T.RepeatWrapping
 const pmrem=new T.PMREMGenerator(renderer)
 const probe=new T.LightProbe();probe.intensity=0;scene.add(probe)
 let key='',environment=null,state=null
 const stats={solutions:0}
 function solve(w,sunDirection,urban){
  const id=skyKey(w,urban)
  if(id===key)return state
  key=id;stats.solutions++
  const blend=skyMix(w),light=lightState(w),azimuth=Math.atan2(sunDirection.z,sunDirection.x)
  const weights=[0,0,0,0],tops=[1,1,1,1]
  for(let i=0;i<4;i++){
   const b=blend[i]
   shared['detail'+i].value=b?sky.details[b.index]:black
   shared['base'+i].value=b?sky.bases[b.index]:black
   if(b){weights[i]=b.weight;tops[i]=warpElevation(light.elevation,b.sun)[1]}
  }
  shared.skyWeight.value.fromArray(weights);shared.skyCapture.value.fromArray(tops)
  const simulated=warpElevation(light.elevation,30)[0]
  domeUniforms.skyWarp.value.set(simulated,azimuth,light.sky,0)
  panoUniforms.skyWarp.value.set(simulated,azimuth,light.sky,2)
  const {sh,ground,irradiance}=harmonics(sky.reduced,blend,azimuth,light,w)
  sh.forEach((c,i)=>probe.sh.coefficients[i].fromArray(c))
  const [hazeSun,hazeAway]=hazeColours(sky.reduced,blend,azimuth,light)
  const snow=w.snow??0
  panoUniforms.ground.value.fromArray(ground)
  const wall=irradiance.map((v,i)=>(.34+.1*snow)/PI*(.5*v+.34*light.sun[i]))
  panoUniforms.wall.value.fromArray(wall)
  panoUniforms.urban.value=urban
  const previous=renderer.getRenderTarget(),tone=renderer.toneMapping
  renderer.setRenderTarget(pano);renderer.render(panoPass,ortho)
  const next=pmrem.fromEquirectangular(pano.texture)
  renderer.setRenderTarget(previous);renderer.toneMapping=tone
  environment?.dispose();environment=next
  // Camera white balance. It follows the light on a horizontal grey card
  // and adapts only in part, so evenings stay warm and shade stays cool.
  const card=irradiance.map((v,i)=>v+light.sun[i]*max(.12,sin(light.elevation*PI/180))),luma=v=>.2126*v[0]+.7152*v[1]+.0722*v[2]
  const adapt=.30+.42*min(1,max(0,(light.elevation-3)/15))+.24*light.overcast,raw=card.map(v=>(luma(card)/v)**(light.elevation>-5?adapt:.12))
  const balance=raw.map(v=>v/luma(raw))
  state={...light,balance,wall,blend,azimuth,ground,irradiance,hazeSun,hazeAway,environment:next.texture,pano:pano.texture}
  return state
 }
 // shine: share of the sun that reaches the eye between the clouds.
 function update(active,w,sunDirection,urban,shine=1){
  dome.visible=active;probe.intensity=active?1:0
  if(!active)return null
  const s=solve(w,sunDirection,urban)
  domeUniforms.sunDir.value.copy(sunDirection).normalize()
  domeUniforms.sunColour.value.fromArray(s.sun).multiplyScalar(shine);s.shine=shine
  domeUniforms.hazeSun.value.fromArray(s.hazeSun);domeUniforms.hazeAway.value.fromArray(s.hazeAway)
  domeUniforms.rural.value=1-urban
  {const m=w.moon,open=(1-smooth(.35,.95,s.cover))*(1-.8*Math.min(1,(w.fog??0)*1.6)),up=m?smooth(-1,4,m.elevation):0,dark=1-smooth(-9,1,s.elevation)
   domeUniforms.moonGlow.value=up*open*(m?.light??0)*dark;domeUniforms.moonDisc.value=up*open*(.16+1.5*dark)
   if(m){domeUniforms.moonDir.value.fromArray(direction(m.elevation,m.azimuth));domeUniforms.moonSun.value.fromArray(direction(...w.sunTrue))}}
  {const t=min(1,max(0,(s.elevation-2)/14));domeUniforms.daySky.value=t*t*(3-2*t)*(1-.55*s.overcast)*(1-.6*(w.rain??0))}
  domeUniforms.fogginess.value=min(1,.05+.62*(w.fog??0)+.34*(w.rain??0)+.45*(w.snow??0))
  const previous=renderer.getRenderTarget(),shadows=renderer.shadowMap.needsUpdate
  renderer.shadowMap.needsUpdate=false
  renderer.setRenderTarget(veil);renderer.render(veilPass,ortho);renderer.setRenderTarget(previous)
  renderer.shadowMap.needsUpdate=shadows
  s.veil=veil.texture;s.sunWorld=domeUniforms.sunDir.value
  return s
 }
 return {update,dome,probe,stats,invalidate(){key=''}}
}

const depthFunctions=`
 uniform sampler2D depthMap; uniform vec4 lens; // near, far, tan half x, tan half y
 float viewZ(float d){return lens.x*lens.y/(lens.y-d*(lens.y-lens.x));}
 vec3 viewAt(vec2 uv,float z){return vec3((uv*2.-1.)*lens.zw*z,z);}
`
export function photoPipeline(renderer){
 const gl=renderer.getContext()
 const supported=renderer.extensions.has('EXT_color_buffer_float')
 const samples=min(4,gl.getParameter(gl.MAX_SAMPLES))
 const ortho=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const sets=[],lens=val(new T.Vector4()),size=val(new T.Vector2()),texel=val(new T.Vector2())
 const make=(w,h,type=T.HalfFloatType,format=T.RGBAFormat)=>new T.WebGLRenderTarget(max(1,w),max(1,h),{type,format,depthBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter})
 function targets(width,height){
  const found=sets.findIndex(s=>s.width===width&&s.height===height)
  if(found>=0){const [s]=sets.splice(found,1);sets.unshift(s);return s}
  if(sets.length>=4){
   const old=sets.pop()
   old.hdr.depthTexture.dispose();old.hdr.dispose();for(const t of [old.linear,old.ao,old.soft,...old.down,...old.up])t.dispose()
  }
  const hdr=new T.WebGLRenderTarget(width,height,{type:T.HalfFloatType,samples,depthBuffer:true,minFilter:T.LinearFilter,magFilter:T.LinearFilter})
  hdr.depthTexture=new T.DepthTexture(width,height,T.UnsignedIntType)
  hdr.depthTexture.minFilter=hdr.depthTexture.magFilter=T.NearestFilter
  const hw=Math.ceil(width/2),hh=Math.ceil(height/2),down=[],up=[]
  const linear=make(hw,hh,T.FloatType);linear.texture.minFilter=linear.texture.magFilter=T.NearestFilter
  for(let i=0,w=hw,h=hh;i<6&&min(w,h)>4;i++){down.push(make(w,h));w=Math.ceil(w/2);h=Math.ceil(h/2);if(i)up.push(make(down[i-1].width,down[i-1].height))}
  const s={width,height,hdr,linear,ao:make(hw,hh,T.UnsignedByteType),soft:make(hw,hh,T.UnsignedByteType),down,up}
  sets.unshift(s);return s
 }
 // Half resolution linear depth and a surface normal from the nearer
 // neighbour on each axis, which keeps silhouettes sharp.
 const linearise=pass(depthFunctions+`
  varying vec2 coord; uniform vec2 size;
  void main(){
   vec2 t=1./size,uv=(floor(coord*size*.5)*2.+.5)*t;
   float z=viewZ(texture2D(depthMap,uv).r);
   vec3 p=viewAt(uv,z);
   vec3 r=viewAt(uv+vec2(t.x,0.),viewZ(texture2D(depthMap,uv+vec2(t.x,0.)).r))-p;
   vec3 l=p-viewAt(uv-vec2(t.x,0.),viewZ(texture2D(depthMap,uv-vec2(t.x,0.)).r));
   vec3 u=viewAt(uv+vec2(0.,t.y),viewZ(texture2D(depthMap,uv+vec2(0.,t.y)).r))-p;
   vec3 d=p-viewAt(uv-vec2(0.,t.y),viewZ(texture2D(depthMap,uv-vec2(0.,t.y)).r));
   vec3 n=normalize(cross(abs(u.z)<abs(d.z)?u:d,abs(r.z)<abs(l.z)?r:l));
   gl_FragColor=vec4(n,z);
  }`,{depthMap:val(null),lens,size})
 const occlusion=pass(`
  varying vec2 coord; uniform sampler2D linearMap; uniform vec4 lens; uniform vec2 texel;
  vec3 at(vec2 uv,float z){return vec3((uv*2.-1.)*lens.zw*z,z);}
  void main(){
   vec4 c=texture2D(linearMap,coord);
   float z=c.w;
   if(z>150.){gl_FragColor=vec4(1.);return;}
   vec3 p=at(coord,z),n=c.xyz,v=-normalize(p);
   vec2 px=gl_FragCoord.xy;
   float noise=fract(52.9829189*fract(dot(floor(px),vec2(.06711056,.00583715))));
   float jitter=fract(52.9829189*fract(dot(floor(px)+vec2(37.,17.),vec2(.06711056,.00583715))));
   float total=0.;
   // World radius grows with distance so street-scale shading survives.
   float R=clamp(.55+.055*z,.9,4.2);
   vec2 reach=min(vec2(.5*R)/(lens.zw*z),vec2(.17));
   for(int s=0;s<3;s++){
    float a=(float(s)+noise)*1.04719755;
    vec2 dir=vec2(cos(a),sin(a));
    vec3 axis=vec3(dir,0.);
    vec3 tangent=normalize(axis-v*dot(axis,v)+vec3(0.,0.,1e-5));
    vec3 plane=normalize(cross(tangent,v));
    vec3 np=n-plane*dot(n,plane);
    float len=max(length(np),1e-4);
    float g=sign(dot(np,tangent))*acos(clamp(dot(np,v)/len,-1.,1.));
    vec2 h=vec2(-1.);
    for(int side=0;side<2;side++){
     float sg=side==0?1.:-1.,best=cos(clamp(sg*g+1.5707963,0.,3.14159));
     float low=best;
     for(int i=1;i<=6;i++){
      float f=(float(i)-.65+.6*jitter)/6.;
      vec2 q=coord+sg*dir*reach*f*f;
      if(any(greaterThan(abs(q-.5),vec2(.5))))break;
      vec3 d=at(q,texture2D(linearMap,q).w)-p;
      float dist=length(d);
      float w=1.-smoothstep(.35*R,R,dist);
      float cs=dot(d,v)/max(dist,1e-4)-.02;
      best=max(best,mix(low,cs,w));
     }
     if(side==0)h.x=best;else h.y=best;
    }
    float h1=g+min(acos(clamp(h.x,-1.,1.))-g,1.5707963);
    float h2=g+max(-acos(clamp(h.y,-1.,1.))-g,-1.5707963);
    float arc=.25*(-cos(2.*h1-g)+cos(g)+2.*h1*sin(g))+.25*(-cos(2.*h2-g)+cos(g)+2.*h2*sin(g));
    total+=len*arc;
   }
   float ao=clamp(total/3.,0.,1.);
   ao=mix(ao,1.,smoothstep(70.,150.,z));
   gl_FragColor=vec4(ao);
  }`,{linearMap:val(null),lens,texel})
 const bilateral=pass(`
  varying vec2 coord; uniform sampler2D aoMap,linearMap; uniform vec2 axis;
  void main(){
   vec4 c=texture2D(linearMap,coord);
   float sum=texture2D(aoMap,coord).r*.2,weight=.2;
   for(int i=1;i<=4;i++)for(int s=-1;s<=1;s+=2){
    vec2 q=coord+axis*float(i*s);
    vec4 l=texture2D(linearMap,q);
    float w=(.18-.03*float(i))*exp(-abs(l.w-c.w)*(24./(c.w+.6)))*pow(max(dot(l.xyz,c.xyz),0.),6.);
    sum+=texture2D(aoMap,q).r*w;weight+=w;
   }
   gl_FragColor=vec4(sum/weight);
  }`,{aoMap:val(null),linearMap:val(null),axis:val(new T.Vector2())})
 const reduce=pass(`
  varying vec2 coord; uniform sampler2D source; uniform vec2 texel; uniform float first;
  vec3 tap(vec2 o){vec3 c=min(texture2D(source,coord+o*texel).rgb,vec3(90.));
   // Suppress isolated subpixel sparkles on the first reduction only.
   return c/(1.+first*.25*max(c.r,max(c.g,c.b)));}
  void main(){
   vec3 c=tap(vec2(0.))*.125;
   c+=(tap(vec2(-1.,-1.))+tap(vec2(1.,-1.))+tap(vec2(-1.,1.))+tap(vec2(1.,1.)))*.125;
   c+=(tap(vec2(-2.,0.))+tap(vec2(2.,0.))+tap(vec2(0.,-2.))+tap(vec2(0.,2.)))*.0625;
   c+=(tap(vec2(-2.,-2.))+tap(vec2(2.,-2.))+tap(vec2(-2.,2.))+tap(vec2(2.,2.)))*.03125;
   gl_FragColor=vec4(c,1.);
  }`,{source:val(null),texel,first:val(0)})
 const expand=pass(`
  varying vec2 coord; uniform sampler2D source,fine; uniform vec2 texel; uniform float spread;
  void main(){
   vec3 c=texture2D(source,coord).rgb*4.;
   c+=(texture2D(source,coord+vec2(texel.x,0.)).rgb+texture2D(source,coord-vec2(texel.x,0.)).rgb+texture2D(source,coord+vec2(0.,texel.y)).rgb+texture2D(source,coord-vec2(0.,texel.y)).rgb)*2.;
   c+=texture2D(source,coord+texel).rgb+texture2D(source,coord-texel).rgb+texture2D(source,coord+vec2(texel.x,-texel.y)).rgb+texture2D(source,coord+vec2(-texel.x,texel.y)).rgb;
   gl_FragColor=vec4(mix(texture2D(fine,coord).rgb,c/16.,spread),1.);
  }`,{source:val(null),fine:val(null),texel,spread:val(.6)})
 // Light of the sun that scatters inside lens and windscreen. A probe of one
 // pixel holds the share of the disc that is not behind a house or a crown.
 const sunProbe=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter})
 const sunAt=val(new T.Vector4()),sunLight=val(new T.Vector3())
 const sunSeen=pass(depthFunctions+`
  uniform vec4 sunAt;
  void main(){
   float seen=0.;
   for(int i=0;i<40;i++){
    float k=(float(i)+.5)/40.,a=float(i)*2.3999632;vec2 q=sunAt.xy+vec2(cos(a),sin(a))*sqrt(k)*.011/(2.*lens.zw);
    seen+=step(.999995,texture2D(depthMap,clamp(q,vec2(.002),vec2(.998))).r);
   }
   gl_FragColor=vec4(seen/40.);
  }`,{depthMap:val(null),lens,sunAt})
 const finalUniforms={detail:val(.45),sunSeen:val(sunProbe.texture),sunAt,sunLight,hdr:val(null),aoMap:val(null),bloom:val(null),linearMap:val(null),depthMap:val(null),lens,size,exposure:val(1),glow:val(.04),strength:val(1),balance:val(new T.Vector3(1,1,1)),lampHue:val(new T.Vector4(1,1,1,0)),look:val(new T.Vector2(1,1))}
 const finalSource=depthFunctions+`
  varying vec2 coord; uniform sampler2D hdr,aoMap,bloom,linearMap; uniform vec2 size;
  uniform float exposure,glow,strength; uniform vec3 balance; uniform vec4 lampHue; uniform vec2 look;
  uniform float detail; uniform sampler2D sunSeen; uniform vec4 sunAt; uniform vec3 sunLight;
  float rayHash(float x){return fract(sin(x*91.345)*47453.55);}
  // Glare after the disability glare law of the CIE, a third as strong as in
  // the eye: radiance = share * irradiance / angle in degrees squared.
  vec3 sunVeil(){
   vec2 d=(coord-sunAt.xy)*2.*lens.zw;float r=degrees(atan(length(d))),a=atan(d.y,d.x)*5.0929582,f=fract(a),i=floor(a);
   float ray=mix(rayHash(mod(i,32.)),rayHash(mod(i+1.,32.)),f*f*(3.-2.*f));ray=ray*ray*ray*ray;
   return sunLight*(2.6/(r*r+1.1)+.010/(r*.18+1.)+ray*1.5/(r*r*.55+2.2));
  }
  // Joint upsampling: prefer half-resolution samples on the same surface.
  float occlusionAt(float z){
   vec2 h=ceil(size*.5),p=coord*h-.5,b=floor(p),f=p-b;
   float sum=0.,total=0.;
   for(int j=0;j<2;j++)for(int i=0;i<2;i++){
    vec2 q=(b+vec2(float(i),float(j))+.5)/h;
    float w=(i==0?1.-f.x:f.x)*(j==0?1.-f.y:f.y)+.002;
    w*=exp(-abs(texture2D(linearMap,q).w-z)*(18./(z+.4)))+1e-4;
    sum+=w*texture2D(aoMap,q).r;total+=w;
   }
   return sum/total;
  }
  void main(){
   vec4 c=texture2D(hdr,coord);
   vec3 light=max(c.rgb,vec3(0.));
   // Image processor of a camera: a little local contrast at the scale of one
   // to two pixels, limited so that no bright or dark seams appear.
   if(detail>0.){
    const vec3 W=vec3(.2126,.7152,.0722);vec2 px=1.7/size;float own=dot(light,W)+.004,around=0.;
    for(int i=0;i<4;i++){float s=i<2?1.:-1.;around+=min(dot(texture2D(hdr,coord+px*(i%2==0?vec2(.92,.38):vec2(-.38,.92))*s).rgb,W),own*6.);}
    light*=clamp(pow(own/(around*.25+.004),detail),.80,1.24);
   }
   float direct=clamp(c.a,0.,1.);
   if(direct<.999){
    float ao=pow(occlusionAt(viewZ(texture2D(depthMap,coord).r)),strength);
    light*=mix(ao,1.,direct);
   }
   light=mix(light,texture2D(bloom,coord).rgb,glow);
   float gain=exposure;
   // The exposure programme closes when the sun itself stands in the picture.
   if(sunAt.z>0.){float seen=sunAt.z*texture2D(sunSeen,vec2(.5)).r;light+=sunVeil()*seen;gain*=mix(1.,.74,seen*smoothstep(0.,2.,sunLight.g));}
   light*=gain*balance;
   // Near-monochromatic lamps leave little hue in the surfaces they light.
   light=mix(light,dot(light,vec3(.46,.48,.06))*lampHue.rgb,lampHue.a);
   // Clear sun: a camera keeps the full ratio between sun and open shade.
   float key=max(dot(light,vec3(.2126,.7152,.0722)),1e-5);
   light=max(vec3(0.),mix(vec3(key),light,look.y))*pow(key/.24,look.x-1.);`
 const toDisplay=pass(finalSource+`
   gl_FragColor=vec4(light,1.);
   #include <tonemapping_fragment>
   #include <colorspace_fragment>
   float n=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))))-.5;
   gl_FragColor.rgb+=n/255.;
  }`,finalUniforms,true)
 const toLinear=pass(finalSource+`
   gl_FragColor=vec4(light,1.);
  }`,finalUniforms,false)
 const sunRay=new T.Vector3()
 const draw=(scene,target)=>{renderer.setRenderTarget(target);renderer.render(scene,ortho)}
 const u=scene=>scene.children[0].material.uniforms
 let current=null
 function begin(width,height){
  current=targets(width,height)
  renderer.setRenderTarget(current.hdr)
 }
 function finish(cam,{exposure=1,glow=.03,occlude=1.15,balance=[1,1,1],lampHue=[1,1,1,0],look=[1,1],sunDir=null,sunColour=null},target=null){
  sunAt.value.z=0
  if(sunDir&&sunColour){
   const v=sunRay.copy(sunDir).transformDirection(cam.matrixWorldInverse),ty=Math.tan(cam.fov*PI/360)
   if(v.z<-.05){
    // Outside the picture the lens hood takes over within a tenth of the width.
    const x=.5-.5*v.x/v.z/(ty*cam.aspect),y=.5-.5*v.y/v.z/ty,out=Math.max(0,-x,x-1,-y,y-1);sunAt.value.set(x,y,Math.max(0,1-out/.12),0);sunLight.value.fromArray(sunColour)
   }
  }
  finalUniforms.look.value.fromArray(look)
  finalUniforms.lampHue.value.fromArray(lampHue)
  finalUniforms.balance.value.fromArray(balance)
  const s=current,ty=Math.tan(cam.fov*PI/360)
  lens.value.set(cam.near,cam.far,ty*cam.aspect,ty);size.value.set(s.width,s.height)
  const shadows=renderer.shadowMap.needsUpdate
  renderer.shadowMap.needsUpdate=false
  u(linearise).depthMap.value=s.hdr.depthTexture;draw(linearise,s.linear)
  u(occlusion).linearMap.value=s.linear.texture;draw(occlusion,s.ao)
  if(sunAt.value.z>0){u(sunSeen).depthMap.value=s.hdr.depthTexture;draw(sunSeen,sunProbe)}
  const b=u(bilateral);b.linearMap.value=s.linear.texture
  b.aoMap.value=s.ao.texture;b.axis.value.set(1/s.linear.width,0);draw(bilateral,s.soft)
  b.aoMap.value=s.soft.texture;b.axis.value.set(0,1/s.linear.height);draw(bilateral,s.ao)
  const r=u(reduce)
  s.down.forEach((t,i)=>{
   const src=i?s.down[i-1]:s.hdr
   r.source.value=src.texture;r.texel.value.set(1/src.width,1/src.height);r.first.value=i?0:1
   draw(reduce,t)
  })
  const e=u(expand)
  let last=s.down.at(-1)
  for(let i=s.down.length-2;i>=0;i--){
   e.source.value=last.texture;e.fine.value=s.down[i].texture;e.texel.value.set(1/last.width,1/last.height)
   draw(expand,s.up[i]);last=s.up[i]
  }
  Object.entries({hdr:s.hdr.texture,aoMap:s.ao.texture,bloom:last.texture,linearMap:s.linear.texture,depthMap:s.hdr.depthTexture,exposure,glow,strength:occlude}).forEach(([k,x])=>{finalUniforms[k].value=x})
  draw(target?toLinear:toDisplay,target)
  renderer.shadowMap.needsUpdate=shadows
 }
 return {supported,begin,finish,release(){while(sets.length){const old=sets.pop();old.hdr.depthTexture.dispose();old.hdr.dispose();for(const t of [old.linear,old.ao,old.soft,...old.down,...old.up])t.dispose()}},stats:()=>sets.map(s=>[s.width,s.height])}
}
