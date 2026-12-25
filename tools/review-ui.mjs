// Use a disposable HTTP port for the app. The bridge exits with the test.
import {launch} from './browser.mjs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const errors=[],root=process.env.TANI_INSTALL||'.'
const {page,close}=await launch(1280,790,'?test',async p=>p.on('pageerror',e=>errors.push(String(e))))
const bridge=spawn(process.env.TANI_PYTHON||'python',['-B','tools/bridge.py','--policy','refe','--ui-port',new URL(page.url()).port],{cwd:root,env:{...process.env,TANI_REFE_MODE:'reference'},windowsHide:true,stdio:['ignore','pipe','inherit']})
try{
 await Promise.race([once(bridge.stdout,'data'),once(bridge,'exit').then(()=>{throw Error('Bridge exited')})])
 const build=await page.evaluate(async()=>(await import('./src/build.js')).build)
 await page.click('#rig');await page.click('#brown');await page.click('#close')
 await page.click('#settings')
 const labels=await page.locator('#engineChoice option').allTextContents()
 assert.equal(await page.inputValue('#engineChoice'),'auto')
 await page.selectOption('#engineChoice','trt-review')
 await page.waitForFunction(()=>document.querySelector('.engineNote').textContent.startsWith('Ready'),null,{timeout:6000})
 await page.click('#warmEngine')
 await page.waitForFunction(()=>document.querySelector('.engineNote').textContent.startsWith('Warm-up complete'),null,{timeout:16000})
 const warmup=await page.locator('#enginePanel .engineNote').innerText()
 await page.click('#close')
 for(const mode of [2,3]){
  await page.evaluate(m=>lab.setMode(m),mode)
  assert.equal(await page.locator('#mode span').first().textContent(),'Manual')
 }
 await page.click('#settings')
 await page.selectOption('#engineChoice','reference')
 await page.click('#close')
 for(const mode of [2,3]){
  await page.evaluate(m=>lab.setMode(m),mode)
  await page.click('#settings')
  const state=await page.evaluate(()=>({mode:document.querySelector('#mode span').textContent,engine:lab.controller.engine,reviewDisabled:document.querySelector('#engineChoice option[value="trt-review"]').disabled}))
  console.log(state)
  assert.deepEqual(state,{mode:mode===2?'Manual + shadow':'External · live',engine:'reference',reviewDisabled:true})
  await page.click('#close')
 }
 await page.evaluate(()=>lab.setMode(0))
 await page.click('#navigator')
 await page.selectOption('#tripFrom','2')
 await page.selectOption('#tripTo','11')
 await page.selectOption('#tripDriver','refe')
 await page.selectOption('#tripPlanner','24')
 await page.selectOption('#engineChoice','trt-review')
 await page.selectOption('#tripPace','immediate')
 await page.selectOption('#tripCapture','1024')
 await page.waitForFunction(()=>document.querySelector('.engineNote').textContent.startsWith('Ready'),null,{timeout:6000})
 const layout=[]
 for(const [width,height] of [[1440,900],[1280,720],[1280,790]]){
  await page.setViewportSize({width,height})
  const b=await page.locator('#tripGo').boundingBox()
  layout.push({width,height,buttonEnd:b.y+b.height})
  assert.ok(b.y+b.height<=height)
 }
 await page.screenshot({path:'evidence/installed-options-37.jpg',quality:94})
 await page.click('#close')
 await page.setInputFiles('#upload',[3,1,2].map(n=>root+'/evidence/REFe-nav-2-11-trt-review-fast-ticks24-'+n+'.zip'))
 await page.waitForFunction(()=>lab.clip?.rows.length===591,null,{timeout:40000})
 await page.click('#inspect')
 const readings=[]
 for(const tick of [192,0,240,1770,192]){
  await page.evaluate(async t=>{await lab.seek(t/3);lab.render()},tick)
  const label=await page.locator('#recordedEngine').innerText()
  assert.ok(label.includes('2.5 Hz')&&label.includes('10 Hz'))
  assert.ok(label.includes([192,240].includes(tick)?'Native FP32':'FP16 graph'))
  readings.push({tick,label})
 }
 const route=await page.evaluate(()=>({tick:lab.clip.current.tick,parts:lab.clip.parts,end:lab.clip.meta.route.end}))
 assert.equal(route.end.status,'impact')
 assert.equal(route.parts,3)
 await page.screenshot({path:'evidence/installed-route-37.jpg',quality:94})
 assert.deepEqual(errors,[])
 const out={build,labels,warmup,layout,readings,route,errors}
 console.log(out)
 await writeFile('evidence/installed-37.json',JSON.stringify(out,null,2))
}finally{bridge.kill();await close()}
