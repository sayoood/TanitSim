// Full capture to IndexedDB, reopen stored parts, skip across them, then
// measure continuous replay at 1x. The temporary browser profile is discarded.
import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const seconds=Number(process.argv[2]||180)
const zone=Number(process.argv[3]||8)
const output=zone===8?'evidence/endurance.json':'evidence/endurance-zone'+zone+'.json'
const {page,close}=await launch(1280,784,'?bench')
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
try{
 const capture=await page.evaluate(async ([seconds,zone])=>{
  const {cameraRig,db}=await import('./src/data.js')
  const raf=()=>new Promise(requestAnimationFrame)
  const heap=()=>Math.round(performance.memory.usedJSHeapSize/1048576)
  lab.reset(zone);lab.setMode(1);lab.setRig(cameraRig());lab.setLimit(4096)
  for(let i=0;i<80;i++)await raf()
  const t0=performance.now(),origin=lab.state.tick,start=heap()
  let prev=t0,peak=start,queue=0
  const frames=[]
  lab.startRecording()
  const key=lab.rec.meta.session
  while(performance.now()-t0<seconds*1000){
   await raf()
   if(!lab.rec)throw Error('Early stop '+document.getElementById('toast').textContent)
   const now=performance.now()
   frames.push(now-prev);prev=now
   peak=Math.max(peak,heap());queue=Math.max(queue,lab.rec.queuedBytes)
  }
  const elapsed=(prev-t0)/1000,ticks=lab.state.tick-origin,contacts=lab.state.contacts
  const stop=lab.stopRecording();document.getElementById('pause').click()
  await stop
  frames.sort((a,b)=>a-b)
  const quantile=q=>frames[Math.floor(frames.length*q)]
  const list=(await db('getAll')).filter(r=>r.session===key).sort((a,b)=>a.part-b.part)
  window.runs=list
  return {zone,origin,key,parts:list.length,bytes:list.reduce((s,r)=>s+r.blob.size,0),samples:list.reduce((s,r)=>s+r.total,0),
   expected:6*(1+Math.floor(ticks/6)),ticks,elapsed,rtf:ticks/60/elapsed,fps:frames.length/elapsed,contacts,heapMiB:{start,peak,end:heap()},
   queueMiB:queue/1048576,p95:quantile(.95),p99:quantile(.99),max:frames.at(-1),over50:frames.filter(d=>d>50).length}
 },[seconds,zone])
 console.log('Capture',capture)
 await writeFile(output,JSON.stringify({capture},null,2))
 const replay=await page.evaluate(async()=>{
  const {bundle,splitBundle}=await import('./src/bundle.js')
  const raf=()=>new Promise(requestAnimationFrame)
  const heap=()=>Math.round(performance.memory.usedJSHeapSize/1048576)
  const start=heap(),t0=performance.now(),tar=bundle(window.runs)
  const pieces=await splitBundle(tar)
  await lab.openRun(pieces.reverse())
  const load=(performance.now()-t0)/1000,run=lab.clip
  document.getElementById('play').click()
  document.getElementById('channel').value='CAM_F0'
  const seeks=[],N=run.rows.length
  let peak=heap()
  for(let j=0;j<70;j++){
   const i=(j*337)%N
   const t=performance.now()
   await lab.seek(i)
   const ms=performance.now()-t
   if(run.current.tick!==run.rows[i].tick||run.index!==i||run.image!==i-i%2)throw Error('Stale sample '+i)
   peak=Math.max(peak,heap())
   seeks.push(ms)
  }
  seeks.sort((a,b)=>a-b)
  await lab.seek(Math.min(129,N-200));await raf()
  const from=run.t,begin=performance.now(),parts=new Set()
  let changes=0,previous=run.index,maxGap=0
  document.getElementById('play').click()
  while(performance.now()-begin<24000&&run.play){
   await raf()
   const index=run.index,delta=index-previous
   if(delta){changes++;previous=index;maxGap=Math.max(maxGap,delta)}
   if(run.image!==index-index%2)throw Error('Unsynchronized raw frames')
   parts.add(run.rows[index].part);peak=Math.max(peak,heap())
  }
  const elapsed=(performance.now()-begin)/1000,advance=run.t-from
  return {parts:run.parts,rows:N,images:run.meta.samples,load,tarBytes:tar.size,stats:run.stats(),seeks:seeks.length,seekMedian:seeks[35],seek95:seeks[66],seekMax:seeks.at(-1),
   heapMiB:{start,peak,end:heap()},play:{from,elapsed,advance,changes,maxGap,rtf:advance/elapsed,parts:[...parts]}}
 })
 console.log('Replay',replay)
 await writeFile(output,JSON.stringify({capture,replay,errors},null,2))
 assert.deepEqual(errors,[]);assert.equal(capture.samples,capture.expected);assert.equal(capture.samples,replay.images)
 assert.equal(capture.parts,replay.parts);assert.ok(replay.stats.resident<=4);assert.ok(replay.play.parts.length>1)
}finally{await close()}
