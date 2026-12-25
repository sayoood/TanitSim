import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {launch} from './browser.mjs'
const {page,close}=await launch(1280,784,'?test')
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
try{
 const results=await page.evaluate(async ()=>{
  const {calibratedRig}=await import('./src/calibrated.js')
  const {download,unpack}=await import('./src/data.js')
  const {skies}=await import('./src/view.js')
  const {bladeState}=await import('./src/wipers.js')
  const rig=calibratedRig()
  lab.reset(0);lab.setMode(1);lab.setRig(rig);lab.chooseView('cabin')
  const env=t=>({...skies,hour:15,rain:.91,wind:6,fog:.135,clouds:.69,wipers:t<93?'off':t<228?'high':t<311?'low':t<400?'off':'interval'})
  lab.configure(env(0));lab.render()
  const gl=lab.view.renderer.getContext(),width=gl.drawingBufferWidth,height=gl.drawingBufferHeight
  const pixels=()=>{
   lab.render()
   const p=new Uint8Array(width*height*4)
   gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,p)
   return p
  }
  const compare=(a,b)=>{
   let pixels=0,peak=0,total=0,xmin=width,xmax=0,ymin=height,ymax=0,channels=[0,0,0]
   for(let i=0;i<a.length;i+=4){
    const d=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))
    if(d){
     pixels++;peak=Math.max(peak,d);total+=d
     const x=(i/4)%width,y=height-1-Math.floor(i/4/width)
     xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y)
     for(let j=0;j<3;j++)if(a[i+j]!==b[i+j])channels[j]++
    }
   }
   return {pixels,peak,total,...(pixels?{bounds:[xmin,ymin,xmax,ymax],channels}:{})}
  }
  const poses=[],ref=new Map(),reports=[],sensors=[],repeat=[]
  lab.startRecording()
  const order=[102,324,432,126,0,345,444,270,192,168,399,216,66,156,480,237,42,312,246,393,111]
  for(let i=0;i<=480;i+=3){
   if(i){lab.configure(env(i));lab.advance(3)}
   if(i%6===0)await Promise.all(lab.rec.pending)
   const state=lab.state
   poses.push(JSON.stringify(bladeState(state)))
   if(!order.includes(i))continue
   const frame=pixels()
   const second=pixels()
   ref.set(i,[frame,second])
   repeat.push({tick:i,...compare(frame,second)})
   if(i===126||i===168||i===270||i===324||i===444){
    const capture=()=>{
     lab.view.update(state,env(i))
     return rig.map(c=>lab.view.sensor(state,env(i),c))
    }
    const a=capture(),wash=state.wash
    delete state.wash
    const noBlade=pixels(),b=capture()
    sensors.push({tick:i,angle:JSON.parse(poses.at(-1)).angle,cabinChange:compare(frame,noBlade),matchingJPEG:a.map((u,j)=>u===b[j])})
    state.wash=wash
   }
  }
  const run=await lab.stopRecording()
  window.save=()=>download(run)
  const {meta}=await unpack(run.blob)
  await lab.openRun(run.blob)
  if(!lab.clip)throw Error('Replay failed')
  lab.clip.play=false
  lab.chooseView('cabin')
  let matches=0
  for(let i=160;i>=0;i--){
   await lab.seek(i)
   const t=lab.clip.current.tick
   if(poses[i]===JSON.stringify(bladeState(lab.clip.current))&&t===i*3)matches++
  }
  for(const t of order){
   await lab.seek(t/3)
   const [first,second]=ref.get(t),plate=pixels()
   let outsideRepeat=0
   for(let j=0;j<plate.length;j++){
    outsideRepeat=Math.max(outsideRepeat,plate[j]-Math.max(first[j],second[j]),Math.min(first[j],second[j])-plate[j])
   }
   reports.push({tick:t,...compare(first,plate),outsideRepeat})
  }
  return {width,height,states:meta.frames.length,samples:meta.samples,matches,sensors,reports,repeat}
 })
 const download=page.waitForEvent('download');await page.evaluate(()=>window.save())
 await(await download).saveAs('evidence/TaniWorld-rain.zip')
 await writeFile('evidence/glass-study.json',JSON.stringify(results,null,2))
 console.log(JSON.stringify({...results,reports:results.reports.filter(r=>r.pixels),repeat:results.repeat.filter(r=>r.pixels)}))
 assert.deepEqual(errors,[])
 assert.equal(results.samples,324);assert.equal(results.matches,161)
 assert.ok(results.sensors.every(r=>r.matchingJPEG.every(Boolean)&&r.cabinChange.pixels>4000))
 // The same frame rendered twice can vary at one 8-bit channel level.
 // Evaluate spatial support and mean max-channel difference for both.
 // Retain every original peak. A third render is not a bit-exact reference.
 const area=results.width*results.height
 for(const a of [results.reports,results.repeat]){
  assert.ok(a.every(r=>r.pixels<=area*.0002&&r.total/area<.0005))
 }
}finally{await close()}
