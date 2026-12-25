// Paired measurements using the SAME state, renderer, shadows, optics and weather.
// Alternate the daylight glass control in the same browser tab.
import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const errors=[]
const {page,close}=await launch(1600,964,'?test',async p=>{
 p.on('pageerror',e=>errors.push(String(e)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-460))})
})
try{
 const result=await page.evaluate(async()=>{
  const {step,createSim,pilot}=await import('./src/sim.js'),{skies}=await import('./src/view.js')
  const {impressions}=await import('./src/imprints.js'),{calibratedRig}=await import('./src/calibrated.js')
  const v=lab.view,r=v.renderer,gl=r.getContext(),rig=calibratedRig(),pixel=new Uint8Array(4)
  const results=[]
  for(const [tick,hour,snow] of [[510,14.2,0],[710,14.2,0]]){
   const s=createSim(0),w={...skies,crossLight:true,streetReflections:true,sideLighting:true,lensGlare:true,season:snow?'winter':'autumn',clouds:snow?.92:.24,fog:snow?.29:.065,snow,hour}
   while(s.tick<tick){step(s,pilot(s));impressions(s,w.snow)}
   for(const action of ['front','sensor']){
    const run=(film,n)=>{
     w.windscreen=film
     const t=performance.now()
     for(let i=0;i<n;i++){
      v.update(s,w)
      if(action==='front')v.show(s,w,'front')
      else for(const c of rig)v.sensor(s,w,c,false,null,.92)
     }
     gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
     return (performance.now()-t)/n
    }
    const n=action==='front'?6:1
    for(const mode of [false,true])for(let i=0;i<5;i++)run(mode,n)
    for(let i=0;i<24;i++){
     const row={tick,action,n}
     for(const film of (i%2?[true,false]:[false,true]))row[film?'film':'plain']=run(film,n)
     row.glError=gl.getError();results.push(row)
    }
   }
  }
  return {results,build:(await import('./src/build.js')).build,stats:v.glossStats,
    display:[gl.drawingBufferWidth,gl.drawingBufferHeight],rig:rig.map(c=>[c.width,c.height]),gpu:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}
 })
 assert.deepEqual(errors,[])
 assert.equal(result.results.length,96)
 assert.ok(result.results.every(f=>!f.glError))
 console.log(result.build,result.gpu)
 for(const tick of [510,710])for(const action of ['front','sensor']){
  const rows=result.results.filter(r=>r.tick===tick&&r.action===action)
  const median=arr=>{const s=arr.sort((a,b)=>a-b);return (s[11]+s[12])/2}
  const a=median(rows.map(r=>r.plain)),b=median(rows.map(r=>r.film))
  console.log(tick,action,{a,b,pairedDelta:median(rows.map(r=>r.film-r.plain)),slower:rows.filter(r=>r.film>r.plain).length})
 }
 await writeFile('evidence/pane-cost-50.json',JSON.stringify(result,null,2))
}finally{await close()}
