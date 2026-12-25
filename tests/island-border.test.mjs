import test from 'node:test'
import assert from 'node:assert/strict'
import {splitter,splitterHulls,splitterBorder,hub} from '../src/round.js'
import {dividerSigns} from '../src/contact.js'
test('striping stays outside both collision polygons and clear of circulating lane',()=>{
 const points=splitterBorder()
 assert.equal(points.length,27)
 assert.ok(Math.abs(points[0][0])<1e-8&&Math.abs(points.at(-1)[0])<1e-8)
 assert.ok(points[0][1]-.107/2>hub.outer)
 assert.ok(points.at(-1)[1]+.107/2<35.18-.49/2)
 function distance(x,z){
  return Math.min(...splitterHulls.flatMap(poly=>poly.map(([a,b],i)=>{
   const [c,d]=poly[(i+1)%poly.length],dx=c-a,dz=d-b
   const t=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz)))
   return Math.hypot(x-a-dx*t,z-b-dz*t)
  })))
 }
 for(let i=1;i<points.length;i++){
  const [x,z]=points[i-1],[u,v]=points[i]
  assert.ok(v>z)
  for(let n=0;n<=40;n++){
   const d=distance(x+(u-x)*n/40,z+(v-z)*n/40)
   assert.ok(d>.159&&d<.172,'island gap '+d)
  }
 }
})
test('beacon width and mounting depth match the physical panel',()=>{
 const p=dividerSigns[1]
 for(const [x,z] of p){
  assert.ok(Math.abs(Math.abs(x)-.328)<1e-9)
  assert.ok(Math.abs(Math.abs(z-29.04)-.02)<1e-9)
 }
 assert.ok(29.04>splitter[1][0]&&29.04<splitter[2][0])
})
