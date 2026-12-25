// Deterministic keyboard sweep at the same stopped pose. No traffic in this test.
import {step,createSim} from '../src/sim.js'
import {keyboardSteer,keyboardCurbHint} from '../src/keyboard.js'
import {armHit,shortArm} from '../src/side-streets.js'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const empty={density:0,walkers:0,shopWalkers:0,circleCars:0,promenade:0,sideTraffic:0,bike:0,overhead:0,transit:0,egoModel:'q4'}
const act=(s,gas,brake,steer,reverse=false)=>step(s,{steer:steer/Math.max(1,Math.abs(s.ego.v)*.123),brake:+brake,throttle:+gas,reverse})
const sim=createSim(0,empty)
for(let t=0;t<650;t++)act(sim,t>=210&&t<398,t>=519,+(t>=511&&t<542))
const rows=[]
function attempt(initial,modern,key=0){
 const s=structuredClone(initial)
 const origin=s.meters,contacts=s.contacts
 for(let t=0;t<95;t++){
  const rev=t>=35
  const steer=modern?keyboardSteer(s,key,rev):key
  act(s,rev,0,steer,rev)
  assert.equal(armHit(s.ego,shortArm(s.ego),s.ego.steer),null)
  assert.ok(Math.abs(s.ego.v)<=4.3)
 }
 return {distance:s.meters-origin,contacts:s.contacts-contacts,speed:s.ego.v}
}
for(let start=0;start<=104;start+=2)for(let len=12;len<=54;len+=3){
 const s=structuredClone(sim)
 for(let t=0;t<150&&!s.contacts;t++)act(s,1,0,+(t>=start&&t<start+len))
 const row={start,len}
 rows.push(row)
 if(!s.contacts)continue
 const hit=s.impacts[0]
 const {x,z,steer,h}=s.ego
 const old=attempt(s,false),updated=attempt(s,true)
 const hint=keyboardCurbHint(s)
 const key=hint.includes('Hold D')?1:hint.includes('Hold A')?-1:0
 const guided=key?attempt(s,true,key):updated
 Object.assign(row,{x,z,steer,h,hit:hit.event,part:hit.part,old,updated,hint,key,guided})
}
const impact=rows.filter(a=>a.hit)
const report={tested:rows.length,contacts:impact.length,turnHint:impact.filter(a=>a.key).length}
for(const k of ['old','updated','guided']){
 const outcomes=impact.map(a=>a[k])
 report[k]={zero:outcomes.filter(a=>a.distance===0).length,
  underMetre:outcomes.filter(a=>a.distance<1).length,
  secondContact:outcomes.filter(a=>a.contacts>0).length,
  min:Math.min(...outcomes.map(a=>a.distance))}
}
console.log(report)
console.log(impact.filter(a=>a.guided.distance<1).slice(0,1))
await writeFile('evidence/sweep73.json',JSON.stringify({report,rows}))
assert.equal(impact.filter(a=>a.old.distance>=1&&a.updated.distance<1).length,0)
assert.equal(report.updated.zero,0)
assert.equal(report.guided.underMetre,0)
assert.equal(report.guided.secondContact,0)
assert.ok(report.guided.min>2)
assert.equal(report.old.zero,24)
assert.equal(report.contacts,704)
