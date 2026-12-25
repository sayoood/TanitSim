import test from 'node:test'
import assert from 'node:assert/strict'
import {createSim,step,pilot,at,overlaps,wrap,zones} from '../src/sim.js'
import {variant,dimensions} from '../src/catalog.js'
import {objectHit,meetingPath} from '../src/encounters.js'
import {crossingBars,paintLayer} from '../src/carriageway.js'
import {actorsAt} from '../src/labels.js'
const cfg={workCrew:true,egoModel:'q4',smoothTraffic:true,walkers:0,shopWalkers:0,sideTraffic:0,density:0,circleCars:0,promenade:0,overhead:0,transit:0}
const coast={throttle:0,steer:0,brake:0}
test('87 • keep the double centre and merge paint clear of crossings and the single-file section',()=>{
 assert.equal(crossingBars.length,15)
 assert.ok(crossingBars.every(x=>Math.abs(x)+.25<7.5))
 assert.ok(crossingBars.slice(1).every((x,i)=>x-crossingBars[i]>=.99))
 assert.match(paintLayer,/crossGap>13\.12/)
 assert.match(paintLayer,/station-oneLane/)
 assert.match(paintLayer,/edgeU=stripSpan-lateral/)
})
test('87 • crew walks both ways behind the taper and clears equipment',()=>{
 const s=createSim(1,cfg)
 const people=s.people.filter(p=>p.site)
 assert.equal(people.length,3)
 assert.ok(!createSim(1,{...cfg,workCrew:false}).people.some(a=>a.site))
 const seen=new Set(),turn=new Set()
 for(let i=0;i<2700;i++){
  const before=people.map(a=>[a.h,a.s])
  step(s,coast)
  for(const [j,p] of people.entries()){
   assert.ok(Math.abs(wrap(p.h-before[j][0]))<.038)
   assert.ok(Math.abs(p.s-before[j][1])<=1.27/60)
   assert.equal(p.ground,.006)
   assert.ok(dimensions[variant(p.kind,p.id)])
   assert.ok(p.d>4.91&&p.d<6.56)
   assert.ok(p.s<331||p.s>341&&p.s<392)
   if(p.v>.7)seen.add(p.id)
   if(p.inspect>.95)turn.add(p.id)
  }
 }
 assert.equal(seen.size,3);assert.equal(turn.size,3)
})
test('87 • physical taper hits the cone and reverse disengages',()=>{
 const sim=createSim(1,cfg)
 const e=sim.ego
 Object.assign(e,at(305,5.84),{s:305,d:5.84,v:2})
 for(let i=0;i<90&&!sim.contact;i++)step(sim,{...coast,throttle:.4})
 assert.equal(sim.event,'Work cone')
 const stop=e.s
 for(let i=0;i<60;i++)step(sim,{...coast,reverse:true,throttle:.45})
 assert.ok(!sim.contact&&e.s<stop-.6)
})
for(const [zone,meeting,required] of [[15,0,'ego yields'],[15,1,'oncoming yields'],[15,2,'ego yields'],
 [16,0,'child approaching'],[17,0,'marching'],[18,0,'falling'],[19,0,'obstructed']]){
 test('87 • '+zones[zone].name+' / '+required+' / '+meeting,()=>{
  const sim=createSim(zone,{...cfg,meeting}),ev=sim.encounter
  const states=new Set()
  let closest=Infinity,low=Infinity
  const ticks=zone===15?1740:zone===17?1830:zone===16?1590:600
  for(let i=0;i<ticks;i++){
   step(sim,pilot(sim));states.add(ev.phase)
   assert.equal(sim.contacts,0)
   if(zone===15){
    const c=sim.cars.find(c=>c.id===8830)
    const gap=Math.hypot(c.x-sim.ego.x,c.z-sim.ego.z)
    closest=Math.min(closest,gap)
    assert.ok(!sim.objects.some(a=>overlaps(c,a)))
    if(Math.abs(ev.station-sim.ego.s)<7)assert.ok(Math.abs(sim.ego.d)<.34)
   }
   for(const a of sim.objects)low=Math.min(low,a.ground)
   if(i%30===0)for(const t of actorsAt({},sim).tracks)assert.ok(Number.isFinite(t.vx+t.vy))
  }
  assert.ok(states.has(required));assert.equal(ev.phase,'released')
  assert.ok(sim.ego.v>1)
  if(zone===15){assert.ok(closest>2.65&&closest<3.65);assert.ok(sim.ego.s>ev.station+24)}
  if(zone>=18)assert.ok(low>=0&&low<.01)
 })
}
test('87 • surrender unused priority when the manual driver hesitates',()=>{
 const s=createSim(15,{...cfg,meeting:1})
 for(let i=0;i<60*28;i++)step(s,coast)
 assert.ok(Math.abs(s.ego.s-zones[15].s)<1e-8)
 assert.equal(s.meters,0)
 assert.equal(s.encounter.phase,'released')
 assert.equal(s.contacts,0)
 assert.equal(meetingPath(s,s.encounter.station),0)
})
test('87 • an overhead wheel only contacts at car height',()=>{
 const s=createSim(19,cfg),wheel=s.objects[0]
 const e={...s.ego,...at(wheel.s,wheel.d)}
 assert.equal(objectHit(s,e,overlaps),undefined)
 wheel.ground=.006
 assert.equal(objectHit(s,e,overlaps).id,8872)
})

test('87.1 • a second wave from both directions clears the same single lane',()=>{
 const sim=createSim(15,{density:0,walkers:0,shopWalkers:0,circleCars:0,promenade:0,sideTraffic:0,transit:0,smoothTraffic:true,egoModel:'q4'})
 const ev=sim.encounter,mid=ev.station
 let s=mid+199
 Object.assign(sim.ego,at(s,1.52),{s,d:1.52})
 ev.owner='clear';ev.phase='released'
 const car=sim.cars.find(c=>c.id===8830)
 sim.cars=[]
 for(let j of [0,1,2])for(const dir of [1,-1]){
  const s=mid-dir*(57+25*j),d=dir*1.52
  const q={...car,...at(s,d),d,s,dir,track:dir<0?-2:0,id:200+sim.cars.length,v:7}
  if(dir<0)q.h+=Math.PI
  delete q.meeting;sim.cars.push(q)
 }
 const owned=new Set()
 for(let i=0;i<60*90;i++){
  step(sim,{throttle:0,brake:0,steer:0})
  const inside=sim.cars.filter(c=>Math.abs(mid-c.s)<26)
  if(inside.length>1)throw Error('Multiple at '+i)
  if(inside[0]){
   const c=inside[0]
   if(c.id!==ev.permit)throw Error('No priority '+c.id+' '+ev.permit)
   if(sim.objects.some(o=>overlaps(c,o)))throw Error('Barrier '+c.id)
   owned.add(c.id)
  }
 }
 assert.equal(owned.size,6)
 assert.equal(sim.emergencyClamps,0)
 assert.ok(sim.cars.every(c=>c.dir*(c.s-mid)>28))
})
