// Perturb Q4 turning and reaction time. Keep real 60 Hz simulation dynamics.
// First screen without traffic, then replay selected cases in default traffic.
import {createSim,step} from '../src/sim.js'
import {keyboardSteer,keyboardCurbHint} from '../src/keyboard.js'
import {build} from '../src/build.js'
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
const tag=process.argv[2]
assert.match(tag,/^[a-z0-9-]+$/)
const braking=process.argv.includes('--brake')
const results=[],counts={},busy=process.argv.includes('--traffic')
const key=(s,gas,brake,axis,reverse=false,align=false)=>{
 const steer=keyboardSteer(s,axis,reverse,align)/Math.max(1,Math.abs(s.ego.v)*.123)
 step(s,{steer,throttle:+gas,brake:+brake,reverse})
}
const start=createSim(0,busy?{egoModel:'q4'}:{density:0,walkers:0,shopWalkers:0,circleCars:0,promenade:0,sideTraffic:0,bike:0,overhead:0,transit:0,egoModel:'q4'})
for(let t=0;t<495;t++)key(start,t>=210&&t<398,false,0)
const N=busy?8340:650
const poses=[]
const reference=busy?JSON.parse(await readFile('evidence/sweep83-'+(braking?'brake':'coast')+'-before.json')).results.filter(r=>r.contacts>r.atShift):null
for(const first of [504,508,511,514,518])for(const brake of [514,516,519,522,524]){
 const cases=reference?.filter(r=>r.first===first&&r.brake===brake)
 if(cases&&!cases.length)continue
 const base=structuredClone(start)
 for(let t=495;t<N;t++)key(base,false,t>=brake,+(t>=first&&t<first+31))
 const {x,z,h,v}=base.ego
 poses.push({first,brake,x,z,h,v,contacts:base.contacts})
 if(base.contacts||v!==0)continue
 for(const begin of [30,40,48,54,58,66,74,82,90]){
  for(const duration of [10,16,20,22,25,30,36,45,55]){
   if(cases&&!cases.some(r=>r.begin===begin&&r.duration===duration))continue
   const s=structuredClone(base)
   const obj={first,brake,begin,duration}
   if(busy)obj.actors={cars:s.cars.length,people:s.people.length}
   for(let j=0;j<145&&!s.contacts;j++)key(s,true,false,+(j>=begin&&j<begin+duration))
   const hit=s.impacts[0]
   if(!hit)obj.status='noContact'
   else if(hit.event!=='Side street curb')obj.status=hit.event
   else{
    const origin=s.meters,hitTick=s.tick
    obj.part=hit.part
    obj.hit=hitTick-N
    // Keep driver input active for up to 300 ms after the contact.
    for(let j=0;j<18;j++)key(s,true,false,+(s.tick-N>=begin&&s.tick-N<begin+duration))
    for(let j=0;j<60;j++)key(s,false,braking,0)
    // X is a stationary shift. Brake to rest before reading any instructions.
    for(let j=0;j<60&&s.ego.v!==0;j++)key(s,false,true,0)
    assert.equal(s.ego.v,0)
    const {v,x,z,h,steer}=s.ego
    Object.assign(obj,{v,x,z,h,steer})
    if(busy)for(let j=0;j<240;j++)key(s,false,true,0)
    const hint=keyboardCurbHint(s)
    const dir=hint.includes('Hold A')?-1:hint.includes('Hold D')?1:0
    const contacts=s.contacts
    for(let j=0;j<50;j++)key(s,false,false,dir,true,hint.includes('Hold Z'))
    const ready=keyboardCurbHint(s),prior=s.meters
    for(let j=0;j<60;j++)key(s,true,false,dir,true)
    obj.moved=s.meters-prior
    Object.assign(obj,{hint,ready,contacts:s.contacts,atShift:contacts,gear:s.ego.gear,
     movementBeforeThrottle:prior-origin,last:s.impacts.at(-1)?.event,guard:s.emergencyClamps})
    obj.status=obj.moved>2&&s.contacts===1?'clear':obj.moved>2?'repeat':obj.moved<.1?'pinned':'partial'
   }
   counts[obj.status]=(counts[obj.status]||0)+1
   results.push(obj)
  }
 }
}
console.log(build,poses.length,results.length,counts)
console.log('More contacts after selecting reverse',results.filter(r=>r.contacts>r.atShift).length)
await writeFile('evidence/sweep83-'+tag+'.json',JSON.stringify({build,busy,braking,poses,counts,results}))
