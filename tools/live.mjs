import {launch} from './browser.mjs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {writeFile} from 'node:fs/promises'
import {resolve} from 'node:path'
const standing=process.argv.includes("--standing")
const test=await launch(1280,784,'?bench')
const {page}=test
const bridge=spawn(process.env.TANI_PYTHON||'python',['-B','tools/bridge.py','--policy','refe','--ui-port',new URL(page.url()).port],{env:{...process.env,TANI_REFE_MODE:'preview'},windowsHide:true,stdio:['ignore','pipe','inherit']})
const predictions=[]
page.on('response',async r=>{
 if(r.url().endsWith('/step')&&r.request().method()==='POST'&&r.ok()){
  try{const p=await r.json();predictions.push({latencyMs:r.request().timing().responseStart,...p})}catch{}
 }
})
try{
 await Promise.race([once(bridge.stdout,'data'),once(bridge,'exit').then(()=>{throw Error('Bridge stopped early')})])
 await page.evaluate(()=>{lab.setMode(2);lab.setQuality('Eco')})
 await page.waitForFunction(()=>lab.controller.last!==null,null,{timeout:20000})
 const shadow=await page.evaluate(()=>({speed:lab.state.ego.v,control:lab.controller.last.control}))
 if(shadow.speed!==0)throw Error('shadow actuated')
 await page.evaluate(()=>{lab.setMode(0);lab.reset(0)})
 if(!standing){
  await page.keyboard.down('w')
  await page.waitForFunction(()=>lab.state.ego.v>=7)
  await page.keyboard.up('w')
 }
 predictions.length=0
 const initial=await page.evaluate(()=>{lab.setMode(3);lab.startRecording();return {tick:lab.state.tick,v:lab.state.ego.v,meters:lab.state.meters,time:lab.state.time}})
 const firstRequest=Date.now()
 const start=Date.now(),samples=[]
 while(Date.now()-start<8500){
  samples.push(await page.evaluate(()=>({tick:lab.state.tick,v:lab.state.ego.v,d:lab.state.ego.d,control:lab.controller.last?.control,fresh:lab.controller.fresh(lab.state.tick),status:lab.controller.state,braking:lab.state.ego.braking})))
  await page.waitForTimeout(100)
 }
 const wall=Date.now()-firstRequest
 if(!standing)await page.screenshot({path:'evidence/live-refe.jpg',quality:94})
 const stats=await page.evaluate(async()=>{
  const seconds=lab.state.time,meters=lab.state.meters,contacts=lab.state.contacts,samples=lab.rec?.meta.samples
  const run=await lab.stopRecording()
  lab.setMode(0)
  const {download}=await import('./src/data.js')
  window.saveRun=()=>download(run)
  return {seconds,meters,contacts,samples}
 })
 const down=page.waitForEvent('download');await page.evaluate(()=>window.saveRun())
 await (await down).saveAs(resolve(standing?'evidence/REFe-standing.zip':'evidence/REFe-live.zip'))
 const summary={shadow,initial,...stats,closedSeconds:stats.seconds-initial.time,closedMeters:stats.meters-initial.meters,wall_s:wall/1000,predictions:predictions.length,freshReads:samples.filter(x=>x.fresh).length,reads:samples.length,peakSpeed:Math.max(...samples.map(x=>x.v)),maxAbsLaneError:Math.max(...samples.map(x=>Math.abs(x.d-1.85)))}
 console.log(summary)
 await writeFile(standing?'evidence/refe-standing-start.json':'evidence/live-refe.json',JSON.stringify({summary,samples,predictions},null,2))
}finally{bridge.kill();await test.close()}
