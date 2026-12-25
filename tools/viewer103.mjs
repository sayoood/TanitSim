import {chromium} from 'playwright-core'
import {writeFileSync,readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const id=process.argv.includes('--installed')?'installed':'stage'
const browser=await chromium.launch({channel:'chrome',headless:true})
const errors=[],checks=[],reference=JSON.parse(readFileSync(new URL('../evidence/review103.json',import.meta.url)))
try{
 const page=await browser.newPage()
 page.on('pageerror',err=>errors.push(String(err)))
 page.on('requestfailed',req=>errors.push(req.url()))
 await page.goto(new URL('../docs/orchard-compare.html',import.meta.url).href)
 for(const width of [1440,390]){
  await page.setViewportSize({width,height:890})
  for(const i of [3,0,2,1])for(const night of [1,0]){
   await page.locator('nav button').nth(i).click()
   await page.locator('[data-hour]').nth(night).click()
   await page.evaluate(()=>Promise.all(Array.from(document.images,img=>img.decode())))
   const result=await page.evaluate(()=>({
    width:document.documentElement.scrollWidth,
    gap:document.querySelector('#delta').innerText,
    paths:document.querySelectorAll('polyline').length,
    cameras:Array.from(document.querySelectorAll('figure img'),img=>[img.naturalWidth,img.naturalHeight,img.src.split('/').pop()])
   }))
   assert.equal(result.width,width)
   assert.equal(result.paths,3)
   const r=reference.cases[2*i+night]
   assert.equal(result.gap,r.change.toFixed(2)+' m')
   assert.deepEqual(result.cameras,['new','old'].map(k=>[960,512,'orchard103-installed-'+r.tick+'-'+(night?'night':'day')+'-'+k+'.jpg']))
   for(const cut of [100,0,50]){
    await page.locator('[data-cut="'+cut+'"]').click()
    assert.equal(await page.locator('figure').evaluate(el=>el.style.getPropertyValue('--cut')),cut+'%')
   }
   await page.locator('input').press('ArrowRight')
   assert.equal(await page.locator('input').inputValue(),'51')
   checks.push(result)
  }
  await page.locator('[data-cut="50"]').click()
  await page.evaluate(()=>scrollTo(0,0))
  await page.screenshot({path:'evidence/viewer103-'+id+'-'+width+'.jpg',type:'jpeg',quality:94,fullPage:true})
 }
 assert.deepEqual(errors,[])
 writeFileSync('evidence/viewer103-'+id+'.json',JSON.stringify({checks,errors},null,2))
 console.log(checks.length+' views, 3 cuts and keyboard step verified')
}finally{await browser.close()}
