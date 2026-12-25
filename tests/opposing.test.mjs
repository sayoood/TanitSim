import test from 'node:test'
import assert from 'node:assert/strict'
import {at,createSim,opposingRoom,step} from '../src/sim.js'

const hold={brake:1,throttle:0,steer:0}
function scene({x=.38,heading=-.15,speed=8,distance=22,kind='car'}={}){
 const s=createSim(0,{oncoming:'anticipate',density:0,walkers:0,shopWalkers:0,sideTraffic:0,promenade:0,transit:0,overhead:0,circleCars:0,bike:0})
 Object.assign(s.ego,at(100,x),{s:100,d:x,h:heading,v:0})
 const a={...at(100+distance,-1.85),s:100+distance,d:-1.85,v:speed,dir:-1,track:-2,id:9,kind,h:Math.PI}
 s.cars=[a]
 return {s,a}
}
test('opposing traffic sees the angled vehicle footprint, then releases when clear',()=>{
 for(const kind of ['car','truck'])for(const speed of [3,6,9,12]){
  const {s,a}=scene({kind,speed,distance:32})
  assert.ok(Number.isFinite(opposingRoom(a,s.ego)))
  let peak=0
  for(let i=0;i<650;i++){
   const prev=a.v
   step(s,hold)
   peak=Math.max(peak,(prev-a.v)*60)
  }
  assert.ok(peak<=4.2,kind+' peak '+peak)
  assert.ok(a.v<.001&&a.brake)
  assert.ok(a.s>106&&a.s<109)
  assert.equal(s.emergencyClamps,0)
  assert.equal(s.contacts,0)
  Object.assign(s.ego,at(100,1.85),{s:100,d:1.85,h:0})
  assert.equal(opposingRoom(a,s.ego),Infinity)
  for(let i=0;i<260;i++)step(s,hold)
  assert.ok(a.s<99)
  assert.equal(s.emergencyClamps,0)
  assert.equal(s.contacts,0)
 }
})
test('unobstructed opposing lane has no speed penalty',()=>{
 const A=scene({x:1.85,heading:0}),B=scene({x:1.85,heading:0})
 A.s.cfg.oncoming='legacy'
 for(let i=0;i<182;i++){
  step(A.s,hold);step(B.s,hold)
  assert.equal(A.a.v,B.a.v)
  assert.equal(A.a.s,B.a.s)
 }
})
test('the approach check ignores vehicles behind and unrelated side roads',()=>{
 const {s,a}=scene()
 s.ego.u=100
 assert.equal(opposingRoom(a,s.ego),Infinity)
 delete s.ego.u
 a.s=75
 assert.equal(opposingRoom(a,s.ego),Infinity)
})

test('a stopped car across the lane is detected on both sides of the former heading cutoff',()=>{
 for(const heading of [-.64,-.65,-Math.PI/2,Math.PI/2,Math.PI]){
  const {s,a}=scene({heading,distance:32})
  assert.ok(Number.isFinite(opposingRoom(a,s.ego)))
  for(let i=0;i<500;i++)step(s,hold)
  assert.ok(a.v<1e-8)
  assert.equal(s.emergencyClamps,0)
  assert.equal(s.contacts,0)
 }
})
test('a moving target cannot trigger an instantaneous stop on a free stretch',()=>{
 for(const [x,distance] of [[1.4,42],[1,24]]){
  const {s,a}=scene({x,distance,speed:9,heading:-.04})
  s.ego.v=12
  for(let i=0;i<150;i++){
   const prior=a.v
   step(s,{steer:0,brake:0,throttle:.031})
   assert.ok(prior-a.v<=.120001)
  }
  assert.equal(s.emergencyClamps,0)
  assert.equal(s.contacts,0)
 }
})
