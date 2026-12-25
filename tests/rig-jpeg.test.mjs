import {test} from 'node:test'
import assert from 'node:assert/strict'
import {rigPool,jpegURL} from '../src/rig-jpeg.js'
import {calibratedRig} from '../src/calibrated.js'
const cams=calibratedRig()
const url='data:image/jpeg;base64,/9j/'
const unexpected=()=>assert.fail('wrong path')
test('the four draws precede JPEG encoding, use separate storage and refresh it next tick',()=>{
 const log=[],surfaces=[]
 const pool=rigPool(()=>{
  const canvas={width:960,height:512,toDataURL(type,q){
   assert.equal(type,'image/jpeg');assert.equal(q,.92)
   log.push('read '+canvas.pixels)
   return url+canvas.pixels
  }}
  surfaces.push(canvas)
  return {canvas}
 })
 for(const tick of [0,6,12]){
  const values=cams.map(c=>c.name+tick)
  const actual=pool.capture(cams,(c,cc)=>{cc.canvas.pixels=c.name+tick;log.push(cc.canvas.pixels)},unexpected)
  assert.deepEqual(Object.keys(actual),cams.map(c=>c.name))
  assert.deepEqual(Object.values(actual),values.map(x=>url+x))
  assert.deepEqual(log.splice(0),[...values,...values.map(x=>'read '+x)])
  assert.equal(surfaces.length,4)
 }
 pool.clear()
 assert.ok(surfaces.every(c=>c.width===0))
})
test('other counts and dimensions use the scalar path without allocating',()=>{
 const pool=rigPool(unexpected)
 for(const rig of [cams.slice(0,1),[...cams,{...cams[0],name:'extra'}],cams.map((c,i)=>i===2?{...c,height:540}:c)]){
  assert.deepEqual(Object.values(pool.capture(rig,unexpected,c=>c.name)),rig.map(c=>c.name))
 }
})
test('a failed allocation happens before the first exposure and leaves no partial batch',()=>{
 for(const throws of [true,false]){
  let count=0
  const created=[]
  const pool=rigPool(()=>{
   if(++count===3){if(throws)throw Error('out of memory');return null}
   const cc={canvas:{width:960,toDataURL:()=>url}}
   created.push(cc)
   return cc
  })
  const serial=[]
  pool.capture(cams,unexpected,c=>serial.push(c.name))
  assert.deepEqual(serial,cams.map(c=>c.name))
  assert.ok(created.every(c=>c.canvas.width===0))
  pool.capture(cams,()=>{},unexpected)
  assert.equal(count,7)
 }
})
test('a failed draw cannot forward stale images or repeat earlier draws',()=>{
 const pool=rigPool(()=>({canvas:{toDataURL:unexpected}}))
 let n=0
 assert.throws(()=>pool.capture(cams,()=>{if(++n===3)throw Error('render')},unexpected),/render/)
 assert.equal(n,3)
 for(const invalid of ['data:,','data:image/png;base64,abc','data:image/jpeg;base64,']){
  assert.throws(()=>jpegURL({canvas:{toDataURL:()=>invalid}},.92),/Missing sensor/)
 }
})
