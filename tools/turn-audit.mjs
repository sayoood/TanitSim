// Check raw sensor timestamps, vehicle states and retrospective curb forecasts.
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {unpack} from '../src/data.js'
import {buildIndex} from '../src/timeline.js'
import {forecast} from '../src/commands.js'
import {step,navigation} from '../src/sim.js'
import {beginTrip} from '../src/navigator.js'
import assert from 'node:assert/strict'
const [from,to,ticks]=process.argv.slice(2,5).map(Number)
const variant=process.argv[5]||''
assert.ok(/^(-[a-z0-9]+)?$/.test(variant))
const id=[from,to,ticks].join('-')+variant
const appearance=['-curve41','-original41'].includes(variant)
const preview=appearance||['-preview39','-reference39','-review39'].includes(variant)
const engine=['-review37','-review39'].includes(variant)?'trt-review':['-native37','-reference39'].includes(variant)?'reference':'trt-graph'
const base='evidence/REFe-nav-'+(appearance?variant.slice(1)+'-':preview?'preview39-':'')+from+'-'+to+'-'+engine+'-fast-ticks'+ticks+(engine==='trt-graph'&&!preview?variant:'')
const log=JSON.parse(await readFile(base+'.json','utf8')),frames=[],parts=[],files=[],front=[]
const dir='turn-'+id
await mkdir(dir,{recursive:true})
for(let j=1;j<=log.parts;j++){
 const path=base+'-'+j+'.zip',raw=await readFile(path)
 const blob=new Blob([raw])
 files.push({path,sha256:createHash('sha256').update(raw).digest('hex')})
 parts.push(blob)
 const {meta,files:images}=await unpack(blob)
 if(appearance)assert.equal(meta.orchardWear,variant==='-curve41')
 assert.equal(meta.engine,engine)
 assert.equal(meta.syncTicks,ticks)
 for(const f of meta.frames){
  frames.push(f)
  assert.equal(Object.keys(f.paths).length,f.tick%6?0:4)
  if(f.paths.CAM_F0){
   front.push(images[f.paths.CAM_F0])
   if(f.tick>=log.tick-192&&f.tick%24===0){
    for(const c of ['CAM_F0','CAM_R0'])await writeFile(dir+'/'+f.tick+c+'.jpg',images[f.paths[c]])
   }
  }
 }
}
await writeFile(dir+'/front.mjpeg',Buffer.concat(front))
const {meta,summary}=await buildIndex(parts.reverse())
const sim=beginTrip(from,to,'refe',meta.config)
const rows=[],events=summary.events.map(e=>({code:e.code,tick:e.tick??frames[e.index].tick,sampleTick:frames[e.index].tick,title:e.title,value:e.value}))
let cmd,maxDelta=0,routeError=0
function advance(){
 assert.equal(cmd.tick,sim.tick-sim.tick%ticks)
 step(sim,cmd)
 routeError=Math.max(routeError,sim.ego.route.error)
}
for(const f of frames){
 while(sim.tick<f.tick)advance()
 assert.equal(sim.contacts,f.contacts)
 const e=sim.ego
 // Older captures chose the local road arm after passing the turn-in point.
 const n=preview||['-route36','-review37','-native37'].includes(variant)?navigation(e.s,e):navigation(f.ego.s,f.ego)
 assert.equal(n.command,f.nav.command)
 maxDelta=Math.max(maxDelta,Math.hypot(e.x-f.ego.x,e.z-f.ego.z),Math.abs(e.h-f.ego.h))
 if(f.result){
  cmd=f.result
  const p=cmd.plan
  rows.push({tick:f.tick,speed:e.v,x:e.x,z:e.z,h:e.h,error:e.route.error,remaining:e.route.remaining,
   command:n.command,instruction:n.text,index:p.index,score:p.predicted_score,steer:cmd.steer,
   brake:cmd.brake,throttle:cmd.throttle,latencyMs:cmd.latencyMs,
   predictedContact:forecast(e,p.trajectory,undefined,'profile')})
 }
}
while(sim.tick<log.tick)advance()
assert.ok(maxDelta<1e-7)
assert.equal(sim.trip.status,log.status)
const last=rows.filter(r=>r.predictedContact)
for(const event of events)if(event.code==='contact')assert.equal(event.tick,meta.route.end.impact.tick)
const proof={id,files,clock:meta.clock,build:meta.build,route:meta.route,commands:log.commands,simSeconds:log.seconds,
 wallSeconds:log.wallThroughSave_s,rtf:log.rtf,states:frames.length,images:front.length*4,decisions:rows.length,
 contacts:sim.contacts,clamps:sim.emergencyClamps,status:sim.trip.status,maxDelta,routeError,
 forecasts:last.length,firstForecast:last.at(0)?.tick,lastForecast:last.at(-1)?.tick,events,rows}
await writeFile('evidence/turn-'+id+'.json',JSON.stringify(proof))
const {rows:omit,files:no,...summaryProof}=proof
console.log(summaryProof)
console.table(rows.slice(-5).map(r=>[r.tick,r.speed.toFixed(2),r.error.toFixed(2),r.command,r.steer.toFixed(3),r.predictedContact?.event]))
