// Build a short open-loop profile replay, then check the actual inspector
// with current and old ZIPs, including impacts between state samples.
import {launch} from './browser.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {strict as assert} from 'node:assert'
const {page,close}=await launch(1640,1016,'?test'),errors=[]
page.on('pageerror',err=>errors.push(err.message))
try{
 const results=[]
 for(const name of ['circle-calibrated','circle-calibrated-next']){
  const data=JSON.parse(await readFile('evidence/refe-'+name+'.json'))
  results.push(...data.results.map(({steer,throttle,brake})=>({steer,throttle,brake})))
 }
 const data=await page.evaluate(async commands=>{
  const {step,createSim}=await import('./src/sim.js')
  const {skies}=await import('./src/view.js')
  const {camera,Recording}=await import('./src/data.js')
  const {build}=await import('./src/build.js')
  lab.reset(2);lab.chooseView('drone')
  lab.configure({},{back:7.8,height:7.65,side:.28,fov:57,tilt:39})
  const sim=createSim(2)
  const advance=()=>step(sim,commands[Math.floor(sim.tick/6)])
  while(sim.tick<1680)advance()
  const rig=[{...camera('front'),pitch:-5},{...camera('lower_left'),right:-.954,up:.75,forward:1.04,pitch:-44,yaw:-35,fov:106}]
  const rec=new Recording(sim,rig,'Open-loop replay',lab.view.world.parked)
  Object.assign(rec.meta,{build,session:Date.now(),part:1,scheduleOrigin:1680,quality:'Balanced',clock:'offline',controls:'Archived calibrated trial commands reapplied with the 0.12 curb profile. No fresh REFe predictions.'})
  while(sim.tick<=1980){
   if(sim.tick%3===0){
    const images={}
    if(sim.tick%6===0){
     lab.view.update(sim,skies)
     for(const c of rig)images[c.name]=lab.view.sensor(sim,skies,c)
    }
    rec.push(sim,skies,null,images)
   }
   advance()
  }
  const blob=await rec.zip('offline replay')
  window.saveProfile=()=>{
   const a=document.createElement('a')
   a.href=URL.createObjectURL(blob);a.download='TaniWorld-curb.zip';a.click()
  }
  return {states:rec.meta.frames.length,images:rec.meta.samples,bytes:blob.size}
 },results)
 console.log(data)
 const dest=resolve('evidence/TaniWorld-curb.zip'),save=page.waitForEvent('download')
 await page.evaluate(()=>window.saveProfile())
 await (await save).saveAs(dest)
 const checks=[]
 page.setDefaultTimeout(7500)
 for(const [label,file,ticks] of [['profile',dest,[1888,1918]],['legacy',resolve('evidence/REFe-circle-calibrated-next.zip'),[1870,1891]],['native',resolve('evidence/REFe-circle-calibrated-curb-next.zip'),[1519]]]){
  await page.setInputFiles('#upload',file)
  await page.waitForFunction(()=>lab.clip&&!lab.clip.loading)
  await page.click('#inspect');await page.click('#curbCheck')
  for(const [i,tick] of ticks.entries()){
   if(i)await page.click('#nextHit')
   await page.waitForFunction(t=>lab.clip.current.tick===t&&!lab.clip.loading,3*Math.ceil(tick/3))
   await page.mouse.move(10,110)
   const check=await page.evaluate(()=>{
    document.querySelector('#toast').hidden=true
    lab.render()
    const c=document.querySelector('#curbMap'),p=document.querySelector('#panel')
    const get=id=>document.getElementById(id).textContent
    return {tick:lab.clip.current.tick,title:get('contactTime'),description:get('curbNote'),section:get('heightCut'),
     active:lab.clip.play,overflow:p.scrollWidth-p.clientWidth,width:c.clientWidth}
   })
   checks.push({label,...check})
   assert.ok(!check.active&&check.width>250&&check.overflow<=1)
   assert.ok(check.title.includes('Tick '+tick+' '))
   assert.ok(check.description.includes(label!=='legacy'?'front left':'straight wheels'))
   if(i===0)await page.screenshot({path:'evidence/curb-'+label+'.jpg',quality:94})
  }
  if(ticks.length>1)await page.click('#prevHit')
  await page.click('#backMetrics')
  assert.ok(await page.locator('#csv').isVisible())
  await page.evaluate(()=>lab.exitReplay())
 }
 assert.deepEqual(errors,[])
 await writeFile('evidence/curb-player.json',JSON.stringify({data,checks},null,2))
 console.log('Verified',checks.map(c=>[c.label,c.title,c.tick]))
}finally{await close()}

