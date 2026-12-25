// Independent Q4 curb-hint exercise at Central Boulevard. Vary the timing
// of one D press from the same crossing rest pose, with clear surroundings.
import {createSim,step} from '../src/sim.js'
import {keyboardSteer,keyboardCurbHint} from '../src/keyboard.js'
import {armHit} from '../src/side-streets.js'
import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
const key=(s,gas,brake,axis,reverse=false,align=false)=>{
 const steer=keyboardSteer(s,axis,reverse,align)/Math.max(1,Math.abs(s.ego.v)*.123)
 step(s,{steer,throttle:+gas,brake:+brake,reverse})
}
const start=createSim(0,{density:0,walkers:0,shopWalkers:0,circleCars:0,promenade:0,sideTraffic:0,bike:0,overhead:0,transit:0,egoModel:'q4'})
for(let t=0;t<650;t++)key(start,t>=210&&t<398,t>=519,+(t>=511&&t<542))
assert.equal(start.contacts,0)
assert.ok(Math.abs(start.meters-53.32832)<.00001)
const results=[],counts={}
for(let begin=35;begin<=90;begin++)for(let duration=6;duration<=39;duration++){
 const s=structuredClone(start)
 for(let t=0;t<145&&!s.contacts;t++)key(s,true,false,+(t>=begin&&t<begin+duration))
 const obj={begin,duration}
 const hit=s.impacts[0]
 if(!hit)obj.status='noContact'
 else if(hit.event!=='Side street curb'||hit.part==='body')obj.status=hit.event
 else{
  const {x,z,h,steer}=s.ego
  const origin=s.meters
  const hint=keyboardCurbHint(s)
  const dir=hint.includes('Hold A')?-1:hint.includes('Hold D')?1:0
  for(let t=0;t<60;t++)key(s,false,false,0)
  for(let t=0;t<50;t++)key(s,false,false,dir,true,hint.includes('Hold Z'))
  for(let t=0;t<60;t++)key(s,true,false,dir,true)
  obj.moved=s.meters-origin
  Object.assign(obj,{x,z,h,steer,hint,part:hit.part,contacts:s.contacts,gear:s.ego.gear})
  obj.status=!hint.includes('behind')&&!hint.includes('Hold Z')?'noAdvice':obj.moved>2&&s.contacts===1?'clear':obj.moved<.1?'pinned':'partial'
  assert.equal(armHit(s.ego,-60,s.ego.steer),null)
 }
 counts[obj.status]=(counts[obj.status]||0)+1
 results.push(obj)
}
console.log(counts,results.filter(r=>['pinned','partial','noAdvice'].includes(r.status)).slice(0,3))
await writeFile('evidence/sweep79.json',JSON.stringify({counts,results}))
