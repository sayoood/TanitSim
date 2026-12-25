import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {stat} from 'node:fs/promises'
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const page=await browser.newPage({viewport:{width:1360,height:840}})
 const errors=[]
 page.on('pageerror',e=>errors.push(String(e)))
 await page.goto(new URL('../docs/road-review-87.html',import.meta.url).href)
 await page.waitForFunction(()=>document.querySelector('video').readyState>=2)
 await page.screenshot({path:'gallery87.jpg',quality:92})
 const buttons=page.locator('aside button')
 assert.equal(await buttons.count(),7)
 for(let i=0;i<7;i++){
  await buttons.nth(i).click()
  await page.waitForFunction(()=>document.querySelector('video').currentTime>.08)
  const url=await page.locator('#zip').evaluate(e=>e.href)
  assert.ok((await stat(new URL(url))).size>100000)
 }
 await page.locator('#film').evaluate(v=>v.pause())
 await page.locator('#later').evaluate(v=>v.play())
 await page.waitForFunction(()=>document.querySelector('#later').currentTime>.08)
 for(let i=0;i<8;i++){
  await page.selectOption('#pose',{index:i})
  await page.evaluate(async()=>Promise.all(Array.from(document.images,m=>m.decode())))
  assert.ok(await page.evaluate(()=>document.images[0].naturalWidth===document.images[1].naturalWidth))
 }
 await page.locator('input').press('ArrowRight')
 assert.equal(await page.locator('#split').evaluate(a=>a.style.left),'51%')
 assert.deepEqual(errors,[])
 console.log('8 videos, 7 archives, 8 image pairs and comparison slider passed')
}finally{await browser.close()}
