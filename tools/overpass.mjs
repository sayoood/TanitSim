// Verify geometry against actual rendered pixel changes when a traffic actor is removed.
// The paired images are only a test. The delivered ZIP is an untouched simulator recording.
import {launch} from './browser.mjs'
import {resolve} from 'node:path'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const {page,close}=await launch(1504,910,'?test')
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
try{
 const metrics=await page.evaluate(async()=>{
  const {cameraRig,camera,calibrate,download,unpack}=await import('./src/data.js')
  const {projectBoxes}=await import('./src/projection.js')
  const {skies}=await import('./src/view.js')
  const {dimensions}=await import('./src/catalog.js')
  const c=calibrate(camera())
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true})
  canvas.width=c.width;canvas.height=c.height
  lab.reset(3);lab.setMode(1);lab.advance(100)
  const sim=lab.state,view=lab.view
  const pixels=async()=>{
   view.update(sim,skies)
   const jpeg=await view.sensor(sim,skies,c,true)
   const image=await createImageBitmap(new Blob([jpeg],{type:'image/jpeg'}))
   ctx.drawImage(image,0,0);image.close()
   return ctx.getImageData(0,0,c.width,c.height).data
  }
  const tests=[]
  for(let i=0;i<24;i++){
   lab.advance(10)
   const all=sim.elevated,best=all.slice().sort((a,b)=>Math.abs(a.d)-Math.abs(b.d))[0]
   const box=projectBoxes({boxes:dimensions},sim,c).find(b=>b.id===best.trackId)
   if(!box||box.parked)throw Error('Missing bridge annotation')
   const a=await pixels()
   sim.elevated=all.filter(item=>item!==best)
   const b=await pixels()
   sim.elevated=all
   const pts=box.lines.flat(),us=pts.map(p=>p[0]),vs=pts.map(p=>p[1])
   const [x0,x1,y0,y1]=[Math.min(...us),Math.max(...us),Math.min(...vs),Math.max(...vs)]
   let changed=0,inside=0
   for(let j=0;j<a.length;j+=4){
    const m=Math.abs(a[j]-b[j])+Math.abs(a[j+1]-b[j+1])+Math.abs(a[j+2]-b[j+2])
    if(m<114)continue
    changed++
    const x=(j/4)%c.width+.5,y=Math.floor(j/4/c.width)+.5
    if(x>=x0-1&&x<=x1+1&&y>=y0-1&&y<=y1+1)inside++
   }
   tests.push({tick:sim.tick,vehicle:best.trackId,changed,inside,rectangle:[x0,y0,x1,y1]})
  }
  lab.setRig(cameraRig());lab.reset(3);lab.setMode(1);lab.advance(90)
  lab.startRecording()
  for(let n=0;n<80;n++){
   lab.advance(6)
   if(!lab.rec)throw Error('Early stop')
   await Promise.all(lab.rec.pending)
  }
  const run=await lab.stopRecording()
  const {meta}=await unpack(run.blob)
  if(meta.frames.some(f=>!f.elevated?.length))throw Error('Lost elevated states')
  window.save=()=>download(run)
  window.states=meta.frames.map(f=>JSON.stringify(f.elevated))
  return {tests,samples:meta.samples,contacts:lab.state.contacts,rows:meta.frames.length,bytes:run.blob.size}
 })
 const download=page.waitForEvent('download');await page.evaluate(()=>window.save())
 const file=resolve('evidence/TaniWorld-overpass.zip')
 await(await download).saveAs(file)
 await page.setInputFiles('#upload',file)
 await page.waitForFunction(()=>!!lab.clip)
 await page.selectOption('#channel','CAM_F0')
 await page.click('#truth')
 await page.evaluate(async()=>{
  for(let i=0;i<window.states.length;i++){
   await lab.seek(i)
   if(JSON.stringify(lab.clip.current.elevated)!==window.states[i])throw Error('Replay mismatch '+i)
  }
  await lab.seek(72);lab.render();document.getElementById('toast').hidden=true
 })
 await page.waitForFunction(()=>document.querySelector('#raw').naturalWidth===960)
 await page.screenshot({path:'evidence/overpass-replay.jpg',quality:94})
 const sum=key=>metrics.tests.reduce((acc,r)=>acc+r[key],0)
 const summary={...metrics,changed:sum('changed'),inside:sum('inside'),visible:metrics.tests.filter(t=>t.inside>3).length,errors}
 console.log({...summary,tests:undefined})
 await writeFile('evidence/overpass.json',JSON.stringify(summary,null,2))
 assert.equal(summary.samples,486);assert.equal(summary.rows,161);assert.equal(summary.contacts,0)
 assert.deepEqual(errors,[]);assert.ok(summary.visible>=12);assert.ok(summary.inside>=.94*summary.changed)
}finally{await close()}
