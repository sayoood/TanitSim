import test from 'node:test'
import assert from 'node:assert/strict'
import {step,pilot,createSim,at,overlaps,defaults} from '../src/sim.js'
import {incentive,acceleration,activeA6} from '../src/overtake.js'
import {Recording,camera,unpack,validateManifest} from '../src/data.js'
import {measures,summarize,passingCSV} from '../src/analysis.js'
const opts={sideTraffic:0,promenade:0,walkers:0,overhead:0,transit:0,circleCars:0,density:4}
function trace(approach,yielding=false,passing=1){
 const s=createSim(13,{...opts,approach,passing}),c=s.cars[1]
 const rows=[]
 for(let i=0;i<60*23;i++){
  const cmd=pilot(s)
  if(yielding&&i>=240&&i<410){cmd.throttle=0;cmd.brake=.155}
  step(s,cmd)
  assert.ok(!overlaps(c,s.ego))
  assert.ok(!s.cars.some(a=>a!==c&&overlaps(c,a)))
  rows.push({tick:s.tick,d:c.d,v:c.v,turn:c.indicator??0,h:c.h,track:c.track,phase:c.pass?.phase})
 }
 assert.equal(s.contacts,0);assert.equal(s.emergencyClamps,0)
 return {events:s.passingEvents?.filter(p=>p.actor===c.id)??[],rows}
}
test('A6 drivers signal in lane and rotate while changing lateral position continuously',()=>{
 const {events,rows}=trace(49)
 const [signal,commit,end]=events
 assert.deepEqual(events.slice(0,3).map(a=>a.type),['signal','commit','complete'])
 assert.equal(commit.tick-signal.tick,66)
 assert.equal(end.tick-commit.tick+1,206)
 assert.equal(commit.follower,-1);assert.ok(commit.rearAfter>=-defaults.rearLimit)
 assert.ok(rows.slice(signal.tick-1,commit.tick-1).every(p=>p.turn===-1&&Math.abs(p.d-5.55)<1e-8))
 const lane=rows.slice(commit.tick-2,end.tick)
 assert.ok(Math.max(...lane.map((r,i)=>i?Math.abs(r.d-lane[i-1].d)*60:0))<2.1)
 assert.equal(lane.at(-1).track,0);assert.ok(Math.abs(lane.at(-1).d-1.85)<1e-9)
 assert.ok(Math.abs(lane.at(-1).h-lane[0].h)>.001)
})
test('Ego closing the same gap vetoes an overtake. Easing off frees it.',()=>{
 const a=trace(56),b=trace(56,true)
 assert.equal(a.events[1].type,'cancel');assert.equal(a.events[1].veto,'follower')
 assert.equal(a.events[1].follower,-1)
 assert.equal(b.events[1].type,'commit')
 assert.equal(b.events[1].follower,-1)
 assert.equal(b.events[2].type,'complete')
 assert.ok(a.rows.slice(0,600).every(p=>p.track===1))
 assert.deepEqual(a.events,trace(56).events)
})
test('A6 decisions weigh approaching vehicles, reservations and follower deceleration',()=>{
 const s=createSim(13,opts),[truck,c]=s.cars
 assert.ok(acceleration(c,truck,s.cfg)<acceleration(c,null,s.cfg))
 const e=s.ego
 e.s=c.s-24;e.v=37
 assert.equal(incentive([c,truck,e],c,s.cfg,0).veto,'follower')
 e.v=2
 assert.equal(incentive([c,truck,e],c,s.cfg,0).veto,'')
 const other={...c,id:123,s:c.s-21,pass:{phase:'signal'}}
 assert.equal(incentive([c,truck,e,other],c,s.cfg,0).veto,'reserved')
})
test('Passing option preserves legacy starts and truck extents work in broad phase',()=>{
 assert.ok(!activeA6(3,defaults));assert.ok(activeA6(3,{passing:2}))
 assert.equal(trace(49,false,0).events.length,0)
 const truck={kind:'truck',id:5200,...at(0)}
 assert.ok(overlaps(truck,{...truck,z:6.14}))
 assert.ok(!overlaps(truck,{...truck,z:6.47}))
})
test('Signal, cancellation and commitment timestamps survive the 20 Hz archive clock',async()=>{
 const s=createSim(13,{...opts,approach:56}),rec=new Recording(s,[camera()],'Route pilot',[])
 for(let t=0;t<=1224;t++){
  if(s.tick%3===0)rec.push(s,{hour:12},null,s.tick%6?{}:{front:'data:image/jpeg;base64,AA=='})
  step(s,pilot(s))
 }
 const {meta,files}=await unpack(await rec.zip('manual'))
 assert.deepEqual(meta.frames.flatMap(f=>f.changes||[]),s.passingEvents)
 const rows=meta.frames.map(measures(meta)),sum=summarize(rows)
 assert.ok(sum.events.some(e=>e.code==='pass'&&e.title.includes('Canceled')))
 assert.equal(passingCSV(rows).trim().split('\r\n').length,1+s.passingEvents.length)
 const changed=meta.frames.find(f=>f.changes);changed.changes[0].tick=changed.tick+1
 assert.throws(()=>validateManifest(meta,files),/passing/)
})

test('Starting behind a stationary driver gives adequate room to brake, with no frozen signal',()=>{
 for(const seed of [42,983])for(const hold of [true,false]){
  const s=createSim(3,{...opts,density:8,seed,passing:2}),c=s.cars.find(a=>a.id===4)
  for(let i=0;i<900;i++)step(s,hold?{steer:0,brake:1,throttle:0}:pilot(s))
  assert.equal(s.emergencyClamps,0);assert.equal(s.contacts,0)
  if(hold){assert.ok(c.v<.001);assert.ok(!c.pass);assert.equal(c.d,1.85)}
  else assert.ok(s.meters>200)
 }
})
test('Ego cut-in guard is recorded at its own tick and kept separate from contact events',async()=>{
 const s=createSim(13,opts),rec=new Recording(s,[camera()],'Manual',[])
 for(let t=0;t<=170;t++){
  if(s.tick%3===0)rec.push(s,{hour:12},null,s.tick%6?{}:{front:'data:image/jpeg;base64,AA=='})
  step(s,t<90?{throttle:1,steer:.25,brake:0}:{throttle:0,steer:0,brake:1})
 }
 const {meta,files}=await unpack(await rec.zip('manual')),rows=meta.frames.map(measures(meta))
 const events=summarize(rows).events.filter(e=>e.code==='guard')
 assert.equal(s.contacts,0);assert.equal(events.length,1);assert.equal(s.emergencyClamps,1)
 const g=s.interventions[0]
 assert.equal(g.actor,5203);assert.equal(g.blocker,-1);assert.ok(g.before>21)
 assert.equal(events[0].tick,g.tick)
 const r=meta.frames[events[0].index]
 assert.deepEqual(r.guards,[g]);assert.ok(r.tick>g.tick)
 r.guards[0].tick+=5
 assert.throws(()=>validateManifest(meta,files),/intervention/)
})
test('Aborting before reaching the stripe decelerates laterally before returning to the source lane',async()=>{
 const {passPose,acceptPass}=await import('../src/overtake.js')
 for(const v of [10,23]){
  const c={pass:{from:1,to:0,phase:'cross',u:0},v,d:5.55,dir:1}
  let vy=0,ang=0,maxA=0,maxYaw=0
  for(let i=0;i<360&&c.pass;i++){
   if(i===54)c.pass.retreat=true
   const p=passPose(c,1/60)
   const next=(p.d-c.d)*60
   maxA=Math.max(maxA,Math.abs((next-vy)*60));vy=next
   maxYaw=Math.max(maxYaw,Math.abs((p.angle-ang)*60));ang=p.angle
   c.d=p.d;acceptPass({tick:i},c,p)
  }
  assert.ok(!c.pass);assert.ok(Math.abs(c.d-5.55)<1e-8)
  assert.ok(maxA<5,maxA);assert.ok(maxYaw<.5,maxYaw)
 }
})
test('A6 traffic speed agrees with frame displacement through bends and the terminal taper',()=>{
 const s=createSim(13,opts),cars=s.cars.map(c=>({x:c.x,z:c.z,d:c.d,dot:0}))
 let maxError=0,maxLat=0,count=0
 for(let i=0;i<3000;i++){
  step(s,pilot(s))
  s.cars.forEach((c,j)=>{
   const old=cars[j],v=(c.d-old.d)*60
   if(c.s>700&&c.s<2498){
    maxError=Math.max(maxError,Math.abs(Math.hypot(c.x-old.x,c.z-old.z)*60-c.v))
    maxLat=Math.max(maxLat,Math.abs(v-old.dot)*60)
    if(c.s>2385)count++
   }
   Object.assign(old,{x:c.x,z:c.z,d:c.d,dot:v})
  })
 }
 assert.ok(count>100);assert.ok(maxError<.005,maxError);assert.ok(maxLat<2.1,maxLat)
})
