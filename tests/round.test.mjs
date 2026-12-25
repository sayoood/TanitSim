import test from 'node:test'
import assert from 'node:assert/strict'
import {createSim,step,pilot,at,DT,navigation} from '../src/sim.js'
import {bounds,zc,hub,loopPose,lap,tour,midpoint,routeLength,armLength,mainExit} from '../src/round.js'
import {dimensions} from '../src/catalog.js'

const clear={circleCars:0,density:0,promenade:0,walkers:0,transit:0,sideTraffic:0}
test('through roads and closed side routes have clearance and continuous, unit-speed tangents',()=>{
 for(const [limit,get] of [[lap,loopPose],...[1,3].map(arm=>[routeLength(arm),d=>tour(d,arm)])]){
  for(let t=0;t<limit;t+=.23){
   const a=get(t),b=get(t+.021)
   assert.ok(Math.abs(Math.hypot(a.x-b.x,a.z-b.z)-.021)<2e-6)
   assert.ok(Math.hypot((b.x-a.x)/.021-Math.sin(a.h),(b.z-a.z)/.021+Math.cos(a.h))<.002)
   assert.equal(bounds(a,dimensions['white-delivery-van']),'')
  }
 }
 const a=loopPose(0),b=loopPose(lap)
 assert.ok(Math.hypot(b.x-a.x,b.z-a.z)<1e-8)
})
test('the west and east arms are physically open, the island blocks the footprint at a grazing angle',()=>{
 const s=createSim(2,{...clear,curbMode:'rectangle'})
 for(const side of [-1,1]){
  const trial=createSim(2,clear)
  Object.assign(trial.ego,{x:side*16,z:zc+side*1.85,h:side*Math.PI/2,s:midpoint,d:0,v:5})
  for(let i=0;i<60*15;i++)step(trial,{steer:0,throttle:0,brake:0})
  assert.equal(trial.contacts,0)
  assert.ok(trial.ego.x*side>70)
  assert.equal(trial.ego.spur.arm,side===1?1:3)
 }
 const p=at(549.45,-2.994)
 assert.equal(bounds(p),'Island')
 assert.equal(bounds({x:hub.inner+1.106,z:zc,h:0}),'')
 assert.equal(bounds({x:hub.inner+1.103,z:zc,h:0}),'Island')
 Object.assign(s.ego,{x:16,z:zc,h:-Math.PI/2,s:midpoint,d:0,v:5})
 for(let i=0;i<90&&!s.contact;i++)step(s,{steer:0,brake:0,throttle:0})
 assert.equal(s.event,'Island')
 assert.ok(s.ego.x-2.1785>=hub.inner)
 assert.equal(bounds({x:armLength,z:zc,h:0}),'Island')
})
test('pilot enters from south, yields to the west stream and completes all three exit choices',()=>{
 for(const [zone,direction] of [[2,'straight'],[11,'right'],[12,'left']]){
  const s=createSim(zone,{...clear,density:9,circleCars:8})
  assert.equal(navigation(s.ego.s,s.ego).command,direction)
  const e=s.ego
  let peak=0,yielding=0,stopped=0
  for(let t=0;t<130/DT&&e.s<mainExit+29;t++){
   const cmd=pilot(s);step(s,cmd)
   if(e.yieldTo!=null){yielding++;if(e.v<1.6)stopped++}
   if(Math.abs(e.x)>Math.abs(peak))peak=e.x
  }
  assert.ok(yielding>45&&stopped>0)
  assert.equal(s.contacts,0)
  assert.equal(s.emergencyClamps,0)
  assert.ok(e.s>mainExit+26)
  assert.ok(!e.spur)
  if(zone===2)assert.ok(Math.abs(peak)<19)
  else assert.ok(peak*(zone===11?1:-1)>armLength)
 }
})

test('passing a planned exit reassigns the route before pilot handover',()=>{
 for(const [planned,driven,ticks] of [[11,2,1000],[2,12,1110],[11,12,1110],[12,11,1010]]){
  const a=createSim(driven,clear),b=createSim(planned,clear)
  for(let i=0;i<ticks;i++){
   const cmd=pilot(a)
   step(a,cmd);step(b,cmd)
  }
  assert.equal(b.ego.spur?.arm,a.ego.spur?.arm)
  assert.ok(Math.abs((b.ego.spur?.d??b.ego.d)-(a.ego.spur?.d??a.ego.d))<.02)
  assert.equal(navigation(b.ego.s,b.ego).command,navigation(a.ego.s,a.ego).command)
  for(let i=0;i<420;i++)step(b,pilot(b))
  assert.equal(b.contacts,0)
 }
})
test('requested cross traffic fits the continuous route at maximum density',()=>{
 for(const seed of [1,42,100,999999]){
  const sim=createSim(2,{seed,circleCars:18,density:75})
  assert.equal(sim.cars.filter(c=>c.orbit!=null).length,18)
 }
})

test('straight clearance for a southbound manual departure after the turn',()=>{
 const s=createSim(12,clear)
 Object.assign(s.ego,{x:-1.85,z:zc+hub.q,h:Math.PI,v:5,s:midpoint,d:1.85,spur:{arm:3,t:routeLength(3)-hub.R*Math.PI,d:0}})
 for(let i=0;i<600;i++)step(s,{steer:0,brake:0,throttle:0})
 assert.equal(s.contacts,0)
 assert.equal(s.ego.spur,null)
 assert.ok(s.ego.s<482&&Math.abs(s.ego.d+1.85)<.002)
})
test('unopposed pilot, a yielding pilot and late braking at the busiest approaches',()=>{
 for(const [density,circleCars,seed,extras] of [[14,8,42,{}],[0,8,36,{}],[8,18,4,{pace:1.25,gap:.75,yieldGap:6.6}]]){
  const sim=createSim(2,{...clear,density,circleCars,seed,...extras})
  let wait=0
  for(let i=0;i<125*60&&sim.ego.s<620;i++){
   step(sim,pilot(sim))
   if(sim.ego.yieldTo!=null&&sim.ego.v<1.6)wait++
  }
  assert.ok(density===14?wait===0:wait>0,'yield ticks '+density+' '+wait)
  assert.equal(sim.contacts,0)
  assert.equal(sim.emergencyClamps,0)
  assert.ok(sim.ego.s>=620,'distance '+sim.ego.s)
 }
})
