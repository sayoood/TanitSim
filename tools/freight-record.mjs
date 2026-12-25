// Paired counterfactual. Same vehicle poses, camera setup, weather and traffic
// preferences. Change only the longitudinal ego input for 170 ticks.
import {launch} from './browser.mjs'
import {resolve} from 'node:path'
import {readFile,writeFile} from 'node:fs/promises'
import {unpack} from '../src/data.js'
import {passingCSV,measures} from '../src/analysis.js'
import assert from 'node:assert/strict'
const {page,close}=await launch(1700,994,'?test')
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
try{
 const report=[]
 let previous
 for(const yielding of [false,true]){
  const name=yielding?'yield':'close',base=resolve('evidence/TaniWorld-pass-'+name)
  const result=await page.evaluate(async yielding=>{
   const {createSim,pilot,step}=await import('./src/sim.js')
   const {camera,lensPreset,Recording,download}=await import('./src/data.js')
   const {build}=await import('./src/build.js')
   const {skies}=await import('./src/view.js')
   const {rigCost}=await import('./src/rig.js')
   const w={...skies,hour:14.1,azimuth:81},rig=[{...camera('front'),...lensPreset,auto:false,fov:66,maps:true},
    {...camera('right',78,.68,.85),width:640,height:360,fov:108},{...camera('rear',157,.64,-1.47),width:640,height:360,fov:98}]
   lab.setMode(1);lab.setRig(rig);lab.configure(w);lab.reset(13,{...lab.state.cfg,approach:56})
   const s=createSim(13,{...lab.state.cfg,approach:56}),v=lab.view
   const rec=new Recording(s,rig,yielding?'Route pilot + 170-tick brake':'Route pilot',v.world.parked)
   Object.assign(rec.meta,{build,session:Date.now(),scheduleOrigin:0,part:1,clock:'scripted',quality:'Balanced'})
   v.resetOptics();v.prepareRig(rigCost(rig))
   let peak=0
   for(let i=0;i<=720;i++){
    if(i%3===0){
     const images={},maps={},meter={}
     if(i%6===0){
      v.update(s,w)
      for(const c of rig)images[c.name]=v.sensor(s,w,c,true,m=>{meter[c.name]=m})
      maps.front=v.raster(s,rig[0])
     }
     rec.push(s,w,null,images,maps)
     if(Object.keys(meter).length)rec.attachMeter(meter)
     if(rec.pending.size>=7)await Promise.all(rec.pending)
    }
    if(i===720)break
    const cmd=pilot(s)
    if(yielding&&i>=240&&i<410){cmd.throttle=0;cmd.brake=.155}
    step(s,cmd);peak=Math.max(peak,-s.ego.acc)
   }
   const blob=await rec.zip('manual')
   v.releaseMaps()
   window.save=()=>download({blob,id:rec.meta.session})
   return {yielding,bytes:blob.size,meters:s.meters,contacts:s.contacts,interventions:s.emergencyClamps,peakDeceleration:peak,events:s.passingEvents.filter(p=>p.actor===5203),rows:rec.meta.frames.length}
  },yielding)
  const save=page.waitForEvent('download');await page.evaluate(()=>window.save())
  await(await save).saveAs(base+'.zip')
  const {meta,files}=await unpack(new Blob([await readFile(base+'.zip')]))
  if(previous){
   for(const [i,f] of meta.frames.entries()){
    if(f.tick>240)break
    const other=previous.meta.frames[i]
    assert.deepEqual(f.ego,other.ego);assert.deepEqual(f.cars,other.cars);assert.deepEqual(f.people,other.people)
    for(const p of Object.values(f.paths))assert.deepEqual(files[p],previous.files[p])
    if(f.rasters)for(const p of Object.values(f.rasters.front))assert.deepEqual(files[p],previous.files[p])
   }
   result.identicalThroughTick=240
  }
  previous={meta,files}
  assert.equal(result.interventions,0);assert.equal(result.contacts,0)
  assert.equal(result.events[1].type,yielding?'commit':'cancel')
  assert.equal(meta.mapSamples,121);assert.equal(meta.samples,363)
  await page.setInputFiles('#upload',base+'.zip');await page.waitForFunction(()=>!!lab.clip)
  await page.evaluate(async()=>{
   lab.chooseView('drone')
   if(lab.clip.play)document.querySelector('#play').click()
   document.querySelector('#channel').value='front'
   await lab.seek(120);lab.render()
  })
  await page.click('#inspect')
  const csv=page.waitForEvent('download');await page.click('#passingCSV');await(await csv).saveAs(base+'.csv')
  assert.equal(await readFile(base+'.csv','utf8'),passingCSV(meta.frames.map(measures(meta))))
  await page.locator('#events button').filter({hasText:yielding?'5203 · Merge':'5203 · Canceled'}).first().click()
  await page.waitForFunction(t=>lab.clip.rows[lab.clip.index].tick===t,Math.ceil(result.events[1].tick/3)*3)
  await page.evaluate(()=>{lab.render();document.querySelector('#toast').hidden=true})
  await page.screenshot({path:base+'.jpg',quality:94})
  const point=await page.evaluate(async()=>{
   const p=lab.clip.pixelData
   const n=p.table.get(5204).count
   await lab.seek(0)
   lab.exitReplay()
   return n
  })
  console.log(name,result.meters,result.events.map(p=>[p.tick,p.type,p.follower,p.rearGap]),point)
  report.push(result)
 }
 await writeFile('evidence/freight-pair.json',JSON.stringify(report,null,2))
 assert.deepEqual(errors,[])
}finally{await close()}
