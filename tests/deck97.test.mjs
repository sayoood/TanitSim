import test from 'node:test'
import assert from 'node:assert/strict'
import {deckGuidance,chevrons} from '../src/deck-guidance.js'
import {garageZone,planGarage,tasks,inspectGarage} from '../src/garage.js'
import {createSim,step,pilot} from '../src/sim.js'
import {Recording,validateManifest,camera} from '../src/data.js'
test('arrows converge toward the direction of travel, lifts west and open ramps east',()=>{
 for(const s of [-1,1]){
  for(const wing of chevrons(s)){
   const tip=wing.x-s*.455*Math.sin(wing.yaw),tail=wing.x+s*.455*Math.sin(wing.yaw)
   assert.ok(Math.abs(tip)<.06&&Math.abs(tail)>.48)
   assert.ok(s*wing.z<0)
  }
  for(let i=0;i<3;i++){
   const g=deckGuidance(i,s)
   assert.ok(Math.cos(g.yaw)*s<-.999)
   assert.equal(g.outbound,s===1?-13.5:0)
   assert.equal(g.inbound,deckGuidance(i,-s).outbound)
   const job=tasks.find(t=>t.level===i&&t.ramp===s)
   if(!job){assert.equal(g.target,null);assert.ok(!g.approach.includes('RAMPE'));continue}
   assert.equal(g.target,'P'+(job.level+job.ramp+1))
   assert.ok(g.approach.includes(s>0?'←':'→'))
  }
 }
})
test('right-hand lane and deck clearance hold along all four traversals',()=>{
 for(let i=11;i<=14;i++){
  const s=createSim(garageZone,{parkingTask:i,egoModel:'q4'})
  const side=tasks[i].ramp
  for(let j=0;j<1200;j++){
   step(s,pilot(s))
   assert.ok((s.ego.x-15.4)*side>2.36)
   assert.ok(s.ego.parking.clearance>.6)
   assert.ok(Math.abs(s.ego.v)*3.6<=10)
  }
  assert.ok(s.ego.parking.parked)
 }
})
test('recorded profiles keep earlier landing coordinates and reject mixed measurements',()=>{
 for(const lanes of [0,1]){
  const s=createSim(garageZone,{parkingTask:11,egoModel:'q4'})
  if(!lanes){
   s.garage=planGarage(11,0)
   s.ego.x=15.4
   s.ego.parking=inspectGarage(s,s.ego).parking
  }
  const r=new Recording(s,[camera()],0,[])
  r.push(s,{},null,{})
  const files={'manifest.json':new Uint8Array(4)}
  validateManifest(r.meta,files)
  r.meta.frames[0].ego.parking.lanes=lanes?undefined:1
  assert.throws(()=>validateManifest(r.meta,files),/parking frame/)
 }
})
