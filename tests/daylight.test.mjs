import test from 'node:test'
import assert from 'node:assert/strict'
import {wallFactor,bakeField,fieldWidth,fieldDepth} from '../src/factors.js'
test('street-to-wall form factor agrees with independent midpoint quadrature',()=>{
 for(const [d,a,b,h] of [[11,-7.3,1.9,14.7],[29,7,18,11],[1.35,-4.2,6.6,12.7],[4.3,1.24,2.1,2.8],[5.7,-18,-9,15.2]]){
  const n=750,dx=(b-a)/n,dy=h/n
  let factor=0
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
   const x=a+dx*(i+.5),y=dy*(j+.5)
   const range2=x*x+y*y+d*d
   const c1=y/Math.sqrt(range2),c2=d/Math.sqrt(range2)
   factor+=c1*c2/(Math.PI*range2)*dx*dy
  }
  assert.ok(Math.abs(wallFactor(d,a,b,h)-factor)<.00001)
  assert.ok(factor>0&&factor<.5)
  assert.equal(wallFactor(d,-b,-a,h),wallFactor(d,a,b,h))
 }
 assert.ok(Math.abs(wallFactor(1,-1e6,1e6,1e6)-.5)<.000001)
 assert.equal(wallFactor(-1,-1,1,1),0)
})
test('field encodes four orientations with no light through back faces',()=>{
 const W=fieldWidth,D=fieldDepth
 for(const [index,turn] of [Math.PI/2,-Math.PI/2,0,Math.PI].entries()){
  const data=bakeField([{turn,x:.5,z:.5,w:12,h:13,type:0}],[[.22,.16,.13]])
  assert.equal(data.byteLength,3276800)
  const dx=Math.round(Math.sin(turn))*6,dz=Math.round(Math.cos(turn))*6
  function lookup(tile,X,Z){
   const pixel=X+W/2+(tile%2)*W+(Z+D/2+(tile>>1)*D)*2*W
   return Array.from(data.subarray(pixel*4,pixel*4+4))
  }
  const f=wallFactor(6,-6,6,13)
  assert.deepEqual(lookup(index,dx,dz),[.88,.64,.52,1.56].map(k=>Math.round(f*255*k)))
  assert.deepEqual(lookup(index,-dx,-dz),[0,0,0,0])
  for(let k=0;k<4;k++)if(k!==index)assert.deepEqual(lookup(k,dx,dz),[0,0,0,0])
 }
})
test('a collinear second wall cannot illuminate a probe through the first',()=>{
 const W=fieldWidth,D=fieldDepth,primary={x:.5,z:.5-6,w:12,h:13,turn:0,type:0}
 const secondary={...primary,z:.5-10,type:1}
 function probe(...walls){
  const b=bakeField(walls,[[.075,.16,.13],[.138,.08,.019]])
  const k=4*(W/2+2*W*(D/2+D))
  return Array.from(b.subarray(k,k+4))
 }
 const direct=probe(primary)
 assert.deepEqual(probe(secondary,primary),direct)
 assert.deepEqual(probe(primary,secondary),direct)
 const b=probe(primary,{...secondary,h:45})
 assert.ok(b[3]>direct[3])
 assert.ok(b[3]<direct[3]+probe({...secondary,h:45})[3])
})
