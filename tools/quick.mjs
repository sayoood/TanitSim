import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
const {page,close}=await launch(1280,784,'?bench')
try{
 const trials=[]
 for(const capture of [false,true]){
  const summary=await page.evaluate(async capture=>{
   const {refeRig,db}=await import('./src/data.js')
   const frame=()=>new Promise(requestAnimationFrame)
   const heap=()=>Math.round(performance.memory.usedJSHeapSize/1048576)
   lab.setMode(1);lab.setRig(refeRig());lab.reset(0)
   for(let i=0;i<100;i++)await frame()
   const gl=lab.view.renderer.getContext()
   const gpu=gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
   let sizes=[],times=[],clips=[],writes=[],peakQueueMiB=0
   function roll(){
    const rec=lab.rec
    if(!rec)return
    const ticks=rec.meta.frames.at(-1).tick-rec.meta.origin
    const expected=6*(1+Math.floor(ticks/6))
    clips.push({ticks,expected,samples:rec.meta.samples})
    writes.push(lab.stopRecording('benchmark').then(async run=>{
     if(!run)throw Error('Missing recording')
     sizes.push(run.blob.size);await db('delete',run.id)
    }))
   }
   const heapStart=heap(),t0=performance.now(),simStart=lab.state.time
   let last=t0,peakHeap=heapStart
   if(capture)lab.startRecording()
   while(performance.now()-t0<20000){
    await frame()
    let t=performance.now()
    times.push(t-last);last=t
    peakHeap=Math.max(peakHeap,heap())
    if(capture){
     if(!lab.rec)throw Error('Unexpected capture stop')
     peakQueueMiB=Math.max(peakQueueMiB,lab.rec.queuedBytes/1048576)
     if(lab.rec.bytes>86*1048576||lab.state.tick-lab.rec.meta.origin>=600){roll();lab.startRecording()}
    }
   }
   const elapsed=(last-t0)/1000,simulation=lab.state.time-simStart
   if(capture)roll()
   await Promise.all(writes)
   times.sort((a,b)=>a-b)
   const q=p=>times[Math.floor(p*times.length)]
   return {capture,gpu,browser:navigator.userAgent,display:[gl.drawingBufferWidth,gl.drawingBufferHeight],profile:'Balanced',elapsed,simulation,rtf:simulation/elapsed,fps:times.length/elapsed,frameMs:{p50:q(.5),p95:q(.95),p99:q(.99),max:times.at(-1)},heapMiB:{start:heapStart,peak:peakHeap,end:heap()},peakQueueMiB,clips,sizes,contacts:lab.state.contacts}
  },capture)
  console.log(summary);trials.push(summary)
  await writeFile('quick-benchmark.json',JSON.stringify(trials,null,2))
 }
}finally{await close()}


