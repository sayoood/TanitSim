// Exercise a normal launch, without lab, fixed clocks or test parameters.
import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const failures=[],simulate=process.argv.includes('--missing')
let attempts=0
const {page,close}=await launch(1600,964,'',async p=>{
 p.on('pageerror',e=>failures.push(String(e)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))failures.push(m.text().slice(-460))})
 await p.route('**/public/q4-body.glb',r=>simulate&&++attempts===1?r.fulfill({status:404,body:''}):r.continue())
})
try{
 const name='Audi Q4 e-tron · A6 cabin'
 const status=async()=>page.evaluate(()=>({
  active:document.querySelector('[data-view].on')?.dataset.view,
  fps:document.querySelector('#fps').textContent,
  test:!!window.lab
 }))
 const check=async(vehicle,angle)=>{
  await page.click('#rig')
  assert.equal(await page.inputValue('#egoModel'),vehicle)
  if(angle)assert.equal(await page.inputValue('#cabinAngle'),angle)
  await page.click('#close')
 }
 const frame=async label=>{
  await page.waitForFunction(()=>document.querySelector('#toast').hidden)
  await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
  await page.screenshot({path:'evidence/q4-53-'+label+'.jpg',quality:96})
 }
 await page.waitForFunction(()=>/\d/.test(document.querySelector('#fps').textContent))
 const start=await status()
 assert.equal(start.test,false)
 assert.equal(start.active,'drone')
 if(simulate){
  await check('Concept')
  await page.click('#rig')
  await page.selectOption('#egoModel',name)
  await page.click('#loadEgo')
  await page.waitForFunction(()=>document.querySelector('[data-view].on')?.dataset.view==='cabin')
  assert.equal(attempts,2)
  await check(name,'Road')
 }else{
  await check(name,'Cockpit')
  await frame('default')
  await page.keyboard.press('3')
  await frame('cockpit')
  assert.equal((await status()).active,'cabin')
  for(const [angle,label] of [['Passenger display','passenger'],['Road','road']]){
   await page.keyboard.press('j')
   await check(name,angle)
   await frame(label)
  }
  await page.keyboard.press('1')
  await check(name,'Road')
  assert.equal((await status()).active,'drone')
 }
 const end=await status()
 assert.deepEqual(failures,[])
 const outcome={name,simulate,start,end,failures}
 console.log(outcome)
 await writeFile('evidence/q4-53-start'+(simulate?'-retry':'')+'.json',JSON.stringify(outcome,null,2))
}finally{await close()}

