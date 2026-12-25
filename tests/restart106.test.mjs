import test from 'node:test'
import assert from 'node:assert/strict'
import {restartController} from '../tools/restart106.mjs'
const trajectory=Array.from({length:20},(_,i)=>[Math.max(0,i-4)**2/27,0,0])
const plan={trajectory,ddc:1,predicted_score:.9}
const sample={plan,throttle:0,brake:0}

test('restart diagnostic emits one pulse at standstill and only rearms after moving',()=>{
 const f=restartController()
 for(let n=0;n<110;n++){
  const output=f(sample,{vx:n===60?1.2:0},n*6)
  assert.equal(output.applied,n===11||n===72)
  assert.equal(output.throttle,output.applied ? .18 : 0)
  assert.equal(output.brake,0)
 }
})

test('camera holds, requested braking, unsupported plans, motion, existing traction and missing ticks reset eligibility',()=>{
 const variants=[
  [{plan:{...plan,cameraBrake:{state:{active:true}}}},0],[{brake:.0001},0],
  [{plan:{...plan,ddc:.1}},0],[{},.25],[{},-.01],[{throttle:.031},0],
  [{plan:{...plan,trajectory:trajectory.map(([x])=>[x+.01,0,0])}},0]]
 for(const [delta,vx] of variants){
  const f=restartController()
  for(let n=0;n<40;n++){
   const a=n===10?{...sample,...delta}:sample
   const o=f(a,{vx:n===10?vx:0},n*6+(n>=20?6:0))
   assert.equal(o.applied,n===31)
   assert.equal(o.brake,a.brake)
   if(!o.applied)assert.equal(o.throttle,a.throttle)
  }
 }
})
