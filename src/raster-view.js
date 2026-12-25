import {decodePair} from './raster.js'
import {variant} from './catalog.js'

const el=id=>document.getElementById(id)
const colors=['#00e7bd','#ff9664','#81b7ff','#f2d76b','#ba97ff','#fc7aad','#68dd93','#ff706e','#75d1fa','#e8a7ff','#8ceccc','#dfc507']
const steps=[[0,253,241,172],[2,249,172,78],[5,240,94,79],[10,189,62,132],[20,107,48,143],[40,56,48,123],[80,29,44,90],[160,14,30,54],[400,8,17,29]]
export function depthRamp(){
 const ramp=new Uint8ClampedArray(65536*4)
 for(let cm=0,idx=1;cm<65536;cm++){
  const m=cm*.01
  if(idx<steps.length-1&&m>steps[idx][0])idx++
  const a=steps[idx-1],b=steps[idx],t=Math.min(1,(m-a[0])/(b[0]-a[0]))
  for(let k=0;k<3;k++)ramp[4*cm+k]=cm===0?[5,9,16][k]:a[k+1]*(1-t)+b[k+1]*t
  ramp[4*cm+3]=255
 }
 return new Uint32Array(ramp.buffer)
}
function colorFor(n,opacity=255){
 const hex=colors[(((n*43)^Math.floor(n/10))>>>0)%colors.length]
 const bytes=new Uint8Array([parseInt(hex.slice(1,3),16),parseInt(hex.slice(3,5),16),parseInt(hex.slice(5,7),16),opacity])
 return new Uint32Array(bytes.buffer)[0]
}
let decoder,seq=0
const jobs=new Map()
function loadPair(z,ids,width,height){
 if(typeof Worker==='undefined')return decodePair(z,ids,width,height)
 if(!decoder){
  decoder=new Worker(new URL('./map-worker.js',import.meta.url),{type:'module'})
  decoder.onmessage=({data})=>{
   const job=jobs.get(data.id)
   if(!job)return
   jobs.delete(data.id);clearTimeout(job.timer)
   if(data.error)job.reject(Error(data.error));else job.resolve(data)
  }
  decoder.onerror=()=>{
   decoder.terminate();decoder=null
   for(const job of jobs.values()){clearTimeout(job.timer);job.reject(Error('Label decoder unavailable'))}
   jobs.clear()
  }
 }
 const id=++seq
 return new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{jobs.delete(id);reject(Error('Label decoder timed out'))},18000)
  jobs.set(id,{resolve,reject,timer})
  decoder.postMessage({id,z,ids,width,height},[z.buffer,ids.buffer])
 })
}
export async function readMaps(run,j,c){
 if(!c.maps)return null
 const [z,ids]=await Promise.all(['depth','instance'].map(async kind=>{
  const blob=run.mapBlob(j,c.name,kind)
  if(!blob)throw Error('Missing ground truth for '+c.name)
  return new Uint8Array(await blob.arrayBuffer())
 }))
 const {depth,instance,stats}=await loadPair(z,ids,c.width,c.height)
 const stamp=run.get(j)
 const table=new Map()
 for(const a of [...stamp.cars,...stamp.people,...(stamp.objects||[]),...(stamp.elevated||[]),...(run.meta.parked||[])]){
  table.set(a.id+1,{...a,count:0,min:65536,max:0,tag:a.trackId??a.id,variant:a.variant??variant(a.kind,a.id)})
 }
 for(const [v,entry] of stats){
  const actor=table.get(v)
  if(!actor)throw Error('Unknown visible actor '+(v-1))
  Object.assign(actor,entry)
 }
 const visible=[...table.values()].filter(a=>a.count>0)
 return {width:c.width,height:c.height,depth,instance,table,visible}
}
export function inspector(){
 const layer=el('raster'),panel=el('rasterPanel'),probe=el('pixelProbe'),summary=el('pixelSummary'),legend=el('depthLegend')
 const ctx=layer.getContext('2d')
 const buttons=Array.from(panel.querySelectorAll('button'))
 const lock=el('pixelLock')
 let last=null,mode='rgb',palette,position=null,img,focus=null,hover=null
 function inspect(){
  hover=null
  if(!last||!position){probe.hidden=true;return}
  const {width:w,height:h}=last,r=layer.getBoundingClientRect()
  const ratio=Math.min(r.width/w,r.height/h)
  const x=Math.floor((position.x-r.left-(r.width-ratio*w)/2)/ratio)
  const y=Math.floor((position.y-r.top-(r.height-ratio*h)/2)/ratio)
  if(x<0||y<0||x>=w||y>=h){probe.hidden=true;return}
  const i=x+y*w,v=last.instance[i],cm=last.depth[i],a=last.table.get(v)
  hover=a?.tag??null
  const metric=cm===65535?'≥655.35 m':cm?(cm/100).toFixed(2)+' m':'Sky'
  const who=a?'#'+a.tag+' · '+String(a.variant).replaceAll('-',' ')+' · '+a.count.toLocaleString('en-US')+' px':cm?'Static geometry':'No surface'
  probe.hidden=false
  el('probePoint').textContent='('+x+', '+y+')    Z   '+metric
  el('probeActor').textContent=who
  probe.style.left=Math.max(8,Math.min(r.width-probe.offsetWidth-8,position.x-r.left+18))+'px'
  probe.style.top=Math.max(8,Math.min(r.height-probe.offsetHeight-8,position.y-r.top<132?position.y-r.top+60:position.y-r.top-123))+'px'
 }
 function paint(){
  if(!last)return
  const {width:w,height:h,depth,instance,visible}=last
  layer.hidden=false
  panel.hidden=false
  legend.hidden=mode!=='z'
  const subject=focus==null?null:visible.find(a=>a.tag===focus)
  summary.textContent=visible.length+' visible · Click an actor to follow'
  lock.hidden=focus==null
  if(!lock.hidden)lock.textContent='#'+focus+'    '+(subject?subject.count.toLocaleString('en-US')+' px    '+(subject.min*.01).toFixed(2)+'–'+(subject.max*.01).toFixed(2)+' m':'Outside visible mask')+'    ×'
  for(const b of buttons)if(b.dataset.layer){
   b.classList.toggle('on',b.dataset.layer===mode)
   b.setAttribute('aria-pressed',String(b.dataset.layer===mode))
  }
  if(!img||w!==img.width||h!==img.height){
   layer.width=w;layer.height=h;img=ctx.createImageData(w,h)
  }
  if(mode==='rgb')ctx.clearRect(0,0,w,h)
  else{
   const pixels=new Uint32Array(img.data.buffer)
   if(mode==='z'){
    palette??=depthRamp()
    for(let i=0;i<depth.length;i++)pixels[i]=palette[depth[i]]
   }else{
    const lookup=new Uint32Array(Math.max(1,...visible.map(a=>a.id+2)))
    if(mode==='ids')lookup[0]=new Uint32Array(Uint8Array.of(9,16,24,255).buffer)[0]
    for(const a of visible)if(focus==null||a.tag===focus)lookup[a.id+1]=colorFor(a.tag,mode==='ids'?255:142)
    for(let i=0;i<instance.length;i++)pixels[i]=lookup[instance[i]]||lookup[0]
   }
   ctx.putImageData(img,0,0)
  }
  inspect()
 }
 lock.onclick=()=>{focus=null;paint()}
 layer.addEventListener('click',e=>{
  // A click can be rounded to CSS pixels even when the pointer supplied subpixel coordinates.
  if(!position||Math.abs(e.clientX-position.x)>=1||Math.abs(e.clientY-position.y)>=1)position={x:e.clientX,y:e.clientY}
  inspect()
  focus=hover===focus?null:hover
  paint()
 })
 for(const b of buttons)if(b.dataset.layer)b.onclick=()=>{mode=b.dataset.layer;paint()}
 layer.addEventListener('pointermove',e=>{position={x:e.clientX,y:e.clientY};inspect()})
 layer.addEventListener('pointerleave',()=>{position=null;probe.hidden=true})
 function clear(){
  last=null;position=null;focus=null;hover=null
  panel.hidden=probe.hidden=layer.hidden=true
 }
 return {clear,show(data){
  if(!data)return clear()
  if(data!==last){last=data;paint()}
 }}
}
