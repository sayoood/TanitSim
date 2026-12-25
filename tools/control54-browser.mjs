// Installed UI, control-mode selection, repeated signals and equal-pose C1 capture.
import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const errors=[]
const {page,close}=await launch(1600,964,'?test&vehicle=q4',async p=>{
 p.on('pageerror',e=>errors.push(String(e)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-460))})
})
try{
 await page.evaluate(()=>lab.render())
 await page.click('#settings')
 assert.equal(await page.inputValue('#refeControl'),'Original')
 assert.ok(await page.isHidden('#feedbackNote'))
 const modes=[]
 for(const label of ['Original','Short horizon + DDC']){
  await page.selectOption('#refeControl',label)
  modes.push(await page.evaluate(async()=>{
   const {observation}=await import('./src/data.js')
   const {beginTrip}=await import('./src/navigator.js')
   const a=beginTrip(5,6,'refe',lab.state.cfg)
   a.ego.steer=.21
   const o=observation(a,{},[])
   return {model:a.ego.model,command:o.navigation.command,ego:o.ego,mode:a.cfg.refeMode}
  }))
 }
 assert.ok(await page.isVisible('#feedbackNote'))
 await page.screenshot({path:'evidence/control54-settings.jpg',quality:94})
 assert.equal(modes[0].ego.tire_steering_angle,undefined)
 assert.equal(modes[1].ego.tire_steering_angle,-.21)
 assert.equal(modes[1].ego.wheelbase_m,2.764)
 assert.equal(modes[1].command,'straight')
 await page.click('#weather')
 assert.equal(await page.inputValue('#mainSignals'),'Near side')
 const readings=[]
 for(const option of ['Near side','Near + far side']){
  await page.selectOption('#mainSignals',option)
  const {jpeg,...reading}=await page.evaluate(async()=>{
   const {beginTrip}=await import('./src/navigator.js'),{skies}=await import('./src/view.js')
   const {calibratedRig}=await import('./src/calibrated.js')
   const s=beginTrip(9,8,'refe',lab.state.cfg)
   // Static optical check at a known pose. No driving result is inferred.
   s.ego.z=92+12.69+4.60+4.588/2;s.ego.s=(s.ego.s+151-s.ego.z)
   s.time=9.6;s.tick=576
   const v=lab.view
   v.resetOptics();v.update(s,skies)
   const jpeg=v.sensor(s,skies,calibratedRig()[0]).split(',')[1]
   const heads=v.scene.children.filter(n=>n.name.startsWith('Main repeater ')&&n.visible)
   return {jpeg,visible:heads.length,red:heads.filter(h=>h.material.color.getHex()===0xff2510).length,
    x:s.ego.x,z:s.ego.z,time:s.time,repeaters:s.cfg.repeaters,error:v.renderer.getContext().getError()}
  })
  assert.equal(reading.error,0)
  readings.push(reading)
  await writeFile('evidence/control54-'+(reading.repeaters?'far':'near')+'.jpg',Buffer.from(jpeg,'base64'))
 }
 assert.equal(readings[0].visible,0)
 assert.ok(readings[1].red>0)
 await page.click('#close')
 await page.evaluate(()=>{lab.render();lab.startTrip(9,8,'pilot',0)})
 await page.click('#settings');assert.ok(await page.isDisabled('#refeControl'))
 await page.click('#weather');assert.ok(await page.isDisabled('#mainSignals'))
 assert.deepEqual(errors,[])
 const out={modes,readings,errors}
 console.log(out)
 await writeFile('evidence/control54-browser.json',JSON.stringify(out,null,2))
}finally{await close()}

