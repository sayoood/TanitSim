// Renders augmented manifests through the real view (browser). The cameras, ticks and maps of the source are kept: every
// picture is drawn again from the augmented state, so depth and instance maps and the labels stay true to the pixels.
// Sensor effects work on the rendered picture before the JPEG is written, seeded per tick and camera.
//
//   renderVariant(variant,{view,signal,onProgress,quality})  -> {blob,meta,files,bytes,seconds}
//   renderBatch(variants,opts)                                -> [{blob,meta,...}] (one at a time, cancellable)
//   renderStill(meta,i,name,{view,before})                    -> JPEG bytes of one frame (preview, no maps)
//   effectsOf(meta), postProcess(...)                         -> the picture level part, also usable alone
import {zipSync,strToU8} from '../vendor/fflate.js'
import {rasterPath} from './raster.js'
import {decodeURL} from './data.js'
import {interpolateFrame,hashSeed,rng} from './augment.js'

const {pow,max,min,round,floor,sqrt,log,cos,sin,PI,abs}=Math
const MiB=1048576
export const defaultQuality=.92
const yieldNow=()=>new Promise(r=>setTimeout(r,0))
const cancelled=signal=>{if(signal?.aborted)throw Error('Cancelled')}

// ---------- sensor effects
export function effectsOf(meta){
 const s=meta.augment?.sensor??meta.augment_sensor??{}
 return {exposureStops:s.exposureStops??0,kelvin:s.kelvin??null,noise:s.noise??0,jpeg:s.jpeg??null,shutter:s.shutter??0,samples:s.samples??1,dirt:s.dirt??0,drops:!!s.drops,dirtSeed:s.dirtSeed??1,
  jitterDeg:s.jitterDeg??0,jitterM:s.jitterM??0,jitterSeed:s.jitterSeed??1,dropout:s.dropout??0,dropoutMode:s.dropoutMode??'freeze',dropoutSeed:s.dropoutSeed??1}
}
// Blackbody colour of a lamp in linear gains, normalised so that 6500 K is neutral (Tanner Helland fit, enough for a white balance shift).
function kelvinRGB(k){
 const t=k/100,r=t<=66?255:329.7*pow(t-60,-.1332),g=t<=66?99.47*log(t)-161.12:288.12*pow(t-60,-.0755),b=t>=66?255:t<=19?0:138.52*log(t-10)-305.04
 return [r,g,b].map(v=>max(0,min(255,v))/255)
}
export function whiteBalanceGain(kelvin){
 const ref=kelvinRGB(6500),src=kelvinRGB(kelvin)
 // The sensor is balanced for `kelvin` in daylight terms: a low value turns the picture blue, a high value warm.
 const g=ref.map((v,i)=>v/max(.05,src[i])),m=max(...g);return g.map(v=>v/m)
}
// Gaussian noise from a seeded generator (Box-Muller on two uniforms).
function gauss(r){return sqrt(-2*log(max(1e-12,r())))*cos(2*PI*r())}
// Fixed lens dirt of a camera for the whole clip: smudges and drops on a transparent layer.
function dirtLayer(c,fx){
 const key=c.name+'/'+fx.dirtSeed,w=c.width,h=c.height
 if(dirtLayer.cache?.key===key&&dirtLayer.cache.fx===fx.dirt+'/'+fx.drops)return dirtLayer.cache.canvas
 const r=rng(hashSeed(key)),can=new OffscreenCanvas(w,h),g=can.getContext('2d')
 g.filter='blur('+round(h/70)+'px)'
 const smudges=round(6+fx.dirt*22)
 for(let i=0;i<smudges;i++){
  const x=r()*w,y=r()*h,rad=h*(.05+.16*r())*(.6+fx.dirt),warm=r()<.5
  const grad=g.createRadialGradient(x,y,0,x,y,rad)
  grad.addColorStop(0,warm?'rgba(80,66,48,'+(.07+.2*fx.dirt*r())+')':'rgba(230,232,236,'+(.05+.14*fx.dirt*r())+')');grad.addColorStop(1,'rgba(0,0,0,0)')
  g.fillStyle=grad;g.fillRect(x-rad,y-rad,2*rad,2*rad)
 }
 g.filter='none'
 // Edge grime: the lens rim collects more dirt.
 const rim=g.createRadialGradient(w/2,h/2,h*.45,w/2,h/2,h*1.05)
 rim.addColorStop(0,'rgba(40,34,26,0)');rim.addColorStop(1,'rgba(40,34,26,'+(.55*fx.dirt)+')')
 g.fillStyle=rim;g.fillRect(0,0,w,h)
 dirtLayer.cache={key,fx:fx.dirt+'/'+fx.drops,canvas:can,drops:fx.drops?Array.from({length:round(5+22*fx.dirt)},()=>({x:r()*w,y:r()*h,r:h*(.012+.03*r()**2)})):[]}
 return can
}
// Apply the picture level effects to a decoded frame. `bitmap` is any canvas image source of size c.width x c.height.
export async function postProcess(bitmap,c,fx,{tick,quality,previous=null,dark=0}={}){
 const w=c.width,h=c.height,can=new OffscreenCanvas(w,h),g=can.getContext('2d',{willReadFrequently:true})
 const q=fx.jpeg??quality??defaultQuality
 const encode=()=>can.convertToBlob({type:'image/jpeg',quality:q}).then(async b=>new Uint8Array(await b.arrayBuffer()))
 const r=rng(hashSeed(c.name+'/'+tick+'/'+fx.dropoutSeed))
 if(fx.dropout>0&&r()<fx.dropout){
  if(fx.dropoutMode==='freeze'&&previous)return {bytes:previous,dropped:true}
  g.fillStyle='#000';g.fillRect(0,0,w,h);return {bytes:await encode(),dropped:true}
 }
 g.drawImage(bitmap,0,0,w,h)
 if(fx.dirt>0){
  g.drawImage(dirtLayer(c,fx),0,0)
  if(fx.drops)for(const d of dirtLayer.cache.drops){
   // A drop is a small wet lens: the scene seen through it is inverted and a little magnified, with a bright rim.
   g.save();g.beginPath();g.arc(d.x,d.y,d.r,0,2*PI);g.clip()
   g.translate(d.x,d.y);g.rotate(PI);g.scale(2.6,2.6);g.translate(-d.x,-d.y)
   g.drawImage(bitmap,0,0,w,h);g.restore()
   g.lineWidth=max(1,d.r*.12);g.strokeStyle='rgba(255,255,255,.35)';g.beginPath();g.arc(d.x,d.y,d.r,0,2*PI);g.stroke()
   g.fillStyle='rgba(255,255,255,.55)';g.beginPath();g.arc(d.x-d.r*.35,d.y-d.r*.4,d.r*.16,0,2*PI);g.fill()
  }
 }
 if(fx.kelvin||fx.noise>0){
  const img=g.getImageData(0,0,w,h),px=img.data,gain=fx.kelvin?whiteBalanceGain(fx.kelvin):[1,1,1],s=fx.noise*255*(1+1.5*dark)
  const nr=rng(hashSeed(c.name+'/'+tick+'/noise'))
  for(let i=0;i<px.length;i+=4){
   // Shot noise grows with the signal, read noise is constant (sigma in 8 bit levels).
   const lum=(px[i]+px[i+1]+px[i+2])/765,n=s*(.35+.65*sqrt(lum+.02))*gauss(nr)
   px[i]=px[i]*gain[0]+(fx.noise?n:0);px[i+1]=px[i+1]*gain[1]+(fx.noise?n:0);px[i+2]=px[i+2]*gain[2]+(fx.noise?n:0)
  }
  g.putImageData(img,0,0)
 }
 return {bytes:await encode(),dropped:false}
}

// ---------- rendering
const bitmapOf=async dataUrl=>{const b=await (await fetch(dataUrl)).blob();return createImageBitmap(b)}
async function stateOf(frame,meta,revive){
 const f=revive?.(frame,meta)??frame
 return f
}
// One camera of the rig for one tick: exposure offset and pose jitter are applied inside the render.
export function cameraFor(c,fx,tick){
 let cam=c
 if(fx.exposureStops)cam={...cam,exposure:(cam.exposure??1)*pow(2,fx.exposureStops)}
 if(fx.jitterDeg>0||fx.jitterM>0){
  const r=rng(hashSeed(c.name+'/'+tick+'/'+fx.jitterSeed)),d=()=>(r()*2-1)
  const pose={yaw:d()*fx.jitterDeg,pitch:d()*fx.jitterDeg,roll:d()*fx.jitterDeg*.5,right:d()*fx.jitterM,up:d()*fx.jitterM,forward:d()*fx.jitterM}
  cam={...cam,yaw:cam.yaw+pose.yaw,pitch:cam.pitch+pose.pitch,roll:(cam.roll??0)+pose.roll,right:cam.right+pose.right,up:cam.up+pose.up,forward:cam.forward+pose.forward}
  cam.jitter=pose
 }
 return cam
}
// Render the picture of one camera: single render, or several sub-frame renders averaged for motion blur.
async function shoot(view,meta,frame,state,c,fx,quality,measurements){
 const w=frame.weather
 const draw=(s,quality,measure)=>view.sensor(s,w,c,false,measure,quality)
 if(fx.shutter>0&&fx.samples>1){
  const n=fx.samples,acc=new OffscreenCanvas(c.width,c.height),g=acc.getContext('2d')
  for(let k=0;k<n;k++){
   const t=frame.time-fx.shutter*(k/(n-1))
   const s=k?await stateOf(interpolateFrame(meta,t),meta,view.revive):state
   view.update(s,w);await view.actors?.ready?.()
   // update and draw in one synchronous step: the app's own render loop may run at every await
   view.update(s,w)
   const bmp=await bitmapOf(draw(s,1,k?null:v=>{measurements[c.name]=v}))
   g.globalAlpha=1/(k+1);g.drawImage(bmp,0,0,c.width,c.height);bmp.close?.()
  }
  g.globalAlpha=1
  return acc
 }
 return null
}
const needsPost=fx=>fx.kelvin||fx.noise>0||fx.jpeg!=null||fx.dirt>0||fx.dropout>0||fx.shutter>0&&fx.samples>1

// Render one variant. variant: {meta}. opts: view (makeView result), signal, onProgress({frame,frames,images,seconds}), quality,
// revive (frame -> state, defaults to the site-record revive when present), maps (default true, as in the source rig).
export async function renderVariant(variant,{view,signal=null,onProgress=()=>{},quality=defaultQuality,maps=true,revive=null,sliceMs=45}={}){
 const t0=performance.now(),meta=structuredClone(variant.meta),fx=effectsOf(meta)
 if(!view?.sensor)throw Error('A view is needed to render')
 if(!revive){try{revive=(await import('./site-record.js')).reviveFrame}catch{revive=f=>f}}
 view.revive=revive
 const rig=meta.rig,byName=new Map(rig.map(c=>[c.name,c]))
 const files=Object.create(null),frames=meta.frames
 const total=frames.reduce((n,f)=>n+Object.keys(f.paths??{}).length,0)
 let images=0,sliceStart=performance.now()
 const last={}
 view.resetOptics?.()
 const first=await stateOf(frames[0],meta,revive)
 view.warm?.(first,frames[0].weather,rig)
 let samples=0,mapSamples=0
 for(const [i,frame] of frames.entries()){
  cancelled(signal)
  const names=Object.keys(frame.paths??{})
  if(!names.length){delete frame.rasters;continue}
  const state=await stateOf(frame,meta,revive),w=frame.weather
  view.update(state,w);await view.actors?.ready?.()
  const measurements={},rasters={},paths={},pose={}
  // The app keeps drawing its own view between our awaits, so every camera updates and draws in one synchronous step.
  for(const name of names){
   const base=byName.get(name)
   if(!base)throw Error('Unknown camera '+name)
   const c=cameraFor(base,fx,frame.tick)
   if(c.jitter)pose[name]=c.jitter
   const key='cameras/'+name+'/'+String(frame.tick).padStart(9,'0')+'.jpg'
   let bytes,dropped=false
   if(needsPost(fx)){
    const blurred=await shoot(view,meta,frame,state,c,fx,quality,measurements)
    let url=null
    if(!blurred){view.update(state,w);url=view.sensor(state,w,c,false,v=>{measurements[name]=v},1)}
    const bmp=blurred??await bitmapOf(url)
    const out=await postProcess(bmp,c,fx,{tick:frame.tick,quality,previous:last[name],dark:max(0,min(1,1-sin((w.hour-6)*PI/12)*2))})
    bytes=out.bytes;dropped=out.dropped;bmp.close?.()
   }else{view.update(state,w);bytes=decodeURL(view.sensor(state,w,c,false,v=>{measurements[name]=v},quality))}
   last[name]=bytes
   files[key]=bytes;paths[name]=key;samples++
   if(base.maps&&maps){
    view.update(state,w)
    const pair=await view.raster(state,c)
    const d=rasterPath('depth',name,frame.tick),n=rasterPath('instance',name,frame.tick)
    files[d]=pair.depth;files[n]=pair.instance;rasters[name]={depth:d,instance:n};mapSamples++
   }
   images++
   if(performance.now()-sliceStart>sliceMs){await yieldNow();sliceStart=performance.now();cancelled(signal)}
  }
  frame.paths=paths
  if(Object.keys(rasters).length)frame.rasters=rasters;else delete frame.rasters
  if(frame.imaging||Object.keys(measurements).length){
   const imaging={}
   for(const [name,value] of Object.entries(measurements)){try{const m=await value;if(m&&Number.isFinite(m.gain))imaging[name]=m}catch{}}
   if(Object.keys(imaging).length)frame.imaging=imaging;else delete frame.imaging
  }
  if(Object.keys(pose).length){frame.aug={...frame.aug,pose}}
  onProgress({frame:i+1,frames:frames.length,images,total,seconds:(performance.now()-t0)/1000})
 }
 meta.samples=samples
 if(meta.mapSamples!=null||mapSamples)meta.mapSamples=mapSamples
 meta.created=new Date().toISOString()
 meta.stopReason=meta.stopReason??'manual'
 // The file is a normal recording: the manifest goes next to the images, stored without compression.
 files['manifest.json']=strToU8(JSON.stringify(meta))
 const bytes=zipSync(files,{level:0}),blob=new Blob([bytes],{type:'application/zip'})
 if(blob.size>280*MiB)throw Error('Archive too large')
 delete files['manifest.json']
 return {blob,meta,files,bytes:blob.size,images:samples,seconds:(performance.now()-t0)/1000}
}
export async function renderBatch(variants,{onProgress=()=>{},onDone=()=>{},signal=null,...opts}={}){
 const out=[]
 for(const [k,v] of variants.entries()){
  cancelled(signal)
  const r=await renderVariant(v,{...opts,signal,onProgress:p=>onProgress({...p,variant:k+1,variants:variants.length})})
  out.push(r);onDone(r,k)
  await yieldNow()
 }
 return out
}
// One picture of one frame for previews: same render as the recording, no maps, no effects unless asked.
export async function renderStill(meta,i,name,{view,quality=.9,effects=false}={}){
 const frame=meta.frames[i],c=meta.rig.find(c=>c.name===name)??meta.rig[0],fx=effectsOf(meta)
 if(!view.revive){try{view.revive=(await import('./site-record.js')).reviveFrame}catch{view.revive=f=>f}}
 const state=await stateOf(frame,meta,view.revive)
 view.update(state,frame.weather);await view.actors?.ready?.()
 const cam=effects?cameraFor(c,fx,frame.tick):c
 view.update(state,frame.weather)
 const url=view.sensor(state,frame.weather,cam,false,null,quality)
 return {url,bytes:decodeURL(url)}
}
