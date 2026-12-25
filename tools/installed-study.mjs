import {launch} from './browser.mjs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {writeFile,readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const errors=[],root=process.env.TANI_INSTALL||'.'
const {page,close}=await launch(1504,908,'?test',async p=>p.on('pageerror',e=>errors.push(String(e))))
const bridge=spawn(process.env.TANI_PYTHON||'python',['-B',root+'/tools/bridge.py','--policy','refe','--ui-port',new URL(page.url()).port],{env:{...process.env,TANI_REFE_MODE:'reference'},windowsHide:true,stdio:['ignore','pipe','inherit']})
try{
 await Promise.race([once(bridge.stdout,'data'),once(bridge,'exit').then(()=>{throw Error('Bridge exited')})])
 const build=await page.evaluate(async()=>(await import('./src/build.js')).build)
 await page.click('#rig');await page.click('#brown')
 await page.click('#settings')
 await page.waitForFunction(()=>document.querySelector('.engineNote')?.textContent.includes('Native FP32'))
 const modes=await page.locator('#engineChoice option').allTextContents()
 const checks=[]
 for(const mode of ['trt-fp16','trt-graph']){
  await page.selectOption('#engineChoice',mode)
  await page.click('#warmEngine')
  await page.waitForFunction(()=>document.querySelector('.engineNote')?.textContent.includes('Warm-up complete'))
  const check=await page.evaluate(async()=>{
   const {observation}=await import('./src/data.js')
   const {skies}=await import('./src/view.js')
   lab.view.update(lab.state,skies)
   const imgs=Object.fromEntries(lab.rig.map(c=>[c.name,lab.view.sensor(lab.state,skies,c,false)]))
   const r=await lab.controller.request(observation(lab.state,imgs,lab.rig),{},'sync')
   if(!r)throw Error(lab.controller.state)
   return {engine:r.plan.profile,index:r.plan.index,control:r.control,ms:r.received-r.sent}
  })
  assert.equal(check.engine,mode)
  checks.push(check)
 }
 assert.deepEqual(checks[0].control,checks[1].control)
 await page.click('#close')
 await page.setInputFiles('#upload',[3,1,2].map(n=>root+'/evidence/REFe-nav-0-7-trt-graph-fast-'+n+'.zip'))
 await page.waitForFunction(()=>lab.clip?.rows.length===493,null,{timeout:30000})
 const route=await page.evaluate(async()=>{await lab.seek(492);lab.render();return {tick:lab.clip.current.tick,parts:lab.clip.parts,end:lab.clip.meta.route.end}})
 assert.equal(route.end.status,'reached')
 assert.equal(route.parts,3)
 await page.screenshot({path:'evidence/installed-route.jpg',quality:94})
 await page.evaluate(()=>lab.exitReplay())
 await page.setInputFiles('#upload',root+'/evidence/applied-trt-graph-live.zip')
 await page.waitForFunction(()=>lab.clip?.rows.length===162,null,{timeout:15000})
 await page.click('#inspect')
 const coverage=await page.locator('#liveCoverage').innerText()
 const dl=page.waitForEvent('download')
 await page.click('#driverCSV')
 const file=await dl
 const csv=await readFile(await file.path(),'utf8')
 const expected=await readFile(root+'/evidence/applied-trt-graph-live.csv','utf8')
 assert.equal(csv,expected)
 assert.deepEqual(errors,[])
 const output={build,modes,checks,route,coverage,rows:csv.trim().split('\n').length-1,errors}
 console.log(output)
 await writeFile('evidence/installed-31.json',JSON.stringify(output,null,2))
}finally{bridge.kill();await close()}
