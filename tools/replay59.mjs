// Use Replay's file picker to open the saved drive without waking the model.
import {launch} from './browser.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const {updated}=JSON.parse(await readFile('evidence/tires59-turn.json'))
const paths=updated.files.map(f=>resolve(f.path))
assert.equal(paths.length,8)
const {page,close}=await launch(1440,858,'?bench&vehicle=q4')
const errors=[]
page.on('pageerror',err=>errors.push(String(err)))
try{
 await page.locator('#upload').setInputFiles(paths)
 await page.waitForFunction(()=>lab.clip&&!lab.clip.loading&&document.getElementById('indexing').hidden,null,{timeout:120000})
 const report=await page.evaluate(async()=>{
  const r=lab.clip
  if(r.play)document.getElementById('play').click()
  return {version:(await import('./src/build.js')).build,build:r.meta.build,rows:r.rows.length,samples:r.meta.samples,
   tire:r.meta.config.marketTires,first:r.rows[0].tick,last:r.rows.at(-1).tick,readings:[]}
 })
 assert.equal(report.rows,1601)
 assert.equal(report.samples,3204)
 assert.equal(report.first,0)
 assert.equal(report.last,4800)
 assert.equal(report.build,'TaniWorld 0.59.0')
 assert.equal(report.tire,true)
 for(const [tick,channel] of [[0,'CAM_F0'],[450,'CAM_F0'],[972,'CAM_L0'],[1194,'CAM_R0'],[2232,'CAM_B0'],[4794,'CAM_F0'],[4800,'CAM_F0'],[774,'CAM_F0']]){
  await page.selectOption('#channel',channel)
  const sample=await page.evaluate(async n=>{
   const r=lab.clip
   await lab.seek(n/3)
   const f=r.current
   return {tick:f.tick,sensorTick:r.rows[r.image].tick,channel:r.channel,nav:f.nav.command,plan:f.result?.plan?.index,
    assisted:f.result?.plan?.cameraBrake?.action,meters:f.meters}
  },tick)
  assert.equal(sample.tick,tick)
  assert.equal(sample.sensorTick,tick)
  assert.equal(sample.channel,channel)
  report.readings.push(sample)
  if(tick===774||tick===4794)await page.screenshot({path:'evidence/replay59-'+tick+'.jpg',quality:94})
 }
 assert.equal(report.readings.at(-1).assisted,'hold')
 assert.equal(report.readings[5].nav,'straight')
 assert.equal(report.readings[4].nav,'straight')
 await page.click('#exit')
 assert.equal(await page.evaluate(()=>lab.clip==null),true)
 assert.deepEqual(errors,[])
 console.log(report)
 await writeFile('evidence/replay59.json',JSON.stringify(report,null,2))
}finally{await close()}
