import {chromium} from 'playwright-core'
import {pathToFileURL} from 'node:url'
import {fileURLToPath} from 'node:url'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const id=process.argv.includes('--installed')?'installed':'stage'
const browser=await chromium.launch({channel:'chrome',headless:true})
const errors=[],checks=[]
try{
 const page=await browser.newPage()
 page.on('pageerror',err=>errors.push(String(err)))
 page.on('requestfailed',req=>{if(req.failure().errorText!=='net::ERR_ABORTED')errors.push(req.url())})
 const doc=fileURLToPath(new URL('../docs/showcase.html',import.meta.url))
 await page.goto(pathToFileURL(doc).href)
 await page.locator('video').evaluate(v=>v.muted=true)
 for(const width of [1440,390]){
  await page.setViewportSize({width,height:890})
  for(const i of [1,2,3,0]){
   await page.locator('#editions button').nth(i).click()
   const count=await page.locator('#chapters button').count()
   assert.equal(count,[11,4,2,1][i])
   await page.waitForFunction(t=>film.readyState>=2&&!film.error&&Math.abs(film.duration-t)<.1,[360,52,34,19.95][i])
   await page.keyboard.press('r')
   for(let j=0;j<count;j++){
    const b=page.locator('#chapters button').nth(j)
    const stamp=await b.locator('time').textContent()
    const [m,s]=stamp.split(':').map(Number)
    await b.click()
    await page.waitForFunction(t=>film.readyState>=2&&film.currentTime>=t&&film.currentTime<t+2&&!film.seeking&&!film.error,60*m+s,{timeout:15000})
    assert.equal(await b.getAttribute('aria-current'),'true')
   }
   await page.locator('video').evaluate(v=>v.pause())
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   assert.ok(await page.evaluate(()=>film.currentSrc===document.querySelectorAll('.links a')[1].href))
   checks.push({width,i,count})
   if(i===2){
    await page.evaluate(()=>{film.currentTime=25;window.scrollTo(0,0)})
    await page.waitForFunction(()=>!film.seeking&&film.readyState>=2)
    await page.screenshot({path:'evidence/viewer102-'+id+'-'+width+'.jpg',quality:94,fullPage:true})
   }
  }
 }
 assert.deepEqual(errors,[])
 writeFileSync('evidence/viewer102-'+id+'.json',JSON.stringify({checks,errors},null,2))
 console.log(checks)
}finally{await browser.close()}
