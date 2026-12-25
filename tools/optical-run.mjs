import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const {page,close}=await launch(1504,910,'?test')
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
try{
 await page.evaluate(()=>{lab.setMode(1);lab.reset(8);lab.configure({hour:11.83,azimuth:-120});lab.render()})
 await page.click('#rig');await page.click('#opticalRig');await page.click('#close')
 await page.keyboard.press('4');await page.evaluate(()=>{lab.render();document.getElementById('toast').hidden=true})
 assert.ok((await page.textContent('#sensorLabel')).includes('CAM_F0'))
 assert.equal(await page.locator('[data-view].on').getAttribute('data-view'),'sensor')
 await page.screenshot({path:'evidence/sensor-view.jpg',quality:94,animations:'disabled'})
 await page.click('#nextSensor');await page.evaluate(()=>lab.render())
 assert.ok((await page.textContent('#sensorLabel')).includes('CAM_L0'))
 await page.keyboard.press('[');await page.evaluate(()=>lab.render())
 assert.ok((await page.textContent('#sensorLabel')).includes('CAM_F0'))
 const summary=await page.evaluate(async()=>{
  const results=[]
  const {download,unpack}=await import('./src/data.js')
  lab.startRecording()
  for(let i=0;i<110;i++){
   lab.advance(6)
   if(!lab.rec)throw Error('Early stop')
   const rec=lab.rec
   await Promise.all(rec.pending)
   const f=rec.meta.frames.at(-1)
   if(i%10===0)results.push([f.tick,f.ego.u,f.imaging.CAM_F0.ev])
  }
  const run=await lab.stopRecording()
  const {meta}=await unpack(run.blob)
  const rows=meta.frames.filter(f=>f.imaging)
  if(rows.some(f=>!meta.rig.every(c=>f.paths[c.name]&&f.imaging[c.name].gain>0)))throw Error('Mixed exposure state')
  window.saveOptical=()=>download(run)
  return {results,rows:rows.length,contacts:lab.state.contacts,samples:meta.samples,bytes:run.blob.size,cameras:meta.rig}
 })
 const download=page.waitForEvent('download');await page.evaluate(()=>window.saveOptical())
 const file=resolve('evidence/TaniWorld-optical.zip')
 await (await download).saveAs(file)
 await page.setInputFiles('#upload',file)
 await page.waitForFunction(()=>!!lab.clip)
 await page.evaluate(async()=>{await lab.seek(124);lab.render();document.getElementById('toast').hidden=true})
 await page.selectOption('#channel','CAM_F0');await page.click('#truth')
 await page.waitForFunction(()=>document.querySelector('#raw').naturalWidth===960)
 await page.screenshot({path:'evidence/optical-replay.jpg',quality:94})
 summary.overlay=await page.textContent('#imageAge')
 await writeFile('evidence/optical-run.json',JSON.stringify(summary,null,2))
 console.log({...summary,cameras:undefined},errors)
 assert.equal(summary.samples,666)
 assert.ok(summary.overlay.includes('EV'))
 assert.deepEqual(errors,[])
}finally{await close()}
