import {checkAssist} from './signal-assist.js'
import {egoSize} from './catalog.js'
import {checkActions,checkLive} from './manual.js'
import {since} from './build.js'
import {isSyncRecording,checkSync} from './cadence.js'
import {unpack,due} from './data.js'
import {frameOffsets} from './stored.js'
import {measures,summarize} from './analysis.js'

const MB=1048576
function schedule(meta,tick,paths){
 const elapsed=tick-meta.scheduleOrigin
 let active=elapsed%3===0
 for(const c of meta.rig){
  const exposed=due(elapsed,c.fps)
  if(paths&&exposed!==Object.hasOwn(paths,c.name))throw Error('Missing or extra image at tick '+tick)
  if(exposed)active=true
 }
 return active
}
function validatePart(meta){
 const {scheduleOrigin,session,part,origin,frames}=meta
 if(![scheduleOrigin,session,origin,part].every(n=>Number.isSafeInteger(n)&&n>=0)||part<1||scheduleOrigin>origin||
    origin!==frames[0].tick||meta.dt!==1/60)throw Error('Invalid session clock')
 if(meta.driverHz===60&&origin!==scheduleOrigin){
  let previous=origin-1
  while(previous>scheduleOrigin&&!schedule(meta,previous))previous--
  checkActions(frames[0],{tick:previous},meta)
 }
 let tick=origin
 for(const f of frames){
  if(tick!==f.tick||Math.abs(f.time*60-f.tick)>1e-4||f.t_us!==Math.round(tick*1e6/60)||!schedule(meta,tick,f.paths))throw Error('Incorrect sample clock in part '+part)
  if(f.result!=null&&(f.result.tick!==tick||f.result.plan?.t_us!=null&&f.result.plan.t_us!==f.t_us))throw Error('Incorrect planner timestamp at tick '+tick)
  if(f.prediction!=null&&(!Number.isSafeInteger(f.prediction.tick)||f.prediction.tick>tick||f.prediction.plan?.t_us!=null&&f.prediction.plan.t_us!==Math.round(f.prediction.tick*1e6/60)))throw Error('Invalid active plan time at tick '+tick)
  do{tick++}while(!schedule(meta,tick))
 }
 return tick
}
function signature(meta){
 const {rig,zone,config,mode,scheduleOrigin,session,dt,build,clock,boxes,parked,variants,driverHz,engine,syncPace,syncTicks,liveTargetHz,shadowTargetHz}=meta
 const route=meta.route?{...meta.route}:undefined
 if(route)delete route.end
 return JSON.stringify({rig,zone,config,mode,scheduleOrigin,session,dt,build,clock,boxes,parked,variants,driverHz,engine,syncPace,syncTicks,syncJPEG:meta.syncJPEG,signalAssist:meta.signalAssist,photo:meta.photo,landLight:meta.landLight,sodium:meta.sodium,rollingWheels:meta.rollingWheels,rearOptics:meta.rearOptics,frontOptics:meta.frontOptics,fittedTrim:meta.fittedTrim,roadFilm:meta.roadFilm,coachwork:meta.coachwork,windscreen:meta.windscreen,crossLight:meta.crossLight,sideLighting:meta.sideLighting,lensGlare:meta.lensGlare,streetReflections:meta.streetReflections,amberSignals:meta.amberSignals,unmarked:meta.unmarked,roadWeather:meta.roadWeather,tyreSpray:meta.tyreSpray,orchardWear:meta.orchardWear,...(since(meta,31)?{liveTargetHz,shadowTargetHz}:{}),route})
}
async function scan(blob,source,single){
 const {meta,files}=await unpack(blob),{frames,...header}=meta
 const modern=meta.session!=null||meta.scheduleOrigin!=null||meta.part!=null||since(meta,3)
 const next=(!single||modern)?validatePart(meta):null
 const rows=frames.map(measures(meta))
 for(const [i,f] of frames.entries())if(f.imprints){
  rows[i].imprints=f.imprints
  rows[i].resetImprints=f.resetImprints===true
 }
 if(single)return {source,header,rows,single:{meta,files}}
 const offsets=frameOffsets(files['manifest.json'],frames.length)
 const chunks=[]
 let group
 for(let i=0;i<frames.length;i++){
  const [begin,end]=offsets[i]
  if(!group||group.count>=80||end-group.begin>2*MB){
   group={source,begin,end,first:i,count:0}
   chunks.push(group)
  }
  group.end=end;group.count++
  const r=rows[i]
  r.page=chunks.length-1
  if(Object.keys(frames[i].paths).length){
   r.images={}
   for(const [name,path] of Object.entries(frames[i].paths)){
    const bytes=files[path]
    r.images[name]=[bytes.byteOffset,bytes.byteOffset+bytes.length]
    const pair=frames[i].rasters?.[name]
    if(pair){
     r.rasters??={};r.rasters[name]={}
     for(const kind of ['depth','instance']){
      const a=files[pair[kind]]
      r.rasters[name][kind]=[a.byteOffset,a.byteOffset+a.length]
     }
    }
   }
  }
 }
 const live=header.mode==='External · live'&&since(header,31)||isSyncRecording(header)
 const edge=({tick,ego,request,result,prediction,actions,contacts})=>({tick,ego,request,result,prediction,actions,contacts})
 return {source,header,next,rows,chunks,...(live?{start:frames.slice(0,9).map(edge),end:frames.slice(-9).map(edge)}:{})}
}
export async function buildIndex(blobs,progress=()=>{}){
 if(blobs.length===1&&blobs[0].name?.toLowerCase().endsWith('.json')){
  const {replayPolicy}=await import('./rl-replay.js')
  return replayPolicy(blobs[0],progress)
 }
 if(!blobs.length||blobs.length>4096||blobs.reduce((s,b)=>s+b.size,0)>5*1024**3)throw Error('Select one session up to 5 GiB')
 const parts=[]
 let count=0,lastSignature=null
 for(const [source,blob] of blobs.entries()){
  const p=await scan(blob,source,blobs.length===1)
  if((count+=p.rows.length)>180000)throw Error('Session exceeds 180,000 state rows')
  const s=signature(p.header)
  if(lastSignature!=null&&s!==lastSignature)throw Error('These clips belong to different runs, builds or rigs')
  lastSignature=s;parts.push(p);progress(source+1,blobs.length)
 }
 parts.sort((p,q)=>p.header.part-q.header.part)
 if(blobs.length===1){
  const {single,rows}=parts[0]
  return {...single,rows,summary:summarize(rows),pages:[],parts:1}
 }
 const rows=[],pages=[]
 let samples=0,mapSamples=0
 const meta={...parts[0].header}
 let carry=[]
 for(let i=0;i<parts.length;i++){
  const {rows:entries,chunks,header}=parts[i],previous=parts[i-1]
  if(header.part!==i+1)throw Error('Expected part '+(i+1)+' · Missing or duplicate clip')
  if(!previous&&header.origin!==header.scheduleOrigin||previous&&header.origin!==previous.next)throw Error('Time gap before part '+header.part)
  if(previous&&previous.header.stopReason!=='continuation')throw Error('Unexpected clip after the end of a run')
  if(previous)checkActions(entries[0],previous.rows.at(-1),header)
  if(parts[i].start){
   checkLive(header,parts[i].start,carry)
   checkSync(header,parts[i].start,carry)
   if(header.signalAssist){
    const previous=carry.findLast(f=>f.result)?.result.plan.cameraBrake.state
    checkAssist({...header,frames:parts[i].start},egoSize(parts[i].start[0].ego)[2]/2,previous)
   }
   carry=carry.concat(parts[i].end).slice(-9)
  }
  samples+=header.samples;mapSamples+=header.mapSamples??0
  for(const p of chunks)p.first+=rows.length
  for(const r of entries){r.page+=pages.length;r.part=header.part}
  pages.push(...chunks);rows.push(...entries)
 }
 meta.samples=samples
 if(meta.mapSamples!=null)meta.mapSamples=mapSamples
 meta.stopReason=parts.at(-1).header.stopReason
 if(meta.route)meta.route={...parts.at(-1).header.route}
 if(meta.stopReason==='continuation')throw Error('The final clip is missing · Open a single ZIP to inspect it separately')
 return {meta,rows,pages,summary:summarize(rows),parts:parts.length}
}

async function workerIndex(blobs,progress,signal){
 if(typeof Worker==='undefined')return buildIndex(blobs,progress)
 const worker=new Worker(new URL('./scan.js',import.meta.url),{type:'module'})
 let cancel
 try{
  return await new Promise((resolve,reject)=>{
   cancel=()=>reject(Error('Cancelled'))
   if(signal?.aborted)return cancel()
   signal?.addEventListener('abort',cancel,{once:true})
   worker.onmessage=({data})=>{
    if(data.error)reject(Error(data.error))
    else if(data.progress)progress(...data.progress)
    else resolve(data.result)
   }
   worker.onerror=e=>reject(Error(e.message||'Index worker unavailable'))
   worker.postMessage(blobs)
  })
 }finally{signal?.removeEventListener('abort',cancel);worker.terminate()}
}
// Keep a small window of complete actor states. Images stay in original
// ZIPs and are exposed by byte ranges. Timing and metrics stay resident.
export async function openTimeline(blobs,progress=()=>{},signal){
 const index=await workerIndex(blobs,progress,signal)
 const {meta,rows,pages,files}=index
 const cache=new Map(),pending=new Map()
 const MAX=4
 const pageAt=i=>rows[i]?.page
 const get=i=>{
  if(files)return meta.frames[i]
  const p=pageAt(i),entry=cache.get(p)
  if(entry)keep(p,entry)
  return entry?.[i-pages[p].first]
 }
 function sample(i,name){
  if(!name)return -1
  for(let j=i;j>=0&&rows[j].tick>=rows[i].tick-60;j--){
   if(files?Object.hasOwn(meta.frames[j].paths,name):rows[j].images?.[name])return j
  }
  return -1
 }
 function image(i,name){
  if(files){
   const b=files[meta.frames[i].paths[name]]
   return b&&new Blob([b],{type:'image/jpeg'})
  }
  const r=rows[i],range=r.images?.[name]
  if(!range)return null
  return blobs[pages[r.page].source].slice(range[0],range[1],'image/jpeg')
 }
 function mapBlob(i,name,kind){
  if(files){
   const b=files[meta.frames[i].rasters?.[name]?.[kind]]
   return b&&new Blob([b],{type:'image/png'})
  }
  const r=rows[i],range=r.rasters?.[name]?.[kind]
  if(!range)return null
  return blobs[pages[r.page].source].slice(range[0],range[1],'image/png')
 }
 const read=async n=>{
  const p=pages[n]
  const slice=blobs[p.source].slice(p.begin,p.end)
  const frames=JSON.parse('['+await slice.text()+']')
  if(frames.length!==p.count||frames.some((r,i)=>r.tick!==rows[p.first+i].tick))throw Error('Invalid page index')
  return frames
 }
 function load(n){
  if(!pages[n])return
  if(cache.has(n))return Promise.resolve(cache.get(n))
  if(pending.has(n))return pending.get(n)
  const task=read(n).finally(()=>pending.delete(n))
  pending.set(n,task)
  return task
 }
 let generation=0
 function keep(n,frames){
  cache.delete(n);cache.set(n,frames)
  if(cache.size>MAX)cache.delete(cache.keys().next().value)
 }
 async function ensure(i,j=-1){
  if(files)return
  const token=++generation
  const needed=[...new Set([pageAt(i),pageAt(j)].filter(n=>n!=null))]
  const data=await Promise.all(needed.map(load))
  if(token!==generation)return
  needed.forEach((p,k)=>keep(p,data[k]))
 }
 function ahead(i){
  if(files)return
  const n=pageAt(i),p=pages[n],next=n+1
  if(!pages[next]||cache.has(next)||pending.has(next)||i<p.first+p.count-30)return
  const token=generation
  load(next).then(frames=>{if(token===generation)keep(next,frames)}).catch(()=>{})
 }
 function stats(){return {pages:pages.length,resident:cache.size,inFlight:pending.size}}
 await ensure(0)
 return {...index,get,sample,image,mapBlob,ensure,ahead,stats,readPage:read}
}
