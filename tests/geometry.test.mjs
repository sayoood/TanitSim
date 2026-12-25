import test from 'node:test'
import assert from 'node:assert/strict'
import {createSim,step,pilot,overlaps,DT,delta,at} from '../src/sim.js'
test('brake from reverse to a complete stop before changing direction',()=>{
 const s=createSim(0,{density:0,walkers:0})
 for(let i=0;i<150;i++)step(s,{throttle:1,brake:0,steer:0,reverse:true})
 assert.equal(s.ego.v,-8);assert.equal(s.ego.acc,0)
 let stopped=false
 for(let i=0;i<300;i++){
  step(s,pilot(s))
  if(s.ego.v===0)stopped=true
  if(!stopped){assert.equal(s.ego.throttle,0);assert.equal(s.ego.braking,1)}
 }
 assert.ok(stopped);assert.equal(s.ego.gear,1);assert.ok(s.ego.v>0)
})
test('oncoming vehicles do not penetrate ego on oblique manual approaches',()=>{
 for(const a of [-.25,-1]){
  const s=createSim()
  for(let i=0;i<200;i++){
   step(s,{steer:a/Math.max(1,s.ego.v*.123),brake:0,throttle:1})
   assert.ok(s.cars.every(c=>!overlaps(s.ego,c)))
  }
 }
})
test('rear axle follows its own heading on an arc',()=>{
 const s=createSim(2,{density:0,walkers:0}),{sin,cos,hypot}=Math
 const rear=e=>[e.x-1.4*sin(e.h),e.z+1.4*cos(e.h)]
 let u=0,dist=0
 for(let i=0;i<60*28;i++){
  const [x,z]=rear(s.ego),h=s.ego.h
  step(s,pilot(s))
  const [a,b]=rear(s.ego),mid=h+s.ego.yaw*DT/2
  u=Math.max(u,Math.abs((a-x)*cos(mid)+(b-z)*sin(mid))/DT)
  dist+=hypot(a-x,b-z)
 }
 assert.ok(dist>125);assert.ok(u<1e-8)
})
test('crowded footpaths avoid other walkers',()=>{
 for(const cfg of [{},{walkers:28,density:75,pace:1.35,gap:.75,seed:1}]){
  const sim=createSim(0,cfg)
  assert.equal(sim.people.length,sim.cfg.walkers+sim.cfg.shopWalkers)
  for(let i=0;i<60*60;i++){
   step(sim,pilot(sim))
   for(let p of sim.people){
    assert.ok(sim.people.every(a=>a.id<=p.id||!overlaps(p,a)))
    assert.ok(sim.cars.every(c=>!overlaps(c,p)))
   }
  }
 }
})
