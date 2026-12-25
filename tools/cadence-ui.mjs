// Verify current browser controls and import one of the recorded routes.
import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const errors=[],root=process.env.TANI_INSTALL||'.'
const {page,close}=await launch(1280,790,'?test',async p=>p.on('pageerror',e=>errors.push(String(e))))
try{
 const build=await page.evaluate(async()=>(await import('./src/build.js')).build)
 await page.click('#settings')
 const labels=await page.locator('#syncPlanner option').allTextContents()
 assert.equal(labels.length,4)
 assert.equal(await page.inputValue('#syncPlanner'),'6')
 for(const n of [12,18,24,6,24]){
  await page.selectOption('#syncPlanner',String(n))
  assert.equal(await page.evaluate(()=>lab.controller.syncTicks),n)
 }
 await page.click('#close')
 for(const mode of [2,3]){
  await page.evaluate(m=>lab.setMode(m),mode)
  await page.click('#settings')
  assert.ok(await page.isDisabled('#syncPlanner'))
  await page.click('#close')
 }
 await page.evaluate(()=>lab.setMode(0))
 await page.click('#navigator')
 await page.selectOption('#tripFrom','0')
 await page.selectOption('#tripTo','7')
 await page.selectOption('#tripDriver','refe')
 assert.equal(await page.inputValue('#tripPlanner'),'24')
 await page.selectOption('#engineChoice','trt-graph')
 await page.selectOption('#tripPace','immediate')
 await page.selectOption('#tripCapture','1024')
 const layout=[]
 for(const [width,height] of [[1440,900],[1280,720],[1280,790]]){
  await page.setViewportSize({width,height})
  const b=await page.locator('#tripGo').boundingBox()
  layout.push({width,height,buttonEnd:b.y+b.height})
  assert.ok(b.y+b.height<=height)
 }
 await page.click('#close')
 await page.setInputFiles('#upload',[3,1,2].map(n=>root+'/evidence/REFe-nav-0-7-trt-graph-fast-ticks24-'+n+'.zip'))
 await page.waitForFunction(()=>lab.clip?.rows.length===475,null,{timeout:35000})
 await page.evaluate(async()=>{await lab.seek(474);lab.render()})
 await page.click('#inspect')
 const label=await page.locator('#recordedEngine').innerText()
 assert.ok(label.includes('2.5 Hz')&&label.includes('10 Hz'))
 const route=await page.evaluate(()=>({tick:lab.clip.current.tick,parts:lab.clip.parts,end:lab.clip.meta.route.end}))
 assert.equal(route.end.status,'reached')
 assert.equal(route.parts,3)
 await page.screenshot({path:'evidence/installed-route-34.jpg',quality:94})
 assert.deepEqual(errors,[])
 const out={build,labels,layout,label,route,errors}
 console.log(out)
 await writeFile('evidence/installed-34.json',JSON.stringify(out,null,2))
}finally{await close()}
