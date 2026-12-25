import test from 'node:test'
import assert from 'node:assert/strict'
import {createSim,step,pilot,zones} from '../src/sim.js'
import {distance,H,Z,garageZone,tasks,platform,rampSurface,planGarage} from '../src/garage.js'
import {validateControl,observation,Recording} from '../src/data.js'
import {createFlow,template} from '../src/flow.js'
import {measures,metricsCSV} from '../src/analysis.js'
import {actorsAt} from '../src/labels.js'
const start=(parkingTask,extra={})=>createSim(garageZone,{parkingTask,egoModel:'q4',...extra})
test('all Q4 parking manoeuvres settle inside the correct bay at the target deck',()=>{
 assert.equal(zones[garageZone].name,'Tanit Garage')
 assert.equal(tasks.length,15)
 for(const [index,job] of tasks.entries()){
  const s=start(index),e=s.ego
  let grade=0,reverse=false
  for(let i=0;i<1200;i++){
   step(s,pilot(s))
   reverse||=e.v<0
   grade=Math.max(grade,Math.abs(e.parking.grade))
   assert.ok(e.parking.clearance>0,job.name)
  }
  assert.equal(reverse,!!job.reverse,job.name)
  assert.equal(e.parking.level,s.garage.goal.level+1)
  assert.equal(s.contacts,0,job.name)
  assert.equal(e.parking.parked,1,job.name)
  assert.ok(e.parking.distance<.025&&Math.abs(e.parking.angle)<.2&&Math.abs(e.v)<.001)
  assert.equal(grade>.14,!!job.ramp)
 }
})
test('ramps have smooth transitions and two closed ends',()=>{
 const r=z=>rampSurface(z).y
 for(let z=-14;z<=14;z+=.125){
  const slope=(r(z-.001)-r(z+.001))/.002
  assert.ok(Math.abs(slope-rampSurface(z).slope)<.00002)
 }
 assert.equal(r(14),0);assert.ok(Math.abs(r(-14)-H)<1e-8)
 assert.equal(platform({x:15.4,z:Z-14,h:0},{y:0}),null)
 assert.equal(platform({x:15.4,z:Z+14,h:0},{y:2*H}),null)
 const g=planGarage(12)
 assert.deepEqual(g.barriers.filter(b=>b.kind==='ramp end').map(b=>b.level),[0,2])
 assert.throws(()=>planGarage(-1))
})
test('oriented footprints and real stops at walls permit backing away',()=>{
 const a={x:0,z:0,w:2,l:4,h:0}
 assert.equal(distance(a,{...a,x:2}),0)
 assert.ok(Math.abs(distance(a,{...a,x:3.2,h:Math.PI/2})-.2)<1e-7)
 const s=start(0),gas={steer:0,brake:0,throttle:.4}
 for(let k=0;k<600&&!s.contact;k++)step(s,gas)
 assert.equal(s.contacts,1);assert.match(s.event,/wall/)
 const stopped=s.ego.z
 assert.ok(stopped>Z-25+2.29)
 for(let k=0;k<60;k++)step(s,{...gas,reverse:true})
 assert.ok(s.ego.z>stopped+.3);assert.equal(s.contact,false)
})
test('crossing pedestrian transfers support while the parking pilot waits',()=>{
 const s=start(4)
 for(let i=0;i<170;i++)step(s,pilot(s))
 assert.ok(s.people[0].stride>10&&s.people[0].walk===1)
 assert.equal(s.meters,0)
 for(let i=0;i<370;i++)step(s,pilot(s))
 assert.ok(s.meters>1)
 assert.equal(s.people[0].walk,0)
})
test('external controls keep gear explicit and preserve signed target coordinates',()=>{
 const s=start(0)
 const p=observation(s,{},[]).parking
 assert.equal(p.action,'reverse')
 assert.ok(p.target.forward_m<0&&p.target.right_m>0&&p.target.yaw_right_rad<0)
 const c={tick:0,steer:0,brake:0,throttle:.2,reverse:true}
 step(s,validateControl(c,0))
 assert.equal(s.ego.gear,-1)
 assert.throws(()=>validateControl({...c,reverse:1},0))
 assert.throws(()=>validateControl(c,1))
 assert.ok(!('parking' in observation(createSim(0),{},[])))
})
test('parking graph, replay metrics, labels and CSV separate stacked decks',()=>{
 const s=start(9),g=createFlow(template('Parking'),0)
 for(let t=0;t<720;t++){step(s,pilot(s));g.sample(s,{})}
 assert.equal(g.count,120)
 assert.equal(g.latest.get('n2').data.parked,1)
 const ids=s.cars.filter(c=>c.level===2).map(c=>c.id)
 const others=s.cars.filter(c=>c.level!==2)
 others[0].x=s.ego.x;others[0].z=s.ego.z
 assert.equal(g.latest.get('n3').data.count,ids.length)
 const rec=new Recording(s,[],'Parking pilot',[])
 rec.push(s,{},null,{})
 const f=rec.meta.frames[0],row=measures(rec.meta)(f)
 assert.ok(row.clearance>0&&ids.includes(row.nearest))
 assert.equal(row.deck,3);assert.equal(row.middle,null)
 assert.ok(actorsAt(rec.meta,f).tracks.every(a=>ids.includes(a.id)))
 assert.match(metricsCSV([row]),/parking_clearance_m/)
})
