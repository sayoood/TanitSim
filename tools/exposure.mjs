import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const {page,close}=await launch(1280,784,'?test')
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
try{
 const results=await page.evaluate(async()=>{
  const T=await import('three')
  const {camera,lensPreset}=await import('./src/data.js'),{skies}=await import('./src/view.js')
  const {scene,resetOptics,sensor}=lab.view
  const sceneUpdate=lab.view.update
  // Isolate the material response with spatially uniform linear scene patches.
  const sceneChildren=scene.children.slice()
  sceneChildren.forEach(o=>o.visible=false)
  scene.fog=null;scene.background=new T.Color(0)
  const A={...camera('fast'),...lensPreset,width:512,height:288,noise:0,veil:0,vignette:0,middleGray:.18,slew:2}
  const B={...A,name:'slow',slew:.5},C={...A,name:'manual',auto:false,exposure:.5}
  const ctx=new OffscreenCanvas(A.width,A.height).getContext('2d',{willReadFrequently:true})
  const frames=[]
  for(const [tick,light] of [[0,.18],[6,.045],[12,.045],[30,.045],[60,.045],[66,.72],[126,.72],[186,.72],[306,.72],[0,.18]]){
   const f={tick,light,readings:{}}
   for(const c of [A,B,C]){
    let meter
    scene.background.setRGB(light,light,light)
    const bytes=await sensor({...lab.state,tick},skies,c,true,request=>meter=request)
    const bmp=await createImageBitmap(new Blob([bytes],{type:'image/jpeg'}))
    ctx.drawImage(bmp,0,0);bmp.close()
    f.readings[c.name]={...await meter,green:ctx.getImageData(256,144,1,1).data[1]}
   }
   frames.push(f)
  }
  resetOptics()
  return frames
 })
 console.log(results.map(a=>[a.tick,a.light,a.readings.fast.ev,a.readings.slow.ev,a.readings.fast.green,a.readings.manual.green]))
 await writeFile('evidence/exposure.json',JSON.stringify(results,null,2))
 for(const f of results){
  const r=f.readings
  assert.ok(Math.abs(r.fast.targetEV-Math.log2(.18/f.light))<.003)
  assert.ok(Math.abs(r.slow.targetEV-r.fast.targetEV)<.003)
  assert.equal(r.manual.gain,.5)
 }
 assert.ok(Math.abs(results[1].readings.fast.ev-.2)<.003)
 assert.ok(Math.abs(results[1].readings.slow.ev-.05)<.003)
 assert.ok(Math.abs(results[4].readings.fast.ev-2)<.003)
 assert.ok(Math.abs(results[8].readings.fast.ev+2)<.003)
 assert.ok(Math.abs(results[4].readings.fast.green-results[8].readings.fast.green)<3)
 assert.deepEqual(errors,[])
}finally{await close()}
