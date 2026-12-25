// Cancellation must leave the running drive and the bridge untouched.
import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const errors=[],requests=[]
const {page,close}=await launch(1600,964,'?test&vehicle=q4',async p=>{
 p.on('pageerror',e=>errors.push(String(e)))
 p.on('request',r=>{if(r.method()==='POST')requests.push(new URL(r.url()).pathname)})
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-460))})
})
try{
 await page.evaluate(()=>{lab.render();window.before=lab.state})
 const snapshot=()=>page.evaluate(()=>({same:lab.state===window.before,ego:lab.state.ego,sent:lab.controller.sent,rec:!!lab.rec,trip:!!lab.state.trip}))
 const initial=await snapshot(),checks=[]
 assert.ok(!initial.rec&&!initial.trip&&initial.ego.model==='q4')
 for(const cancel of ['Escape','button']){
  await page.click('#navigator')
  assert.ok(await page.isHidden('#tripCheckField'))
  await page.selectOption('#tripDriver','refe')
  assert.equal(await page.inputValue('#tripCheck'),'direct')
  await page.selectOption('#tripJPEG','workers')
  assert.ok(await page.isHidden('#tripCheckField'))
  await page.selectOption('#tripJPEG','serial')
  assert.ok(await page.isVisible('#tripCheckField'))
  await page.selectOption('#tripCheck','compare')
  await page.locator('#tripGo').scrollIntoViewIfNeeded()
  if(cancel==='Escape')await page.screenshot({path:'evidence/nav55.jpg',quality:94})
  await page.click('#tripGo')
  await page.waitForFunction(()=>!document.getElementById('indexing').hidden&&document.getElementById('loadProgress').textContent.includes('stationary'))
  const during=await snapshot()
  if(cancel==='Escape')await page.keyboard.press('Escape')
  else await page.click('#cancelLoad')
  await page.waitForSelector('#indexing',{state:'hidden',timeout:8000})
  const after=await snapshot()
  assert.deepEqual(during,initial)
  assert.deepEqual(after,initial)
  await page.evaluate(()=>lab.render())
  checks.push({cancel,unchanged:true})
 }
 assert.deepEqual(requests.filter(path=>path!=='/runtime'),[]);assert.deepEqual(errors,[])
 const result={checks,errors,requests,initial}
 await writeFile('evidence/control55.json',JSON.stringify(result))
 console.log(checks)
}finally{await close()}
