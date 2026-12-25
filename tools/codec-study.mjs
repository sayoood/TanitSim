// Render identical dynamic scenes twice in one browser. Compare the actual JPEG bytes.
import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const errors=[]
const {page,close}=await launch(1280,790,'?test',async p=>p.on('pageerror',e=>errors.push(String(e))))
try{
 const results=await page.evaluate(async()=>{
  const {calibratedRig}=await import('./src/calibrated.js')
  const {skies}=await import('./src/view.js')
  const {c1Rig,decodeURL}=await import('./src/data.js')
  const v=lab.view,rows=[]
  const bench=async (rig,w,parallel)=>{
   const s=lab.state,start=performance.now()
   v.update(s,w)
   const imgs=rig.map(c=>v.sensor(s,w,c,parallel,null,.92))
   const returned=performance.now()
   const bytes=parallel?await Promise.all(imgs):imgs.map(decodeURL)
   const end=performance.now()
   const outputs=parallel?bytes.map(b=>b.toBase64()):imgs.map(url=>url.slice(url.indexOf(',')+1))
   return {submit:returned-start,wait:end-returned,request:parallel?performance.now()-start:returned-start,bytes,outputs}
  }
  for(const rig of [c1Rig(),calibratedRig()]){
   lab.setMode(0);lab.setRig(rig);lab.setMode(1)
   for(const [zone,opt] of [[0,{}],[3,{hour:8.5}],[6,{hour:21,rain:.45}],[4,{snow:.85,hour:11}]]){
    const w={...skies,...opt}
    lab.reset(zone);lab.configure(w)
    await bench(rig,w,false);await bench(rig,w,true)
    for(let i=0;i<8;i++){
     lab.advance(45)
     const [a,b]=i%4===0||i%4===3?[await bench(rig,w,false),await bench(rig,w,true)]:[await bench(rig,w,true),await bench(rig,w,false)].reverse()
     const direct2=await bench(rig,w,false)
     const matches=a.outputs.map((s,k)=>s===b.outputs[k])
     const repeated=a.outputs.map((s,k)=>s===direct2.outputs[k])
     const native=a.bytes.map((b,k)=>b.toBase64()===a.outputs[k])
     const times=r=>({submit:r.submit,wait:r.wait,request:r.request})
     rows.push({zone,tick:lab.state.tick,profile:rig[0].profile||'pinhole',matches,repeated,native,direct:times(a),worker:times(b),size:a.bytes.map(b=>b.length)})
     lab.render()
    }
   }
  }
  return rows
 })
 const matches=results.flatMap(r=>r.matches)
 const summary={baselineRepeat:results.flatMap(r=>r.repeated).filter(Boolean).length,base64Match:results.flatMap(r=>r.native).filter(Boolean).length,rows:results.length,images:matches.length,identical:matches.filter(Boolean).length}
 for(const kind of ['direct','worker'])for(const stage of ['request','submit','wait']){
  const a=results.map(r=>r[kind][stage]).sort((a,b)=>a-b)
  summary[kind+'_'+stage]={median:(a[31]+a[32])/2,p95:a[59]+.85*(a[60]-a[59])}
 }
 console.log(summary,errors)
 await writeFile('evidence/codec-32b.json',JSON.stringify({results,summary,errors}))
 assert.deepEqual(errors,[])
}finally{await close()}
