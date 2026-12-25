// Isolate camera transport in Chrome. Alternate AB and BA within a single engine.
// All fixture checks and Playwright IPC happen outside the measured interval.
import {readFile,writeFile} from 'node:fs/promises'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {chromium} from 'playwright-core'
import {serve} from '../server.mjs'
import {unzipSync} from '../vendor/fflate.js'
import {unpack} from '../src/data.js'
import {stepBody} from '../src/observation-wire.js'
import {digest} from './cases.mjs'
import assert from 'node:assert/strict'
const installed=process.argv.includes('--installed')
const baseline=JSON.parse(await readFile('evidence/infer84.json'))
async function load(file){
 const bytes=await readFile('evidence/'+file)
 assert.equal(digest(bytes),baseline.sources[file],file)
 return bytes
}
const source=JSON.parse(await load('spray84-rain.json'))
const logs=(await load(source.name+'-trace.jsonl')).toString().trim().split(/\r?\n/).map(x=>JSON.parse(x))
const {meta:{rig}}=await unpack(new Blob([await load(source.name+'-1.zip')]))
const frames=unzipSync(await load('spray84-rain.zip'))
const server=serve(0)
await once(server,'listening')
const port=String(server.address().port)
let browser,bridge
try{
 browser=await chromium.launch({channel:'chrome',headless:true})
 const page=await browser.newPage()
 page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,320))})
 page.on('requestfailed',r=>console.error(r.failure(),r.url().slice(0,140)))
 await page.goto('http://127.0.0.1:'+port+'/src/build.js')
 await page.setContent('<script type="importmap">{"imports":{"three":"/vendor/three.module.min.js"}}</script>')
 bridge=spawn(process.env.TANI_PYTHON||join(homedir(),'venvs','tanitad','Scripts','python.exe'),
  ['-B',fileURLToPath(new URL('./bridge.py',import.meta.url)),'--ui-port',port,'--policy','refe'],
  {env:{...process.env,TANI_REFE_MODE:'reference'},windowsHide:true,stdio:['ignore','pipe','inherit']})
 await new Promise((ok,no)=>{
  const timeout=setTimeout(()=>no(Error('No bridge')),90000)
  let log=''
  bridge.stdout.on('data',chunk=>{
   log+=chunk
   if(log.includes('ready on 127.0.0.1:8787')){clearTimeout(timeout);ok()}
  })
  bridge.once('exit',()=>{clearTimeout(timeout);no(Error('Bridge exited'))})
  bridge.once('error',e=>{clearTimeout(timeout);no(e)})
 })
 const build=await page.evaluate(async rig=>{
  const {Controller}=await import('/src/data.js')
  const {prepareEngine}=await import('/src/engines.js')
  const w=await import('/src/observation-wire.js')
  const hello=await fetch('http://127.0.0.1:8787/runtime',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',credentials:'omit'})
  w.learnWire(hello)
  if(!w.binaryReady()||!(await hello.json()).available.includes('trt-graph'))throw Error('Bridge handshake failed')
  await prepareEngine('trt-graph',rig)
  const c=new Controller()
  c.selectEngine('trt-graph')
  window.sendPair=async({pkt,reverse})=>{
   const out={}
   for(const binary of [reverse,!reverse]){
    w.learnWire(binary?hello:new Response())
    const r=await c.request(pkt,{},'sync')
    if(!r)throw Error(c.failure?.reason||c.state)
    const {index,trajectory:path,predicted_score:value,inference_ms}=r.plan
    const {steer,throttle,brake}=r.control
    out[binary?'binary':'json']={bytes:r.wireBytes,transport:r.transport,ms:r.received-r.sent,inference_ms,
       selected:{index,path,value,controls:[steer,throttle,brake]}}
   }
   return out
  }
  return (await import('/src/build.js')).build
 },rig)
 assert.equal(build,'TaniWorld 0.85.0')
 const rows=[]
 for(const ref of (installed?baseline.rows.filter(x=>[0,114,234].includes(x.i)):baseline.rows)){
  const {i,tick}=ref,{t_us,ego,navigation}=logs[i]
  for(const key of [(rows.length/2)%2?'on':'off',(rows.length/2)%2?'off':'on']){
   const cameras=rig.map((c,j)=>{
    const b=Buffer.from(frames[i+'-'+key+'-'+c.name+'.jpg'])
    assert.equal(digest(b),source.samples[i][key].sha[j])
    return {...c,jpeg:'data:image/jpeg;base64,'+b.toString('base64')}
   })
   const pkt={protocol:'tani.observation/1',tick,t_us,ego,navigation,cameras}
   const reverse=rows.length%2===1
   const send=()=>page.evaluate(args=>window.sendPair(args),{pkt,reverse})
   if(!rows.length)await send()
   const {json,binary}=await send()
   assert.equal(json.transport,'json')
   assert.equal(binary.transport,'tani-jpeg-1')
   assert.equal(json.bytes,Buffer.byteLength(JSON.stringify(pkt)))
   assert.equal(binary.bytes,stepBody(pkt,true).body.length)
   assert.deepEqual(json.selected,binary.selected)
   const {index,path,value,controls}=ref.graph[key]
   assert.deepEqual(json.selected,{index,path,value,controls})
   rows.push({i,tick,key,reverse,json,binary})
   if(rows.length%10===0)console.log(rows.length)
  }
 }
 const out=installed?'installed':'pairs'
 await writeFile('evidence/wire85-'+out+'.json',JSON.stringify({build,installed,browser:browser.version(),sources:baseline.sources,rows}))
 console.log('Matched',rows.length,out)
}finally{
 bridge?.kill()
 await browser?.close()
 server.close()
}
