// CPU-only, read-only comparison. Timings and run IDs are intentionally excluded.
// node tools/compare-drives.mjs A-1.zip A-2.zip -- B-1.zip B-2.zip
import {openAsBlob} from 'node:fs'
import {createHash} from 'node:crypto'
import {pathToFileURL} from 'node:url'
import {isDeepStrictEqual as equal} from 'node:util'
import {unpack} from '../src/data.js'
import {buildIndex} from '../src/timeline.js'
import {verifyTracker} from '../src/track-check.js'
import {sensorOrder} from '../src/camera-check.js'

const hash=data=>createHash('sha256').update(data).digest('hex')
const fingerprint=data=>hash(JSON.stringify(data))
const pick=(data,keys)=>Object.fromEntries(keys.split(' ').map(k=>[k,data[k]]))
const settings='build rig zone config mode dt variants engine syncPace syncTicks syncJPEG signalAssist quality amberSignals unmarked orchardWear streetReflections lensGlare windscreen crossLight sideLighting'
const model='profile tracker dtype backend version scale engine_sha256 checkpoint graph device wheelbase_m'
const observation='ego people cars elevated nav weather quality signals imaging repeaters flowPaint contacts meters event'
// Review alternates native and mixed execution as part of one policy.
function engineSpec(p){
 if(p.profile!=='trt-review')return pick(p,model)
 if(!p.review||typeof p.review.triggered!=='boolean'||p.backend!==(p.review.triggered?'PyTorch':'TensorRT'))
  throw Error('Review backend and trigger disagree')
 return {...pick(p,'profile tracker scale checkpoint wheelbase_m'),...pick(p.review,'engine_sha256 threshold version graph device')}
}
const control=u=>[u.steer,u.throttle,u.brake]

export async function scanDrive(paths){
 const blobs=await Promise.all(paths.map(p=>openAsBlob(p)))
 const {meta,rows}=await buildIndex(blobs)
 if(meta.part!==1||meta.origin!==0||meta.scheduleOrigin!==0||meta.stopReason==='continuation'||
    meta.mode!=='External · sync'||meta.route?.driver!=='refe'||meta.rig.length!==4||
    sensorOrder.some((name,i)=>name!==meta.rig[i].name))throw Error('Choose a complete synchronized C1 Navigator session from tick zero')
 const {end,...route}=meta.route
 const config={...pick(meta,settings),route}
 const states=[],decisions=[],cameras=[]
 let engine
 for(const blob of blobs){
  // Already checked for missing/duplicate parts and clock gaps by Replay.
  const part=await unpack(blob)
  if(part.meta.part===1&&part.meta.frames[0].tick!==0)throw Error('Missing start')
  for(const f of part.meta.frames){
   states.push({tick:f.tick,state:fingerprint(pick(f,observation)),request:f.request??null})
   if(Object.keys(f.paths).length){
    const images=sensorOrder.map(k=>hash(part.files[f.paths[k]]))
    cameras.push({tick:f.tick,images,...Object.fromEntries(sensorOrder.map((k,i)=>[k,images[i]]))})
   }
   if(!f.result)continue
   const u=f.result,p=u.plan
   const raw=p.cameraBrake?.raw??u
   verifyTracker(f,{tick:f.tick,plans:[{...u,...raw}]})
   const signature=engineSpec(p)
   engine??=signature
   if(!equal(engine,signature))throw Error('Engine changed during recording')
   decisions.push({tick:f.tick,execution:[p.backend,p.dtype,p.graph,p.review?.triggered],trajectory:fingerprint(p.trajectory),winner:p.index,score:p.predicted_score,
    ddc:p.ddc??null,raw:control(raw),controls:control(u)})
  }
 }
 if(!decisions.length||!cameras.length||states.length!==rows.length)throw Error('Incomplete decisions or camera sets')
 for(const list of [states,cameras,decisions])list.sort((a,b)=>a.tick-b.tick)
 return {config,engine,launch:meta.cameraCheck??null,states,cameras,decisions,stop:{reason:meta.stopReason,end:end??null}}
}

export function compareSeries(left,right,key){
 const ticks=new Map(right.map(r=>[r.tick,r[key]]))
 const result={common:0,equal:0,onlyA:0,onlyB:0,first:null}
 for(const row of left){
  const t=row.tick
  if(!ticks.has(t))result.onlyA++
  else{
   result.common++
   if(equal(ticks.get(t),row[key]))result.equal++
   else result.first??=t
   ticks.delete(t)
   continue
  }
  result.first??=t
 }
 result.onlyB=ticks.size
 for(const t of ticks.keys())if(result.first==null||t<result.first)result.first=t
 return result
}
export function compareRuns(a,b){
 if(!equal(a.config,b.config)||!equal(a.engine,b.engine))throw Error('Different drive settings, routes, builds or engine attributes')
 const metrics={}
 for(const [name,keys] of [['states',['state','request']],['cameras',['images',...sensorOrder]],['decisions',['execution','trajectory','winner','score','ddc','raw','controls']]]){
  for(const key of keys)metrics[key]=compareSeries(a[name],b[name],key)
 }
 const sameStop=equal(a.stop,b.stop)
 const identicalSamples=sameStop&&Object.values(metrics).every(m=>m.first===null)
 return {build:a.config.build,engine:a.engine,launch:[a.launch,b.launch],metrics,stop:[a.stop,b.stop],sameStop,identicalSamples}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const args=process.argv.slice(2),split=args.indexOf('--')
 if(split<1||split!==args.lastIndexOf('--')||split===args.length-1)
  throw Error('Provide two sets of recording ZIPs separated by --')
 const a=await scanDrive(args.slice(0,split)),b=await scanDrive(args.slice(split+1))
 console.log(JSON.stringify(compareRuns(a,b),null,2))
}
