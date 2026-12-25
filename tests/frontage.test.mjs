import test from 'node:test'
import assert from 'node:assert/strict'
import {createSim,footHeight,step,pilot,wrap,overlaps,at,crosses,DT} from '../src/sim.js'
import {halfWidth} from '../src/promenade.js'
import {Recording,unpack,camera} from '../src/data.js'
import {variant} from '../src/catalog.js'
import {wardrobeFor} from '../src/pedestrians.js'
test('window shoppers slow down, turn in place and remain in the furniture-free band',()=>{
 const s=createSim(9,{shopWalkers:36,seed:4381})
 const active=s.people.filter(p=>p.shop!=null)
 assert.equal(active.length,36)
 for(const p of active){
  const neighbors=active.filter(a=>p.shop===a.shop&&p.side===a.side)
  assert.equal(new Set(neighbors.map(a=>a.id%6)).size,6)
 }
 const waits=new Set(),moved=new Set()
 for(let n=0;n<1950;n++){
  const prev=active.map(p=>[p.x,p.z,p.h])
  step(s,pilot(s))
  for(const [i,p] of active.entries()){
   const [x,z,h]=prev[i]
   assert.ok(Math.abs(Math.hypot(p.x-x,p.z-z)/DT-p.v)<1e-6)
   assert.ok(Math.abs(wrap(p.h-h))<=3.10001*DT)
   const gap=(p.z-at(crosses[p.shop]).z)*p.side-(p.shop===0?7.5:halfWidth(p.x))
   assert.ok(gap>=2.69&&gap<=3.09&&p.x>=32.14&&p.x<(p.shop===0?96:116))
   assert.ok(p.x>=p.low-1e-6&&p.x<=p.high+1e-6)
   if(p.pause&&p.v===0&&Math.abs(Math.cos(p.h)+p.side)<.001)waits.add(p.id)
   if(p.v>.52)moved.add(p.id)
   assert.ok(!s.people.some(a=>a!==p&&overlaps(a,p)))
   assert.ok(!s.cars.some(a=>overlaps(a,p)))
  }
 }
 assert.equal(waits.size,36);assert.equal(moved.size,36)
})
test('new tracks are captured at identical poses through recording and import',async()=>{
 const s=createSim(9),r=new Recording(s,[camera()],'Route pilot',[])
 assert.equal(createSim(8,{walkers:0,shopWalkers:0}).people.length,0)
 for(let i=0;i<36;i++){
  if(i%3===0)r.push(s,{},null,{})
  step(s,pilot(s))
 }
 const {meta}=await unpack(await r.zip('test'))
 const replay=createSim(meta.zone,meta.config)
 for(const f of meta.frames){
  while(replay.tick<f.tick)step(replay,pilot(replay))
  assert.equal(f.people.filter(a=>a.shop!=null).length,20)
  for(const p of f.people.filter(a=>a.shop!=null)){
   const look=wardrobeFor(p.id,meta.config).appearance
   assert.equal(p.appearance,look)
   assert.equal(meta.variants[p.id],look??variant(p.kind,p.id))
   assert.deepEqual(p,replay.people.find(q=>q.id===p.id))
  }
 }
})
test('a shopper holds position before an occupied footprint',()=>{
 const s=createSim(9,{density:0,shopWalkers:1,walkers:0,transit:0,promenade:0,sideTraffic:0})
 const p=s.people[0]
 Object.assign(s.ego,{x:p.x+p.dir*2.731,h:p.h,z:p.z})
 const before={x:p.x,z:p.z}
 step(s,{steer:0,throttle:0,brake:1})
 assert.equal(p.x,before.x);assert.equal(p.z,before.z);assert.equal(p.v,0)
})
test('pavement and road levels are recorded for pedestrians on both axes',()=>{
 const s=createSim(0)
 for(const p of s.people.filter(a=>a.crossing)){
  // Crossing starts are now 29 cm up the lowered landing, not on a full curb.
  assert.ok(Math.abs(p.ground-.04121681465)<.00001)
  assert.ok(footHeight({...p,d:11.4})>.145)
  assert.ok(footHeight({...p,d:10.45})>p.ground)
  assert.equal(footHeight({...p,d:5}),.018)
  assert.equal(footHeight({...p,d:11.81,s:p.base}),.027)
  assert.ok(footHeight({...p,d:-11.81,s:p.base+12})>.14)
 }
 for(let i=0;i<620;i++){
  step(s,pilot(s))
  for(const p of s.people)assert.equal(p.ground,footHeight(p))
 }
})
