import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
const hash=b=>createHash('sha256').update(b).digest('hex')
const installed=process.argv.includes('--installed')
const dest='evidence/choice107-'+(installed?'installed':'stage')
const target=new URL('../docs/choice107.html',import.meta.url)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu']})
const errors=[],checks=[]
try{
 const page=await browser.newPage()
 page.on('pageerror',err=>errors.push(String(err)))
 page.on('requestfailed',req=>errors.push(req.url()))
 await page.goto(target.href,{timeout:90000})
 for(const width of [1440,390]){
  await page.setViewportSize({width,height:width>600?930:844})
  for(let i=0;i<4;i++){
   await page.locator('#trials button').nth(i).click()
   for(const name of ['CAM_L0','CAM_F0']){
    await page.locator('#'+name).click()
    await page.locator('#horizon').press('End')
    const result=await page.evaluate(async()=>{
     const a=$('photo'),f=choiceFrames[selected]
     await a.decode()
     const points=$('layer').getContext('2d').getImageData(0,0,1920,1024).data
     return {width:document.documentElement.scrollWidth,src:a.src,raw:$('raw').href,
      dims:[a.naturalWidth,a.naturalHeight],sha:f.views[cam].sha,
      pixels:points.some(v=>v>0),tick:f.tick,text:$('digits').textContent,expected:f.delta.at(-1).toFixed(3)+' m apart'}
    })
    assert.deepEqual(result.dims,[960,512])
    assert.equal(result.text,result.expected)
    assert.equal(result.src,result.raw)
    assert.equal(hash(readFileSync(fileURLToPath(result.src))),result.sha)
    assert.ok(result.pixels&&result.width<=width)
    if(i===0&&name==='CAM_L0')await page.screenshot({path:dest+'-'+width+'.jpg',quality:94,fullPage:true})
    if(width===1440&&i===1&&name==='CAM_F0')await page.screenshot({path:dest+'-front.jpg',quality:94,fullPage:true})
    await page.locator('#horizon').press('Home')
    assert.equal(await page.locator('#seconds').innerText(),'0.2 s')
    await page.locator('#overlay').uncheck()
    assert.equal(await page.evaluate(()=>$('layer').getContext('2d').getImageData(0,0,1920,1024).data.some(v=>v>0)),false)
    await page.locator('#overlay').check()
    checks.push({width,tick:result.tick,name,sha:result.sha})
   }
  }
 }
 assert.deepEqual(errors,[])
 assert.equal(checks.length,16)
 writeFileSync(dest+'.json',JSON.stringify({errors,checks},null,2))
 console.log(checks.length,'comparisons and keyboard checks passed')
}finally{await browser.close()}
