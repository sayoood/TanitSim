import {launch} from './browser.mjs'
import {fileURLToPath} from 'node:url'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const {page,close}=await launch(1440,874,'?test&vehicle=q4')
const errors=[]
page.on('pageerror',err=>errors.push(String(err)))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
try{
 const report=await page.evaluate(async()=>({build:(await import('./src/build.js')).build,model:lab.state.ego.model}))
 assert.equal(report.build,'TaniWorld 0.87.1')
 assert.equal(report.model,'q4')
 const checks=[]
 for(const [name,zone,tick] of [['East Works',1,539],['Mill Narrows',15,690],['School Crossing',16,306],['Civic March',17,515],['Loose Load',18,319],['Viaduct Drop',19,379],['Palm Promenade',8,235],['Orchard Circle',2,313]]){
  await page.locator('#location').click()
  const item=page.locator('#menu button').filter({hasText:name})
  await item.scrollIntoViewIfNeeded({timeout:30000})
  await item.click({timeout:45000})
  const result=await page.evaluate(tick=>{
   lab.setMode(1);lab.advance(tick);lab.render()
   return {zone:lab.state.zone,tick:lab.state.tick,crew:lab.state.people.filter(a=>a.site).length,phase:lab.state.encounter?.phase,contacts:lab.state.contacts}
  },tick)
  assert.equal(result.zone,zone)
  assert.equal(result.tick,tick)
  assert.equal(result.crew,3)
  assert.equal(result.contacts,0)
  await page.screenshot({path:'menu87-'+zone+'.jpg',quality:94})
  checks.push({name,...result})
 }
 await page.locator('#traffic').click()
 const preference=page.locator('select').filter({hasText:'Oncoming first'})
 assert.equal(await preference.count(),1)
 await preference.selectOption({label:'Ego first'})
 await page.locator('select').filter({hasText:'Inspection patrols'}).selectOption({label:'Off'})
 await page.locator('#apply').click()
 const opts=await page.evaluate(()=>[lab.state.cfg.meeting,lab.state.people.filter(a=>a.site).length])
 assert.deepEqual(opts,[1,0])
 for(const name of ['works','passage','yield','play','march','load','bridge']){
  const file=fileURLToPath(new URL('../evidence/road87-replay-'+name+'.zip',import.meta.url))
  await page.locator('#upload').setInputFiles(file)
  await page.waitForFunction(()=>lab.clip?.rows.length>0,null,{timeout:30000})
  const part=await page.evaluate(async()=>{
   const r=lab.clip,j=Math.floor(r.rows.length/2)
   await lab.seek(j);lab.render()
   const f=r.get(j)
   const result={zone:f.zone,tick:f.tick,images:r.meta.samples,people:f.people.length,objects:f.objects?.length??0}
   lab.exitReplay()
   return result
  })
  console.log(name,part)
  checks.push({replay:name,...part})
 }
 assert.deepEqual(errors,[])
 await writeFile('evidence/road87-menu.json',JSON.stringify({...report,checks,errors},null,2))
}finally{await close()}
