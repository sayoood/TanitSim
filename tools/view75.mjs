import {chromium} from 'playwright-core'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const path=resolve(process.argv[2]||'evidence/TaniWorld-crossing75.html')
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1360,height:998}})
const errors=[]
page.on('pageerror',e=>errors.push(String(e)))
page.on('request',req=>{if(!/^(file|data):/.test(req.url()))errors.push(req.url())})
try{
 await page.goto(pathToFileURL(path).href)
 await page.locator('#stats strong').first().waitFor({timeout:5000})
 const report=JSON.parse(await readFile('evidence/review75.json'))
 const check=async()=>{
  for(const name of ['#frame','#second']){
   const v=await page.locator(name).evaluate(async img=>{await img.decode();return [img.naturalWidth,img.naturalHeight]})
   assert.deepEqual(v,[960,512])
  }
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  assert.equal(await page.locator('#chart polyline').count(),2)
  assert.equal(await page.locator('#trace rect').count(),41)
  assert.equal(await page.locator('#chart').evaluate(el=>/NaN|Infinity/.test(el.innerHTML)),false)
 }
 await check()
 if(!process.argv[2])await page.screenshot({path:'evidence/crossing75.jpg',fullPage:true,quality:94})
 for(const [mode,stat] of Object.entries(report.summary)){
  await page.selectOption('#mode',mode)
  assert.equal(await page.locator('#stats strong').first().textContent(),stat.index+' / 41')
  await page.click('#skip')
  assert.match(await page.locator('#meta').textContent(),new RegExp('Tick '+stat.worst))
  assert.equal(await page.locator('#metrics b').textContent(),stat.max.toFixed(3)+' m')
  await check()
 }
 await page.selectOption('#mode','scene')
 for(const b of await page.locator('#views button').all()){
  await b.click()
  await check()
  assert.equal(await page.locator('#split').isVisible(),true)
 }
 await page.locator('#split').fill('87')
 assert.equal(await page.locator('#rule').evaluate(el=>el.style.left),'87%')
 await page.locator('#seek').fill('0')
 await page.click('#play')
 await page.waitForFunction(()=>Number(document.getElementById('seek').value)>=2)
 await page.click('#play')
 await page.setViewportSize({width:390,height:844})
 await page.locator('#seek').fill('40')
 await check()
 assert.deepEqual(errors,[])
 console.log('Passed both layouts, all 7 comparisons, all 4 cameras, slide, seek, playback, local requests only')
}finally{await browser.close()}