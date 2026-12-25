import test from 'node:test'
import assert from 'node:assert/strict'
import {createSim,step} from '../src/sim.js'
import {keyboardSteer,keyboardCurbHint,keyboardHolding,keyboardMovedClear,keyboardRollStop} from '../src/keyboard.js'
import {armHit} from '../src/side-streets.js'
function key(s,gas=0,brake=0,axis=0,reverse=false,align=false){
 const steer=keyboardSteer(s,axis,reverse,align)/Math.max(1,Math.abs(s.ego.v)*.123)
 step(s,{steer,throttle:+gas,brake:+brake,reverse})
}
function roll(first=514,brake=519,begin=48,duration=25){
 const s=createSim(0,{density:0,walkers:0,shopWalkers:0,circleCars:0,promenade:0,sideTraffic:0,bike:0,overhead:0,transit:0,egoModel:'q4'})
 for(let t=0;t<650;t++)key(s,t>=210&&t<398,t>=brake,+(t>=first&&t<first+31))
 assert.equal(s.contacts,0)
 const turn=()=>key(s,1,0,+(s.tick>=650+begin&&s.tick<650+begin+duration))
 while(s.tick<795&&!s.contacts)turn()
 assert.equal(s.impacts[0].part,'front right')
 const origin=s.meters
 for(let j=0;j<18;j++)turn()
 for(let j=0;j<60;j++)key(s,0,1)
 assert.equal(s.ego.v,0)
 assert.ok(s.meters-origin>.12)
 assert.equal(s.contacts,1)
 assert.ok(keyboardRollStop(s))
 assert.ok(!keyboardMovedClear(s))
 assert.equal(s.ego.steer,0)
 return s
}
test('glancing contact followed by forward roll retains opt-in guidance beyond the toast timeout',()=>{
 const s=roll(),unchanged=roll()
 const origin=s.meters
 for(let i=0;i<350;i++)key(s)
 assert.match(keyboardCurbHint(s),/X for reverse.*Hold Z/)
 for(let i=0;i<25;i++){
  key(s,0,0,0,false,true)
  key(unchanged,0,0,0,true)
 }
 assert.equal(s.ego.steer,0)
 for(let i=0;i<30;i++){
  const prev=s.ego.steer
  key(s,0,0,0,true,true)
  assert.ok(Math.abs(s.ego.steer-prev)<=1.55/60+1e-10)
  assert.equal(armHit(s.ego,-60,s.ego.steer),null)
  assert.equal(s.meters,origin)
 }
 assert.match(keyboardCurbHint(s),/W to back up/)
 assert.ok(keyboardHolding(s))
 for(let i=0;i<60;i++){
  key(s,1,0,0,true)
  key(unchanged,1,0,0,true)
 }
 assert.equal(s.contacts,1)
 assert.ok(s.meters-origin>2)
 assert.equal(unchanged.contacts,2)
 assert.ok(unchanged.meters-origin<.02)
 assert.ok(keyboardMovedClear(s))
 assert.equal(keyboardCurbHint(s),'')
})
test('after roll, a full-lock reverse asks the driver to keep holding the steering key',()=>{
 const s=roll(511,524,30,22),start=s.meters
 assert.match(keyboardCurbHint(s),/Hold D/)
 for(let i=0;i<35;i++)key(s,0,0,1,true)
 assert.equal(s.meters,start)
 assert.equal(s.ego.steer,.57)
 assert.match(keyboardCurbHint(s),/Keep holding D/)
 for(let i=0;i<60;i++)key(s,1,0,1,true)
 assert.ok(s.meters-start>2)
 assert.equal(s.contacts,1)
 assert.equal(keyboardRollStop(s),false)
})
test('a different contact or active steering cancels the optional alignment',()=>{
 const s=roll()
 for(let i=0;i<12;i++)key(s,0,0,0,true,true)
 assert.ok(keyboardHolding(s))
 key(s,0,0,-1,true,true)
 assert.equal(keyboardHolding(s),false)
 s.lastEvent='Vehicle contact'
 assert.equal(keyboardRollStop(s),false)
 assert.equal(keyboardCurbHint(s),'')
 assert.equal(keyboardSteer(s,0,true,true),0)
})
