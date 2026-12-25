import {chromium} from 'playwright-core'
import {existsSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu']})
const installed=process.argv.includes('--installed')
const dest='evidence/viewer108-'+(installed?'installed':'stage')
const target=new URL('../docs/exit108.html',import.meta.url)
const errors=[],checks=[]
try{
 const page=await browser.newPage()
 page.on('pageerror',err=>errors.push(String(err)))
 page.on('requestfailed',req=>errors.push(req.url()))
 await page.goto(target.href,{timeout:90000})
 await page.locator('article').first().waitFor({timeout:5000})
 for(const width of [1440,390]){
  await page.setViewportSize({width,height:width>600?930:844})
  const count=await page.locator('select').first().locator('option').count()
  assert.equal(count,process.argv.includes('--preview')?5:9)
  for(const light of ['day','night']){
   await page.locator('#'+light).click()
   for(let i=0;i<count;i++){
    await page.locator('select').first().selectOption(String(i))
    await page.locator('#exit').click()
    const result=await page.evaluate(()=>({
     width:document.documentElement.scrollWidth,
     labels:Array.from(document.querySelectorAll('h2'),n=>n.textContent),
     hrefs:Array.from(document.links,a=>a.href),
     time:document.querySelector('#time').value
    }))
    assert.ok(result.width<=width)
    for(const url of result.hrefs)assert.ok(existsSync(fileURLToPath(url)),url)
    if(i===0){
     assert.equal(result.time,'62')
     if(light==='day')await page.screenshot({path:dest+'-'+width+'.jpg',quality:94,fullPage:true})
    }
    await page.locator('#end').click()
    const end=await page.locator('h2').first().textContent()
    assert.notEqual(end,'Drive in progress')
    if(i===(count===5?0:1))assert.equal(end,'Crossed goal')
    checks.push({width,light,i,end})
   }
  }
  for(let i=0;i<5;i++){
   await page.locator('#angle').selectOption({index:i})
   const images=await page.evaluate(async()=>Promise.all([...document.images].map(async el=>{
    await el.decode()
    return [el.naturalWidth,el.naturalHeight]
   })))
   assert.deepEqual(images,[[960,512],[960,512]])
  }
  await page.locator('#still input').focus()
  await page.keyboard.press('Home')
  assert.equal(await page.locator('#still').evaluate(x=>x.style.getPropertyValue('--split')),'0%')
  await page.locator('#start').click()
  await page.locator('#run').click()
  await page.waitForFunction(()=>+document.querySelector('#time').value>1)
  await page.locator('#run').click()
  assert.equal(await page.locator('#run').textContent(),'Play')
 }
 assert.deepEqual(errors,[])
 writeFileSync(dest+'.json',JSON.stringify({checks,errors},null,2))
 console.log(checks.length,'views checked')
}finally{await browser.close()}
