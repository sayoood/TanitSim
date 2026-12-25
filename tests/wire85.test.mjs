import test from 'node:test'
import assert from 'node:assert/strict'
import {Controller,Recording,c1Rig,observation} from '../src/data.js'
import {createSim} from '../src/sim.js'
import {format,binaryReady,learnWire,stepBody} from '../src/observation-wire.js'

const raw=i=>Uint8Array.of(255,216,255,224,0,10,74,70,73,70,0,i,0,0,255,217)
const rig=c1Rig(),state=createSim(0,{egoModel:'q4',refeMode:'feedback'})
const imgs=Object.fromEntries(rig.map((c,i)=>[c.name,'data:image/jpeg;base64,'+Buffer.from(raw(i)).toString('base64')]))
const packet=()=>observation(state,imgs,rig)
const accept=()=>Response.json({tick:state.tick,steer:.25,throttle:.34,brake:0},{headers:{'Tani-Transport':format}})
function reset(t){
 learnWire(Response.json({}))
 t.after(()=>learnWire(Response.json({})))
}
test('legacy packet is untouched, handshake enables four full JPEG payloads with independent byte lengths',async t=>{
 reset(t)
 const sent=[],c=new Controller()
 t.mock.method(globalThis,'fetch',async(url,settings)=>{
  sent.push(settings)
  return sent.length===2?Response.json({tick:state.tick,steer:0,throttle:0,brake:1}):accept()
 })
 const obs=packet()
 obs.navigation.instruction='À droite · Château'
 const first=await c.request(obs,{},'sync')
 assert.equal(first.transport,'json')
 assert.equal(sent[0].body,JSON.stringify(obs))
 assert.ok(binaryReady())
 const shared={}
 const next=await c.request(obs,{},'sync',null,null,shared)
 assert.equal(next.transport,format)
 const {body,headers}=sent[1]
 assert.equal(headers['Content-Type'],'application/octet-stream')
 assert.equal(body.length,next.wireBytes)
 const view=new DataView(body.buffer)
 assert.equal(Buffer.from(body.subarray(0,4)).toString(),'TWJ1')
 let offset=24+view.getUint32(4,true)
 const meta=JSON.parse(new TextDecoder().decode(body.subarray(24,offset)))
 const copy=JSON.parse(JSON.stringify(obs))
 for(const cam of copy.cameras)delete cam.jpeg
 assert.deepEqual(meta,copy)
 const rec=new Recording(state,rig,'Manual',[])
 rec.push(state,{hour:12},null,shared)
 for(const [i,camera] of rig.entries()){
  const b=shared[camera.name],size=view.getUint32(8+4*i,true)
  assert.deepEqual(b,raw(i))
  assert.equal(rec.files[rec.meta.frames[0].paths[camera.name]],b)
  assert.deepEqual(body.slice(offset,offset+size),b)
  offset+=size
 }
 assert.equal(offset,body.length)
 assert.equal(binaryReady(),false)
 assert.deepEqual(obs.cameras,packet().cameras)
})
test('worker JPEGs travel as bytes in sync and cancelled packets cannot dispatch',async t=>{
 reset(t)
 learnWire(accept())
 const c=new Controller(),sent=[]
 t.mock.method(globalThis,'fetch',async(u,o)=>{sent.push(o.body);return accept()})
 const delayed=Promise.withResolvers()
 const p=packet()
 p.cameras.forEach((v,i)=>v.jpeg=Promise.resolve(raw(i)))
 const copy={...p,cameras:p.cameras.map(x=>({...x}))}
 copy.cameras[0].jpeg=delayed.promise
 const obsolete=c.request(copy,{},'sync')
 c.clear()
 const result=await c.request(p,{},'sync')
 delayed.resolve(raw(0))
 await obsolete
 assert.equal(result.transport,format)
 assert.deepEqual(sent,[stepBody(packet(),true).body])
})
test('no binary retry after a failed POST or a malformed camera',async t=>{
 reset(t)
 learnWire(accept())
 const c=new Controller()
 let calls=0
 t.mock.method(globalThis,'fetch',async()=>{calls++;return new Response('',{status:422})})
 for(const mutation of [p=>p.cameras.pop(),p=>p.cameras.reverse(),p=>p.cameras[0].jpeg='invalid',p=>p.cameras[0].width=0]){
  const p=packet()
  mutation(p)
  assert.equal(await c.request(p,{},'live'),undefined)
  assert.equal(c.failure.reason,'transport')
  assert.equal(calls,0)
 }
 assert.equal(await c.request(packet(),{},'shadow'),undefined)
 assert.equal(c.failure.reason,'HTTP 422')
 assert.equal(calls,1)
 assert.equal(binaryReady(),false)
 assert.equal(c.get(0).brake,1)
})

import {checkRecordedEngine} from '../src/engines.js'
test('external recording transport is checked for current releases without breaking older drives',()=>{
 const meta={mode:'External · sync',engine:'auto',build:'TaniWorld 0.85.0'}
 const result={wireBytes:543210,transport:format}
 checkRecordedEngine(meta,{result})
 checkRecordedEngine(meta,{result:{...result,transport:'json'}})
 checkRecordedEngine({...meta,build:'TaniWorld 0.84.0'},{result:{}})
 for(const change of [{wireBytes:0},{wireBytes:1.9},{wireBytes:12582913},{transport:'unknown'}, {transport:undefined}])
  assert.throws(()=>checkRecordedEngine(meta,{result:{...result,...change}}),/transport/)
})
