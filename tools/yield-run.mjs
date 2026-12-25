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
 assert.ok(keys.every(k=>(k.left>0)===(k.indicator===-1||k.indicator===2)&&(k.right>0)===(k.indicator>0)))
 const report=await page.evaluate(async()=>{
  const {cameraRig,unpack,download}=await import('./src/data.js')
  lab.reset(12);lab.setMode(1);lab.setRig(cameraRig())
  lab.advance(4404);lab.chooseView('front');lab.render()
  lab.startRecording()
  for(let i=0;i<151;i++){
   lab.advance(6)
   if(!lab.rec)throw Error('Early stop')
   await Promise.all(lab.rec.pending)
  }
  const run=await lab.stopRecording()
  const {meta}=await unpack(run.blob)
  const f=meta.frames,queue=f.filter(r=>r.ego.yieldTo!=null),held=queue.filter(r=>r.ego.v<.35)
  window.save=()=>download(run)
  window.expected=f.map(r=>JSON.stringify([r.tick,r.ego.spur,r.ego.indicator,r.ego.yieldTo,r.nav,r.cars.map(c=>[c.id,c.orbit,c.indicator,c.x,c.z])]))
  return {bytes:run.blob.size,contacts:lab.state.contacts,samples:meta.samples,rows:f.length,held:held.length,
   duration:f.at(-1).time-f[0].time,actors:[...new Set(queue.map(r=>r.ego.yieldTo))],steps:queue.length,
   station:[f[0].ego.s,f.at(-1).ego.s],travel:f.at(-1).meters-f[0].meters}
 })
 const download=page.waitForEvent('download');await page.evaluate(()=>window.save())
 const file=resolve('evidence/TaniWorld-yield.zip')
 await(await download).saveAs(file)
 await page.setInputFiles('#upload',file)
 await page.waitForFunction(()=>!!lab.clip)
 await page.selectOption('#channel','CAM_F0')
 await page.click('#truth')
 report.events=await page.evaluate(async()=>{
  const rows=lab.clip.rows
  for(let j=0;j<rows.length;j++){
   const k=(j*37)%rows.length
   await lab.seek(k)
   const f=lab.clip.current
   const actual=JSON.stringify([f.tick,f.ego.spur,f.ego.indicator,f.ego.yieldTo,f.nav,f.cars.map(c=>[c.id,c.orbit,c.indicator,c.x,c.z])])
   if(actual!==window.expected[k])throw Error('Replay mismatch '+k)
   if(lab.clip.image!==k-k%2)throw Error('Sensor hold mismatch')
  }
  await lab.seek(139);lab.render();document.getElementById('toast').hidden=true
  return lab.clip.summary.events
 })
 await page.waitForFunction(()=>document.querySelector('#raw').naturalWidth===960)
 await page.click('#inspect')
 await page.screenshot({path:'evidence/yield-replay.jpg',quality:94})
 const csv=page.waitForEvent('download')
 await page.click('#csv');await(await csv).saveAs(resolve('evidence/yield.csv'))
 Object.assign(report,{keys,errors})
 console.log(report)
 await writeFile('evidence/yield.json',JSON.stringify(report,null,2))
 assert.equal(report.samples,912);assert.equal(report.rows,303)
 assert.ok(report.held>50);assert.ok(report.events.some(e=>e.code==='yield'))
 assert.equal(report.contacts,0);assert.deepEqual(errors,[])
}finally{await close()}
