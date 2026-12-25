import {chromium} from 'playwright-core'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const weather=process.argv.includes('--weather81')
const study=weather?81:80
const custom=process.argv.slice(2).find(a=>!a.startsWith('--'))
const path=resolve(custom||'evidence/TaniWorld-stone'+study+'.html')
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1380,height:940}})
const errors=[]
page.on('pageerror',e=>errors.push(String(e)))
page.on('request',req=>{if(!/^(file|data):/.test(req.url()))errors.push(req.url())})
try{
 await page.goto(pathToFileURL(path).href)
 await page.locator('#sample strong').first().waitFor({timeout:5000})
 const check=async()=>{
  assert.deepEqual(await page.locator('#frame').evaluate(async img=>{await img.decode();return [img.naturalWidth,img.naturalHeight]}),[960,512])
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false)
  assert.ok(await page.locator('#overlay polyline').count())
  assert.equal(await page.locator('#overlay').evaluate(el=>/NaN|Infinity/.test(el.innerHTML)),false)
 }
 await check()
 const modes=await page.locator('#test option').evaluateAll(nodes=>nodes.map(n=>n.value))
 assert.equal(modes.length,weather?3:8)
 for(const name of modes){
  await page.selectOption('#test',name)
  const {result:r}=JSON.parse(await readFile('evidence/stone'+study+'-'+name+'-review.json'))
  assert.match(await page.locator('#outcome').textContent(),r.pass?/Passed/:r.status==='impact'?/contact/:/Below/)
  await page.click('#jump')
  const rows=JSON.parse(await readFile('evidence/stone'+study+'-'+name+'-edge80.json')).slice(0,r.decisions)
  const bad=rows.filter(s=>s.estimated).sort((a,b)=>Math.abs(b.estimated.offset-b.edge)-Math.abs(a.estimated.offset-a.edge))[0]
  assert.ok((await page.locator('#meta').textContent()).includes('Tick '+bad.tick+' '))
  await check()
  await page.click('#zoom')
  await page.click('#truth')
  assert.equal(await page.locator('#overlay polyline').count(),1)
  await page.click('#truth')
  await page.click('#zoom')
  await page.click('#end')
  assert.ok((await page.locator('#meta').textContent()).includes('Tick '+(r.decisions-1)*6+' '))
  await check()
 }
 await page.click('#play')
 await page.waitForFunction(()=>Number(document.getElementById('scrub').value)===1,null,{timeout:3500})
 await page.click('#play')
 await page.selectOption('#test',weather?'snowmid':'edge')
 await page.click('#jump')
 if(!custom)await page.screenshot({path:'evidence/stone'+study+'-inspect.jpg',quality:94})
 await page.setViewportSize({width:375,height:852})
 await check()
 assert.deepEqual(errors,[])
 console.log('Verified offline viewer, '+modes.length+' runs, projected overlays, worst frames, playback and 375 px width')
}finally{await browser.close()}
