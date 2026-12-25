// Independent audit of the first forty seconds. The recording survived
// interruption of the test runner. Wall time cannot be recovered from it.
import {readFile,writeFile} from 'node:fs/promises'
import {openAsBlob} from 'node:fs'
import {buildIndex} from '../src/timeline.js'
import {unpack} from '../src/data.js'
import {verifyTracker} from '../src/track-check.js'
import {start,scenarios,digest,measures,assess} from './cases.mjs'
import {navigation,step} from '../src/sim.js'
import {signalVersion,brakeStep} from '../src/signal-assist.js'
import {egoSize} from '../src/catalog.js'
import assert from 'node:assert/strict'
const base='evidence/Assist59Check-tires-q4-pane-side-boulevard-serial59-9-8-trt-graph-fast-ticks6'
const parts=Array.from({length:5},(_,i)=>base+'-'+(i+1)+'.zip')
const blobs=await Promise.all(parts.map(p=>openAsBlob(p)))
const index=await buildIndex(blobs)
assert.equal(index.meta.stopReason,'Test horizon')
assert.equal(index.rows.at(-1).tick,2400)
const test={...scenarios.find(s=>s.id==='turn'),version:59,egoModel:'q4',marketTires:true}
const sim=start(test,'refe')
let state=null,cmd,maxDelta=0,n=0,modifications=0,firstStraight=null
const timings=[],poses=[measures(sim,test)],files=[]
for(const path of parts){
 const bin=await readFile(path)
 const {meta}=await unpack(new Blob([bin]))
 assert.equal(meta.config.marketTires,true)
 assert.equal(meta.signalAssist,signalVersion)
 assert.equal(meta.build,'TaniWorld 0.59.0')
 assert.equal(meta.route.from,test.from)
 assert.equal(meta.route.to,test.to)
 files.push({path,sha256:digest(bin),bytes:bin.length})
 for(const f of meta.frames){
  while(sim.tick<f.tick){
   assert.ok(cmd&&sim.tick-cmd.tick<6)
   step(sim,cmd)
   poses.push(measures(sim,test))
  }
  maxDelta=Math.max(maxDelta,Math.hypot(sim.ego.x-f.ego.x,sim.ego.z-f.ego.z))
  assert.equal(navigation(sim.ego.s,sim.ego).command,f.nav.command)
  if(f.nav.command==='straight')firstStraight??=f.tick
  if(!f.result)continue
  cmd=f.result
  assert.equal(f.tick,n++*6)
  const trace=cmd.plan.cameraBrake
  verifyTracker(f,{tick:f.tick,plans:[{...cmd,...trace.raw}]})
  const calc=brakeStep(state,trace,f.ego.v,egoSize(f.ego)[2]/2,trace.raw)
  assert.deepEqual(calc.trace,trace)
  state=trace.state
  for(const key of ['brake','steer','throttle'])assert.equal(calc.applied[key],cmd[key])
  modifications+=+(cmd.throttle!==trace.raw.throttle||cmd.brake!==trace.raw.brake)
  timings.push(cmd.latencyMs)
 }
}
assert.ok(maxDelta<1e-7)
assert.equal(n,400)
assert.equal(index.meta.samples,1604)
timings.sort((a,b)=>a-b)
const result=assess(test,poses,{medianMs:timings[200],p95Ms:timings[380],under100:timings.filter(x=>x<=100).length,
 states:index.rows.length,cameras:index.meta.samples,count:n,modifications,maxDelta,firstStraight,rtf:null,final:poses.at(-1)})
console.log(result)
await writeFile('evidence/short59.json',JSON.stringify({result,files,source:'40 second cutoff. Recovered from recording. No wall clock estimate.'},null,2))
