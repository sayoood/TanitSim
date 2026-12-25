// Live browser keyboard drive and independent native C1 shadow. No
// control produced by the bridge can be applied in manual mode.
import {launch} from './browser.mjs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {writeFile,readFile} from 'node:fs/promises'
import {resolve} from 'node:path'
import {unpack} from '../src/data.js'
import {measures,summarize,metricsCSV} from '../src/analysis.js'
import {driverCSV,shadowStats} from '../src/manual.js'
import {step,createSim} from '../src/sim.js'
import assert from 'node:assert/strict'
const baseline=process.argv.includes('--sync-encode')
const cap=Number(process.argv.find(a=>a.startsWith('--cap='))?.split('=')[1]||0)
assert.ok([0,10,20,30].includes(cap)&&(!baseline||!cap))
const dir='evidence/REFe-shadow'+(baseline?'-baseline':cap?'-cap'+cap:'')
async function drive(){
 const {page,close}=await launch(1280,784,baseline?'?bench-sync-encode':'?bench')
 const bridge=spawn(process.env.TANI_PYTHON||'python',['-B','tools/bridge.py','--policy','refe','--ui-port',new URL(page.url()).port],{env:{...process.env,TANI_REFE_MODE:'reference'},windowsHide:true,stdio:['ignore','pipe','inherit']})
 try{
  await Promise.race([once(bridge.stdout,'data'),once(bridge,'exit').then(()=>{throw Error('Bridge exited')})])
  await page.evaluate(async ()=>{
   const {calibratedRig}=await import('./src/calibrated.js')
   lab.setQuality('Balanced');lab.setRig(calibratedRig())
   lab.chooseView('cabin');lab.configure({hour:15,wind:6,rain:.72,clouds:.69,fog:.135})
   lab.reset(0);lab.setMode(2)
  })
  await page.waitForFunction(()=>lab.controller.last?.plan?.profile==='reference',null,{timeout:35000})
  const warm=await page.evaluate(()=>{
   const {control,plan}=lab.controller.last
   const v=lab.state.ego.v
   lab.setMode(0)
   return {control,v,profile:plan.profile,dtype:plan.dtype}
  })
  console.log('Warm',warm)
  assert.equal(warm.v,0);assert.equal(warm.dtype,'torch.float32')
  await page.evaluate(cap=>{
   lab.reset(0);lab.setShadowRate(cap);lab.setMode(2)
   let lastFrame=lab.displayFrames
   let prev=performance.now()
   const gl=lab.view.renderer.getContext()
   const gpu=gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
   window.probe={gpu,t0:prev,intervals:[],trace:[],heap:[],keys:[]}
   for(const event of ['keydown','keyup'])document.addEventListener(event,e=>probe.keys.push({event,key:e.key,tick:lab.state.tick,trusted:e.isTrusted}))
   lab.startRecording()
   function frame(){
    if(!lab.rec)return
    if(lastFrame===lab.displayFrames){requestAnimationFrame(frame);return}
    lastFrame=lab.displayFrames
    const t=performance.now(),heap=performance.memory.usedJSHeapSize/1048576
    probe.intervals.push(t-prev);prev=t;probe.heap.push(heap)
    probe.trace.push([lab.state.tick,t-probe.t0,lab.controller.last?.tick??null,lab.state.ego.v,lab.state.ego.throttle,lab.state.ego.braking])
    requestAnimationFrame(frame)
   }
   requestAnimationFrame(frame)
  },cap)
  const schedule=[[0,'w',true],[168,'w',false],[312,'s',true],[444,'s',false],[480,'w',true],[666,'w',false],[780,'s',true],[930,'s',false],[972]]
  for(const [tick,key,down] of schedule){
   if(tick>0)await page.waitForFunction(t=>lab.state.tick>=t||!lab.rec,tick,{timeout:45000})
   if(key)await page.keyboard[down?'down':'up'](key)
  }
  const clock=await page.evaluate(async()=>{
   if(!lab.rec)throw Error('Unexpected stop · '+document.querySelector('#toast').textContent)
   const seconds=(performance.now()-probe.t0)/1000,ticks=lab.state.tick
   const p=lab.stopRecording()
   lab.setMode(0);document.querySelector('#pause').click()
   const run=await p
   const {download}=await import('./src/data.js')
   window.saveShadow=()=>download(run)
   const {gpu,intervals,trace,heap,keys}=probe
   intervals.sort((a,b)=>a-b)
   const q=p=>intervals[Math.floor(intervals.length*p)]
   return {gpu,seconds,ticks,rtf:ticks/60/seconds,fps:intervals.length/seconds,frameMs:{median:q(.5),p95:q(.95),p99:q(.99),max:intervals.at(-1),over50:intervals.filter(x=>x>50).length},peakHeapMiB:Math.max(...heap),keys,trace}
  })
  const down=page.waitForEvent('download');await page.evaluate(()=>window.saveShadow())
  await(await down).saveAs(resolve(dir+'.zip'))
  await writeFile(dir+'-clock.json',JSON.stringify({warm,...clock},null,2))
 }finally{bridge.kill();await close()}
}
if(!process.argv.includes('--inspect'))await drive()
const {meta}=await unpack(new Blob([await readFile(dir+'.zip')]))
const clock=JSON.parse(await readFile(dir+'-clock.json','utf8'))
const {trace,...timing}=clock
const sim=createSim(meta.zone,meta.config),rows=meta.frames.map(measures(meta))
const info=summarize(rows),coverage=shadowStats(rows)
const results=[],actions=[]
let mismatch=0,poses=0,opposing=0,maxDelta=0,images=0
assert.equal(meta.origin,0);assert.equal(meta.mode,'Manual + shadow')
assert.ok(clock.keys.length===8&&clock.keys.every(c=>c.trusted))
const keys=new Set()
for(const f of meta.frames){
 for(const cmd of f.actions||[]){
  assert.equal(sim.tick+1,cmd.tick);assert.equal(cmd.device,'keyboard')
  for(const e of clock.keys.filter(e=>e.tick===sim.tick)){
   if(e.event==='keydown')keys.add(e.key)
   else keys.delete(e.key)
  }
  // Recreate the command from the Playwright keydown / up event trace.
  const truth={steer:0,throttle:+keys.has('w'),brake:+keys.has('s'),reverse:false,indicator:0}
  for(const k of Object.keys(truth))assert.equal(cmd[k],truth[k])
  step(sim,truth);actions.push(cmd)
 }
 assert.equal(sim.tick,f.tick)
 function compare(a,b){
  poses++
  for(const key of ['x','z','h','v','s','d','yaw','acc','steer','braking','throttle']){
   if(!Number.isFinite(b[key]))continue
   const d=Math.abs(a[key]-b[key])
   if(!Number.isFinite(d)||d>1e-10)mismatch++
   maxDelta=Math.max(maxDelta,d)
  }
 }
 compare(sim.ego,f.ego)
 for(const name of ['cars','people','elevated']){
  assert.equal(f[name].length,sim[name].length)
  f[name].forEach((a,i)=>{assert.equal(a.id,sim[name][i].id);compare(sim[name][i],a)})
 }
 if(f.tick%6===0){
  assert.deepEqual(Object.keys(f.paths),meta.rig.map(c=>c.name));images+=4
 }else assert.equal(Object.keys(f.paths).length,0)
 if(f.result){
  const r=f.result,p=r.plan
  assert.ok(r.arrived>=f.tick&&r.tick===f.tick&&r.policy==='shadow')
  assert.ok(p.profile==='reference'&&p.dtype==='torch.float32'&&p.scale===1)
  const differs=Math.max(Math.abs(f.ego.throttle-r.throttle),Math.abs(f.ego.braking-r.brake))>.2
  if(differs)opposing++
  results.push({tick:f.tick,arrived:r.arrived,lag_ticks:r.arrived-f.tick,latency:r.latencyMs,inference:p.inference_ms,v:f.ego.v,
   conflictingPedals:differs,model:[r.steer,r.throttle,r.brake],driver:[0,f.ego.throttle,f.ego.braking],score:p.predicted_score})
 }
}
const report={cap,timing,coverage,states:rows.length,actions:actions.length,samples:meta.samples,images,poses,maxDelta,mismatch,opposing,info,results}
await writeFile(dir+'.json',JSON.stringify(report,null,2))
await writeFile(dir+'-controls.csv',driverCSV(rows))
await writeFile(dir+'-metrics.csv',metricsCSV(rows))
console.log(JSON.stringify({...report,results:undefined,info:{...info,events:undefined}}))
assert.equal(mismatch,0)
assert.equal(images,meta.samples)
assert.ok(results.length>=3&&results.some(r=>r.v>5)&&opposing>0)
