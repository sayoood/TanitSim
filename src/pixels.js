import * as T from 'three'
import {lensModel} from './projection.js'
import {isCalibrated} from './calibrated.js'
import {inverse,grid} from './optics.js'

// Each additional camera pass returns two exact unsigned 16-bit integers.
// Use a non-multisampled RGBA8 target so boundary pixels never mix IDs.
const warpCode=inverse+`
 varying vec2 coord;
 uniform sampler2D codes;
 void main(){
  vec2 q=coord-.5;
  float r2=4.*dot(q*size,q*size)/dot(size,size);
  vec2 edge=.5/extent;
  vec2 uv=clamp(source(q,r2),edge,vec2(1.)-edge);
  gl_FragColor=texture2D(codes,uv*validScale);
 }
`
function grow(target,w,h,depthBuffer){
 if(!target)target=new T.WebGLRenderTarget(w,h,{depthBuffer,minFilter:T.NearestFilter,magFilter:T.NearestFilter,generateMipmaps:false})
 if(target.width<w||target.height<h)target.setSize(Math.max(w,target.width),Math.max(h,target.height))
 target.viewport.set(0,0,w,h);target.scissor.set(0,0,w,h);target.scissorTest=true
 return target
}
function packer(){
 const pool=[],waiting=new Map()
 let sequence=0
 function dispatch(rgba,width,height){
  if(pool.length<2){
   const worker=new Worker(new URL('./map-worker.js',import.meta.url),{type:'module'})
   worker.onmessage=({data})=>{
    const job=waiting.get(data.id)
    if(!job)return
    waiting.delete(data.id);clearTimeout(job.timer)
    if(data.error)job.reject(Error(data.error))
    else job.resolve({depth:data.depth,instance:data.instance})
   }
   worker.onerror=()=>{
    for(const [key,job] of waiting)if(job.worker===worker){
     waiting.delete(key);clearTimeout(job.timer);job.reject(Error('Map encoder unavailable'))
    }
   }
   pool.push(worker)
  }
  const id=++sequence,worker=pool[id%pool.length]
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{waiting.delete(id);reject(Error('Map encoding timed out'))},18000)
   waiting.set(id,{worker,timer,resolve,reject})
   worker.postMessage({id,rgba,width,height},[rgba.buffer])
  })
 }
 return dispatch
}
export function pixelPipeline(renderer,scene,camera,setup,optics){
 const materialCache=new WeakMap(),encode=packer()
 const gl=renderer.getContext(),swap=[],hidden=[]
 const u={size:{value:new T.Vector2()},validScale:{value:new T.Vector2()},extent:{value:new T.Vector2()},
  inverseRays:{value:null},cover:{value:1},kc:{value:0},useCalibration:{value:0},codes:{value:null}}
 const quad=grid(warpCode,u,false),ortho=new T.OrthographicCamera(-1,1,1,-1,0,1)
 let raw=null,warped=null
 function mark(group,id){
  if(!Number.isInteger(id)||id<0||id>65533)throw Error('Unsupported actor number')
  group.traverse(o=>{if(o.isMesh)o.userData.rasterId=id+1})
 }
 function depthFor(m,custom,code){
  const key=custom||m
  let variants=materialCache.get(key)
  if(!variants)materialCache.set(key,variants=new Map())
  if(variants.has(code))return variants.get(code)
  const d=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side:m.side,blending:T.NoBlending,
   alphaTest:m.alphaTest,map:m.alphaTest?m.map:null,alphaMap:m.alphaTest?m.alphaMap:null})
  const hook=custom?.onBeforeCompile
  const tag=custom?.customProgramCacheKey()||'static'
  d.customProgramCacheKey=()=>tag+'-cm-id'
  d.onBeforeCompile=(shader,context)=>{
   if(hook)hook.call(custom,shader,context)
   shader.uniforms.objectCode={value:new T.Vector2((code>>8)/255,(code&255)/255)}
   shader.fragmentShader='uniform vec2 objectCode;\n'+shader.fragmentShader.replace(
    'gl_FragColor = packDepthToRGBA( fragCoordZ );',`
     float cm=clamp(floor(100./gl_FragCoord.w+.5),1.,65535.);
     gl_FragColor=vec4(vec2(floor(cm/256.),mod(cm,256.))/255.,objectCode);
    `)
  }
  variants.set(code,d)
  return d
 }
 function replace(o){
  if(o.isSprite||o.isLine||o.isPoints){hidden.push(o);o.visible=false;return}
  if(!o.isMesh)return
  if(o.userData.gaussianDepth){swap.push(o,o.material);o.material=o.userData.gaussianDepth;return}
  const m=o.material
  if(!m.visible||!m.depthWrite||!m.colorWrite||m.transparent&&m.opacity<.5){
   hidden.push(o);o.visible=false;return
  }
  swap.push(o,m)
  o.material=depthFor(m.rasterSource||m,o.customDepthMaterial,o.userData.rasterId||0)
 }
 function render(sim,c){
  const {width:W,height:H}=c,aspect=W/H
  const cover=c.optics?lensModel(c).cover:1
  const width=Math.ceil(W*cover),height=Math.ceil(H*cover)
  raw=grow(raw,width,height,true)
  const old=renderer.getRenderTarget(),alpha=renderer.getClearAlpha(),color=renderer.getClearColor(new T.Color())
  const shadows=renderer.shadowMap.needsUpdate
  if(!c.placed)setup(sim.ego,c.right,c.up,c.forward,c.yaw,c.pitch,c.roll,2*Math.atan(Math.tan(Math.PI*c.fov/360)*cover/aspect)*180/Math.PI,aspect)
  let pending
  try{
   renderer.shadowMap.needsUpdate=false
   renderer.setClearColor(0,0)
   scene.traverseVisible(replace)
   renderer.setRenderTarget(raw)
   renderer.render(scene,camera)
   let final=raw
   if(c.optics){
    warped=grow(warped,W,H,false)
    u.cover.value=cover;u.kc.value=c.cornerK||0
    u.useCalibration.value=+isCalibrated(c);u.inverseRays.value=optics.rays(c)
    u.codes.value=raw.texture;u.size.value.set(W,H)
    u.extent.value.set(width,height);u.validScale.value.set(width/raw.width,height/raw.height)
    renderer.setRenderTarget(warped);renderer.render(quad,ortho);final=warped
   }
   const rgba=new Uint8Array(W*H*4)
   pending=renderer.readRenderTargetPixelsAsync(final,0,0,W,H,rgba)
   gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null)
  }finally{
   renderer.setRenderTarget(old);renderer.setClearColor(color,alpha)
   renderer.shadowMap.needsUpdate=shadows
   for(let i=0;i<swap.length;i+=2)swap[i].material=swap[i+1]
   for(const o of hidden)o.visible=true
   swap.length=0;hidden.length=0
  }
  return c.raw?pending:pending.then(rgba=>encode(rgba,W,H))
 }
 function release(){
  raw?.dispose();warped?.dispose()
  raw=null;warped=null;u.codes.value=null
 }
 const bytes=()=>8*(raw?.width||0)*(raw?.height||0)+4*(warped?.width||0)*(warped?.height||0)
 return {mark,render,release,bytes}
}
