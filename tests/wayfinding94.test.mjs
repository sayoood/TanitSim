import test from 'node:test'
import assert from 'node:assert/strict'
import {armSigns,exits,destinations} from '../src/wayfinding.js'
import {quarter,rotate,hub,zc} from '../src/round.js'
import {limit,speedSigns,at} from '../src/sim.js'
const {cos,sin,hypot}=Math
function incidence(p,q,a){
 const x=q.x-p.x,z=q.z-p.z
 return (x*sin(a)+z*cos(a))/hypot(x,z)
}
test('all four roundabout exit boards face drivers coming around the circle',()=>{
 for(let arm=0;arm<4;arm++){
  const pose=armSigns(arm),board=rotate(arm,-7.32,21.66),y=arm*quarter
  for(const delta of [.66,.91,1.14]){
   const eye={x:hub.R*sin(y-delta),z:zc+hub.R*cos(y-delta)}
   assert.ok(incidence(board,eye,pose.exit)>.97)
  }
  // Printed +X must point outward toward the matching road.
  const radial=sin(y)*cos(pose.exit)-cos(y)*sin(pose.exit)
  assert.ok(radial>.4)
  assert.ok(incidence(rotate(arm,7.592,21.32),rotate(arm,1.85,33.32),pose.yield)>.999)
  assert.ok(incidence(rotate(arm,6.981,51.58),rotate(arm,1.85,75.58),pose.map)>.999)
  assert.ok(incidence(rotate(arm,-1.68,hub.inner-.595),rotate(arm,1.85,36),pose.island)>.99)
  assert.ok(incidence(rotate(arm,0,28.96),rotate(arm,1.85,47),pose.splitter)>.99)
  assert.deepEqual(exits(arm),[1,2,3].map(skip=>destinations[(arm+skip)%4]))
 }
})
test('speed plates agree with the posted limit and face approaching cars',()=>{
 for(const [s,k] of [[21,50],[450,30],...speedSigns]){
  assert.equal(limit(s),k)
  const p=at(s,5)
  assert.ok(incidence(p,at(s-22,1.85),-p.h)>.84)
 }
})
