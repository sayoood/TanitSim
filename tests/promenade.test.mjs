import test from 'node:test'
import assert from 'node:assert/strict'
import {createSim,step,pilot,overlaps,navigation,norm,wrap,DT} from '../src/sim.js'
import {boulevard,localize,laneCentre,span,along,inArc} from '../src/promenade.js'
import {Recording,camera} from '../src/data.js'
test('promenade has invertible lane geometry and metre-based speeds in both directions',()=>{
 for(let u=0;u<=span;u+=.439){
  for(const flow of [-1,1]){
   const l=flow*laneCentre(u,1)
   const {x,z,h}=boulevard(u,l),loc=localize(x,z)
   assert.ok(Math.abs(loc.u-u)<1e-8&&Math.abs(loc.lateral-l)<1e-8)
   const p=along(u,flow,1,13,DT)
   if(inArc(u)===inArc(p.u))assert.ok(Math.abs(Math.hypot(p.x-x,p.z-z)/DT-13)<.001)
   assert.ok(Math.abs(wrap(h-loc.tangent))<1e-8)
  }
 }
})
test('reengagement from the opposite carriageway follows its own traffic',()=>{
 const sim=createSim(8,{density:0,walkers:0,sideTraffic:0,promenade:0,transit:0})
 const u=179,lateral=-laneCentre(u,1),p=boulevard(u,lateral)
 const e=sim.ego
 Object.assign(e,p,{u,lateral,d:p.x,s:norm(-p.z),h:-Math.PI/2})
 const nav=navigation(e.s,e)
 assert.ok(Math.abs(nav.distance-179)<.001)
 assert.equal(nav.next,'Market junction')
 for(let i=0;i<60*39;i++)step(sim,pilot(sim))
 assert.equal(sim.contacts,0)
 assert.equal(e.u,null)
 assert.ok(e.z<77)
})
test('pedestrian spawn spacing, sidewalk arc velocity and bus schedules',()=>{
 for(let seed=1;seed<=64;seed++){
  const sim=createSim(8,{walkers:28,seed})
  for(const p of sim.people)assert.ok(sim.people.every(a=>a===p||!overlaps(p,a)))
 }
 const sim=createSim(8,{walkers:28,promenade:0,density:0,sideTraffic:0})
 const prev=sim.people.map(a=>[a.x,a.z])
 for(let i=0;i<900;i++){
  step(sim,pilot(sim))
  for(const [j,p] of sim.people.entries())if(p.u!=null){
   const [x,z]=prev[j]
   assert.ok(Math.abs(Math.hypot(p.x-x,p.z-z)/DT-p.v)<.005)
   prev[j]=[p.x,p.z]
  }
 }
 for(const bus of sim.cars.filter(c=>c.kind==='bus')){
  assert.ok(bus.wait>0)
  assert.ok(Math.abs((bus.flow>0?bus.u:span-bus.u)-274)<.07)
 }
})
test('single clip budget includes dense ground truth and pending frames',()=>{
 const sim=createSim(8,{walkers:28,density:75,sideTraffic:5,promenade:48})
 const rec=new Recording(sim,[camera()],'Manual',[])
 rec.bytes=160*1024**2-28000
 assert.ok(!rec.full)
 rec.push(sim,{},null,{})
 assert.ok(rec.full)
 rec.bytes=224*1024**2-28000
 assert.ok(!rec.accepts([]))
})
