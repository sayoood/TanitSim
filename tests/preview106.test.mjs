import test from 'node:test'
import assert from 'node:assert/strict'
import {previewController} from '../tools/preview106.mjs'
const path=Array.from({length:20},(_,i)=>[Math.max(0,i-4)**2/27,0,0])
const sample={plan:{trajectory:path,ddc:1,predicted_score:.9},throttle:0,brake:0}
test('look-ahead experiment requires sustained support and resets on missing ticks and weak evidence',()=>{
 const f=previewController()
 for(let n=0;n<11;n++)assert.equal(f(sample,{vx:0},6*n).applied,false)
 const result=f(sample,{vx:0},66)
 assert.equal(result.applied,true)
 assert.ok(result.throttle>0&&result.throttle<=.18)
 assert.equal(f(sample,{vx:0},78).run,1)
 for(const mod of [{predicted_score:.3},{ddc:.1},{trajectory:path.map(()=>[0,0,0])}]){
  const u=f({...sample,plan:{...sample.plan,...mod}},{vx:0},84)
  assert.equal(u.run,0)
  assert.equal(u.throttle,0)
 }
})
test('continuous braking, high speed and a sideways stub stay unaltered',()=>{
 for(const [brake,v,trajectory] of [[.02,0,path],[0,4,path],[0,0,path.map(([x])=>[.001,x,0])]]){
  const f=previewController()
  for(let n=0;n<25;n++){
   const u=f({...sample,brake,plan:{...sample.plan,trajectory}},{vx:v},6*n)
   assert.equal(u.throttle,0)
   assert.equal(u.brake,brake)
  }
 }
})
