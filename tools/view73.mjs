import {chromium} from 'playwright-core'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const source=resolve(process.argv[2]||'evidence/TaniWorld-compare73.html')
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1360,height:1040}})
const errors=[]
page.on('pageerror',e=>errors.push(String(e)))
page.on('request',req=>{if(!/^(file|data):/.test(req.url()))errors.push(req.url())})
try{
 await page.goto(pathToFileURL(source).href)
 await page.locator('#age b').first().waitFor({timeout:5000})
 assert.deepEqual(errors,[])
 const report=JSON.parse(await readFile('evidence/review73.json'))
 const check=async()=>{
  await page.locator('#frame').evaluate(img=>img.decode())
  assert.deepEqual(await page.locator('#frame').evaluate(img=>[img.naturalWidth,img.naturalHeight]),[960,512])
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  assert.equal(await page.locator('#chart polyline').count(),2)
  assert.equal(await page.locator('#trace rect').count(),32)
  assert.equal(await page.locator('#chart').evaluate(el=>/NaN|Infinity/.test(el.innerHTML)),false)
 }
 await check()
 if(!process.argv[2])await page.screenshot({path:'evidence/compare73.jpg',fullPage:true,quality:92})
 const summary=[]
 for(const mode of ['alternate','graph','pairs','review','decision','front']){
  await page.selectOption('#mode',mode)
  const s=report[mode].all
  assert.equal(await page.locator('#stats strong').last().textContent(),s.winner+' / '+s.n)
  assert.equal(await page.locator('#skip').isDisabled(),s.winner===s.n)
  if(s.winner<s.n){
   await page.click('#skip')
   assert.equal(await page.locator('#flag').textContent(),'Winner changed')
  }
  if(mode==='review'||mode==='decision'){
   await page.click('#fallback')
   assert.equal(await page.locator('#metrics tr').last().locator('td').last().textContent(),'FP32 rerun')
  }
  for(const tab of await page.locator('nav button').all()){
   await tab.click()
   await page.locator('#seek').press('End')
   await check()
   assert.equal(await page.locator('#age .old').count(),['front','alternate'].includes(mode)?2:0)
   assert.equal(await page.locator('output').textContent(),'32 / 32')
  }
  summary.push([mode,await page.locator('nav button').count()])
 }
 await page.setViewportSize({width:390,height:860})
 await page.locator('#seek').press('Home')
 await check()
 await page.click('#play')
 await page.waitForFunction(()=>document.querySelector('#seek').value>0,null,{timeout:2000})
 await page.click('#play')
 assert.equal(await page.locator('#play').textContent(),'Play')
 await check()
 assert.deepEqual(errors,[])
 console.log('Chrome verified',summary,'including narrow layout and playback')
}finally{await browser.close()}
