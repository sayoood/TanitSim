import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
const id=process.argv.includes('--installed')?'installed':'stage'
const browser=await chromium.launch({channel:'chrome',headless:true})
const errors=[],checks=[]
const dest='evidence/viewer106-'+id
try{
 const page=await browser.newPage()
 page.on('pageerror',err=>errors.push(String(err)))
 await page.goto(new URL('../docs/restart-study.html',import.meta.url).href)
 await page.waitForFunction(()=>film.readyState>=2&&!film.seeking)
 assert.equal(await page.evaluate(()=>film.duration),39.3)
 for(const width of [1440,390]){
  await page.setViewportSize({width,height:920})
  for(const light of ['day','night']){
   await page.click('#'+light)
   assert.equal(await page.getByRole('button',{pressed:true}).count(),1)
   const links=await page.locator('#legend a').evaluateAll(all=>all.map(a=>a.href))
   assert.equal(links.length,3)
   const logs=links.map(h=>JSON.parse(readFileSync(fileURLToPath(h))))
   const d=logs[0],change=d.rows.findIndex(r=>r.answer.temporal.applied)
   const coords=await page.evaluate(()=>({
    paths:document.querySelectorAll('polyline').length,width:document.documentElement.scrollWidth,
    inside:[...document.querySelectorAll('polyline')].every(p=>[...p.points].every(q=>q.x>=40&&q.x<=470&&q.y>20&&q.y<=175))
   }))
   assert.deepEqual(coords,{paths:3,width,inside:true})
   for(const [k,run] of logs.entries()){
    const chart=await page.evaluate(([light,k])=>restartStudy[light][k],[light,k])
    assert.equal(chart.count,run.rows.length)
    assert.equal(chart.end,run.end.status)
    assert.ok(Math.abs(chart.remaining-run.end.remaining)<1e-5)
    assert.equal(chart.changes.length,run.rows.filter(r=>r.answer.temporal?.applied).length)
   }
   for(const [action,j] of [['last',d.rows.length],['first',change],['prev',change-1],['next',change]]){
    if(action==='prev'||action==='next')await page.locator('#sample').press(action==='prev'?'ArrowLeft':'ArrowRight')
    else await page.click('#'+action)
    await page.waitForFunction(j=>film.readyState>=2&&!film.seeking&&Math.abs(film.currentTime-(j/10+.025))<.035&&Number(document.querySelector('#sample').value)===j,j)
    const display=await page.evaluate(()=>[...document.querySelectorAll('#intervention,#base,#applied,#gain')].map(e=>e.textContent))
    if(action==='last')assert.deepEqual(display,['Gate crossed','—','—','—'])
    else{
     const a=d.rows[j].answer
     assert.equal(display[0],a.temporal.applied?'Throttle assist active':'')
     assert.equal(display[1],(a.originalThrottle*100).toFixed(1)+'%')
     assert.equal(display[2],(a.throttle*100).toFixed(1)+'%')
    }
    checks.push({width,light,action,j,display})
   }
   if(light==='day'){
    await page.evaluate(()=>scrollTo(0,0))
    await page.screenshot({path:dest+'-'+width+'.jpg',quality:94,fullPage:true})
   }
   await page.evaluate(()=>film.play())
   await page.waitForFunction(j=>Number(document.querySelector('#sample').value)>j+2,change)
   await page.evaluate(()=>film.pause())
  }
 }
 assert.deepEqual(errors,[])
 writeFileSync(dest+'.json',JSON.stringify({checks,errors},null,2))
 console.log(checks.length,'seeks, four playback checks and all six traces verified')
}finally{await browser.close()}
