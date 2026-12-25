import {chromium} from 'playwright-core'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const id=process.argv.includes('--installed')?'installed':'stage'
const browser=await chromium.launch({channel:'chrome',headless:true})
const errors=[],checks=[]
try{
 const page=await browser.newPage()
 page.on('pageerror',err=>errors.push(String(err)))
 await page.goto(new URL('../docs/roundabout-study.html',import.meta.url).href)
 await page.waitForFunction(()=>film.readyState>=2&&!film.seeking)
 assert.equal(await page.locator('#cases option').count(),13)
 for(const width of [1440,390]){
  await page.setViewportSize({width,height:900})
  for(const time of [2.4,18,22,32]){
   await page.evaluate(t=>{film.currentTime=t},time)
   await page.waitForFunction(t=>film.readyState>=2&&!film.seeking&&Math.abs(film.currentTime-t)<.1,time)
  }
  for(const index of [0,2,3,4,5,6,7,8,9,10,11,12,1]){
   await page.selectOption('#cases',String(index))
   const state=await page.evaluate(()=>{
    const trace=circleStudy.cases[document.querySelector('#cases').selectedIndex]
    return {name:trace.name,end:trace.end.tick,href:document.querySelector('#raw').href,width:document.documentElement.scrollWidth,
      endpoint:document.querySelector('#cmd').textContent,markers:[...document.querySelectorAll('circle')].map(e=>[e.cx.baseVal.value,e.cy.baseVal.value])}
   })
   assert.ok(state.href.endsWith('drive105-stage-'+state.name+'.json'))
   assert.equal(state.width,width)
   assert.ok(state.endpoint.includes(String(state.end)))
   for(const [x,y] of state.markers)assert.ok(x>=0&&x<=480&&y>=0&&y<242,'Map clipping '+state.name+' '+x+','+y)
   await page.locator('#sample').press('Home')
   assert.match(await page.locator('#cmd').textContent(),/1110/)
   await page.locator('#sample').press('ArrowRight')
   assert.match(await page.locator('#cmd').textContent(),/1116/)
   await page.locator('#sample').press('End')
   checks.push(state)
  }
  await page.evaluate(()=>{film.currentTime=5.8;window.scrollTo(0,0)})
  await page.waitForFunction(()=>film.readyState>=2&&!film.seeking)
  await page.screenshot({path:'evidence/viewer105-'+id+'-'+width+'.jpg',quality:94,fullPage:true})
 }
 assert.deepEqual(errors,[])
 writeFileSync('evidence/viewer105-'+id+'.json',JSON.stringify({checks,errors},null,2))
 console.log(checks.length+' traces verified')
}finally{await browser.close()}
