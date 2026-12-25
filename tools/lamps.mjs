import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const {page,close}=await launch(1504,910,'?test'),errors=[]
page.on('pageerror',err=>errors.push(err.message))
try{
 const keys=[]
 for(const k of ['q','q','e','b','b']){
  await page.keyboard.press(k)
  const capture=await page.evaluate(()=>{
   lab.advance(1);lab.render()
   const gl=lab.view.renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
   function pixels(){
    const a=new Uint8Array(4*w*h)
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,a)
    return a
   }
   const data=pixels(),indicator=lab.state.ego.indicator
   lab.state.ego.indicator=0;lab.render()
   const off=pixels()
   lab.state.ego.indicator=indicator;lab.render()
   let changed=0,x=0,y=0,left=0,right=0
   for(let j=0;j<data.length;j+=4){
    if(data[j]-off[j]<45||data[j+1]-off[j+1]<24)continue
    const u=j/4%w
    changed++;x+=u;y+=Math.floor(j/4/w);if(u<w/2)left++;else right++
   }
   return {indicator,hud:!document.getElementById('blink').hidden,changed,left,right,center:changed?[x/changed,y/changed]:null}
  })
  keys.push(capture)
 }
 console.log('Indicators',keys)
 assert.deepEqual(keys.map(k=>k.indicator),[-1,0,1,2,0])
 assert.ok(keys.every(k=>k.hud===!!k.indicator))
 await page.keyboard.press('b')
 console.log(await page.evaluate(()=>{
 lab.advance(1);lab.configure({},{height:1.55,back:5.62,tilt:9.4});lab.render()
 const arr=[]; lab.view.scene.traverse(o=>{if(/(Signallight|Brakelight|Headlight)/i.test(o.material?.name)){
 o.geometry.computeBoundingBox();arr.push([o.name,o.material.name,o.geometry.boundingBox.min.toArray(),o.geometry.boundingBox.max.toArray()])
 }})
 return arr
 }))
 await page.screenshot({path:'lamps.jpg'})
}finally{await close()}
