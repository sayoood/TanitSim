import test from 'node:test'
import assert from 'node:assert/strict'
import {createSim,step,pilot} from '../src/sim.js'
import {garageZone} from '../src/garage.js'

test('all smooth ramp paces preserve direction, speed and finite difference jerk until stationary',()=>{
 for(const parkingTask of [11,12,13,14])for(const rampStart of [0,13,32])for(const rampPaceKmh of [7,8,9,10]){
  const sim=createSim(garageZone,{parkingTask,rampStart,rampPhysics:true,rampPaceKmh,egoModel:'q4',friction:.33,suspension:1})
  const e=sim.ego
  let peak=0,jerk=0
  for(let i=0;i<1800;i++){
   const a=e.acc
   step(sim,pilot(sim))
   peak=Math.max(peak,e.v);jerk=Math.max(jerk,Math.abs(a-e.acc)*60)
   assert.ok(e.v>=0)
  }
  assert.equal(e.parking.parked,1)
  assert.ok(e.parking.distance<.025,e.parking.distance)
  assert.equal(sim.contacts,0)
  assert.equal(e.v,0)
  assert.ok(peak*3.6<=rampPaceKmh)
  assert.ok(jerk<3.001,jerk)
  assert.equal(createSim(0,sim.cfg).cfg.rampPaceKmh,undefined)
 }
})
test('unavailable pilot settings are rejected for other tasks and level-force mode',()=>{
 for(const rampPaceKmh of ['9',6,11,NaN,null]){
  assert.throws(()=>createSim(garageZone,{parkingTask:11,rampPhysics:true,rampPaceKmh}),/Invalid ramp pace/)
 }
 assert.throws(()=>createSim(garageZone,{parkingTask:11,rampPaceKmh:9}),/Invalid ramp pace/)
 assert.throws(()=>createSim(garageZone,{parkingTask:2,rampPhysics:true,rampPaceKmh:9}),/Invalid ramp pace/)
})
