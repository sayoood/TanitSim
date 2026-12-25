import test from 'node:test'
import assert from 'node:assert/strict'
import {checkTriple,driven,eligible,roadProjection,parseComparison,separation} from '../src/commands.js'
import {c1Rig,calibrate,camera,Recording,refeRig} from '../src/data.js'
import {createSim,step} from '../src/sim.js'
import {openTimeline} from '../src/timeline.js'
import {metricsCSV,measures} from '../src/analysis.js'
import {since} from '../src/build.js'
import {forecast} from '../src/commands.js'

const triple=()=>({tick:6,t_us:100000,elapsed_ms:1000,backbone_passes:1,plans:['left','straight','right'].map((command,i)=>({
 command,throttle:.55,steer:-Math.atan2(5.6*(1-i)*1.5,36+(1-i)**2*2.25)/.57,brake:0,sha256:'c'.repeat(64),plan:{name:'REFe P5C C1',profile:'reference',dtype:'torch.float32',
 t_us:100000,scale:1,index:14,predicted_score:.987,trajectory:Array.from({length:20},(_,j)=>[j+1,(1-i)*(j+1)*.25,0])}
}))})
test('command comparisons bind to the exact ZIP, trusted rig, independent clocks and complete plans',()=>{
 const meta={rig:c1Rig(),frames:[{tick:6,ego:{v:4},paths:Object.fromEntries(c1Rig().map(c=>[c.name,'file']))},{tick:9,paths:{}}]}
 assert.equal(eligible(meta),true)
 assert.equal(eligible({rig:refeRig()}),false)
 assert.equal(eligible({rig:c1Rig().map(c=>({...c,optics:true}))}),false)
 const comparison={schema:'tani.commands/1',archive:'a',summary:{model:'f09949e2a5f2f9661ad47457e77ddfd10f49117d64e095487809c1d04f7a34a4',dtype:'torch.float32',inputs:1,logged_exact:0,same_raw_tensors:3,same_plans_and_controls:3},
  proofs:[{t_us:100000,shared_ms:1000,independent_ms:3000,digests:triple().plans.map(p=>p.sha256)}],rows:[triple()]}
 assert.equal(parseComparison(meta,comparison,'a').size,1)
 assert.throws(()=>parseComparison(meta,comparison,'b'))
 assert.throws(()=>parseComparison(meta,{...comparison,rows:[triple(),triple()]},'a'))
 assert.throws(()=>parseComparison(meta,{...comparison,rows:[{...triple(),tick:9}]},'a'))
 for(const mutate of [r=>r.plans[1].plan.scale=2,r=>r.plans[0].plan.trajectory[5][1]=Infinity,
  r=>r.plans[0].throttle=2,r=>r.plans[2].command='left',r=>r.t_us=0,r=>r.plans[2].plan.dtype='torch.bfloat16',
  r=>r.plans[1].plan.t_us++,r=>r.plans[1].plan.trajectory.pop(),r=>r.plans.reverse(),r=>r.plans[0].plan.index=64]){
  const r=triple();mutate(r);assert.throws(()=>checkTriple(r,6))
 }
 for(const alter of [c=>c.proofs[0].digests[1]='0'.repeat(64),c=>c.proofs[0].t_us++,c=>c.rows[0].plans[0].throttle=.99,
  c=>c.proofs.push(c.proofs[0]),c=>c.summary.same_raw_tensors=99,c=>delete c.proofs]){
  const altered=structuredClone(comparison);alter(altered)
  assert.throws(()=>parseComparison(meta,altered,'a'),/Inconsistent/)
 }
 const frame=meta.frames[0]
 frame.nav={command:'straight'}
 frame.result={...triple().plans[1],tick:6}
 comparison.summary.logged_exact=1
 assert.equal(parseComparison(meta,comparison,'a').size,1)
 frame.result.plan.trajectory[18][1]=.004
 assert.throws(()=>parseComparison(meta,comparison,'a'),/Inconsistent/)
 assert.equal(separation(triple().plans),10)
 assert.equal(separation(triple().plans,4),2.5)
})
test('path overlay uses rear axle, camera offset and handedness even as the vehicle turns',()=>{
 const c=calibrate({...camera('F'),pitch:0,up:1.55,forward:1.6,fov:90})
 const [l,r,behind]=roadProjection(c,[[13,1],[13,-1],[1.5,0]])
 assert.ok(Math.abs(l[0]-432)<1e-10&&Math.abs(l[1]-(256+1.505*48))<1e-10)
 assert.ok(Math.abs(r[0]-528)<1e-10)
 assert.equal(behind,null)
 const [q]=driven({rows:[{x:10,z:3,h:Math.PI/2,tick:2},{x:13,z:-1,h:0,tick:14}]},0)
 assert.ok(Math.abs(q[1]-2.6)<1e-10&&Math.abs(q[0]-4.4)<1e-10)
})

test('splitter contact begins between samples and survives a clip cut and reconstruction',async()=>{
 const s=createSim(2,{curbMode:'rectangle',density:0,walkers:0,sideTraffic:0,circleCars:0,promenade:0,transit:0})
 Object.assign(s.ego,{x:.94755898562,z:-509.10561366731,h:.011437123871,s:509.10561366731,d:.94756,v:3.03,steer:.06578})
 const part=n=>{
  const rec=new Recording(s,[camera()],'Manual',[])
  Object.assign(rec.meta,{part:n,session:11,scheduleOrigin:0})
  return rec
 }
 const a=part(1)
 a.push(s,{hour:12},null,{front:'data:image/jpeg;base64,AQID'})
 step(s,{steer:.1154,brake:.5881,throttle:0})
 assert.equal(s.contacts,1);assert.equal(s.event,'Splitter island')
 for(let j=0;j<2;j++)step(s,{steer:0,brake:1,throttle:0})
 assert.equal(s.event,'')
 const b=part(2)
 b.push(s,{hour:12},null,{})
 const first=await a.zip('continuation'),second=await b.zip('manual')
 const run=await openTimeline([first,second])
 assert.equal(run.summary.contacts,1)
 assert.deepEqual(run.summary.events.filter(e=>e.code==='contact').map(e=>[e.tick,e.title,e.value]),[[1,'Splitter island',3.03]])
 assert.ok(metricsCSV(run.rows).includes('first_contact_tick'))
 assert.equal(run.rows[1].impactTick,1)
 const alone=await openTimeline([second])
 assert.equal(alone.summary.contacts,1);assert.equal(alone.summary.events[0].tick,1)
 const malformed={...b.meta.frames[0].impacts[0],tick:4}
 b.meta.frames[0].impacts=[malformed]
 await assert.rejects(openTimeline([first,await b.zip('manual')]),/contact/)
})


test('straight approaches measure the center stripe with sign on all arms and skip the bend',()=>{
 const meta={build:'TaniWorld 0.10'}
 assert.ok(since(meta,9));assert.ok(since(meta,10));assert.ok(!since(meta,11))
 const measure=measures(meta)
 function margin(x,z,h,s){
  return measure({tick:0,time:0,ego:{x,z:z-546,h,s},cars:[],people:[]}).middle
 }
 assert.equal(margin(.9,42,0,504),.9-1.105)
 assert.ok(Math.abs(margin(-.9,-42,Math.PI,595)-(.9-1.105))<1e-10)
 for(const dir of [-1,1])assert.ok(Math.abs(margin(dir*100,dir*1.85,dir*Math.PI/2,550)-(1.85-1.105))<1e-10)
 assert.equal(margin(1.85,25,0,521),null)
 const risk=forecast({x:.9,z:-506,h:0},[[1,0,0],[4,0,0]])
 assert.equal(risk.index,1)
 assert.equal(risk.seconds,.4)
 assert.equal(forecast({x:1.85,z:-506,h:0},[[1,0,0],[4,0,0]]),null)
})
test('consecutive contacts distinguish different vehicles',()=>{
 const s=createSim(2,{density:1,walkers:0,sideTraffic:0,circleCars:0,promenade:0,transit:0})
 const a=s.cars[0]
 Object.assign(a,{...s.ego,id:7})
 step(s,{steer:0,brake:1,throttle:0})
 a.id=8
 step(s,{steer:0,brake:1,throttle:0})
 step(s,{steer:0,brake:1,throttle:0})
 assert.deepEqual(s.impacts.map(e=>e.actor),[7,8])
 assert.equal(s.contacts,2)
})

test('forecast distinguishes the center from the raised splitter and checks the oriented body',()=>{
 const island=forecast({x:8.695531096585759,z:-534.8269621994444,h:.5493206197748},[[.05,0,0],[.11,0,0]])
 assert.equal(island.event,'Island')
 assert.equal(island.seconds,.2)
 assert.equal(forecast({x:.9,z:-506,h:0},[[1,0,0],[4,0,0]]).event,'Splitter island')
 assert.equal(forecast({x:8.695531096585759,z:-534.8269621994444,h:.5493206197748},[[0,0,0]]),null)
})


import {comparePrecision} from '../src/commands.js'
import {engineDigest,modelDigest} from '../src/engines.js'
test('Replay explicitly separates a validated TensorRT triple from native comparisons',()=>{
 const native=triple(),mixed=triple()
 for(const p of mixed.plans)Object.assign(p.plan,{profile:'trt-fp16',dtype:'mixed-fp16-fp32',backend:'TensorRT',checkpoint:modelDigest,
  graph:false,engine_sha256:engineDigest,version:'10.16.1.11',device:'NVIDIA GeForce RTX 4060',inference_ms:31})
 const m=mixed.plans[2]
 m.steer+=.001;m.plan.index=1;m.plan.trajectory[0][1]+=.692
 checkTriple(native,6)
 checkTriple(mixed,6,'trt-fp16')
 assert.throws(()=>checkTriple(mixed,6))
 assert.throws(()=>checkTriple(native,6,'trt-fp16'))
 assert.throws(()=>checkTriple(native,6,'trt-graph'))
 assert.equal(comparePrecision(mixed,native),null)
 assert.equal(comparePrecision(native,{...mixed,tick:7}),null)
 const r=comparePrecision(native,mixed)
 assert.deepEqual(r.changes,['Right 14 → 1'])
 assert.equal(r.sameIndex,2);assert.equal(r.exactControls,2)
 assert.ok(Math.abs(r.maximum-.692)<1e-8)
 m.plan.engine_sha256='0'.repeat(64)
 assert.throws(()=>checkTriple(mixed,6,'trt-fp16'))
 native.plans[1].plan.review={}
 assert.throws(()=>checkTriple(native,6))
})

test('Explicit native comparison metadata is all or none and identifies the verified engine',()=>{
 const identity={backend:'PyTorch',checkpoint:modelDigest,graph:false}
 const n=triple()
 for(const p of n.plans)Object.assign(p.plan,identity)
 checkTriple(n,6)
 for(const change of [{backend:null},{checkpoint:'test'},{graph:0},{backend:'TensorRT'},{engine_sha256:'test'}]){
  const altered=structuredClone(n)
  Object.assign(altered.plans[0].plan,change)
  assert.throws(()=>checkTriple(altered,6))
 }
 delete n.plans[0].plan.graph
 assert.throws(()=>checkTriple(n,6))
})

import {verifyTracker} from '../src/commands.js'
test('Direct command responses must reproduce the pursuit controller for the recorded speed',()=>{
 const row=triple(),frame={ego:{v:4}}
 assert.equal(verifyTracker(frame,row),row)
 Object.assign(row.plans[0],{throttle:.99,brake:.95,steer:-.91})
 assert.throws(()=>verifyTracker(frame,row),/Inconsistent comparison/)
})
