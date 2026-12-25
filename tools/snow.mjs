// Capture the same physical tire paths used by the browser and verify random replay.
import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {strict as assert} from 'node:assert'
const {page,close}=await launch(1504,910,'?test'),errors=[]
page.on('pageerror',err=>errors.push(err.message))
try{
 const sample=await page.evaluate(async()=>{
  const {camera,unpack,download}=await import('./src/data.js')
  const {skies}=await import('./src/view.js')
  const w={...skies,hour:12.43,clouds:.73,wind:2,season:'winter',snow:.93}
  const drone={height:9.6,back:13.6,tilt:31,side:.46,fov:57}
  lab.reset(9);lab.setMode(1);lab.configure(w,drone);lab.chooseView('drone')
  lab.setRig([camera('front'),{...camera('rear',180,0,-1.84),pitch:-9}])
  lab.advance(811);lab.render()
  const truth=[]
  lab.startRecording()
  const check=()=>{
   const sim=lab.state
   truth.push([sim.tick,JSON.stringify(sim.snowTracks)])
  }
  check()
  for(let i=0;i<240;i++){
   lab.advance(3)
   if(!lab.rec)throw Error('Early stop')
   await Promise.all(lab.rec.pending)
   check()
  }
  const run=await lab.stopRecording()
  const {meta}=await unpack(run.blob)
  window.save=()=>download(run)
  window.truth=truth
  return {count:meta.samples,first:meta.frames[0].tick,last:meta.frames.at(-1).tick,contacts:lab.state.contacts,
   rows:truth.length,bytes:run.blob.size,packets:meta.frames.reduce((a,f)=>a+(f.imprints?.length||0),0),
   historyBytes:meta.frames.reduce((a,f)=>a+(f.imprints?JSON.stringify(f.imprints).length:0),0)}
 })
 console.log(sample)
 assert.equal(sample.rows,241)
 assert.equal(sample.count,242)
 assert.equal(sample.contacts,0)
 const save=page.waitForEvent('download');await page.evaluate(()=>window.save())
 const file=resolve('evidence/TaniWorld-tracks.zip')
 await(await save).saveAs(file)
 await page.setInputFiles('#upload',file)
 await page.waitForFunction(()=>!!lab.clip)
 await page.evaluate(()=>lab.chooseView('drone'))
 const checks=await page.evaluate(async()=>{
  for(let i=0;i<truth.length;i++){
   const j=(71*i)%truth.length
   await lab.seek(j)
   const f=lab.clip.current
   if(f.tick!==truth[j][0]||JSON.stringify(f.snowTracks)!==truth[j][1])throw Error('Mismatched history at '+f.tick)
  }
  const data=[]
  for(const i of [0,36,95,162,210,239]){
   await lab.seek(i)
   const f=lab.clip.current
   function pixels(){
    const gl=lab.view.renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
    const a=new Uint8Array(4*w*h)
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,a)
    return a
   }
   const before=lab.raw(),a=pixels(),history=f.snowTracks
   const tireBytes=()=>{
    const sheet=lab.view.world.wetUniforms.wheelMap.value.image
    return sheet.getContext('2d').getImageData(0,0,sheet.width,sheet.height).data
   }
   const mapA=tireBytes()
   f.snowTracks=undefined
   const after=lab.raw(),b=pixels()
   f.snowTracks=history
   lab.render()
   const again=pixels(),mapB=tireBytes()
   let textureDiff=0,maxRepeat=0
   for(let j=0;j<mapA.length;j++)if(mapA[j]!==mapB[j])textureDiff++
   let changed=0,repeat=0,darkened=0
   for(let j=0;j<a.length;j+=4){
    if(Math.abs(a[j+1]-b[j+1])>5)changed++
    if(b[j+1]-a[j+1]>5)darkened++
    if(a[j+1]!==again[j+1]){
     repeat++
     maxRepeat=Math.max(maxRepeat,Math.abs(a[j+1]-again[j+1]))
    }
   }
   data.push({i,tick:f.tick,changed,repeat,maxRepeat,textureDiff,darkened,before,after})
  }
  return data
 })
 for(const r of checks){
  await writeFile('evidence/snow-'+r.tick+'.jpg',Buffer.from(r.before.split(',')[1],'base64'))
  if(r.i===162)await writeFile('evidence/snow-no-trails.jpg',Buffer.from(r.after.split(',')[1],'base64'))
  delete r.before;delete r.after
 }
 console.log(checks)
 assert.deepEqual(errors,[])
 assert.ok(checks.every(r=>r.textureDiff===0))
 assert.ok(checks.some(r=>r.darkened>1000))
 await writeFile('evidence/snow-audit.json',JSON.stringify({sample,checks,matchingSeeks:241},null,2))
}finally{await close()}

