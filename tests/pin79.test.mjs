import test from 'node:test'
import assert from 'node:assert/strict'
import {createSim,step} from '../src/sim.js'
import {keyboardSteer,keyboardCurbHint,keyboardHolding} from '../src/keyboard.js'
import {armHit} from '../src/side-streets.js'
import {manualSample} from '../src/manual.js'

function key(s,axis=0,reverse=false,align=false,gas=false,brake=false){
 const steer=keyboardSteer(s,axis,reverse,align)/Math.max(1,Math.abs(s.ego.v)*.123)
 const u={steer,throttle:+gas,brake:+brake,reverse}
 step(s,u)
 return u
}
function approach(release){
 const s=createSim(0,{density:0,walkers:0,shopWalkers:0,circleCars:0,promenade:0,sideTraffic:0,bike:0,overhead:0,transit:0,egoModel:'q4'})
 for(let t=0;t<650;t++)key(s,+(t>=511&&t<542),false,false,t>=210&&t<398,t>=519)
 for(let t=0;t<150&&!s.contacts;t++)key(s,+(t>=54&&t<74),false,false,t<release)
 assert.equal(s.contacts,1)
 assert.equal(s.impacts[0].part,'rear right')
 assert.match(keyboardCurbHint(s),/Hold Z/)
 return s
}
test('intermediate alignment at both verified rear tire stops is opt-in and does not apply power',()=>{
 for(const release of [76,150]){
  const s=approach(release),v=s.ego,start=v.steer,origin=s.meters
  const stuck=structuredClone(s)
  for(const a of [s,stuck]){
   for(let i=0;i<60;i++)key(a,0,false,true)
   for(let i=0;i<10;i++)key(a,0,true)
   assert.ok(Math.abs(a.ego.steer-start)<1e-12)
  }
  for(let i=0;i<20;i++){
   const prev=v.steer,u=key(s,0,true,true)
   assert.ok(Math.abs(v.steer-prev)<=1.55/60+1e-10)
   assert.equal(v.v,0);assert.equal(s.meters,origin)
   assert.equal(armHit(v,-60,v.steer),null)
   if(!i){manualSample(s,u,'keyboard');assert.equal(s.actions[0].steer,u.steer)}
  }
  assert.ok(v.steer>start&&v.steer<.57)
  assert.match(keyboardCurbHint(s),/W to back up/)
  const ready=v.steer
  for(let i=0;i<60;i++){
   key(stuck,0,true,false,true)
   key(s,0,true,false,true)
   assert.ok(Math.abs(ready-v.steer)<1e-9)
   assert.equal(armHit(v,-60,v.steer),null)
  }
  assert.ok(stuck.meters-origin<.1)
  assert.ok(s.meters-origin>2);assert.equal(s.contacts,1)
  for(let i=0;i<40;i++)key(s,0,true,false,false,true)
  key(s)
  assert.equal(v.gear,1);assert.equal(v.v,0);assert.equal(keyboardHolding(s),false)
 }
})
test('keyboard override cancels alignment and Z alone has no effect on a clear street',()=>{
 const s=approach(76)
 key(s,0,true)
 assert.equal(key(s,-1,true,true).steer,-1)
 assert.equal(keyboardHolding(s),false)
 const normal=createSim(0,{egoModel:'q4'})
 assert.equal(key(normal,0,true,true).steer,0)
 assert.equal(key(normal,0,true,true).steer,0)
 assert.equal(keyboardCurbHint(normal),'')
})

test('a short failed reverse can still be recovered without a gear cycle',()=>{
 const s=approach(76)
 for(let i=0;i<60;i++)key(s)
 for(let i=0;i<10;i++)key(s,0,true)
 for(let i=0;i<60;i++)key(s,0,true,false,true)
 assert.equal(s.contacts,2)
 assert.equal(s.impacts.at(-1).part,'front right')
 const origin=s.meters
 assert.match(keyboardCurbHint(s),/Hold Z/)
 for(let i=0;i<20;i++)key(s,0,true,true)
 assert.equal(s.meters,origin)
 assert.match(keyboardCurbHint(s),/W to back up/)
 for(let i=0;i<60;i++)key(s,0,true,false,true)
 assert.ok(s.meters-origin>2);assert.equal(s.contacts,2)
})
