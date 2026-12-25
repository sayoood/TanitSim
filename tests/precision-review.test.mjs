import test from 'node:test'
import assert from 'node:assert/strict'
import {Controller,validateControl} from '../src/data.js'
import {stepURL,checkEngine,checkRecordedEngine,modelDigest,engineDigest,prepareEngine} from '../src/engines.js'
const mode='trt-review',stamp=100000
const gpu={device:'NVIDIA GeForce RTX 4060',version:'10.16.1.11',engine_sha256:engineDigest,graph:true}
function signal(margin){
 const triggered=margin<=.0001
 return {name:'REFe P5C C1',profile:mode,t_us:stamp,checkpoint:modelDigest,inference_ms:triggered?1390:193,
  index:triggered?14:3,predicted_score:triggered?.739:.713,scale:1,trajectory:Array.from({length:20},(_,i)=>[i,.27,.005]),
  review:{...gpu,triggered,threshold:.0001,mixed_index:3,second_index:14,margin,separation_m:1.55,mixed_score:.713,mixed_ms:185},
  ...(triggered?{backend:'PyTorch',dtype:'torch.float32',graph:false}:{...gpu,backend:'TensorRT',dtype:'mixed-fp16-fp32'})}
}
test('FP32 review binds the actual engine, margin, trigger and candidate',()=>{
 assert.equal(stepURL(mode),'http://127.0.0.1:8787/step/trt-review')
 const malformed={profile:mode,review:{triggered:true}}
 assert.throws(()=>checkEngine('auto',malformed,stamp))
 for(const engine of ['auto','reference',undefined]){
  assert.throws(()=>checkRecordedEngine({engine},{result:{plan:malformed}},validateControl))
  assert.throws(()=>checkRecordedEngine({engine},{prediction:{plan:malformed}},validateControl))
 }
 for(const m of [0,.0001,.000100001,.1]){
  const p=signal(m),r=p.review
  checkEngine(mode,p,stamp)
  for(const patch of [{margin:-1},{margin:NaN},{separation_m:Infinity},{mixed_ms:-2},{mixed_ms:3000},
    {second_index:3},{second_index:64},{threshold:0},{triggered:!r.triggered},{version:'other'},{graph:false},{engine_sha256:'other'}]){
   assert.throws(()=>checkEngine(mode,{...p,review:{...r,...patch}},stamp))
  }
  for(const patch of [{graph:!p.graph},{review:null},{profile:'reference'},{backend:'unknown'},{t_us:0}]){
   assert.throws(()=>checkEngine(mode,{...p,...patch},stamp))
  }
  if(!r.triggered)assert.throws(()=>checkEngine(mode,{...p,index:14},stamp))
  const result={tick:6,steer:.1,throttle:.3,brake:0,policy:'sync',plan:p}
  const frame={tick:6,request:'received',result,prediction:structuredClone(result)}
  checkRecordedEngine({mode:'External · sync',engine:mode},frame,validateControl)
  for(const policy of ['External · live','Manual + shadow']){
   assert.throws(()=>checkRecordedEngine({mode:policy,engine:mode},frame,validateControl))
  }
 }
})
test('review does not dispatch in live or shadow, and rejects a failed reference pass',async t=>{
 const c=new Controller()
 c.selectEngine(mode)
 let calls=0
 t.mock.method(globalThis,'fetch',async(u,o)=>{
  calls++
  if(u.endsWith('/prepare')){
   assert.equal(JSON.parse(o.body).mode,mode)
   return Response.json({profile:mode,...gpu,checkpoint:modelDigest})
  }
  return calls===2?Response.json({tick:6,steer:.04,throttle:.5,brake:0,plan:signal(.00005)}):new Response('{}',{status:422})
 })
 const packet={tick:6,t_us:stamp}
 for(const policy of ['live','shadow'])assert.equal(await c.request(packet,{},policy),undefined)
 assert.equal(calls,0)
 await prepareEngine(mode,[])
 assert.ok(await c.request(packet,{},'sync'))
 assert.ok(c.fresh(6))
 assert.equal(await c.request(packet,{},'sync'),undefined)
 assert.equal(c.last,null)
 assert.equal(calls,3)
})
