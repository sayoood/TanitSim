// Browser test of the switch, real route pilot, capture, and both replay views.
import {launch} from './browser.mjs'
import {writeFile,readFile} from 'node:fs/promises'
import {digest} from './cases.mjs'
import {unpack} from '../src/data.js'
import assert from 'node:assert/strict'
const errors=[]
const {page,close}=await launch(1600,964,'?test&vehicle=q4',async p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-460))})
})
try{
 await page.click('#rig')
 await page.click('#brown')
 await page.click('#weather')
 assert.equal(await page.inputValue('#flowPaint'),'Dashed')
 const layout=[]
 for(const name of ['Dashed','Solid centre + arrows']){
  await page.selectOption('#flowPaint',name)
  if(layout.length){
   await page.click('#rain')
   assert.equal(await page.inputValue('#flowPaint'),name)
   await page.click('#clear')
   assert.equal(await page.inputValue('#flowPaint'),name)
  }
  const {jpeg,...sample}=await page.evaluate(async()=>{
   const {beginTrip}=await import('./src/navigator.js')
   const {skies}=await import('./src/view.js')
   const {pilot,step}=await import('./src/sim.js')
   const sim=beginTrip(9,8,'pilot',lab.state.cfg)
   while(sim.tick<3600&&sim.trip.status==='driving'&&sim.ego.x<15.75)step(sim,pilot(sim))
   if(sim.ego.x<15.75)throw Error('Pilot did not reach test location')
   const v=lab.view
   v.resetOptics();v.update(sim,skies)
   const jpeg=v.sensor(sim,skies,lab.rig[0],false,null,.92).split(',')[1]
   let arrows=0,old=0
   v.scene.traverseVisible(n=>{
    if(n.name==='Promenade directional paint'&&n.geometry.type==='ExtrudeGeometry')arrows+=n.count
    if(n.name==='Promenade dashed paint')old+=n.count
   })
   return {jpeg,arrows,old,tick:sim.tick,x:sim.ego.x,z:sim.ego.z,h:sim.ego.h,error:v.renderer.getContext().getError()}
  })
  assert.equal(sample.error,0)
  assert.equal(sample.arrows>0,!!layout.length)
  assert.equal(sample.old>0,!layout.length)
  const bytes=Buffer.from(jpeg,'base64')
  await writeFile('evidence/paint60-'+(layout.length?'solid':'dashed')+'.jpg',bytes)
  layout.push({...sample,name,sha256:digest(bytes)})
 }
 for(const k of ['x','z','tick','h'])assert.equal(layout[0][k],layout[1][k])
 assert.notEqual(layout[0].sha256,layout[1].sha256)
 await page.screenshot({path:'evidence/paint60-setting.jpg',quality:94})
 await page.click('#close')
 await page.evaluate(tick=>{
  lab.startTrip(9,8,'pilot',0)
  lab.advance(tick)
  if(lab.state.tick!==tick||!lab.state.cfg.flowPaint)throw Error('New trip lost road layout')
  lab.startRecording()
  lab.advance(24)
 },layout[1].tick)
 await page.click('#weather')
 assert.ok(await page.isDisabled('#flowPaint'))
 await page.click('#close')
 const dl=page.waitForEvent('download')
 const clip=await page.evaluate(async()=>{
  const {download}=await import('./src/data.js')
  const s=await lab.stopRecording('manual')
  if(!s||lab.lastStop.error)throw Error(lab.lastStop?.error||'Missing clip')
  download(s)
  await lab.openRun([s.blob])
  await lab.seek(lab.clip.rows.length-1)
  lab.render()
  return {version:lab.clip.meta.build,mode:lab.clip.meta.mode,images:lab.clip.meta.samples,
   rows:lab.clip.rows.length,option:lab.clip.current.flowPaint,setting:lab.clip.meta.config.flowPaint}
 })
 const path='evidence/paint60-pilot.zip'
 await (await dl).saveAs(path)
 const payload=await readFile(path)
 const {meta}=await unpack(new Blob([payload]))
 assert.equal(clip.version,'TaniWorld 0.60.0')
 assert.equal(clip.mode,'Route pilot')
 assert.equal(clip.setting,true)
 assert.equal(clip.option,true)
 assert.ok(meta.frames.every(f=>f.flowPaint))
 assert.equal(clip.images,20)
 assert.equal(clip.rows,9)
 await page.selectOption('#channel','CAM_F0')
 await page.evaluate(async()=>{await lab.seek(0);lab.render()})
 assert.equal(await page.evaluate(()=>lab.clip.channel),'CAM_F0')
 await page.screenshot({path:'evidence/paint60-replay.jpg',quality:94})
 assert.deepEqual(errors,[])
 const out={layout,clip,errors,sha256:digest(payload)}
 console.log(out)
 await writeFile('evidence/paint60-browser.json',JSON.stringify(out,null,2))
}finally{await close()}
