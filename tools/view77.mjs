import {chromium} from 'playwright-core'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const path=resolve(process.argv[2]||'evidence/TaniWorld-stone77.html')
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1380,height:1040}})
const errors=[]
page.on('pageerror',e=>errors.push(String(e)))
page.on('request',req=>{if(!/^(file|data):/.test(req.url()))errors.push(req.url())})
try{
 await page.goto(pathToFileURL(path).href)
 await page.locator('#stats strong').first().waitFor({timeout:5000})
 const check=async()=>{
  assert.deepEqual(await page.locator('#frame').evaluate(async img=>{await img.decode();return [img.naturalWidth,img.naturalHeight]}),[960,512])
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  for(const id of ['#plot','#chart']){
   assert.ok(await page.locator(id+' polyline').count())
   assert.equal(await page.locator(id).evaluate(el=>/NaN|Infinity/.test(el.innerHTML)),false)
  }
 }
 await check()
 if(!process.argv[2])await page.screenshot({path:'evidence/stone77-inspect.jpg',quality:94})
 const modes=await page.locator('#test option').evaluateAll(nodes=>nodes.map(n=>n.value))
 assert.equal(modes.length,10)
 for(const name of modes){
  await page.selectOption('#test',name)
  const {result:r}=JSON.parse(await readFile('evidence/stone77-'+name+'-review.json'))
  assert.match(await page.locator('#outcome').textContent(),r.pass?/Passed/:/Failed/)
  await page.click('#jump')
  if(r.firstBreach!=null)assert.ok((await page.locator('#meta').textContent()).includes('Tick '+Math.ceil(r.firstBreach/6)*6+' '))
  await check()
  await page.focus('#scrub');await page.keyboard.press('End')
  assert.ok((await page.locator('#meta').textContent()).includes('Tick '+(r.decisions-1)*6+' '))
  await check()
 }
 await page.locator('#matrix button').first().click()
 assert.equal(await page.locator('#test').inputValue(),modes[0])
 await page.focus('#scrub');await page.keyboard.press('End')
 await page.click('#play')
 await page.waitForFunction(()=>Number(document.getElementById('scrub').value)===1,null,{timeout:3500})
 await page.click('#play')
 await page.setViewportSize({width:375,height:852})
 await check()
 assert.deepEqual(errors,[])
 console.log('Verified local viewer, '+modes.length+' tests, 960 × 512 images, playback and 375 px width')
}finally{await browser.close()}
