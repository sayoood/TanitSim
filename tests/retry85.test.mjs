import test from 'node:test'
import {createSim,step} from '../src/sim.js'
import {keyboardSteer,keyboardCurbHint,keyboardHolding,keyboardMovedClear,keyboardRollStop,keyboardRetry} from '../src/keyboard.js'
import {armHit} from '../src/side-streets.js'
import assert from 'node:assert/strict'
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


function pinned(){
 const s=roll()
 for(let j=0;j<20;j++)key(s,0,1,0,true)
 for(let j=0;j<60;j++)key(s,1,0,0,true)
 assert.match(keyboardCurbHint(s),/Release accelerator/)
 for(let j=0;j<250;j++)key(s,0,1,0,true)
 return s
}
test('Q4 front tyre in reverse can retry alignment after missing the first cue',()=>{
 const s=pinned(),start=s.meters
 assert.ok(keyboardRetry(s))
 assert.equal(s.contacts,2)
 assert.match(keyboardCurbHint(s),/^Hold Z/)
 assert.equal(s.ego.steer,0)
 for(let tick=0;tick<40;tick++){
  const prev=s.ego.steer
  key(s,0,0,0,true,true)
  assert.ok(Math.abs(s.ego.steer-prev)<=1.55/60+1e-10)
  assert.equal(armHit(s.ego,-60,s.ego.steer),null)
  assert.equal(s.meters,start)
  assert.equal(s.ego.v,0)
 }
 assert.match(keyboardCurbHint(s),/Check behind.*W to back up/)
 for(let tick=0;tick<60;tick++)key(s,1,0,0,true)
 assert.equal(s.contacts,2)
 assert.ok(s.meters-start>2&&s.ego.v<0)
 assert.equal(keyboardRetry(s),false)
 assert.equal(keyboardCurbHint(s),'')
})
test('reverse retry cannot steer without Z or after a different impact',()=>{
 const s=pinned(),start=s.meters
 for(let j=0;j<320;j++)key(s,0,0,0,true)
 assert.equal(s.ego.steer,0)
 assert.equal(s.meters,start)
 for(const part of ['rear right','body']){
  s.impacts.at(-1).part=part
  assert.ok(!keyboardRetry(s))
  assert.doesNotMatch(keyboardCurbHint(s),/Hold Z/)
  assert.equal(keyboardSteer(s,0,true,true),0)
 }
 s.impacts.at(-1).part='front right'
 s.lastEvent='Vehicle contact'
 assert.equal(keyboardCurbHint(s),'')
 assert.equal(keyboardSteer(s,0,true,true),0)
})

function retry(first=514,brake=514,begin=54,duration=16){
 const s=createSim(0,{density:0,walkers:0,shopWalkers:0,circleCars:0,promenade:0,sideTraffic:0,bike:0,overhead:0,transit:0,egoModel:'q4'})
 for(let t=0;t<650;t++)key(s,t>=210&&t<398,t>=brake,+(t>=first&&t<first+31))
 const turn=()=>key(s,1,0,+(s.tick>=650+begin&&s.tick<650+begin+duration))
 while(s.tick<795&&!s.contacts)turn()
 for(let j=0;j<18;j++)turn()
 for(let j=0;j<60;j++)key(s,0,1)
 for(let j=0;j<20;j++)key(s,0,1,0,true)
 for(let j=0;j<60;j++)key(s,1,0,0,true)
 for(let j=0;j<230;j++)key(s,0,1,0,true)
 return s
}
for(const [name,args] of [['nearly exhausted steering hold',[]],['narrow alignment window',[514,519,54,22]]]){
 test('restarting the reverse arc after a '+name,()=>{
  const s=retry(...args),start=s.meters
  assert.ok(keyboardRetry(s))
  assert.equal(s.contacts,2)
  assert.match(keyboardCurbHint(s),/Hold Z/)
  for(let j=0;j<40;j++){
   const angle=s.ego.steer
   key(s,0,0,0,true,true)
   assert.ok(Math.abs(s.ego.steer-angle)<=1.55/60+1e-10)
   assert.equal(s.meters,start)
   assert.equal(armHit(s.ego,-60,s.ego.steer),null)
  }
  assert.match(keyboardCurbHint(s),/W to back up/)
  if(args.length)assert.ok(s.ego.steer>.291&&s.ego.steer<.301)
  for(let j=0;j<60;j++)key(s,1,0,0,true)
  assert.ok(s.meters-start>2)
  assert.equal(s.contacts,2)
 })
}
