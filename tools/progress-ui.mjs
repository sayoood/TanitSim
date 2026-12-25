// Browser replay and CSV inspection only. No planner or GPU service required.
import {launch} from './browser.mjs'
import {writeFile,readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const errors=[],root=process.env.TANI_INSTALL||'.'
const {page,close}=await launch(1440,930,'?test',async p=>p.on('pageerror',e=>errors.push(String(e))))
try{
 const build=await page.evaluate(async()=>(await import('./src/build.js')).build)
 const runs=[]
 for(const [engine,n,states] of [['reference',7,1363],['trt-review',3,591]]){
  await page.setInputFiles('#upload',Array.from({length:n},(_,i)=>root+'/evidence/REFe-nav-2-11-'+engine+'-fast-ticks24-'+(n-i)+'.zip'))
  await page.waitForFunction(count=>lab.clip?.rows.length===count,states,{timeout:60000})
  await page.click('#inspect')
  const analysis=await page.evaluate(()=>{
   const {summary,rows,meta}=lab.clip
   const events=summary.events.filter(e=>['review','slow'].includes(e.code)).map(e=>({...e,startTick:rows[e.start].tick,endTick:rows[e.end].tick,jumpTick:rows[e.index].tick}))
   return {engine:meta.engine,events,states:rows.length,responses:summary.responses,contacts:summary.contacts,guards:summary.events.filter(e=>e.code==='guard').length,
    lowSamples:rows.filter(r=>r.belowResistance).length,lowAtReplyTime:rows.filter(r=>r.resultTick!=null&&r.belowResistance).length,lowReplies:rows.filter(r=>r.requestedBelowResistance).length}
  })
  console.log(analysis)
  assert.equal(analysis.engine,engine)
  assert.equal(analysis.contacts,1)
  const check=engine==='trt-review'
  const event=analysis.events.find(e=>e.code===(check?'review':'slow'))
  assert.ok(event)
  if(check)assert.deepEqual(analysis.events.filter(e=>e.code==='review').map(e=>e.jumpTick),[192,240])
  else assert.ok(event.value>=20&&event.held>200)
  const btn=page.locator('#events button').filter({hasText:event.title}).first()
  if(!check)assert.match(await btn.innerText(),/31\.55 s[\s\S]*ends 63\.85 s/)
  await btn.click()
  await page.waitForFunction(t=>lab.clip.current.tick===t,event.jumpTick)
  await page.evaluate(()=>lab.render())
  const sample=await page.locator('#sampleDetails').innerText()
  assert.ok(check?(await page.locator('#recordedEngine').innerText()).includes('Native FP32'):sample.includes('Low'))
  if(!check){
   await page.evaluate(async()=>{await lab.seek(2112/3);lab.render()})
   const selected=await page.locator('#sampleDetails').innerText()
   assert.match(selected,/2\.80% \/ 0\.00% · Low/)
   assert.match(selected,/3\.45% \/ 0\.00%/)
   analysis.decision2112=selected
  }
  await page.locator('#sampleDetails').scrollIntoViewIfNeeded()
  await page.screenshot({path:'evidence/progress-38-'+engine+'.jpg',quality:94})
  const [file]=await Promise.all([page.waitForEvent('download'),page.click('#csv')])
  const text=await readFile(await file.path(),'utf8')
  const [h,...data]=text.trim().split(/\r?\n/).map(x=>x.split(','))
  assert.equal(data.length,states)
  assert.equal(data.filter(r=>r[h.indexOf('stationary_below_rolling_resistance')]==='1').length,analysis.lowSamples)
  assert.equal(data.filter(r=>r[h.indexOf('refe_request_stationary_below_rolling_resistance')]==='1').length,check?0:55)
  assert.equal(data.filter(r=>r[h.indexOf('fp32_rechecked')]==='1').length,check?2:0)
  assert.equal(data.filter(r=>r[h.indexOf('plan_index')]!=='').length,analysis.responses)
  await writeFile('evidence/progress-38-'+engine+'.csv',text)
  runs.push({...analysis,sample,csvRows:data.length})
  await page.click('#close')
  await page.evaluate(()=>lab.exitReplay())
 }
 // Reintegrate recorded commands through the browser physics. This is a HUD
 // regression with stored decisions, not another call to the driving stack.
 const native=JSON.parse(await readFile(root+'/evidence/turn-2-11-24-native37.json','utf8'))
 const hud=await page.evaluate(async rows=>{
  const {step}=await import('./src/sim.js')
  lab.reset(2,{...lab.state.cfg,orbitPreview:false})
  lab.startTrip(2,11,'refe',0,'reference',true,24)
  for(let t=0;t<2700;t++)step(lab.state,rows[Math.floor(t/24)])
  lab.controller.replies=rows.filter(r=>r.tick<2700).length
  lab.render()
  return {tick:lab.state.tick,status:document.querySelector('#status').textContent}
 },native.rows)
 assert.match(hud.status,/Low throttle at rest.*s to timeout/)
 await page.waitForTimeout(3000)
 await page.screenshot({path:'evidence/progress-38-hud.jpg',quality:94})
 assert.deepEqual(errors,[])
 await writeFile('evidence/progress-38.json',JSON.stringify({build,runs,errors,reconstructedHud:hud},null,2))
}finally{await close()}
