import test from 'node:test'
import assert from 'node:assert/strict'
import {amplitude} from '../src/wipers.js'
import {blades,point} from '../src/tandem.js'
test('the paired Audi strips stay on the glass and clear each other through the full stroke',()=>{
 for(let i=0;i<=200;i++){
  const a=amplitude*i/200
  const tracks=blades.map(b=>Array.from({length:26},(_,j)=>{
   const r=b.start+(b.end-b.start)*j/25
   const [x,y]=point(b,r,a)
   assert.ok(x>-.84&&x<.84&&y>0&&y<1)
   const theta=Math.atan2(y+.024,x-b.x)-Math.atan2(b.lift,r)-b.rest
   assert.ok(Math.abs(theta*amplitude/b.travel-a)<1e-10)
   return [x,y]
  }))
  for(const [x,y] of tracks[0])for(const [X,Y] of tracks[1])assert.ok(Math.hypot(X-x,Y-y)>.025)
 }
})
test('paired blades park close to the scuttle and cover the driver sight line',()=>{
 for(const b of blades){
  assert.ok(point(b,b.end,0)[1]<.075)
  assert.ok(point(b,b.end,amplitude)[1]>.6)
 }
})
