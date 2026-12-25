// Verify a local copy with Chrome, real native weights, and an isolated UI
// port. Uses only files installed in that copy and the user's C1 cache.
import {spawn} from 'node:child_process'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {once} from 'node:events'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {homedir} from 'node:os'
const root=resolve(process.argv[2]||'.')
const {serve}=await import(pathToFileURL(join(root,'server.mjs')).href)
const server=serve(0)
await once(server,'listening')
const port=String(server.address().port)
const base='http://127.0.0.1:'+port
const python=process.env.TANI_PYTHON||join(homedir(),'venvs','tanitad','Scripts','python.exe')
const bridge=spawn(python,['-B','tools/bridge.py','--policy','refe','--ui-port',port],
 {windowsHide:true,cwd:root,env:{...process.env,TANI_REFE_MODE:'reference'},stdio:['ignore','pipe','inherit']})
let browser
try{
 await Promise.race([once(bridge.stdout,'data'),once(bridge,'exit').then(()=>{throw Error('Bridge exited')})])
 for(const name of ['Keys.txt','model/model_final.pt','docs/index.html','tools/bridge.py','evidence/REFe-shadow.zip'])
  assert.equal((await fetch(base+'/'+name)).status,404)
 browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=d3d11']})
 const page=await browser.newPage({viewport:{width:1440,height:874}})
 const errors=[]
 page.on('pageerror',err=>errors.push(err.message))
 await page.goto(base+'/?bench')
 await page.waitForFunction(()=>window.ready,null,{timeout:100000})
 await page.evaluate(async()=>{
  const {calibratedRig}=await import('./src/calibrated.js')
  lab.setRig(calibratedRig());lab.reset(0);lab.setMode(2)
 })
 await page.waitForFunction(()=>lab.controller.last?.plan?.profile==='reference',null,{timeout:45000})
 const shadow=await page.evaluate(()=>({v:lab.state.ego.v,dtype:lab.controller.last.plan.dtype}))
 assert.equal(shadow.v,0);assert.equal(shadow.dtype,'torch.float32')
 await page.evaluate(()=>{lab.setMode(4);lab.reset(0);lab.startRecording()})
 await page.waitForFunction(()=>lab.state.tick>=30,null,{timeout:60000})
 const data=await page.evaluate(async()=>{
  const f=lab.rec.meta.frames
  const report={build:lab.rec.meta.build,mode:lab.rec.meta.mode,ticks:lab.state.tick,profile:f[0].result?.plan?.profile,
   proposals:f.filter(o=>o.result?.plan?.dtype==='torch.float32').length,
   images:lab.rec.meta.samples,contacts:lab.state.contacts,speed:lab.state.ego.v}
  const job=lab.stopRecording()
  lab.setMode(0);document.querySelector('#pause').click()
  await job
  return report
 })
 console.log({shadow,data,errors})
 assert.ok(data.profile==='reference'&&data.proposals>=5&&data.images>=20)
 assert.deepEqual(errors,[])
}finally{
 bridge.kill()
 if(browser)await browser.close()
 server.close()
}
