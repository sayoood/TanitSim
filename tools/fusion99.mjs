// Fixed-tick browser experiments using the production Navigator and recorder.
// Select the installed experimental profile directly. No steering or brake overlay.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {writeFile,readFile} from 'node:fs/promises'
import {launch} from './browser.mjs'
import {scenarios,digest} from './cases.mjs'
import {unpack} from '../src/data.js'
import assert from 'node:assert/strict'
const c={...scenarios.find(x=>x.id==='follow'),horizon:30}
const prefix='evidence/fusion99'+(process.argv.includes('--installed')?'-installed':'-stage')
const errors=[]
const {page,close}=await launch(1280,784,'?test&vehicle=q4',async p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-800))})
})
const bridge=spawn(process.env.TANI_PYTHON||'python',['-B','tools/bridge.py','--policy','refe','--ui-port',new URL(page.url()).port],
 {cwd:process.env.TANI_INSTALL||'.',env:{...process.env,TANI_REFE_MODE:'reference'},windowsHide:true,stdio:['ignore','pipe','inherit']})
try{
 await Promise.race([once(bridge.stdout,'data'),once(bridge,'exit').then(()=>{throw Error('Test bridge exited')})])
 const build=await page.evaluate(async()=>(await import('./src/build.js')).build)
 await page.click('#settings')
 await page.selectOption('#refeControl','Short horizon + DDC')
 await page.selectOption('#cameraReads','Batch four')
 await page.click('#weather')
 await page.selectOption('#mainSignals','Near + far side')
 await page.click('#rig');await page.click('#brown')
 await page.click('[data-view="front"]')
 await page.click('#settings')
 await page.click('#prepareWeather')
 await page.waitForSelector('#indexing',{state:'hidden',timeout:45000})
 const notice=await page.locator('#toast').textContent()
 assert.match(notice,/weather prepared/)
 await page.click('#navigator')
 await page.selectOption('#tripFrom',String(c.from));await page.selectOption('#tripTo',String(c.to))
 await page.selectOption('#tripDriver','refe')
 await page.selectOption('#engineChoice','fp32-fused')
 await page.waitForFunction(()=>document.querySelector('.engineNote').textContent.startsWith('Ready'),null,{timeout:16000})
 await page.selectOption('#tripPace','immediate')
 await page.selectOption('#tripCapture','1024')
 await page.locator('#tripGo').scrollIntoViewIfNeeded()
 await page.screenshot({path:prefix+'-setup.jpg',quality:94})
 const start=Date.now()
 await page.click('#tripGo')
 const info=await page.evaluate(async c=>{
  const {db}=await import('./src/data.js')
  const s=lab.state,ctrl=lab.controller
  if(!s.trip||!lab.rec)throw Error('Launch failed '+document.querySelector('#toast').textContent)
  let decisions=0,peak=0
  while(lab.rec&&s.trip.status==='driving'){
   await lab.rec.lastRequest
   if(ctrl.failure||!ctrl.last||ctrl.last.tick!==s.tick)throw Error('Bridge '+ctrl.state+' at '+s.tick)
   decisions++;peak=Math.max(peak,s.ego.route.error)
   if(decisions%50===1)console.log('Decision',decisions,s.tick,s.meters,s.ego.v,peak,s.contacts)
   lab.render()
   if(s.tick>=6*c.horizon)break
   lab.advance(6)
  }
  if(lab.rec)await lab.stopRecording('Test horizon')
  for(let i=0;i<200;i++){
   if(lab.lastStop?.error)throw Error(lab.lastStop.error)
   const clips=await db('getAll')
   if(clips.length&&clips.length===lab.lastStop?.parts){
    window.saved=clips
    return {tick:s.tick,status:s.trip.status,metres:s.meters,contacts:s.contacts,clamps:s.emergencyClamps,
       peak,decisions,stop:lab.lastStop,parts:clips.length}
   }
   await new Promise(r=>setTimeout(r,150))
  }
  throw Error('Clip save failed')
 },c)
 info.wall_s=(Date.now()-start)/1000
 console.log('Finished',info)
 const files=[]
 for(let i=0;i<info.parts;i++){
  const path=prefix+'-'+(i+1)+'.zip',dl=page.waitForEvent('download')
  await page.evaluate(async i=>(await import('./src/data.js')).download(saved[i]),i)
  await (await dl).saveAs(path)
  const data=await readFile(path),{meta}=await unpack(new Blob([data]))
  files.push({path,sha256:digest(data),count:meta.samples})
  assert.equal(meta.engine,'fp32-fused')
  assert.equal(meta.build,build)
  assert.equal(meta.syncTicks,6)
  assert.equal(meta.variants.ego,'q4')
  assert.equal(meta.mode,'External · sync')
  assert.ok(meta.config.repeaters&&meta.config.refeMode==='feedback'&&!meta.signalAssist)
  const decisions=meta.frames.filter(f=>f.result)
  assert.equal(decisions.length,c.horizon+1)
  info.latencies=decisions.map(f=>f.result.plan.inference_ms)
  info.choices=decisions.map(f=>f.result.plan.index)
  assert.ok(info.metres>0&&info.decisions===c.horizon+1)
  await page.screenshot({path:prefix+'-drive.jpg',quality:94})
 }
 await page.evaluate(async()=>{await lab.openRun(saved.map(r=>r.blob));lab.seek(0);lab.render()})
 info.replay=await page.evaluate(()=>lab.clip.rows.length)
 assert.deepEqual(errors,[])
 await writeFile(prefix+'.json',JSON.stringify({build,c,info,files,notice,errors},null,2))
}finally{bridge.kill();await close()}
