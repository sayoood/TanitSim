// Relative linear-light optics for the optional recording and preview pipeline.
// Unmodified pinhole capture uses the original direct framebuffer path.
import * as T from 'three'
import {buildGrid,isCalibrated} from './calibrated.js'
import {lensModel} from './projection.js'
import {lookGLSL,lookUniforms,lookOf,setLook,flickers} from './camera-look.js'
import {setLed} from './led-flicker.js'

const vertexShader=`
 varying vec2 coord;
 void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}
`
const evCodec=`
 float evRead(vec2 rg){
  vec2 bytes=floor(255.*rg+.5);
  return (bytes.r*256.+bytes.g)/4096.-8.;
 }
 vec2 evStore(float ev){
  float n=floor(clamp(ev+8.,0.,15.999)*4096.+.5);
  return vec2(floor(n/256.),mod(n,256.))/255.;
 }
`
export const inverse=`
 uniform float cover,kc,useCalibration;
 uniform sampler2D inverseRays;
 uniform vec2 size,extent,validScale;
 vec2 source(vec2 q,float radius2){
  vec2 result=vec2(.5);
  if(useCalibration>.5){
   result=texture2D(inverseRays,q+.5).rg;
  }else{
   float k=kc*radius2;
   float x=1.;
   for(int i=0;i<6;i++)x-=(x*(1.+k*x*x)-1.)/(1.+3.*k*x*x);
   result=.5+q*x/cover;
  }
  return result;
 }
 vec3 sampleLight(sampler2D tex,vec2 uv){
  vec2 edge=.5/extent;
  return texture2D(tex,clamp(uv,edge,vec2(1.)-edge)*validScale).rgb;
 }
`
const meterShader=evCodec+inverse+`
 uniform sampler2D hdr,previous;
 uniform float firstFrame,change,goal;
 void main(){
  float weight=0.,logs=0.;
  // Symmetric 13x9 matrix. Emphasize the road and suppress bright solar
  // highlights without making the result depend on display frame timing.
  for(int j=0;j<9;j++)for(int i=0;i<13;i++){
   vec2 p=vec2(float(i)/12.,float(j)/8.)-.5;
   vec2 q=p*.944;
   vec2 lookup=source(q,4.*dot(q*size,q*size)/dot(size,size));
   float luma=dot(sampleLight(hdr,lookup),vec3(.2126,.7152,.0722));
   vec2 bias=p+vec2(0.,.065);
   float w=exp(-5.4*dot(bias,bias));
   logs+=w*clamp(log2(max(.0004,luma)),-10.,3.);
   weight+=w;
  }
  float levels=clamp(log2(goal)-logs/weight,-3.,4.);
  float prior=evRead(texture2D(previous,vec2(.5)).rg);
  float e=firstFrame>.5?levels:clamp(levels,prior-change,prior+change);
  gl_FragColor=vec4(evStore(e),evStore(levels));
 }
`
const imageShader=evCodec+inverse+lookGLSL+`
 varying vec2 coord;
 uniform sampler2D hdr,meter;
 uniform float sigma,evFalloff,glare,automatic,sensitivity,grain,seed;
 vec3 radiance(vec2 p){
  vec3 center=sampleLight(hdr,p).rgb;
  vec3 result=center;
  if(sigma>.001){
  vec2 d=1.414214*sigma/(size*cover);
  vec3 axes=sampleLight(hdr,p+vec2(d.x,0.)).rgb+sampleLight(hdr,p-vec2(d.x,0.)).rgb+
   sampleLight(hdr,p+vec2(0.,d.y)).rgb+sampleLight(hdr,p-vec2(0.,d.y)).rgb;
  vec3 diag=sampleLight(hdr,p+d).rgb+sampleLight(hdr,p-d).rgb+
   sampleLight(hdr,p+vec2(d.x,-d.y)).rgb+sampleLight(hdr,p+vec2(-d.x,d.y)).rgb;
  result=(4.*center+2.*axes+diag)*.0625;
  }
  return result;
 }
 // the lens of a chosen camera (camera-look.js): colour fringe, blur and the sharpening inside the camera
 vec3 cameraLight(vec2 p,float r2){
  vec2 o=(p-.5)*2.*lkGlass.y*r2,e=1.2247*max(.35,sigma)/(size*cover);
  vec3 c=vec3(sampleLight(hdr,p+o).r,sampleLight(hdr,p).g,sampleLight(hdr,p-o).b);
  vec3 near4=(sampleLight(hdr,p+vec2(e.x,0.))+sampleLight(hdr,p-vec2(e.x,0.))+sampleLight(hdr,p+vec2(0.,e.y))+sampleLight(hdr,p-vec2(0.,e.y)))*.25;
  c=mix(c,near4,.45);
  return max(vec3(0.),c+(c-near4)*lkGlass.w);
 }
 float hashNoise(vec2 p){
  vec3 a=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
  a+=dot(a,a.yzx+33.33+seed*.0001);
  return fract((a.x+a.y)*a.z);
 }
 void main(){
  vec2 q=coord-.5;
  float r2=4.*dot(q*size,q*size)/dot(size,size);
  vec2 lookup=source(q,r2);
  float ev=automatic>.5?evRead(texture2D(meter,vec2(.5)).rg):0.;
  vec3 c=(lkLens.w>.5?cameraLight(lookup,r2):radiance(lookup))*exp2(ev-evFalloff*r2)*sensitivity;
  if(lkLens.w>.5)c=lkSensor(c,coord*size);
  if(grain>.001){
   vec2 p=floor(coord*size);
   float n=hashNoise(p)+hashNoise(p+18.19)+hashNoise(p+51.37)-1.5;
   c+=n*grain*.008*sqrt(max(c,vec3(.018)));
  }
  gl_FragColor=vec4(max(c,vec3(0.)),1.);
  #include <tonemapping_fragment>
  gl_FragColor.rgb+=glare*(1.-gl_FragColor.rgb);
  #include <colorspace_fragment>
 }
`
const unquantize=(data,i)=>(data[i]*256+data[i+1])/4096-8
export function grid(code,uniforms,toneMapped){
 const material=new T.ShaderMaterial({vertexShader,fragmentShader:code,uniforms,depthTest:false,depthWrite:false,toneMapped})
 const panel=new T.Mesh(new T.PlaneGeometry(2,2),material)
 panel.frustumCulled=false
 const scene=new T.Scene();scene.add(panel)
 return scene
}
function uniforms(keys){
 return Object.fromEntries(keys.split(' ').map(k=>[k,{value:0}]))
}
function target(){
 return new T.WebGLRenderTarget(1,1,{depthBuffer:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter})
}
export function cameraPipeline(renderer){
 const gl=renderer.getContext()
 const screen=gl.getParameter(gl.MAX_VIEWPORT_DIMS)
 const limit=Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),gl.getParameter(gl.MAX_TEXTURE_SIZE),screen[0],screen[1])
 let supported=renderer.extensions.has('EXT_color_buffer_float')
 if(supported){
  const probe=new T.WebGLRenderTarget(4,4,{type:T.HalfFloatType})
  const active=renderer.getRenderTarget()
  try{
   renderer.setRenderTarget(probe)
   supported=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE
  }finally{renderer.setRenderTarget(active);probe.dispose()}
 }
 function issue(c){
  if(c.optics&&!supported)return 'Optical mode needs a renderable half-float framebuffer'
  const scale=c.optics?lensModel(c).cover:1
  const w=Math.ceil(c.width*scale),h=Math.ceil(c.height*scale)
  if(w>limit||h>limit)return c.name+' needs '+w+' × '+h+' pixels · GPU limit '+limit
  return ''
 }
 const camera=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const meters=new Map()
 let rt=null,allocations=0
 const a=uniforms('hdr previous firstFrame change cover goal')
 const b=uniforms('hdr meter cover kc sigma evFalloff glare automatic sensitivity grain seed size')
 const look=Object.assign(b,lookUniforms(T))
 const autoPass=grid(meterShader,a,false),sensorPass=grid(imageShader,b,true)
 for(const key of ['kc','cover','size','extent','validScale']){
  a[key]=b[key]??={value:0}
  if(!['kc','cover'].includes(key))b[key].value=new T.Vector2()
 }
 for(const key of ['useCalibration','inverseRays'])a[key]=b[key]={value:0}
 let lookup=null
 const empty=new T.DataTexture(new Uint8Array([128,0,0,0]),1,1,T.RGBAFormat)
 empty.needsUpdate=true
 function initializeLookup(){
  if(lookup)return
  lookup=new T.DataTexture(buildGrid(),960,512,T.RGFormat,T.FloatType)
  lookup.magFilter=lookup.minFilter=T.NearestFilter
  lookup.needsUpdate=true
  renderer.initTexture(lookup)
 }
 function prepare({width,height,rayMiB}){
  if(rayMiB)initializeLookup()
  if(rt?.width===width&&rt.height===height)return
  rt?.dispose()
  rt=null
  if(!width||!height)return
  rt=new T.WebGLRenderTarget(width,height,{type:T.HalfFloatType,depthBuffer:true,minFilter:T.LinearFilter,magFilter:T.LinearFilter})
  allocations++
 }
 const state={dark:0}
 function render(sim,w,c,setup,draw,monitor=false,onMeasure=null){
  const k=monitor?'$preview':c.name,aspect=c.width/c.height
  const {cover}=lensModel(c)
  const calibrated=isCalibrated(c)
  if(calibrated)initializeLookup()
  b.useCalibration.value=+calibrated
  b.inverseRays.value=calibrated?lookup:empty
  const width=Math.ceil(c.width*cover),height=Math.ceil(c.height*cover)
  // All cameras share a grow-only HDR scratch surface. Use only its
  // lower-left region and clamp every tap to the last texel centre.
  if(!rt||rt.width<width||rt.height<height){
   const W=Math.max(rt?.width??0,width),H=Math.max(rt?.height??0,height)
   prepare({width:W,height:H})
  }
  rt.viewport.set(0,0,width,height)
  rt.scissor.set(0,0,width,height)
  rt.scissorTest=true
  const fov=2*Math.atan(Math.tan(Math.PI*c.fov/360)*cover/aspect)*180/Math.PI
  setup(sim.ego,c.right,c.up,c.forward,c.yaw,c.pitch,c.roll,fov,aspect)
  b.size.value.set(c.width,c.height)
  b.cover.value=cover;b.kc.value=c.cornerK||0
  b.extent.value.set(width,height)
  b.validScale.value.set(width/rt.width,height/rt.height)
  setLed(sim.time??sim.tick/60,state.dark,!!c.look&&flickers(c.look))
  try{draw(w,width,height,rt)}finally{setLed(0,0,false)}
  let gainTex=empty
  const sensitivity=w.exposure*c.exposure
  if(c.auto){
   if(!meters.has(k))meters.set(k,{tick:-1,prior:target(),next:target()})
   const metered=meters.get(k)
   a.hdr.value=rt.texture;a.previous.value=metered.prior.texture
   a.firstFrame.value=metered.tick<0||sim.tick<metered.tick?1:0
   a.change.value=Math.max(0,sim.tick-metered.tick)*(c.slew??3)/60
   a.cover.value=cover;a.goal.value=c.middleGray??.18
   renderer.setRenderTarget(metered.next)
   renderer.render(autoPass,camera)
   gainTex=metered.next.texture
   if(onMeasure){
    const data=new Uint8Array(4)
    const request=renderer.readRenderTargetPixelsAsync(metered.next,0,0,1,1,data)
    onMeasure(request.then(()=>{
     const ev=unquantize(data,0)
     return {ev,targetEV:unquantize(data,2),gain:sensitivity*2**ev}
    }))
   }
   ;[metered.prior,metered.next]=[metered.next,metered.prior];metered.tick=sim.tick
  }else if(onMeasure)onMeasure(Promise.resolve({ev:0,targetEV:0,gain:sensitivity}))
  renderer.setRenderTarget(null)
  renderer.toneMappingExposure=1
  b.hdr.value=rt.texture;b.meter.value=gainTex
  b.cover.value=cover;b.kc.value=c.cornerK||0;b.sigma.value=c.sigma||0
  b.evFalloff.value=c.vignette||0;b.glare.value=c.veil||0
  b.automatic.value=c.auto?1:0;b.sensitivity.value=sensitivity
  b.grain.value=c.noise||0
  if(c.look&&c.look.preset!=='off')setLook(look,lookOf(c.look,{width:c.width,height:c.height,fov:c.fov*Math.PI/180,dark:state.dark}),sim.tick)
  else look.lkLens.value.w=0
  let salt=0
  for(const char of c.name||'camera')salt=(salt*131+char.charCodeAt(0))%4093
  b.seed.value=(sim.tick+salt*977)%4093
  b.size.value.set(c.width,c.height)
  renderer.render(sensorPass,camera)
 }
 function reset(){
  for(const s of meters.values()){s.prior.dispose();s.next.dispose()}
  meters.clear()
 }
 function resetPreview(){
  const s=meters.get('$preview')
  if(s){s.prior.dispose();s.next.dispose();meters.delete('$preview')}
 }
 function rays(c){
  if(!isCalibrated(c))return empty
  initializeLookup()
  return lookup
 }
 return {state,rays,render,prepare,reset,resetPreview,issue,supported,limit,stats:()=>({rayBytes:lookup?960*512*8:0,allocations,width:rt?.width,height:rt?.height})}
}

