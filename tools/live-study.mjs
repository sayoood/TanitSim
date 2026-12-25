// Actual wall-clock browser + local trusted C1. No mock policy or substituted commands.
import {launch} from './browser.mjs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {writeFile,readFile} from 'node:fs/promises'
import {unpack} from '../src/data.js'
import assert from 'node:assert/strict'
const engine=process.argv.includes('--direct')?'trt-fp16':'trt-graph'
const nativeBytes=process.argv.includes('--native-bytes')
const name='evidence/'+(nativeBytes?'native-bytes-':'legacy-bytes-')+engine+(process.argv.includes('--repeat')?'-repeat':'')
const errors=[]
const {page,close}=await launch(1280,790,'?bench',async p=>{p.on('pageerror',e=>errors.push(String(e)));if(!nativeBytes)await p.addInitScript(()=>Object.defineProperty(Uint8Array,'fromBase64',{value:undefined}))})
const bridge=spawn(process.env.TANI_PYTHON||'python',['-B','tools/bridge.py','--policy','refe','--ui-port',new URL(page.url()).port],{env:{...process.env,TANI_REFE_MODE:'reference'},windowsHide:true,stdio:['ignore','pipe','inherit']})
try{
 await Promise.race([once(bridge.stdout,'data'),once(bridge,'exit').then(()=>{throw Error('Bridge exited')})])
 assert.equal(await page.evaluate(()=>typeof Uint8Array.fromBase64==='function'),nativeBytes)
 await page.click('#rig');await page.click('#brown')
 await page.click('#settings')
 await page.waitForFunction(()=>document.querySelector('.engineNote')?.textContent.includes('Native FP32'))
 assert.equal(await page.locator('#warmEngine').isVisible(),false)
 await page.selectOption('#engineChoice',engine)
 await page.waitForSelector('#warmEngine:enabled')
 const response=page.waitForResponse(r=>r.url().endsWith('/prepare')&&r.request().method()==='POST')
 const start=Date.now()
 await page.click('#warmEngine')
 const prepared=await response
 const warmMS=Date.now()-start
 assert.equal(prepared.status(),200)
 const reply=await prepared.json()
 assert.deepEqual(Object.keys(reply).sort(),['checkpoint','engine_sha256','graph','profile'])
 assert.equal(reply.profile,engine)
 const body=prepared.request().postDataJSON()
 assert.equal(body.calibration.length,4)
 assert.ok(body.calibration.every(c=>c.profile==='c1-caltech'&&!c.jpeg))
 await page.waitForFunction(()=>document.querySelector('.engineNote')?.textContent.includes('Warm-up complete'))
 await page.screenshot({path:name+'-settings.jpg',quality:94})
 await page.click('#close')
 console.log('Warm-up',warmMS,'ms')
 const runs=[]
 for(const [hz,record,policy] of [[0,false,'live'],[20,false,'live'],[20,true,'live'],[20,true,'shadow']]){
  const live=policy==='live'
  await page.evaluate(async({hz,live,record})=>{
   const ctrl=lab.controller
   if(!window.originalGet)window.originalGet=ctrl.get.bind(ctrl)
   lab.setMode(0)
   lab.setShadowRate(hz)
   lab.chooseView('front')
   lab.setLimit(1024,100)
   lab.reset(0)
   lab.setMode(live?3:2)
   window.proof={use:[],start:performance.now(),display:lab.displayFrames}
   ctrl.get=tick=>{
    const ctrlIn=originalGet(tick)
    const valid=ctrlIn===ctrl.last?.control
    proof.use.push({tick,source:valid?ctrl.last.tick:null,age:valid?performance.now()-ctrl.last.sent:null,
     brake:ctrlIn.brake,steer:ctrlIn.steer,throttle:ctrlIn.throttle})
    return ctrlIn
   }
   if(!live)window.dispatchEvent(new KeyboardEvent('keydown',{key:'w'}))
   if(record)lab.startRecording()
  },{hz,live,record})
  await page.waitForFunction(()=>lab.state.tick>=480,null,{timeout:35000})
  const data=await page.evaluate(async({live,record})=>{
   const end=performance.now(),{tick,time,meters,contacts,emergencyClamps}=lab.state
   const c=lab.controller
   const info={elapsed:end-proof.start,tick,time,meters,contacts,emergencyClamps,display:lab.displayFrames-proof.display,sent:c.sent,replies:c.replies,inFlight:!!c.abort,usage:proof.use}
   if(!live)window.dispatchEvent(new KeyboardEvent('keyup',{key:'w'}))
   document.querySelector('#pause').click()
   if(record){
    if(!lab.rec)throw Error('Unexpected stop '+JSON.stringify(lab.lastStop))
    const {db}=await import('./src/data.js')
    await lab.stopRecording('Test horizon')
    window.part=(await db('getAll')).sort((a,b)=>a.session-b.session).at(-1)
    info.stop=lab.lastStop
   }
   return info
  },{live,record})
  Object.assign(data,{policy,hz,record})
  assert.equal(data.usage.length,live?data.tick:0)
  assert.ok(data.usage.every(r=>r.source==null?r.brake===1&&r.throttle===0:r.tick-r.source<=24&&r.age<=401))
  data.fresh=data.usage.filter(r=>r.source!=null).length
  data.rtf=data.time*1000/data.elapsed
  data.controlHz=data.replies*1000/data.elapsed
  if(record){
   assert.equal(data.stop.parts,1)
   const file=name+'-'+policy+'.zip',dl=page.waitForEvent('download')
   await page.evaluate(async()=>(await import('./src/data.js')).download(part))
   await (await dl).saveAs(file)
   const {meta}=await unpack(new Blob([await readFile(file)]))
   assert.equal(meta.engine,engine)
   assert.equal(meta.mode,live?'External · live':'Manual + shadow')
   assert.equal(live?meta.liveTargetHz:meta.shadowTargetHz,hz)
   const results=meta.frames.filter(f=>f.result)
   data.requests=meta.frames.filter(f=>f.request).map(f=>({tick:f.tick,state:f.request,ms:f.result?.latencyMs,net:f.result?.plan.inference_ms,why:f.failure?.reason}))
   data.samples=meta.samples
   data.states=meta.frames.length
   assert.equal(data.samples,4*(1+Math.floor(meta.frames.at(-1).tick/6)))
   assert.equal(results.length,data.replies)
   if(live){
    const actions=meta.frames.flatMap(f=>f.actions||[])
    assert.equal(actions.length,meta.frames.at(-1).tick)
    data.inZip=actions.length
    data.applied=actions.filter(a=>a.device==='refe').length
    data.sensorAge=actions.map(a=>a.sensorAgeMs)
    data.captureMS=results.map(f=>f.result.captureMs)
    for(const [i,a] of actions.entries()){
     const u=data.usage[i]
     assert.equal(a.tick,u.tick+1)
     assert.equal(a.sourceTick,u.source)
     for(const k of ['brake','steer','throttle'])assert.equal(a[k],u[k])
    }
   }
   assert.ok(results.every(f=>f.result.plan.profile===engine))
   const found=new Map(results.map(f=>[f.tick,f.result]))
   for(const u of data.usage)if(u.source!=null){
    const r=found.get(u.source)
    for(const k of ['brake','steer','throttle'])assert.equal(u[k],r[k])
   }
   await page.setInputFiles('#upload',file)
   await page.waitForFunction(n=>lab.clip?.rows.length===n,data.states,{timeout:15000})
   data.lastTick=await page.evaluate(async()=>{await lab.seek(lab.clip.rows.length-1);lab.render();return lab.clip.current.tick})
   assert.equal(data.lastTick,meta.frames.at(-1).tick)
   if(live){
    await page.click('#inspect')
    data.coverage=await page.locator('#liveCoverage').innerText({timeout:4000})
    assert.ok(data.coverage.includes(data.applied+' of '+data.inZip))
   }
   await page.screenshot({path:name+'-'+policy+'.jpg',quality:93})
   await page.evaluate(()=>lab.exitReplay())
  }
  console.log(policy,hz,record,'RTF',data.rtf,'tick',data.tick,'fresh',data.fresh,'requests',data.sent,'replies',data.replies,'metres',data.meters)
  runs.push(data)
  await writeFile(name+'.json',JSON.stringify({engine,warmMS,reply,runs,errors}))
 }
 assert.deepEqual(errors,[])
}finally{bridge.kill();await close()}

