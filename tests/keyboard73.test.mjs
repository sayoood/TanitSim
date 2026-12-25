import test from 'node:test'
import assert from 'node:assert/strict'
import {createSim,step} from '../src/sim.js'
import {keyboardSteer,keyboardCurbHint,keyboardHolding,keyboardMovedClear} from '../src/keyboard.js'
import {armHit} from '../src/side-streets.js'
import {manualSample} from '../src/manual.js'

function key(s,gas,brake,axis,reverse=false){
 const steer=keyboardSteer(s,axis,reverse)/Math.max(1,Math.abs(s.ego.v)*.123)
 const cmd={steer,throttle:+gas,brake:+brake,reverse}
 step(s,cmd)
 return cmd
}
function stop(len=22){
 const s=createSim(0,{density:0,walkers:0,shopWalkers:0,circleCars:0,promenade:0,sideTraffic:0,bike:0,overhead:0,transit:0,egoModel:'q4'})
 for(let t=0;t<650;t++)key(s,t>=210&&t<398,t>=519,+(t>=511&&t<542))
 assert.equal(s.contacts,0)
 for(let t=0;t<150&&!s.contacts;t++)key(s,true,false,+(t>=54&&t<54+len))
 assert.equal(s.contacts,1)
 assert.equal(s.impacts[0].event,'Side street curb')
 assert.equal(s.ego.v,0)
 return s
}

test('releasing D at a front tire stop no longer pins the Q4 in reverse',()=>{
 const s=stop(),old=structuredClone(s),origin=s.meters,angle=s.ego.steer
 assert.equal(s.impacts[0].part,'front right')
 for(let i=0;i<320;i++){
  const rev=i>=240,gas=i>=260
  step(old,{steer:0,reverse:rev,brake:0,throttle:+gas})
  const cmd=key(s,gas,false,0,rev)
  assert.ok(Math.abs(cmd.steer-angle/.57)<1e-10)
  assert.equal(armHit(s.ego,-60,s.ego.steer),null)
  if(i===200)assert.match(keyboardCurbHint(s),/Check behind.*X for reverse/)
  if(i===241)assert.doesNotMatch(keyboardCurbHint(s),/X for reverse/)
  if(i===280)manualSample(s,cmd,'keyboard')
 }
 assert.equal(s.actions[0].device,'keyboard')
 assert.equal(s.actions[0].reverse,true)
 assert.equal(s.actions[0].steer,angle/.57)
 assert.equal(old.ego.gear,-1)
 assert.equal(old.meters,origin)
 assert.equal(s.ego.gear,-1)
 assert.ok(s.ego.v< -4&&s.meters-origin>2)
 assert.equal(s.contacts,1)
 assert.ok(keyboardMovedClear(s))
 for(let i=0;i<36;i++)key(s,false,true,0,true)
 assert.equal(s.ego.steer,0)
 assert.equal(s.ego.v,0)
 assert.equal(keyboardCurbHint(s),'')
 assert.equal(keyboardHolding(s),false)
})
test('input, reversing back to Drive or a gap in keyboard control releases the angle',()=>{
 for(const method of ['left','drive','gap']){
  const s=stop()
  key(s,false,false,0,true)
  assert.ok(keyboardHolding(s))
  if(method==='gap')step(s,{steer:0,brake:1,throttle:0,reverse:true})
  const cmd=key(s,false,false,method==='left'?-1:0,method!=='drive')
  assert.equal(cmd.steer,method==='left'?-1:0)
  assert.ok(!keyboardHolding(s))
 }
})
test('a tighter rear tire stop gives a mirrored directional cue without commanding steering',()=>{
 const s=stop(12)
 const copy=structuredClone(s)
 assert.equal(s.impacts[0].part,'rear right')
 assert.match(keyboardCurbHint(s),/Hold D, then W/)
 assert.deepEqual(s,copy)
 copy.ego.x*=-1;copy.ego.h*=-1;copy.ego.steer*=-1
 assert.match(keyboardCurbHint(copy),/Hold A, then W/)
 const origin=s.meters
 for(let i=0;i<95;i++)key(s,i>=35,false,1,i>=35)
 assert.ok(s.meters-origin>2&&s.contacts===1)
})
test('road closures, a post and non-Q4 vehicles retain normal centering',()=>{
 for(const change of [{event:'Signal post',feature:'sign'},{event:'End of side street'},{model:'a6'}]){
  const s=stop()
  if(change.event)s.event=s.lastEvent=change.event
  if(change.model)s.ego.model=change.model
  Object.assign(s.impacts.at(-1),change)
  assert.equal(keyboardSteer(s,0,true),0)
  assert.equal(keyboardCurbHint(s),'')
 }
})
