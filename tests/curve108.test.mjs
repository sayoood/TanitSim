import test from 'node:test'
import assert from 'node:assert/strict'
import {curveOptions,curvatureSteer,paintSteer} from '../tools/curvature108.mjs'

const ego={wheelbase_m:2.764,vx:7}
function turn(r,v=7){
 return Array.from({length:20},(_,i)=>{
  const a=v*.2*(i+1)/r
  return [r*Math.sin(a),r*(1-Math.cos(a)),a]
 })
}
test('recover curvature of a circular forecast from four chords with one noisy heading',()=>{
 for(const r of [-18,18]){
  const points=turn(r)
  points[5][2]=-.89
  const expected=-Math.atan(ego.wheelbase_m/r)/.57
  const result=curvatureSteer(points,ego,0)
  assert.ok(Math.abs(result-expected)<1e-10)
  assert.ok(Math.abs(curvatureSteer(points,ego,0,true)-.85*expected)<1e-10)
 }
})
test('unreliable heading evidence keeps the original arc tracker',()=>{
 const bad=turn(16)
 bad[5][2]=NaN
 for(const path of [bad,turn(18).slice(0,7),turn(18,.3),turn(1000),turn(-18).map(([x,y,a])=>[-x,y,a])]){
  assert.equal(curvatureSteer(path,ego,.05),.05)
 }
 assert.equal(curvatureSteer(turn(18),{...ego,vx:0},-.01),-.01)
 const split=turn(18)
 for(const i of [4,5])split[i][2]*=-1
 assert.equal(curvatureSteer(split,ego,.12),.12)
})
test('independent paint measurement pulls toward the painted lane with bounded control',()=>{
 const lane={n:17,near:6,far:16,left_m:.3,slope:.12}
 const left=paintSteer(lane,ego,0)
 assert.ok(left<0&&left>-.78)
 assert.equal(-left,paintSteer({...lane,left_m:-.3,slope:-.12},ego,0))
 for(const m of [null,{...lane,n:3},{...lane,near:12},{...lane,far:7}]){
  assert.equal(paintSteer(m,ego,-.14),-.14)
 }
 assert.equal(paintSteer(lane,{...ego,vx:-1},.14),.14)
})
test('separate diagnostic flags never silently select the previous series',()=>{
 assert.deepEqual(curveOptions(['--orchard-107']),{})
 for(const args of [['--curve108'],['--curve108='],['--curve108=abc'],['--curve108=cue','--curve108=paint'],['--curve108=yaw','--continuous-106']])assert.throws(()=>curveOptions(args))
 assert.equal(curveOptions(['--curve108=cue']).useYaw,false)
 assert.equal(curveOptions(['--curve108=yaw']).cue,0)
 assert.equal(curveOptions(['--curve108=fused']).extend,false)
 assert.equal(curveOptions(['--curve108=paint']).paint,true)
 assert.equal(curveOptions(['--curve108=vision']).paint,true)
 assert.equal(curveOptions(['--curve108=vision']).extend,false)
})
