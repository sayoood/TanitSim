import {launch} from './browser.mjs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const errors=[],results=[]
const {page,close}=await launch(1504,908,'?test',async p=>p.on('pageerror',e=>errors.push(String(e))))
const bridge=spawn(process.env.TANI_PYTHON||'python',['-B','tools/bridge.py','--policy','refe','--ui-port',new URL(page.url()).port],{env:{...process.env,TANI_REFE_MODE:'reference'},windowsHide:true,stdio:['ignore','pipe','inherit']})
try{
 await Promise.race([once(bridge.stdout,'data'),once(bridge,'exit').then(()=>{throw Error('Bridge exited')})])
 await page.setInputFiles('#upload',[1,2].map(n=>'evidence/REFe-nav-2-11-trt-graph-'+n+'.zip'))
 await page.waitForFunction(()=>lab.clip?.rows.length===221,null,{timeout:15000})
 await page.evaluate(async()=>{await lab.seek(120);lab.render()})
 await page.click('#inspect')
 const report=await page.evaluate(()=>({parts:lab.clip.parts,frames:lab.clip.rows.length,engine:lab.clip.meta.engine,caption:document.querySelector('#recordedEngine')?.textContent,tick:lab.clip.current.tick}))
 console.log('Replay',report)
 assert.equal(report.parts,2);assert.equal(report.tick,360);assert.equal(report.engine,'trt-graph')
 assert.ok(report.caption.includes('CUDA graph'))
 await page.screenshot({path:'evidence/runtime-replay.jpg',quality:94})
 report.final=await page.evaluate(async()=>{await lab.seek(lab.clip.rows.length-1);lab.render();return lab.clip.current.tick})
 assert.equal(report.final,660)
 await page.evaluate(()=>{lab.exitReplay();lab.render()})
 await page.click('#settings')
 await page.waitForFunction(()=>document.querySelector('.engineNote')?.textContent.includes('Native FP32'))
 await page.selectOption('#engineChoice','trt-fp16')
 await page.screenshot({path:'evidence/runtime-settings.jpg',quality:94})
 await page.click('#close')
 await page.evaluate(async()=>{
  const {observation,c1Rig}=await import('./src/data.js')
  const {calibratedRig}=await import('./src/calibrated.js')
  const {skies}=await import('./src/view.js')
  const s=lab.state
  lab.view.update(s,skies)
  window.makePacket=(calibrated)=>{
   const rig=calibrated?calibratedRig():c1Rig()
   const images=Object.fromEntries(rig.map(c=>[c.name,lab.view.sensor(s,skies,c,false)]))
   return observation(s,images,rig)
  }
  window.fixedSample=makePacket(true)
  window.otherSample=makePacket(false)
 })
 const sequence=[['trt-fp16',true],['trt-graph',true],['trt-graph',true,'live'],['trt-graph',false],['trt-fp16',false,'shadow'],['reference',true],['trt-graph',true],['trt-fp16',true,'live']]
 for(const [name,rig,policy='sync'] of sequence){
  await page.click('#settings');await page.selectOption('#engineChoice',name);await page.click('#close')
  const item=await page.evaluate(async({rig,policy})=>{
   const ctrl=lab.controller,pkt=rig?fixedSample:otherSample
   const r=await ctrl.request(pkt,{},policy)
   if(!r)throw Error(ctrl.state+' '+ctrl.failure?.reason)
   const {profile,graph,engine_sha256,inference_ms,index,predicted_score,trajectory}=r.plan
   return {profile,graph,engine_sha256,inference_ms,index,predicted_score,trajectory,rig,policy,ms:r.received-r.sent,control:r.control}
  },{rig,policy})
  assert.equal(item.profile,name)
  if(name.startsWith('trt')){
   const match=results.find(r=>r.rig===rig&&r.profile.startsWith('trt'))
   if(match)for(const k of ['index','predicted_score','trajectory','control'])assert.deepEqual(item[k],match[k])
  }
  results.push(item)
  console.log(item.profile,item.policy,rig,item.ms,item.index)
 }
 assert.deepEqual(errors,[])
 await writeFile('evidence/runtime-browser.json',JSON.stringify({report,results,errors},null,2))
}finally{bridge.kill();await close()}
