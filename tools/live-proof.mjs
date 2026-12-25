import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {unpack} from '../src/data.js'
import {driverCSV} from '../src/manual.js'
import {createSim,step} from '../src/sim.js'
const name=process.argv[2]||'applied-trt-graph'
if(!/^[a-zA-Z0-9-]+$/.test(name))throw Error('Use recording basename')
const root='evidence/'+name
const summary={}
const sample=(values,p=.5)=>{
 const a=values.slice().sort((x,y)=>x-y),k=(a.length-1)*p,i=Math.floor(k)
 return a.length?a[i]+(a[Math.ceil(k)]-a[i])*(k-i):null
}
for(const policy of ['live','shadow']){
 const {meta}=await unpack(new Blob([await readFile(root+'-'+policy+'.zip')]))
 const rows=meta.frames,actions=rows.flatMap(r=>r.actions??[])
 assert.equal(meta.scheduleOrigin,0)
 const sim=createSim(meta.zone,meta.config)
 let matches=0,maxDelta=0,previous=null,delay=[]
 for(const f of rows){
  for(const a of f.actions??[]){
   assert.equal(a.tick,sim.tick+1)
   if(a.device==='refe'&&a.sourceTick!==previous){
    previous=a.sourceTick;delay.push(a.sensorAgeMs)
   }
   step(sim,a)
  }
  assert.equal(sim.tick,f.tick)
  for(const k of ['x','z','v','h'])maxDelta=Math.max(maxDelta,Math.abs(sim.ego[k]-f.ego[k]))
  assert.ok(maxDelta<1e-8)
  assert.equal(sim.contacts,f.contacts)
  matches++
 }
 const results=rows.map(f=>f.result).filter(Boolean)
 const used=actions.filter(a=>a.device==='refe')
 summary[policy]={frames:rows.length,maxDelta,statesReproduced:matches,steps:actions.length,images:meta.samples,
  meters:sim.meters,contacts:sim.contacts,requests:rows.filter(f=>f.request&&f.request!=='busy').length,
  replies:results.length,medianReply:sample(results.map(r=>r.latencyMs)),p95Reply:sample(results.map(r=>r.latencyMs),.95),
  medianModel:sample(results.map(r=>r.plan.inference_ms)),busy:rows.filter(f=>f.request==='busy').length,
  pending:rows.filter(f=>f.request==='pendingAtStop').length,failed:rows.filter(f=>f.request==='failedOrCancelled').length,
  ...(policy==='live'?{coverage:used.length/actions.length,used:used.length,fallback:actions.length-used.length,
    medianDispatchAge:sample(used.map(a=>a.ageMs)),maxDispatchAge:Math.max(...used.map(a=>a.ageMs)),
    medianSensorAge:sample(used.map(a=>a.sensorAgeMs)),medianFirstApplication:sample(delay),
    medianCapture:sample(results.map(r=>r.captureMs)),medianDelivery:sample(results.map(r=>r.latencyMs-r.plan.inference_ms))}:{})}
 await writeFile(root+'-'+policy+'.csv',driverCSV(rows))
}
console.log(summary)
await writeFile(root+'-proof.json',JSON.stringify(summary,null,2))

