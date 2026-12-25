import {chromium} from 'playwright-core'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const lamps=process.argv.includes('--lamps'),rev=lamps?68:67
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1480,height:890}})
try{
 const errors=[]
 page.on('pageerror',e=>errors.push(String(e)))
 await page.goto(pathToFileURL(resolve('evidence/TaniWorld-REFe'+rev+'.html')).href)
 for(const name of lamps?['finish','mixed']:['finish','mixed','fp8','mlp8']){
  await page.selectOption('#compare',name)
  await page.click('#worst')
  const result=await page.evaluate(async()=>{
   await Promise.all([...document.querySelectorAll('article img')].map(img=>img.decode()))
   return {dims:[...document.querySelectorAll('article img')].map(img=>[img.naturalWidth,img.naturalHeight]),bars:document.querySelectorAll('svg rect').length,
    frame:document.querySelector('#time').innerText,peak:document.querySelector('#peak').innerText,shift:document.body.scrollWidth-innerWidth}
  })
  assert.deepEqual(result.dims,[[960,512],[960,512]])
  assert.equal(result.bars,20)
  assert.ok(result.shift<=0)
  console.log(name,result.frame,result.peak)
  if(name==='finish')await page.screenshot({path:'evidence/surface-review'+rev+'.jpg',quality:94,fullPage:true})
  await page.locator('article img').first().click()
  assert.equal(await page.locator('dialog').isVisible(),true)
  await page.keyboard.press('Escape')
 }
 await page.setViewportSize({width:390,height:840})
 await page.selectOption('#compare','finish')
 await page.click('#prev')
 await page.click('#next')
 assert.equal(await page.evaluate(()=>document.body.scrollWidth<=innerWidth),true)
 assert.deepEqual(errors,[])
}finally{await browser.close()}
