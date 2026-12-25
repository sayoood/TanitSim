import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {Controller,validateControl} from '../src/data.js'
import {modelDigest,kernelDigest,adapterDigest,checkRecordedEngine,checkEngine,stepURL} from '../src/engines.js'

const mode='fp32-fused'
const plan={name:'REFe P5C C1',profile:mode,dtype:'torch.float32',backend:'PyTorch + CUDA',
 version:'2.11.0+cu128',device:'NVIDIA GeForce RTX 4060',checkpoint:modelDigest,inference_ms:1090,
 predicted_score:.52,trajectory:Array.from({length:20},(_,i)=>[i,.25,0]),graph:false,scale:1,t_us:100000,index:1,
 kernel_sha256:kernelDigest,adapter_sha256:adapterDigest}
const result={tick:6,steer:.25,throttle:.31,brake:0,policy:'sync',transport:'tani-jpeg-1',wireBytes:333,plan}
test('FP32 fusion uses the audited source and cannot masquerade as native FP32 or mixed precision',()=>{
 for(const [ext,sha] of [['cu',kernelDigest],['py',adapterDigest]]){
  assert.equal(createHash('sha256').update(readFileSync(new URL('../tools/vision99.'+ext,import.meta.url))).digest('hex'),sha)
 }
 assert.equal(stepURL(mode),'http://127.0.0.1:8787/step/fp32-fused')
 checkEngine(mode,plan,100000)
 for(const patch of [{t_us:3},{kernel_sha256:'other'},{adapter_sha256:null},{dtype:'torch.float16'},
   {backend:'PyTorch'},{engine_sha256:'mixed'},{graph:true},{device:'other'},{version:'other'},{profile:'reference'}])
  assert.throws(()=>checkEngine(mode,{...plan,...patch},100000))
 for(const m of ['auto','reference','trt-fp16'])assert.throws(()=>checkEngine(m,plan,100000))
 const meta={mode:'External · sync',engine:mode,syncTicks:6,build:'TaniWorld 0.99.0'}
 const frame={tick:6,result,prediction:{...result},request:'received'}
 checkRecordedEngine(meta,frame,validateControl)
 for(const patch of [{engine:'auto'},{engine:'reference'},{mode:'External · live'},{mode:'Manual + shadow'}])
  assert.throws(()=>checkRecordedEngine({...meta,...patch},frame,validateControl))
})
test('unavailable fusion stops the request and never substitutes another engine',async t=>{
 const controller=new Controller()
 controller.selectEngine(mode)
 let n=0
 t.mock.method(globalThis,'fetch',async url=>{
  assert.equal(url,stepURL(mode))
  return ++n===1?Response.json(result):new Response('{}',{status:409})
 })
 const packet={tick:6,t_us:100000}
 for(const policy of ['live','shadow'])assert.equal(await controller.request(packet,{},policy),undefined)
 assert.equal(n,0)
 assert.ok(await controller.request(packet,{},'sync'))
 assert.ok(controller.fresh(6))
 assert.equal(await controller.request(packet,{},'sync'),undefined)
 assert.equal(controller.last,null)
 assert.equal(n,2)
})
