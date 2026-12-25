// Fixed-tick browser experiments using the production Navigator and recorder.
// candidates77 logs network outputs and optionally modifies controller actions.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {writeFile,readFile} from 'node:fs/promises'
import {launch} from './browser.mjs'
import {scenarios,digest} from './cases.mjs'
import {unpack} from '../src/data.js'
import assert from 'node:assert/strict'
const arg=key=>process.argv.find(s=>s.startsWith('--'+key+'='))?.split('=')[1]
const c=scenarios.find(c=>c.id===(arg('case')||'unmarked')),label=arg('name')||'stone77-direct'
assert.ok(c&&/^[a-z0-9-]+$/.test(label))
const experiment=arg('experiment')||'direct'
assert.ok(['direct','preview','guided','corridor','heading','guard','slew','curve','edge','tracks','tracks2','tracks3'].includes(experiment))
if(['edge','tracks','tracks2','tracks3'].includes(experiment))assert.equal(c.id,'unmarked')
if(experiment.startsWith('tracks'))assert.equal(arg('weather'),'snow')
const prefix='evidence/'+label
const errors=[]
const {page,close}=await launch(1280,784,'?test&vehicle=q4',async p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-800))})
})
const bridge=spawn(process.env.TANI_PYTHON||'python',['-B','tools/candidates77.py',new URL(page.url()).port,label,experiment,...process.argv.filter(arg=>arg==='--wire'||arg==='--reuse')],
 {env:{...process.env,TANI_REFE_MODE:'reference'},windowsHide:true,stdio:['ignore','pipe','inherit']})
try{
 await Promise.race([once(bridge.stdout,'data'),once(bridge,'exit').then(()=>{throw Error('Local bridge exited')})])
 if(arg('seed')){
  const seed=Number(arg('seed'))
  assert.ok(Number.isInteger(seed)&&seed>=1&&seed<1e6)
  await page.evaluate(seed=>lab.reset(0,{...lab.state.cfg,seed}),seed)
 }
 const build=await page.evaluate(async()=>(await import('./src/build.js')).build)
 await page.click('#settings')
 await page.selectOption('#refeControl','Short horizon + DDC')
 await page.selectOption('#cameraReads','Batch four')
 await page.click('#weather')
 if(arg('weather')){
  assert.ok(['rain','snow','dusk'].includes(arg('weather')))
  await page.click('#'+arg('weather'))
 }
 await page.selectOption('#mainSignals','Near + far side')
 if(c.id==='unmarked')await page.selectOption('#stonePaint','Unmarked')
 await page.click('#rig');await page.click('#brown')
 await page.click('[data-view="front"]')
 await page.click('#settings')
 await page.click('#prepareWeather')
 await page.waitForSelector('#indexing',{state:'hidden',timeout:45000})
 const notice=await page.locator('#toast').textContent()
 assert.match(notice,/weather prepared/)
 if(['guided','corridor','guard','slew'].includes(experiment))await page.evaluate(async()=>{
  const {tripPoint}=await import('./src/route-track.js')
  const {rearOffset}=await import('./src/catalog.js')
  const send=lab.controller.request.bind(lab.controller)
  lab.controller.request=(packet,...args)=>{
   const {ego:e,trip:t}=lab.state,rear=rearOffset(e)
   const sn=Math.sin(e.h),cs=Math.cos(e.h)
   const routeAhead=Array.from({length:29},(_,i)=>{
    const p=tripPoint(t,Math.min(t.distance,t.station+i*.5))
    const dx=p.x-e.x,dz=p.z-e.z
    return [dx*sn-dz*cs+rear,-dx*cs-dz*sn]
   })
   packet.navigation={...packet.navigation,rear,routeAhead}
   return send(packet,...args)
  }
 })
 await page.click('#navigator')
 await page.selectOption('#tripFrom',String(c.from));await page.selectOption('#tripTo',String(c.to))
 await page.selectOption('#tripDriver','refe')
 await page.selectOption('#engineChoice','trt-graph')
 await page.waitForFunction(()=>document.querySelector('.engineNote').textContent.startsWith('Ready'),null,{timeout:16000})
 await page.selectOption('#tripPace','immediate')
 await page.selectOption('#tripCapture','1024')
 if(process.argv.includes('--check'))await page.selectOption('#tripCheck','compare')
 await page.locator('#tripGo').scrollIntoViewIfNeeded()
 await page.screenshot({path:prefix+'-setup.jpg',quality:94})
 const start=Date.now()
 await page.click('#tripGo')
 if(process.argv.includes('--check'))await page.waitForFunction(()=>window.lab?.rec!=null,null,{timeout:25000})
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
  const weather=meta.frames[0].weather
  if(arg('weather')==='rain')assert.equal(weather.rain,.84)
  if(arg('weather')==='snow')assert.equal(weather.snow,.85)
  if(arg('weather')==='dusk')assert.equal(weather.hour,17.8)
  info.weather??=weather
  assert.deepEqual(weather,info.weather)
  if(arg('seed'))assert.equal(meta.config.seed,Number(arg('seed')))
  assert.equal(meta.engine,'trt-graph');assert.equal(meta.build,build)
  if(process.argv.includes('--check')&&i===0){assert.ok(meta.cameraCheck);info.cameraCheck=meta.cameraCheck}
  assert.equal(meta.cameraReadPolicy,'batch-if-available')
  if(process.argv.includes('--wire'))for(const f of meta.frames)if(f.result){
   assert.equal(f.result.transport,'tani-jpeg-1')
   assert.ok(f.result.wireBytes>0)
  }
  assert.equal(meta.syncTicks,6);assert.equal(meta.variants.ego,'q4')
  assert.equal(meta.unmarked,c.id==='unmarked')
  assert.ok(meta.config.repeaters&&meta.config.refeMode==='feedback'&&!meta.signalAssist)
 }
 await page.evaluate(async()=>{await lab.openRun(saved.map(r=>r.blob));lab.seek(0);lab.render()})
 info.replay=await page.evaluate(()=>lab.clip.rows.length)
 assert.deepEqual(errors,[])
 await writeFile(prefix+'.json',JSON.stringify({build,c,experiment,info,files,notice,errors},null,2))
}finally{bridge.kill();await close()}
