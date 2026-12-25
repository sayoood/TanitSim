import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const errors=[],id=process.argv.includes('--installed')?'installed':'stage'
const name='evidence/grade101-'+id
const {page,close}=await launch(1500,930,'?test&vehicle=q4',p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
})
try{
 await page.evaluate(async()=>{
  const {camera}=await import('./src/data.js')
  lab.setRig([camera(),camera('rear',180,0,-1.92)].map(c=>({...c,width:640,height:360,fps:3,maps:true})))
 })
 await page.click('#garageLaunch')
 await page.click('#parkDialog [data-index="13"]')
 assert.equal(await page.inputValue('#parkGrade'),'1')
 await page.waitForFunction(()=>document.querySelector('.parkTasks .active')?.dataset.index==='13')
 await page.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations===1).map(a=>a.finished.catch(()=>{}))))
 await page.screenshot({path:name+'-menu.jpg',quality:94})
 await page.click('#parkRec')
 for(let j=1;j<=18;j++){
  await page.evaluate(async()=>{if(!lab.rec)throw Error('Missing recording '+JSON.stringify(lab.lastStop));lab.advance(60);await Promise.all(lab.rec.pending);lab.render()})
  if(j===8)await page.screenshot({path:name+'-drive.jpg',quality:95})
 }
 const result=await page.evaluate(async()=>{
  const {unpack,validateManifest}=await import('./src/data.js')
  const s=lab.state,run=await lab.stopRecording()
  if(!run)throw Error('Missing recording')
  window.gradeBlob=run.blob
  const {meta,files}=await unpack(run.blob)
  validateManifest(meta,files)
  const cruise=meta.frames.map(f=>f.ego).filter(e=>e.parking.grade<-.14)
  return {build:meta.build,physics:meta.config.rampPhysics,parked:s.ego.parking.parked,tick:s.tick,contacts:s.contacts,
   frames:meta.frames.length,images:meta.samples,maps:meta.mapSamples,peak:Math.max(...meta.frames.map(f=>f.ego.v)),odometer:s.meters,
   finalError:s.ego.parking.distance,braking:cruise.filter(e=>e.braking>0).length,fullGrade:cruise.length}
 })
 console.log(result)
 assert.ok(result.physics&&result.parked===1&&!result.contacts&&result.tick===1080&&result.maps===result.images&&result.images>106)
 assert.ok(result.braking===result.fullGrade&&result.braking>90&&result.peak<10/3.6)
 await writeFile(name+'.zip',Buffer.from(await page.evaluate(async()=>new Uint8Array(await gradeBlob.arrayBuffer()).toBase64()),'base64'))
 result.replay=await page.evaluate(async()=>{
  const {labelRows}=await import('./src/labels.js')
  await lab.openRun(gradeBlob)
  await lab.seek(Math.floor(lab.clip.rows.length/2));lab.render()
  let n=0
  for await(const row of labelRows(lab.clip)){
   if(!Number.isFinite(row.operational.grade_accel_ms2))throw Error('Missing acceleration label')
   n++
  }
  return {n,tick:lab.clip.current.tick,grade:lab.clip.current.ego.parking.grade}
 })
 assert.equal(result.replay.n,1+result.tick/6)
 await page.screenshot({path:name+'-replay.jpg',quality:94})
 await page.evaluate(()=>lab.exitReplay())
 for(const option of ['0','1']){
  await page.click('#garageLaunch')
  await page.click('#parkDialog [data-index="11"]')
  await page.selectOption('#parkGrade',option)
  await page.selectOption('#parkOrigin','13')
  await page.selectOption('#parkDriver','0')
  await page.click('#parkStart')
  await page.keyboard.down('s')
  const held=await page.evaluate(()=>{lab.advance(90);return [lab.state.ego.v,lab.state.ego.braking]})
  await page.keyboard.up('s')
  assert.deepEqual(held,[0,1])
  result['release'+option]=await page.evaluate(()=>{
   if(lab.state.cfg.rampStart!==13)throw Error('Not on the slope')
   const s=lab.state
   const hold=s.ego.v
   lab.advance(60);lab.render()
   return {hold,released:s.ego.v,grade:s.ego.parking.grade}
  })
 }
 assert.equal(result.release0.released,0)
 assert.equal(result.release1.hold,0)
 assert.ok(result.release1.released< -1.27)
 await page.screenshot({path:name+'-rollback.jpg',quality:95})
 await page.click('#library')
 await page.click('#hillDemo')
 await page.waitForFunction(()=>lab.clip?.policyVerified,null,{timeout:15000})
 result.policy=await page.evaluate(async()=>{
  const r=lab.clip
  await lab.seek(r.rows.length-1)
  lab.render()
  return {frames:r.rows.length,tick:r.current.tick,level:r.current.ego.parking.level,reason:r.current.policy.reason,score:r.current.policy.score,contacts:r.current.contacts}
 })
 assert.equal(result.policy.tick,742)
 assert.equal(result.policy.reason,'success')
 assert.equal(result.policy.level,1)
 await page.screenshot({path:name+'-gym.jpg',quality:94})
 assert.deepEqual(errors,[])
 await writeFile(name+'.json',JSON.stringify(result,null,2))
 console.log(result.replay,result.release0,result.release1)
}finally{await close()}
