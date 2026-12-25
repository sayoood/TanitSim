// Validate the local report on disk, including the reference files for every selection.
import {chromium} from 'playwright-core'
import {existsSync} from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const root=resolve(process.argv[2]||'.')
const url=pathToFileURL(resolve(root,'docs/index.html')).href
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const page=await browser.newPage({viewport:{width:1450,height:950}})
 const errors=[]
 page.on('pageerror',e=>errors.push(String(e)))
 page.on('requestfailed',r=>{if(!r.url().endsWith('.mp4'))errors.push(r.url())})
 await page.goto(url)
 const refs=await page.evaluate(()=>{
  const files=new Set([...document.links].map(el=>el.href))
  for(const img of document.images)files.add(img.src)
  for(const b of document.querySelectorAll('#list button')){
   b.click()
   for(const a of document.querySelectorAll('#links a'))files.add(a.href)
   files.add(document.querySelector('video').poster)
  }
  document.querySelector('#list button').click()
  return Array.from(files)
 })
 const missing=refs.filter(r=>r.startsWith('file:')&&!existsSync(fileURLToPath(r)))
 console.log('Report links',refs.length,'Missing',missing)
 assert.deepEqual(missing,[])
 assert.equal(await page.locator('#list button').count(),20)
 for(const width of [1450,1024,393]){
  await page.setViewportSize({width,height:width===393?850:950})
  await page.evaluate(async()=>{await Promise.all([...document.images].map(img=>img.decode()))})
  await page.screenshot({path:'book'+width+'.jpg',quality:94})
  const sw=await page.evaluate(()=>document.documentElement.scrollWidth)
  assert.ok(sw<=width,'Overflow at '+width+'px, content width '+sw)
 }
 await page.setViewportSize({width:1450,height:950})
 for(const i of [0,1,2]){
  await page.locator('#list button').nth(i).click()
  await page.locator('#watch').click()
  await page.waitForFunction(()=>document.querySelector('video').currentTime>.15)
  const info=await page.evaluate(()=>{
   const v=document.querySelector('video')
   v.pause()
   return {w:v.videoWidth,h:v.videoHeight,duration:v.duration,file:v.src.split('/').pop()}
  })
  console.log(info)
  assert.ok(info.w>0 && info.duration>1)
  if(i===0)assert.equal(info.w,1600)
 }
 for(const [menu,selector,t] of [['chapterMenu','#cuts button:nth-child(8)',33],['respond','#respond button[data-second="23.30"]',23.3]]){
  await page.locator('#'+menu+' summary').click()
  await page.locator(selector).click()
  await page.waitForFunction(t=>{const v=document.querySelector('video');return !v.seeking&&v.readyState>=2&&v.currentTime>=t&&v.currentTime<t+2},t)
  await page.evaluate(()=>document.querySelector('video').pause())
  console.log('Verified jump at '+t+' s')
 }
 assert.deepEqual(errors,[])
}finally{await browser.close()}
