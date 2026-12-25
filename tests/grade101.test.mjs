import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createSim,step,pilot} from '../src/sim.js'
import {observation} from '../src/data.js'
import {episode} from '../src/tanitrl.js'
import {garageZone,H,Z,rampSurface} from '../src/garage.js'
import trace from '../src/hill-replay.js'
import {replayPolicy} from '../src/rl-replay.js'

const ramp=(parkingTask,extra={})=>createSim(garageZone,{parkingTask,rampStart:13,rampPhysics:true,egoModel:'q4',...extra})
const coast={throttle:0,brake:0,steer:0}
const repeat=(s,n,c)=>{for(let i=0;i<n;i++)step(s,c)}
test('four ramp origins resolve on the right slab, including the upper ramp',()=>{
 for(const parkingTask of [11,12,13,14])for(const rampStart of [0,6,8,13,20,28,32,34]){
  const s=ramp(parkingTask,{rampStart}),e=s.ego,p=e.parking
  const bottom=Math.min(s.garage.goal.level,s.garage.job.level)
  const expected=bottom*H+rampSurface(e.z-Z).y
  assert.ok(Math.abs(p.y-expected)<1e-8)
  const packet=observation(s,{},[]).parking
  assert.equal(packet.grade_rad,p.grade)
  assert.equal(packet.gravity_ms2,-9.80665*Math.sin(p.grade))
  assert.ok(Math.abs(e.z-s.garage.goal.z)===40-rampStart)
 }
})
test('holding and releasing the brake reproduces signed downhill acceleration regardless of selected gear',()=>{
 for(const k of [11,14])for(const reverse of [true,false]){
  const s=ramp(k),e=s.ego,z=e.z
  repeat(s,180,{...coast,brake:1,reverse})
  assert.equal(e.v,0);assert.equal(e.z,z)
  assert.equal(e.gear,reverse?-1:1)
  repeat(s,1,{...coast,reverse})
  const angle=Math.atan(.146)
  const expected=(9.80665*Math.sin(angle)-.13*Math.cos(angle))*(k===11?-1:1)
  assert.ok(Math.abs(e.acc-expected)<1e-10)
  repeat(s,59,{...coast,reverse})
  assert.ok(Math.abs(Math.abs(e.v)-1.28749)<1e-4)
  assert.ok(e.parking.y<(k===11?.803:2.847))
  assert.ok(Math.abs(Math.abs(e.z-z)-s.meters*Math.cos(angle))<1e-9)
  repeat(s,120,{...coast,brake:1,reverse})
  assert.equal(e.v,0)
 }
})
test('longitudinal grip limits the holding force, preserving gravity at low friction',()=>{
 const slippery=ramp(11,{friction:.1}),dry=ramp(11,{friction:.65})
 for(const s of [slippery,dry])repeat(s,60,{...coast,brake:1})
 assert.ok(slippery.ego.gripScale<1&&slippery.ego.v<-.4)
 assert.equal(dry.ego.v,0)
})
test('grade forces excite the optional suspension and old level-force runs stay still',()=>{
 const a=ramp(11,{suspension:1}),b=ramp(11,{suspension:1,rampPhysics:false})
 for(const s of [a,b])repeat(s,180,{...coast,brake:1})
 assert.ok(a.ego.ride.pitch>b.ego.ride.pitch+.003)
 repeat(b,60,coast)
 assert.equal(b.ego.v,0)
 assert.equal(observation(b,{},[]).parking.grade_rad,undefined)
 assert.equal(createSim(0,a.cfg).cfg.rampPhysics,undefined)
 assert.equal(createSim(0,a.cfg).cfg.rampStart,undefined)
})
test('the grade-aware pilot reaches all four landings from each available start with both vehicle profiles',()=>{
 for(const k of [11,12,13,14])for(const rampStart of [0,13,32])for(const egoModel of ['a6','q4']){
  const s=ramp(k,{rampStart,egoModel,suspension:2,friction:.55})
  for(let i=0;i<1200;i++){
   step(s,pilot(s))
   assert.ok(s.ego.v>=0&&s.ego.v<=10/3.6)
   if(Math.abs(s.ego.parking.grade)>.14&&s.ego.v>2.72)
    assert.ok(k<13?s.ego.throttle>.3:s.ego.braking>.1)
  }
  assert.equal(s.contacts,0)
  assert.equal(s.ego.parking.parked,1)
  assert.ok(s.ego.parking.distance<.05)
 }
})
test('invalid starting points cannot inject arbitrary poses or bypass parking mode',()=>{
 for(const rampStart of [-1,35,'1',NaN,null]){
  assert.throws(()=>ramp(11,{rampStart}),/Invalid ramp/)
  assert.throws(()=>episode({scenario:'parking',task:11,rampStart}),/Invalid ramp/)
 }
 assert.throws(()=>episode({scenario:'parking',task:1,rampStart:1}),/Invalid ramp/)
 assert.throws(()=>episode({scenario:'parking',task:11,rampPhysics:'yes'}),/Invalid ramp/)
 assert.throws(()=>episode({scenario:'valley',rampPhysics:true}),/Invalid ramp/)
})
test('learned hill start validates through the same replay worker and fails if gravity is disabled',async()=>{
 const raw=readFileSync(new URL('../evidence/rl101-ramp.json',import.meta.url))
 assert.deepEqual(trace,JSON.parse(raw))
 const f=doc=>new File([JSON.stringify(doc)],'hill.json')
 const r=await replayPolicy(f(trace))
 assert.equal(r.meta.policy.reason,'success')
 assert.equal(r.meta.config.rampStart,13)
 assert.equal(r.meta.frames.at(-1).tick,742)
 await assert.rejects(replayPolicy(f({...trace,options:{...trace.options,rampPhysics:false}})))
})
