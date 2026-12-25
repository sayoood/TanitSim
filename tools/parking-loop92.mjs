import {launch} from './browser.mjs'
import {bayController} from './parking-feedback92.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const packets=[],errors=[]
const {page,close}=await launch(1360,829,'?test&vehicle=q4',p=>p.on('pageerror',err=>errors.push(String(err))))
try{
 await page.route('http://127.0.0.1:8787/**',async route=>{
  const req=route.request()
  if(req.method()!=='POST')return route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':'Content-Type'}})
  const data=req.postDataJSON()
  const {tick,cameras,parking,ego}=data,cmd=bayController(data)
  assert.equal(tick,packets.length*6)
  assert.deepEqual(cameras.map(c=>c.name),['CAM_F0','CAM_L0','CAM_R0','CAM_B0'])
  assert.ok(cameras.every(c=>c.jpeg.startsWith('data:image/jpeg;base64,')&&c.jpeg.length>1000))
  packets.push({tick,cameraBytes:cameras.map(c=>Buffer.from(c.jpeg.split(',')[1],'base64').length),target:parking.target,vx:ego.vx,gear:parking.gear,cmd})
  await route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*'},json:cmd})
 })
 await page.click('#garageLaunch')
 await page.selectOption('#parkDriver','4')
 await page.click('#parkStart')
 const outcome=await page.evaluate(async()=>{
  lab.advance(1)
  for(let i=0;i<=130;i++){
   const loop=performance.now()
   while(lab.controller.completed!==i*6&&performance.now()-loop<10000)await new Promise(r=>setTimeout(r,4))
   if(lab.controller.completed!==i*6||!lab.controller.last)throw Error('Missing reply at '+i+' '+lab.controller.state)
   if(i!==130)lab.advance(6)
  }
  lab.render()
  const {tick,contacts,ego}=lab.state
  return {tick,contacts,parking:ego.parking}
 })
 console.log(packets.length,outcome)
 assert.deepEqual(errors,[])
 assert.equal(outcome.parking.parked,1);assert.equal(outcome.contacts,0)
 assert.equal(packets.length,131)
 await page.screenshot({path:'evidence/garage92-feedback.png'})
 await writeFile('evidence/garage92-loop.json',JSON.stringify({controller:'bayController, local test client, goal and ego feedback only',outcome,packets},null,2))
}finally{await close()}
