import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const errors=[],id=process.argv.includes('--installed')?'installed':'stage'
const name='evidence/comfort102-'+id
const {page,close}=await launch(1500,930,'?test&vehicle=q4',p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
})
try{
 await page.evaluate(async()=>{
  const {camera}=await import('./src/data.js')
  lab.setRig([{...camera(),width:960,height:540,fps:4,maps:true}])
 })
 const plates=await page.evaluate(async()=>{
  const {instruments}=await import('./src/a6-screens.js')
  const {createSim,step,pilot}=await import('./src/sim.js')
  const {skies}=await import('./src/view.js')
  const screen=instruments(),tex=screen.material.map
  const get=s=>{
   screen.update(s,skies,false)
   const {data}=tex.image.getContext('2d').getImageData(1450,45,529,304)
   let ego=0,target=0,x=0
   for(let i=0;i<data.length;i+=4){
    const r=data[i],g=data[i+1],b=data[i+2]
    if(g-r>89&&g>159&&b>127){ego++;x+=(i/4)%529}
    if(r-b>42&&r>92&&g>67)target++
   }
   return {ego,target,meanX:ego?x/ego:null}
  }
  const s=createSim(21,{parkingTask:13,egoModel:'q4',rampPhysics:true,rampPaceKmh:9})
  const start=get(s)
  for(let i=0;i<580;i++)step(s,pilot(s))
  const mid=get(s)
  const bay=get(createSim(21,{parkingTask:0,egoModel:'q4'}))
  const street=get(createSim(0,{egoModel:'q4'}))
  tex.dispose();screen.material.dispose()
  return {start,mid,bay,street}
 })
 console.log(plates)
 assert.ok(plates.start.ego>100&&plates.mid.meanX>plates.start.meanX+140&&plates.bay.ego>100&&plates.bay.target>40)
 assert.equal(plates.street.target,0)
 await page.click('#garageLaunch')
 assert.equal(await page.isVisible('#rampPace'),false)
 await page.click('#parkDialog [data-index="13"]')
 await page.selectOption('#parkGrade','0')
 assert.equal(await page.isVisible('#rampPace'),false)
 await page.selectOption('#parkGrade','1')
 await page.selectOption('#parkDriver','0')
 assert.equal(await page.isVisible('#rampPace'),false)
 await page.selectOption('#parkDriver','1')
 await page.selectOption('#rampPace','9')
 await page.evaluate(()=>Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations===1).map(a=>a.finished.catch(()=>{}))))
 await page.screenshot({path:name+'-menu.jpg',quality:94})
 await page.click('#parkRec')
 let v=0,j=0,b=0
 for(let i=0;i<23;i++){
  const stats=await page.evaluate(async i=>{
   const s=lab.state
   if(!lab.rec||s.cfg.rampPaceKmh!==9)throw Error('Missing recording or ramp pace')
   let peak=0,jerk=0,minimum=100
   for(let q=0;q<60;q++){
    const a=s.ego.acc
    lab.advance(1)
    peak=Math.max(peak,s.ego.v)
    jerk=Math.max(jerk,Math.abs(s.ego.acc-a)*60)
    minimum=Math.min(minimum,s.ego.v)
   }
   await Promise.all(lab.rec.pending)
   if(i===6)lab.chooseView('cabin')
   if(i===10)lab.chooseView('front')
   lab.render()
   return {peak,jerk,minimum}
  },i)
  v=Math.max(v,stats.peak);j=Math.max(j,stats.jerk);b=Math.min(b,stats.minimum)
  if([7,11].includes(i))await page.screenshot({path:name+(i===7?'-cabin':'-front')+'.jpg',quality:96})
 }
 const result=await page.evaluate(async()=>{
  const {unpack,validateManifest}=await import('./src/data.js')
  const s=lab.state,run=await lab.stopRecording()
  const {meta,files}=await unpack(run.blob)
  validateManifest(meta,files)
  const speed=meta.config.rampPaceKmh
  meta.config.rampPaceKmh=100
  let rejected=false
  try{validateManifest(meta,files)}catch(e){rejected=e.message==='Invalid ramp pace'}
  await lab.openRun(run.blob)
  const r=lab.clip
  await lab.seek(r.rows.length-1)
  lab.render()
  return {build:meta.build,rejected,speed,images:meta.samples,maps:meta.mapSamples,frames:meta.frames.length,tick:s.tick,contacts:s.contacts,
   parked:s.ego.parking.parked,error:s.ego.parking.distance,replayTick:r.current.tick,replaySpeed:r.meta.config.rampPaceKmh}
 })
 Object.assign(result,{peak:v,jerk:j,minSpeed:b,errors,plates})
 console.log(result)
 assert.ok(result.parked===1&&!result.contacts&&result.tick===1380&&result.maps===result.images&&result.images===93)
 assert.ok(result.rejected&&result.replaySpeed===9&&result.replayTick===result.tick)
 assert.ok(v<=2.5&&j<3.001&&b>=0)
 assert.deepEqual(errors,[])
 await writeFile(name+'.json',JSON.stringify(result,null,2))
}finally{await close()}
