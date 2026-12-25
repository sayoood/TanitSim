import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const {page,close}=await launch(1280,784,'?test')
try{
 const results=await page.evaluate(async()=>{
  const {camera,unpack}=await import('./src/data.js')
  const rig=[
   {...camera('dim'),fps:7,exposure:.5},
   {...camera('bright'),fps:11,exposure:1.5},
   {...camera('rear',180,0,-1.85),fps:16,width:640,height:360},
   {...camera('side',-90,-.9,.45),width:512,height:512,fps:3,roll:-2}
  ]
  lab.setMode(1);lab.setRig(rig);lab.advance(37);lab.startRecording()
  for(let i=0;i<60;i++){
   lab.advance(4);lab.render()
   await new Promise(r=>setTimeout(r,28))
  }
  const run=await lab.stopRecording(),{meta,files}=await unpack(run.blob)
  const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
  const samples={},luma={}
  for(const cam of meta.rig){
   const times=samples[cam.name]=[],values=luma[cam.name]={}
   ctx.canvas.width=cam.width;ctx.canvas.height=cam.height
   for(const f of meta.frames){
    const path=f.paths[cam.name]
    if(!path)continue
    const bmp=await createImageBitmap(new Blob([files[path]],{type:'image/jpeg'}))
    if(bmp.width!==cam.width||bmp.height!==cam.height)throw Error('wrong resolution')
    ctx.drawImage(bmp,0,0);bmp.close()
    const {data}=ctx.getImageData(0,0,cam.width,cam.height)
    let sum=0
    for(let i=0;i<data.length;i+=4)sum+=.2126*data[i]+.7152*data[i+1]+.0722*data[i+2]
    values[f.tick]=(sum*4/data.length)
    times.push(f.tick)
   }
  }
  const pairs=samples.dim.filter(t=>samples.bright.includes(t)).map(t=>({t,dim:luma.dim[t],bright:luma.bright[t]}))
  return {origin:meta.origin,rig:meta.rig,ticks:samples,pairs,samples:meta.samples}
 })
 for(const cam of results.rig){
  const expected=[]
  for(let i=0;i<=4*cam.fps;i++)expected.push(results.origin+Math.ceil(60*i/cam.fps))
  assert.deepEqual(results.ticks[cam.name],expected)
 }
 assert.equal(results.samples,152)
 assert.ok(results.pairs.length>=5&&results.pairs.every(p=>p.bright>p.dim))
 console.log(results.pairs)
 await writeFile('evidence/mixed-rate.json',JSON.stringify(results,null,2))
}finally{await close()}
