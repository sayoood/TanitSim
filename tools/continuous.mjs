// Exercise the actual browser recorder, then read the segmented run back.
import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const seconds=Number(process.argv[2]||60),zone=Number(process.argv[3]||0)
const maps=Number(process.argv.find(a=>a.startsWith('--maps='))?.split('=')[1]||0)
const calibrated=process.argv.includes("--calibrated")
const cabin=process.argv.includes('--cabin')
const sunrise=process.argv.includes('--sunrise'),unlit=process.argv.includes('--baseline')
const frost=process.argv.includes("--snow")
const lens=process.argv.includes("--lens")||calibrated,rain=process.argv.includes("--rain")
const {page,close}=await launch(1280,784,'?bench')
try{
 const report=await page.evaluate(async ({seconds,zone,lens,rain,calibrated,frost,sunrise,unlit,maps,cabin})=>{
  const {calibratedRig,isC1Calibration}=await import('./src/calibrated.js')
  const {refeRig,cameraRig,db,unpack}=await import('./src/data.js')
  const frame=()=>new Promise(requestAnimationFrame)
  const heap=()=>Math.round(performance.memory.usedJSHeapSize/1048576)
  lab.setMode(1);lab.setRig(calibrated?calibratedRig():lens?cameraRig():refeRig());lab.setLimit(seconds>80?4096:1024)
  if(maps>lab.rig.length||maps<0||!Number.isInteger(maps))throw Error('Incorrect number of label cameras')
  for(const cam of lab.rig.slice(0,maps))cam.maps=true
  lab.reset(zone)
  if(cabin)lab.chooseView('cabin')
  let prep_ms=null
  if(calibrated){
   const {rigCost}=await import('./src/rig.js')
   const begin=performance.now()
   lab.view.prepareRig(rigCost(lab.rig))
   prep_ms=performance.now()-begin
  }
  if([sunrise,rain,frost].filter(Boolean).length>1)throw Error('Choose exactly one weather case')
  const weather=sunrise?{hour:7.18,azimuth:-12,fog:.24,clouds:.04}:rain?{hour:20.3,clouds:.73,rain:.71,wind:4}:frost?{hour:12.41,snow:.85,clouds:.62,season:'winter',wind:1}:{}
  lab.configure({...weather,...(unlit?{bounce:0,shafts:0}:{})})
  for(let i=0;i<100;i++)await frame()
  const gl=lab.view.renderer.getContext()
  const gpu=gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
  const storage=async()=>{try{const {quota,usage}=await navigator.storage.estimate();return {quota,usage}}catch{return null}}
  const initialStorage=await storage()
  const dt=[],trace=[],slow=[]
  const start=heap(),t0=performance.now(),origin=lab.state.tick
  let prev=t0,peak=start,queue=0
  lab.startRecording()
  const session=lab.rec.meta.session
  while(performance.now()-t0<seconds*1000){
   await frame()
   const now=performance.now()
   if(!lab.rec)throw Error('Recorder exited at '+lab.state.tick+' · '+JSON.stringify({stop:lab.lastStop,queue,initialStorage,finalStorage:await storage(),slow:slow.slice(-4),trace:trace.slice(-3)}))
   if(now-prev>42)slow.push({tick:lab.state.tick,x:lab.state.ego.x,z:lab.state.ego.z,interval:now-prev,queued:lab.rec?.queuedBytes,part:lab.rec?.meta.part})
   dt.push(now-prev);prev=now
   peak=Math.max(peak,heap());queue=Math.max(queue,lab.rec.queuedBytes/1048576)
   if(now-t0>=trace.length*1000)trace.push({second:trace.length,heap:heap(),tick:lab.state.tick,part:lab.rec.meta.part})
  }
  const elapsed=(prev-t0)/1000,ticks=lab.state.tick-origin,contacts=lab.state.contacts
  const stop=lab.stopRecording();document.querySelector('#pause').click()
  await stop
  const flush_ms=performance.now()-prev,end=heap()
  dt.sort((a,b)=>a-b)
  const q=p=>dt[Math.floor(dt.length*p)]
  const finalStorage=await storage()
  const runs=(await db('getAll')).filter(r=>r.session===session).sort((a,b)=>a.part-b.part)
  const clips=[],clock=new Map(),bad=[]
  let next=origin,samples=0,mapSamples=0
  for(const run of runs){
   const {meta}=await unpack(run.blob)
   mapSamples+=meta.mapSamples||0
   if(calibrated&&!isC1Calibration(meta.rig))throw Error('Incorrect C1 camera model')
   if(meta.scheduleOrigin!==origin||meta.part!==clips.length+1)throw Error('metadata discontinuity')
   for(const f of meta.frames){
    if(f.tick!==next)bad.push([next,f.tick])
    next=f.tick+3
    for(const name of Object.keys(f.paths)){
     if(lens&&!Number.isFinite(f.imaging?.[name]?.gain))bad.push([name,"no gain",f.tick])
     const expected=clock.get(name)??origin
     if(f.tick!==expected)bad.push([name,expected,f.tick])
     clock.set(name,f.tick+6);samples++
    }
   }
   clips.push({part:run.part,origin:meta.origin,last:meta.frames.at(-1).tick,samples:meta.samples,bytes:run.blob.size})
   await db('delete',run.id)
  }
  return {zone,cabin,lens,rain,calibrated,frost,sunrise,unlit,jpegRetries:lab.view.jpegRetries,initialStorage,finalStorage,mapCameras:maps,mapSamples,daylight:lab.view.lightStats,slow,gpu,prep_ms,optics:lab.view.opticsStats(),display:[gl.drawingBufferWidth,gl.drawingBufferHeight],profile:'Balanced',browser:navigator.userAgent,origin,ticks,elapsed,simulation:ticks/60,rtf:ticks/60/elapsed,fps:dt.length/elapsed,frameMs:{p50:q(.5),p95:q(.95),p99:q(.99),max:dt.at(-1),over50:dt.filter(x=>x>50).length},heapMiB:{start,peak,end},queue,flush_ms,contacts,interventions:lab.state.emergencyClamps,samples,expected:(calibrated?4:6)*(1+Math.floor(ticks/6)),clips,mistimed:bad.length,firstError:bad[0],trace}
 },{seconds,zone,lens,rain,calibrated,frost,sunrise,unlit,maps,cabin})
 report.diskProfile=process.argv.includes('--disk')
 console.log({...report,trace:undefined})
 await writeFile('evidence/continuous-'+(cabin?'cabin-':'')+(maps?'maps'+maps+'-':'')+(sunrise?'sunrise-':'')+(unlit?'baseline-':'')+(frost?'snow-':'')+(rain?'rain-':'')+(calibrated?'calibrated-':lens?'optics-':'')+(zone?'zone'+zone+'-':'')+seconds+'.json',JSON.stringify(report,null,2))
 assert.equal(report.mapSamples,maps*(1+Math.floor(report.ticks/6)));assert.equal(report.mistimed,0);assert.equal(report.samples,report.expected);assert.ok(report.clips.length>=2)
}finally{await close()}
