import test from 'node:test'
import assert from 'node:assert/strict'
import {createSim,step,pilot,overlaps,delta,crosses,signal,sideSignal,cycleSite,DT} from '../src/sim.js'

test('Market red holds the front bumper behind the stop line during side crossings',()=>{
 const s=createSim(6)
 const x=crosses[2]
 let held=0,crossed=0
 for(let i=0;i<60*20;i++){
  step(s,pilot(s))
  if(signal(x,s.time)==='red'){
   assert.ok(delta(x,s.ego.s)>12.69+2.1785)
   if(s.ego.v<.01)held++
  }
  for(const a of s.cars){
   if(a.cross!==x)continue
   const u=a.x*a.dir
   if(u>=-15&&u-a.v*DT< -15){
    assert.notEqual(sideSignal(x,s.time),'red')
    crossed++
   }
   assert.equal(overlaps(a,s.ego),false)
  }
 }
 assert.ok(held>280);assert.ok(crossed>=2)
 assert.equal(s.contacts,0);assert.ok(delta(x,s.ego.s)<0)
})
test('signal phases cannot simultaneously show green',()=>{
 for(const cross of crosses)for(let i=0;i<60*26;i++){
  if(signal(cross,i*DT)!=='red')assert.equal(sideSignal(cross,i*DT),'red')
 }
})
test('occluded cyclist crossing is conditional and route pilot yields',()=>{
 const sim=createSim(7),rider=sim.people.find(p=>p.kind==='cyclist')
 assert.ok(rider)
 const waiting=createSim(7)
 for(let tick=0;tick<150;tick++)step(waiting,{steer:0,throttle:0,brake:1})
 assert.ok(!waiting.people.find(p=>p.kind==='cyclist').launched)
 let yieldTicks=0
 for(let tick=0;tick<60*16;tick++){
  step(sim,pilot(sim))
  assert.ok(!overlaps(sim.ego,rider))
  if(rider.launched&&Math.abs(rider.d-sim.ego.d)<2){
   assert.ok(delta(cycleSite,sim.ego.s)>4)
   if(sim.ego.v<.4)yieldTicks++
  }
 }
 assert.ok(yieldTicks>25);assert.ok(rider.complete);assert.ok(sim.ego.s>cycleSite+8)
 assert.equal(sim.contacts,0)
 assert.ok(!createSim(7,{bike:0}).people.some(p=>p.kind==='cyclist'))
})
test('turned vehicle does not enter the parked delivery bay',()=>{
 for(const side of [-1,1]){
  const sim=createSim(0,{density:0,walkers:0})
  for(let tick=0;tick<60*6;tick++){
   step(sim,{steer:side/Math.max(1,sim.ego.v*.123),brake:0,throttle:1})
   const e=sim.ego
   const span=Math.abs(e.d)+1.105*Math.abs(Math.cos(e.h))+2.1785*Math.abs(Math.sin(e.h))
   assert.ok(span<7.601)
  }
  assert.equal(sim.contacts,1)
 }
})
