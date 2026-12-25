import {launch} from './browser.mjs'
import {writeFile,readFile} from 'node:fs/promises'
import {unzipSync,strFromU8} from 'fflate'
import {createHash} from 'node:crypto'
import {strict as assert} from 'node:assert'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {resolve} from 'node:path'
const file=resolve('evidence/TaniWorld-sample.zip')
const hash=data=>createHash('sha256').update(data).digest('hex')
const test=await launch(1280,784,'?test')
const {page}=test,errors=[]
page.on('pageerror',e=>errors.push(e.message))
const checks={}
try{
 for(let name of ['Keys.txt','tools/bridge.py','model/model_final.pt','package.json']){
  const res=await page.request.get(new URL(name,page.url()).href)
  assert.equal(res.status(),404)
 }
 checks.privateFilesDenied=true
 await page.keyboard.down('w')
 await page.evaluate(()=>lab.advance(60))
 await page.keyboard.up('w')
 assert.ok(await page.evaluate(()=>lab.state.ego.v>3))
 await page.keyboard.down('Space');await page.evaluate(()=>lab.advance(60));await page.keyboard.up('Space')
 assert.equal(await page.evaluate(()=>lab.state.ego.v),0)
 checks.keyboard=true
 await page.click('#reset');await page.click('#mode')
 await page.locator('#menu button').nth(1).click()
 await page.click('#rig');await page.click('#refe');await page.click('#close')
 await page.evaluate(()=>{lab.advance(85);lab.render()})
 await page.click('#record')
 for(let i=0;i<30;i++){
  await page.evaluate(()=>{lab.advance(6);lab.render()})
  await page.waitForTimeout(42)
 }
 const count=await page.evaluate(async()=>{
  const rec=lab.rec
  const run=await lab.stopRecording()
  const {download}=await import('./src/data.js')
  window.saveClip=()=>download(run)
  return rec.meta.samples
 })
 assert.equal(count,186)
 const ready=page.waitForEvent('download')
 await page.evaluate(()=>window.saveClip())
 await (await ready).saveAs(file)
 const bytes=await readFile(file),files=unzipSync(bytes),meta=JSON.parse(strFromU8(files['manifest.json']))
 checks.capture={sha256:hash(bytes),bytes:bytes.length,samples:count,firstTick:meta.origin,rows:meta.frames.length}
 assert.equal(meta.rig.length,6)
 const frames=meta.frames.filter(f=>Object.keys(f.paths).length)
 for(const f of frames){
  const names=Object.values(f.paths)
  assert.equal(names.length,6)
  assert.equal(new Set(names.map(n=>hash(files[n]))).size,6)
  assert.ok(names.every(n=>n.endsWith(String(f.tick).padStart(9,'0')+'.jpg')))
 }
 const other=await test.browser.newPage({viewport:{width:1280,height:784}})
 try{
  await other.goto(page.url());await other.waitForFunction(()=>window.ready)
  await other.setInputFiles('#upload',file)
  await other.waitForFunction(()=>!!lab.clip)
  const indices=Array.from({length:10},(_,i)=>6*i)
  const results=await other.evaluate(async indices=>{
   const out=[]
   for(const i of indices){
    await lab.seek(i);lab.render()
    const {meta,files}=lab.clip,f=meta.frames[i],hashes=[]
    for(const name of Object.values(f.paths)){
     const jpg=files[name]
     const bitmap=await createImageBitmap(new Blob([jpg],{type:'image/jpeg'}))
     if(bitmap.width!==960||bitmap.height!==512)throw Error('wrong camera dimensions')
     bitmap.close()
     const digest=await crypto.subtle.digest('SHA-256',jpg)
     hashes.push([...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,'0')).join(''))
    }
    out.push({i,hashes,ego:f.ego,nav:f.nav,ids:f.cars.map(c=>c.id)})
   }
   return out
  },indices)
  for(const r of results){
   const f=meta.frames[r.i]
   assert.deepEqual(r.hashes,Object.values(f.paths).map(n=>hash(files[n])))
   assert.deepEqual(r.ego,f.ego);assert.deepEqual(r.nav,f.nav);assert.deepEqual(r.ids,f.cars.map(c=>c.id))
  }
  await other.selectOption('#channel','CAM_F0')
  await other.waitForFunction(()=>document.querySelector('#raw').naturalWidth===960)
  await other.screenshot({path:'evidence/replay.jpg',quality:94})
  await other.click('#truth')
  await other.waitForFunction(()=>!document.querySelector('#boxes').hidden)
  const boxes=await other.evaluate(()=>{let c=document.getElementById('boxes');return c.getContext('2d').getImageData(0,0,c.width,c.height).data.reduce((n,x,i)=>n+(i%4===3&&x>0),0)})
  assert.ok(boxes>50);checks.overlayPixels=boxes
  await other.screenshot({path:'evidence/boxes.jpg',quality:94})
  const held=await other.evaluate(async()=>{await lab.seek(1);return document.querySelector('#imageAge').textContent})
  assert.ok(held.includes('held 50 ms'))
  checks.heldFrameAge=held
  checks.replay={freshContext:true,verifiedJpegs:60,seeks:indices.length,posesAndIdsMatch:true}
 }finally{await other.close()}
 const bridge=spawn('python',['-B','tools/bridge.py','--test-only','--ui-port',new URL(page.url()).port],{windowsHide:true})
 try{
  await Promise.race([once(bridge.stdout,'data'),once(bridge,'exit').then(()=>{throw Error('Bridge failed to bind')})])
  const run=await page.evaluate(async()=>{
   lab.reset(0);lab.setMode(2);lab.advance(6)
   while(lab.controller.abort)await new Promise(r=>setTimeout(r,10))
   const shadow=lab.controller.last?.control
   lab.advance(4);const manual=lab.state.ego.v
   lab.setMode(3);lab.advance(2)
   while(lab.controller.abort)await new Promise(r=>setTimeout(r,10))
   const control=lab.controller.last?.control
   lab.advance(4)
   const closed=lab.state.ego.v
   await new Promise(r=>setTimeout(r,450))
   const timeout=lab.controller.get(lab.state.tick)
   lab.setMode(4);lab.reset(0);lab.advance(20)
   const blocked=lab.state.tick
   while(lab.controller.abort)await new Promise(r=>setTimeout(r,5))
   lab.advance(2)
   document.querySelector('#pause').click()
   document.querySelector('#pause').click()
   lab.advance(22)
   const after=lab.state.tick
   lab.setMode(0)
   return {shadow,manual,control,closed,timeout,sync:{blocked,after}}
  })
  assert.equal(run.shadow?.throttle,.25);assert.equal(run.manual,0);assert.ok(run.closed>0);assert.equal(run.timeout.brake,1)
  assert.deepEqual(run.sync,{blocked:0,after:6})
  checks.localFixture=run
 }finally{bridge.kill()}
 assert.deepEqual(errors,[])
 await writeFile('evidence/review.json',JSON.stringify(checks,null,2))
 console.log(checks)
}finally{await test.close()}
