import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const hash=b=>createHash('sha256').update(b).digest('hex')
const installed=process.argv.includes('--installed')
const dest='evidence/viewer107-'+(installed?'installed':'stage')
const target=new URL('../docs/camera107.html',import.meta.url)
const manifest=JSON.parse(readFileSync(new URL('../evidence/orchard107-installed.json',target)))
const browser=await chromium.launch({channel:'chrome',headless:true})
const errors=[],checks=[]
try{
 const page=await browser.newPage()
 page.on('pageerror',err=>errors.push(String(err)))
 page.on('requestfailed',req=>errors.push(req.url()))
 await page.goto(target.href,{timeout:90000})
 for(const width of [1440,390]){
  await page.setViewportSize({width,height:width>600?930:844})
  for(const [i,tick,cam] of [[0,1110,'CAM_R0'],[1,1110,'CAM_L0'],[2,1110,'CAM_F0'],[3,1170,'CAM_L0']]){
   await page.locator('#views button').nth(i).click()
   const count=await page.locator('#weather button:visible').count()
   assert.equal(count,i===3?2:3)
   for(let j=0;j<count;j++){
    await page.locator('#weather button').nth(j).click()
    const result=await page.evaluate(async()=>{
     const a=document.querySelector('#old'),b=document.querySelector('#now')
     await Promise.all([a.decode(),b.decode()])
     return {width:document.documentElement.scrollWidth,sources:[a.src,b.src],
      links:['rawOld','rawNew'].map(id=>document.getElementById(id).href),
      dims:[a.naturalWidth,a.naturalHeight,b.naturalWidth,b.naturalHeight]}
    })
    assert.deepEqual(result.dims,[960,512,960,512])
    assert.deepEqual(result.links,result.sources)
    assert.ok(result.width<=width)
    for(const [index,url] of result.sources.entries()){
     const row=manifest.rows.find(r=>r.tick===tick&&r.hour===[14.2,21.5,12][j]&&r.current===!!index)
     assert.equal(hash(readFileSync(fileURLToPath(url))),row.files[cam].sha)
    }
    checks.push({width,tick,cam,weather:j})
    if(i===0&&j===0)await page.screenshot({path:dest+'-'+width+'.jpg',quality:94,fullPage:true})
   }
  }
  await page.locator('[data-pos="0"]').click()
  assert.equal(await page.inputValue('#split'),'0')
  await page.locator('#split').press('ArrowRight')
  assert.equal(await page.inputValue('#split'),'1')
  await page.locator('[data-pos="100"]').click()
  assert.equal(await page.inputValue('#split'),'100')
  await page.locator('[data-pos="50"]').click()
  assert.equal(await page.inputValue('#split'),'50')
 }
 assert.deepEqual(errors,[])
 assert.equal(checks.length,22)
 writeFileSync(dest+'.json',JSON.stringify({errors,checks},null,2))
 console.log(checks.length,'comparisons and both keyboard checks passed')
}finally{await browser.close()}
