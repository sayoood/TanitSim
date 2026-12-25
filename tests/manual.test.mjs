import test from 'node:test'
import assert from 'node:assert/strict'
import {manualSample,driverCSV,checkActions,shadowStats} from '../src/manual.js'
import {step,createSim} from '../src/sim.js'
import {Recording,camera,due} from '../src/data.js'
import {openTimeline} from '../src/timeline.js'
test('60 Hz manual requests survive mixed-rate sampling and part boundaries',async()=>{
 const state=createSim(0,{density:1}),parts=[],rig=[{...camera(),fps:23}]
 const first=state.tick
 let current
 function open(){
  current=new Recording(state,rig,'Manual',[])
  Object.assign(current.meta,{session:9100,scheduleOrigin:first,driverHz:60,part:parts.length+1})
 }
 open()
 for(let n=0;n<321;n++){
  if(n){
   const cmd={steer:Math.sin(n*.27)*.053,throttle:+(n<90),brake:+(n>211),reverse:false,indicator:0}
   step(state,cmd)
   manualSample(state,cmd,'keyboard')
  }
  if(n===120){parts.push(await current.zip('continuation'));open()}
  const visible=due(n,23)
  if(visible||n%3===0)current.push(state,{hour:12},null,visible?{front:'data:image/jpeg;base64,AQID'}:{})
 }
 parts.push(await current.zip('manual'))
 const run=await openTimeline([parts[1],parts[0]])
 const csv=driverCSV(run.rows).trim().split('\r\n')
 assert.equal(csv.length,run.rows.at(-1).tick+1)
 const sim=createSim(0,{density:1})
 for(const r of run.rows){
  for(const cmd of r.actions??[]){
   assert.equal(cmd.tick,sim.tick+1)
   step(sim,cmd)
  }
  assert.equal(sim.tick,r.tick)
  assert.equal(sim.ego.x,r.x)
  assert.equal(sim.ego.z,r.z)
 }
 assert.ok((await openTimeline([parts[1]])).rows[0].actions.length)
})
test('reject invalid drive sources, duplicate or omitted ticks and values outside the range',()=>{
 const meta={scheduleOrigin:0,driverHz:60}
 const c={tick:1,device:'keyboard',steer:0,throttle:1,brake:0,indicator:0,reverse:false}
 const prev={tick:0}
 checkActions({tick:1,actions:[c]},prev,meta)
 for(const bad of [{tick:3},{device:'=bad'},{steer:Infinity},{throttle:-.11},{reverse:2},{indicator:3}]){
  assert.throws(()=>checkActions({tick:1,actions:[{...c,...bad}]},prev,meta))
 }
 assert.throws(()=>checkActions({tick:1},prev,meta))
 assert.throws(()=>checkActions({tick:2,actions:[c,c]},prev,meta))
 checkActions({tick:6},null,{})
})
test('shadow reports busy, failed and interrupted work with correct timing and no response interpolation',()=>{
 const rows=['received','busy','failedOrCancelled','received','busy','pendingAtStop'].map((request,k)=>({request,time:k*.1,tick:k*6,latency:request==='received'?(k?440:288):undefined}))
 assert.deepEqual(shadowStats(rows),{opportunities:6,received:2,busy:2,failed:1,pending:1,responseHz:4,medianMs:364,within400:1})
 rows[0].arrived=25
 assert.equal(shadowStats(rows).within400,0)
})
import {delayWindows,atTick} from '../src/delays.js'
test('a shadow reply between two state rows selects the correct steering request and interpolates travel',()=>{
 const rows=Array.from({length:5},(_,i)=>({tick:i*3,meters:i*.6,actions:i?[1,2,3].map(d=>({tick:(i-1)*3+d,steer:((i-1)*3+d)*.01})):[]}))
 Object.assign(rows[1],{arrived:8,latency:81,request:'received'})
 Object.assign(rows[3],{arrived:15,latency:98,request:'received'})
 assert.equal(atTick(rows,8),3)
 assert.equal(atTick(rows,6),2)
 const [a,b]=delayWindows(rows)
 assert.equal(a.index,1);assert.equal(a.stop,3)
 assert.equal(a.source.steer,.03);assert.equal(a.arrived.steer,.08)
 assert.ok(Math.abs(a.distance-1)<1e-8)
 assert.equal(b.stop,null);assert.equal(b.distance,null)
})
test('unanswered requests never become inspection results',()=>{
 const rows=[{tick:42,arrived:61,latency:144,request:'pendingAtStop'},{tick:63,arrived:51,latency:140,request:'received'}]
 assert.deepEqual(delayWindows(rows),[])
})
import {validateShadow} from '../src/data.js'
test('shadow import enforces normalized controls, status, clock and real receipt metadata',()=>{
 const meta={mode:'Manual + shadow',scheduleOrigin:12,driverHz:60}
 const origin={x:1.85,z:-6,h:0}
 const r={tick:18,policy:'shadow',arrived:142,latencyMs:2201,throttle:.3,brake:0,steer:.1,origin}
 const row={tick:18,request:'received',result:r,prediction:r,ego:origin}
 validateShadow(meta,row)
 for(const change of [{arrived:13},{arrived:18.3},{latencyMs:-1},{latencyMs:NaN},{brake:-900},{throttle:7},{policy:'sync'},{tick:12},{origin:{...origin,x:8}}]){
  const altered={...r,...change}
  assert.throws(()=>validateShadow(meta,{...row,result:altered,prediction:altered}))
 }
 for(const change of [{request:'busy'},{result:null},{prediction:null},{tick:21},{request:'anything'}])assert.throws(()=>validateShadow(meta,{...row,...change}))
 validateShadow(meta,{tick:24,request:'busy'})
 validateShadow(meta,{tick:27})
})
test('standalone or joined continuation cannot omit the unsampled first two driver ticks',async()=>{
 const state=createSim(0,{density:1}),parts=[]
 for(let j=0;j<2;j++){
  const rec=new Recording(state,[camera()],'Manual',[])
  Object.assign(rec.meta,{part:j+1,session:101,driverHz:60,scheduleOrigin:0})
  for(let k=0;k<6;k++){
   const tick=state.tick
   if(tick%3===0)rec.push(state,{hour:12},null,tick%6?{}:{front:'data:image/jpeg;base64,AQID'})
   const cmd={steer:0,throttle:1,brake:0,reverse:false,indicator:0}
   step(state,cmd)
   manualSample(state,cmd,'keyboard')
  }
  if(j===1)rec.meta.frames[0].actions.splice(0,2)
  parts.push(await rec.zip(j?'manual':'continuation'))
 }
 await assert.rejects(openTimeline([parts[1]]),/driver/)
 await assert.rejects(openTimeline(parts),/driver/)
})
