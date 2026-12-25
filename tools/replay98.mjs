import {launch} from './browser.mjs'
import assert from 'node:assert/strict'
const errors=[],id=process.argv.includes('--installed')?'installed':'stage'
const {page,close}=await launch(1500,930,'?test&vehicle=q4',p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
})
try{
 await page.click('#library')
 await page.click('#policyDemo')
 await page.waitForFunction(()=>lab.clip?.policyVerified,null,{timeout:10000})
 const data=await page.evaluate(async()=>{
  const r=lab.clip
  await lab.seek(r.rows.length-1)
  lab.render()
  return [r.rows.length,r.current.policy.score,r.current.tick,r.current.ego.parking.distance]
 })
 console.log(data)
 assert.equal(data[2],1097)
 await page.click('#inspect')
 await page.waitForSelector('#policySummary')
 assert.match(await page.locator('#sampleDetails').innerText(),/Garage clearance/)
 assert.match(await page.locator('#sampleDetails').innerText(),/2\.78 m/)
 assert.match(await page.locator('#panel .metrics').innerText(),/1\.16 m/)
 assert.match(await page.locator('#sampleDetails').innerText(),/119\.220/)
 await page.locator('#policySummary').scrollIntoViewIfNeeded()
 await page.screenshot({path:'evidence/rl98-'+id+'-summary.png'})
 await page.click('#inspect')
 await page.evaluate(async()=>{await lab.seek(190);lab.render()})
 await page.screenshot({path:'evidence/rl98-'+id+'-replay.jpg'})
 await page.click('#exit')
 await page.click('#library')
 await page.setInputFiles('#upload','evidence/rl96-ramp.json')
 await page.waitForFunction(()=>lab.clip?.policyVerified,null,{timeout:9000})
 assert.deepEqual(errors,[])
 console.log('Demo, analysis, scrub, exit and import passed')
}finally{await close()}
