// Browser transport smoke test. The browser sends the real packet. A local
// test double answers, so this measures neither inference nor driving quality.
import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const tag=process.argv.includes('--installed')?'installed':'trial'
const errors=[],checks=[]
const {page,close}=await launch(1280,784,'?test&vehicle=q4',async p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-800))})
 await p.addInitScript(()=>{
  const real=window.fetch
  window.fetch=async (url,options)=>{
   if(!String(url).startsWith('http://127.0.0.1:8787/'))return real(url,options)
   if(!window.packets||!String(url).endsWith('/step'))return new Response(null,{status:503})
   const packet=JSON.parse(options.body)
   window.packets.push(packet)
   return Response.json({tick:packet.tick,throttle:.35,brake:0,steer:0})
  }
 })
})
try{
 const build=await page.evaluate(async()=>(await import('./src/build.js')).build)
 assert.equal(build,'TaniWorld 0.76.0')
 for(const [mode,policy] of [[2,'batch-if-available'],[3,'batch-if-available'],[4,'batch-if-available'],[4,'single'],[4,'workers']]){
  const check=await page.evaluate(async({mode,policy,checksStarted})=>{
   const {calibratedRig}=await import('./src/calibrated.js')
   const {unzipSync,strFromU8}=await import('./vendor/fflate.js')
   const rig=calibratedRig()
   const sha=async data=>new Uint8Array(await crypto.subtle.digest('SHA-256',data)).toHex()
   window.packets=[]
   lab.setMode(0);lab.reset(0,{...lab.state.cfg,refeMode:'feedback'})
   lab.setRig(rig)
   lab.setMode(mode)
   document.querySelector('#settings').click()
   const sync=document.querySelector('#syncJPEG'),reads=document.querySelector('#cameraReads')
   if(mode===4){
    sync.value=policy==='workers'?'workers':'serial'
    sync.dispatchEvent(new Event('change'))
   }
   if(reads.disabled!==(policy==='workers'))throw Error('Incorrect readout selector')
   if(!checksStarted&&reads.selectedIndex!==0)throw Error('Readout default changed')
   if(!reads.disabled){
    reads.selectedIndex=policy==='single'?0:1;reads.dispatchEvent(new Event('change'))
   }
   lab.startRecording()
   const rec=lab.rec
   if(!rec)throw Error('No recorder')
   for(let i=0;i<5;i++){
    if(i)lab.advance(6)
    await rec.lastRequest
    if(lab.controller.replies!==i+1)throw Error('No response '+lab.controller.state)
   }
   const run=await lab.stopRecording()
   if(!run)throw Error('Finish failed '+JSON.stringify(lab.lastStop))
   const files=unzipSync(new Uint8Array(await run.blob.arrayBuffer()))
   const m=JSON.parse(strFromU8(files['manifest.json'])),ticks=[]
   for(const p of window.packets){
    const f=m.frames.find(f=>f.tick===p.tick)
    if(f.request!=='received'||f.t_us!==p.t_us||f.nav.command!==p.navigation.command||
       f.result.tick!==p.tick||p.cameras.length!==4)throw Error('Metadata mismatch '+p.tick)
    const images={}
    for(const [i,c] of p.cameras.entries()){
     const raw=files[f.paths[c.name]]
     if(c.name!==rig[i].name||!f.imaging[c.name]||raw.length<8000||
         c.jpeg!=='data:image/jpeg;base64,'+raw.toBase64())throw Error('JPEG mismatch '+p.tick+' '+c.name)
     images[c.name]=await sha(raw)
    }
    ticks.push({tick:p.tick,images,policy:f.result.policy})
   }
   await lab.openRun(run.blob)
   const replay=lab.clip?.rows.length
   lab.exitReplay()
   return {mode,policy:m.cameraReadPolicy,quality:m.jpegQuality,bytes:run.blob.size,ticks,frames:m.frames.length,replay,
    samples:m.samples,gl:lab.view.renderer.getContext().getError()}
  },{mode,policy,checksStarted:checks.length})
  assert.equal(check.policy,policy)
  assert.equal(check.quality,.92)
  assert.equal(check.gl,0)
  assert.equal(check.samples,20)
  assert.equal(check.replay,9)
  assert.equal(check.frames,9)
  assert.deepEqual(check.ticks.map(t=>t.tick),[0,6,12,18,24])
  for(const t of check.ticks)assert.equal(t.policy,['','','shadow','live','sync'][mode])
  checks.push(check)
  console.log(mode,policy,check.samples,check.frames,check.replay)
 }
 // Fail the third JPEG only after one complete recording tick.
 const recovery=[]
 for(const mode of [2,4]){
  const result=await page.evaluate(async mode=>{
   lab.setMode(0);lab.reset(0,lab.state.cfg);lab.setMode(mode)
   document.querySelector('#settings').click()
   const sync=document.querySelector('#syncJPEG'),reads=document.querySelector('#cameraReads')
   if(mode===4){sync.value='serial';sync.dispatchEvent(new Event('change'))}
   reads.selectedIndex=1;reads.dispatchEvent(new Event('change'))
   window.packets=[]
   lab.startRecording()
   await lab.rec.lastRequest
   const orig=HTMLCanvasElement.prototype.toDataURL
   let count=0
   try{
    HTMLCanvasElement.prototype.toDataURL=function(...args){
     return this.width===960&&this.height===512&&++count===3?'data:,':orig.apply(this,args)
    }
    lab.advance(9)
   }finally{HTMLCanvasElement.prototype.toDataURL=orig}
   lab.render()
   return {count,paused:lab.paused,packets:packets.length,recording:!!lab.rec,tick:lab.state.tick,
    reason:lab.lastStop.reason,mode:document.querySelector('#mode span').textContent}
  },mode)
  assert.equal(result.count,3)
  assert.equal(result.packets,1)
  assert.equal(result.paused,mode===4)
  assert.equal(result.recording,false)
  assert.equal(result.tick,6)
  assert.match(result.reason,/Missing sensor JPEG/)
  if(mode===4){await page.keyboard.press('m');await page.keyboard.press('p')}
  await page.keyboard.down('w')
  const after=await page.evaluate(()=>{lab.advance(30);return {speed:lab.state.ego.v,tick:lab.state.tick,paused:lab.paused}})
  await page.keyboard.up('w')
  assert.ok(after.speed>1&&!after.paused&&after.tick===36)
  recovery.push({mode,result,after})
 }
 assert.deepEqual(errors,[])
 const matched=checks[2].ticks.flatMap((t,i)=>Object.entries(t.images).map(([k,v])=>v===checks[3].ticks[i].images[k])).filter(Boolean).length
 console.log('Sync single to batch',matched)
 assert.equal(matched,20)
 await writeFile('evidence/readout76-'+tag+'.json',JSON.stringify({build,checks,recovery,errors,matched,bridge:'test double'},null,2))
}finally{await close()}
