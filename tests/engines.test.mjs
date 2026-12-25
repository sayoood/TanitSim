import test from 'node:test'
import assert from 'node:assert/strict'
import {Controller,validateControl} from '../src/data.js'
import {modelDigest,engineDigest,checkRecordedEngine,checkEngine,stepURL} from '../src/engines.js'

const plan=(profile='trt-fp16')=>({name:'REFe P5C C1',profile,dtype:'mixed-fp16-fp32',backend:'TensorRT',
 version:'10.16.1.11',device:'NVIDIA GeForce RTX 4060',checkpoint:modelDigest,inference_ms:181,
 predicted_score:.52,trajectory:Array.from({length:20},(_,i)=>[i,.25,0]),graph:profile==='trt-graph',scale:1,t_us:100000,index:1,engine_sha256:engineDigest})
const reply=(profile)=>({tick:6,steer:.25,throttle:.31,brake:0,plan:plan(profile)})
const packet={tick:6,t_us:100000}
test('an explicit engine binds the clock, scale, precision, plan and graph flag',()=>{
 assert.equal(stepURL('auto'),'http://127.0.0.1:8787/step')
 assert.throws(()=>stepURL('../commands'))
 const ref={...plan('reference'),dtype:'torch.float32',backend:'PyTorch',engine_sha256:undefined}
 checkEngine('reference',ref,100000)
 assert.throws(()=>checkEngine('reference',{...ref,backend:'TensorRT'},100000))
 assert.throws(()=>checkRecordedEngine({build:'TaniWorld 0.29.1',mode:'External · sync'},{}))
 for(const id of ['trt-fp16','trt-graph']){
  checkEngine(id,plan(id),100000)
  assert.throws(()=>checkEngine(id,ref,100000))
  for(const patch of [{t_us:2},{scale:2},{backend:'x'},{index:NaN},{dtype:'torch.float32'},{graph:id!=='trt-graph'},{engine_sha256:''},{trajectory:[]},{trajectory:Array(20).fill([0,NaN,0])},{index:64},{checkpoint:'x'},{predicted_score:2},{version:'old'},{device:'wrong'}]){
   assert.throws(()=>checkEngine(id,{...plan(id),...patch},100000))
  }
  const meta={mode:'External · sync',engine:id}
  const result={...reply(id),policy:'sync'}
  const frame={tick:6,request:'received',result,prediction:structuredClone(result)}
  const validate=f=>checkRecordedEngine(meta,f,validateControl)
  validate(frame)
  for(const change of [{tick:7},{policy:'shadow'},{steer:null},{throttle:9},{brake:-.1}]){
   assert.throws(()=>validate({...frame,result:{...result,...change}}))
  }
  assert.throws(()=>validate({...frame,request:'pendingAtStop'}))
  assert.throws(()=>validate({...frame,prediction:{...result,steer:.1}}))
  validate({tick:9,prediction:reply(id)})
 }
})
test('unavailable or wrong engine yields no control, even after a successful prediction',async t=>{
 const controller=new Controller()
 controller.selectEngine('trt-graph')
 const calls=[]
 let next=reply('trt-graph')
 t.mock.method(globalThis,'fetch',async url=>{
  calls.push(url)
  return next?Response.json(next):new Response('{}',{status:409})
 })
 assert.ok(await controller.request(packet,{},'sync'))
 assert.ok(controller.fresh(6))
 next=reply('trt-fp16')
 assert.equal(await controller.request(packet,{},'sync'),undefined)
 assert.deepEqual(controller.get(6),{steer:0,throttle:0,brake:1})
 next=null
 assert.equal(await controller.request(packet,{},'sync'),undefined)
 assert.equal(controller.state,'Engine unavailable')
 assert.equal(calls.length,3)
 assert.ok(calls.every(s=>s===stepURL('trt-graph')))
 controller.clear()
 assert.equal(controller.engine,'trt-graph')
})
test('switching engines invalidates a delayed response',async t=>{
 let finish
 const controller=new Controller()
 controller.selectEngine('trt-fp16')
 t.mock.method(globalThis,'fetch',()=>new Promise(resolve=>finish=resolve))
 const pending=controller.request(packet,{},'sync')
 controller.selectEngine('reference')
 finish(Response.json(reply('trt-fp16')))
 await pending
 assert.equal(controller.last,null)
 assert.equal(controller.completed,null)
 assert.equal(controller.engine,'reference')
})

test('optional warm-up is isolated from driving controls and binds the plan identity',async t=>{
 const {prepareEngine}=await import('../src/engines.js')
 const {calibratedRig}=await import('../src/calibrated.js')
 const {calibrate}=await import('../src/data.js')
 const rows=calibratedRig().map(calibrate)
 let calls=0
 const good={profile:'trt-graph',graph:true,checkpoint:modelDigest,engine_sha256:engineDigest}
 let next=good
 t.mock.method(globalThis,'fetch',async(url,o)=>{
  calls++
  assert.equal(url,'http://127.0.0.1:8787/prepare')
  assert.equal(o.credentials,'omit')
  assert.equal(o.redirect,'error')
  assert.deepEqual(JSON.parse(o.body),{mode:'trt-graph',calibration:rows})
  return next?Response.json(next):new Response('{}',{status:409})
 })
 for(const mode of ['reference','auto','trt','../step'])await assert.rejects(prepareEngine(mode,rows))
 assert.equal(calls,0)
 await prepareEngine('trt-graph',rows)
 for(const change of [{profile:'trt-fp16'},{graph:false},{checkpoint:'x'},{engine_sha256:null}]){
  next={...good,...change}
  await assert.rejects(prepareEngine('trt-graph',rows))
 }
 next=null
 await assert.rejects(prepareEngine('trt-graph',rows))
})


test('native Base64 decoding and the compatibility path preserve all byte values',async t=>{
 const {decodeURL}=await import('../src/data.js')
 const original=Uint8Array.fromBase64
 const input=Uint8Array.from({length:65537},(_,i)=>(i*31+17)&255)
 try{
  for(const length of [65535,65536,65537]){
   const bytes=input.subarray(0,length)
   const url='data:image/jpeg;base64,'+Buffer.from(bytes).toString('base64')
   Uint8Array.fromBase64=original
   assert.deepEqual(decodeURL(url),bytes)
   Uint8Array.fromBase64=undefined
   assert.deepEqual(decodeURL(url),bytes)
  }
 }finally{Uint8Array.fromBase64=original}
})

