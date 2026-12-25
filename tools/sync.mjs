// Native reference mode. The simulator holds state until each inference completes.
import {launch} from './browser.mjs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {writeFile,readFile} from 'node:fs/promises'
import {unpack} from '../src/data.js'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const continuation=process.argv.includes('--resume-calibrated')
const brown=process.argv.includes('--calibrated')||continuation
const visibility=process.argv.includes('--visibility')
const canal=process.argv.includes('--canal')
const circle=process.argv.includes('--circle')
const resume=process.argv.includes('--resume-support')||continuation
if(resume&&(!circle||(brown&&process.argv.includes('--resume-support'))||(continuation&&process.argv.includes('--support'))))throw Error('Use --circle and one matched resume flag')
const guarded=process.argv.includes('--support')||process.argv.includes('--resume-support')
const curb=process.argv.includes('--curb')
if(curb&&(!circle||!brown||guarded))throw Error('Use --circle --calibrated or --circle --resume-calibrated for --curb')
const base=continuation?'circle-calibrated'+(curb?'-curb':''):'circle-support'
const prior=resume?JSON.parse(await readFile('evidence/refe-'+base+'.json','utf8')):null
const origin=prior?prior.results.length*6:0
const zone=circle?2:canal?7:0
if(visibility&&(!canal||!brown||circle||resume||guarded))throw Error('Use --visibility with --canal --calibrated')
const suffix=(circle?'circle':canal?'canal':'reference')+(brown?'-calibrated':'')+(guarded?'-support':'')+(curb?'-curb':'')+(resume?'-next':'')+(visibility?'-visibility':'')
const test=await launch(1280,784,'?bench'),{page}=test
const bridge=spawn(process.env.TANI_PYTHON||'python',['-B','tools/bridge.py','--policy',guarded?'conditioned':'refe','--ui-port',new URL(page.url()).port],{env:{...process.env,TANI_REFE_MODE:'reference'},windowsHide:true,stdio:['ignore','pipe','inherit']})
try{
 await Promise.race([once(bridge.stdout,'data'),once(bridge,'exit').then(()=>{throw Error('Bridge exited')})])
 if(brown){
  await page.click('#rig')
  await page.click('#brown')
  assert.equal(await page.evaluate(()=>lab.rig[0].profile),'c1-caltech')
 }
 await page.evaluate(zone=>{lab.setQuality('Balanced');lab.reset(zone);lab.setMode(2)},zone)
 await page.waitForFunction(()=>lab.controller.last?.plan?.profile==='reference',null,{timeout:30000})
 const shadow=await page.evaluate(()=>({v:lab.state.ego.v,control:lab.controller.last.control,plan:lab.controller.last.plan}))
 assert.equal(shadow.v,0)
 const t0=Date.now(),intervals=Number(process.argv[2]||60)
 const before=await page.evaluate(async({zone,commands,curb,visibility})=>{
  const {step}=await import('./src/sim.js')
  if(visibility)lab.rig[0].maps=true
  lab.setMode(4);lab.reset(zone,{...lab.state.cfg,curbMode:curb||visibility?'profile':'rectangle'})
  for(const cmd of commands)for(let k=0;k<6;k++)step(lab.state,cmd)
  lab.startRecording()
  return {tick:lab.state.tick,time:lab.state.time,meters:lab.state.meters,contacts:lab.state.contacts}
 },{zone,curb,visibility,commands:prior?.results||[]})
 assert.equal(before.tick,origin)
 const frozen=await page.evaluate(()=>lab.state.tick)
 await page.waitForTimeout(300)
 assert.equal(await page.evaluate(()=>lab.state.tick),frozen)
 for(let i=0;i<intervals;i+=10){
  await page.waitForFunction(t=>lab.state.tick>=t||!lab.rec,origin+Math.min(intervals,i+10)*6,{timeout:100000})
  console.log('native tick',await page.evaluate(()=>[lab.state.tick,lab.state.meters,lab.controller.state]))
 }
 const stats=await page.evaluate(async before=>{
  const seconds=lab.state.time-before.time,meters=lab.state.meters-before.meters,contacts=lab.state.contacts-before.contacts,samples=lab.rec?.meta.samples
  const frames=lab.rec.meta.frames,mapSamples=lab.rec.meta.mapSamples
  const results=frames.filter(f=>f.result).map(f=>f.result)
  const encounter=frames.filter(f=>f.tick%6===0&&f.people.some(p=>p.kind==='cyclist')).map(f=>{
   const bike=f.people.find(p=>p.kind==='cyclist')
   return {tick:f.tick,s:f.ego.s,d:f.ego.d,v:f.ego.v,braking:f.ego.braking,event:f.event,bikeS:bike.s,bikeD:bike.d,bikeV:bike.v,launched:bike.launched,complete:bike.complete,inhibited:!!bike.inhibited,centreGap:Math.hypot(f.ego.x-bike.x,f.ego.z-bike.z)}
  })
  const applied=results.filter(p=>{
   const f=frames.find(r=>r.tick===p.tick+3)
   return f&&p.throttle===f.ego.throttle&&p.brake===f.ego.braking
  }).length
  const speed=Math.max(...frames.map(f=>f.ego.v)),lateral=Math.max(...frames.map(f=>Math.abs(f.ego.d-1.85)))
  const ticks=frames.filter(f=>Object.keys(f.paths).length===4).map(f=>f.tick)
  const runPromise=lab.stopRecording()
  lab.setMode(0);document.querySelector('#pause').click()
  const run=await runPromise
  const {download}=await import('./src/data.js')
  window.saveRun=()=>download(run)
  const last=frames.at(-1),first=frames.find(r=>r.contacts>0)
  return {summary:{zone:lab.state.zone,before,seconds,meters,contacts,samples,mapSamples,speed,lateral,ticks,applied,
   firstContact:first?{tick:first.impacts?.[0]?.tick??first.tick,event:first.impacts?.[0]?.event??first.event,ego:first.ego}:null,end:{s:last.ego.s,x:last.ego.x,z:last.ego.z,h:last.ego.h,v:last.ego.v,nav:last.nav},
   runtime:{browser:navigator.userAgent,adapter:(()=>{const gl=lab.view.renderer.getContext();return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)})()}},results,encounter}
 },before)
 const elapsed=(Date.now()-t0)/1000
 const {summary,results}=stats
 const latency=results.map(r=>r.latencyMs).sort((a,b)=>a-b)
 Object.assign(summary,{wallThroughSave_s:elapsed,rtf:summary.seconds/elapsed,predictions:results.length,medianMs:latency[Math.floor(latency.length*.5)],p95Ms:latency[Math.floor(latency.length*.95)],frozenWhilePending:true})
 console.log(summary)
 const download=page.waitForEvent('download');await page.evaluate(()=>window.saveRun())
 await (await download).saveAs(resolve('evidence/REFe-'+suffix+'.zip'))
 if(resume){
  const archive=async name=>unpack(new Blob([await readFile('evidence/REFe-'+name+'.zip')]))
  const a=await archive(base),b=await archive(suffix)
  const left=a.meta.frames.at(-1),right=b.meta.frames[0]
  assert.deepEqual(a.meta.rig,b.meta.rig)
  assert.deepEqual(left.ego,right.ego)
  assert.deepEqual(left.cars,right.cars)
  assert.deepEqual(left.people,right.people)
  const hash=v=>createHash('sha256').update(v).digest('hex')
  summary.boundary={tick:origin,states:true,jpegs:Object.keys(left.paths).map(c=>[c,hash(a.files[left.paths[c]])===hash(b.files[right.paths[c]])])}
  console.log('Resume',summary.boundary)
 }
 await writeFile('evidence/refe-'+suffix+'.json',JSON.stringify({summary,shadow,results,encounter:stats.encounter},null,2))
 assert.equal(results.length,intervals)
 if(brown)assert.ok(await page.evaluate(()=>lab.rig.every(c=>c.profile==='c1-caltech')))
 if(guarded)assert.ok(results.every(p=>p.plan.tracker==='support-2m'&&p.steer===p.plan.base_steer*p.plan.steering_weight))
 assert.equal(summary.applied,intervals)
 assert.ok(results.every((p,i)=>p.tick===origin+i*6&&p.plan.scale===1&&p.plan.dtype==='torch.float32'&&p.plan.t_us===(origin/6+i)*100000))
 if(visibility)assert.equal(summary.mapSamples,intervals+1)
 assert.equal(summary.samples,4*(intervals+1))
 assert.ok(summary.ticks.every((t,i)=>t===origin+6*i))
}finally{bridge.kill();await test.close()}
