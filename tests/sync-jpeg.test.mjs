import test from 'node:test'
import assert from 'node:assert/strict'
import {Controller} from '../src/data.js'
const raw=i=>Uint8Array.of(255,216,255,224,0,10,74,70,73,70,0,i,0,0,255,217)
const input=()=>({tick:12,t_us:200000,ego:{vx:5},navigation:{command:'left'},cameras:['F','L','R','B'].map((name,i)=>({name,jpeg:Promise.resolve(raw(i))}))})
function setup(t){
 if(typeof Uint8Array.prototype.toBase64!=='function'){
  Object.defineProperty(Uint8Array.prototype,'toBase64',{configurable:true,value(){return Buffer.from(this).toString('base64')}})
  t.after(()=>delete Uint8Array.prototype.toBase64)
 }
 const controller=new Controller(),calls=[]
 t.mock.method(globalThis,'fetch',async(url,{body})=>{
  calls.push(JSON.parse(body))
  return Response.json({tick:12,steer:.25,throttle:.34,brake:0})
 })
 return {controller,calls}
}
test('parallel encoding waits for the entire rig, keeps order and shares exact bytes',async t=>{
 const {controller,calls}=setup(t)
 const p=input(),wait=Promise.withResolvers()
 p.cameras[1].jpeg=wait.promise
 const job=controller.request(p,{},'sync')
 assert.ok(controller.abort)
 assert.equal(await controller.request(input(),{},'sync'),undefined)
 assert.equal(calls.length,0)
 wait.resolve(raw(1))
 const result=await job
 assert.equal(result.tick,12)
 assert.ok(result.jpegWaitMs>=0)
 assert.equal(controller.abort,null)
 assert.equal(controller.completed,12)
 assert.equal(calls.length,1)
 assert.equal(calls[0].navigation.command,'left')
 assert.deepEqual(calls[0].cameras.map(c=>c.name),['F','L','R','B'])
 for(const [i,c] of calls[0].cameras.entries())assert.equal(c.jpeg,'data:image/jpeg;base64,'+Buffer.from(raw(i)).toString('base64'))
 assert.deepEqual(await p.cameras[1].jpeg,raw(1))
})
test('clearing a pending encoder releases the controller and blocks late dispatch',async t=>{
 const {controller,calls}=setup(t)
 const p=input(),wait=Promise.withResolvers()
 p.cameras[0].jpeg=wait.promise
 const job=controller.request(p,{},'sync')
 controller.clear()
 assert.equal(await job,undefined)
 assert.equal(controller.completed,null)
 await controller.request(input(),{},'sync')
 wait.resolve(raw(0))
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(calls.length,1)
 assert.equal(controller.last.tick,12)
})
test('a rejected or truncated JPEG never dispatches, including a late failure after a first rejection',async t=>{
 const {controller,calls}=setup(t)
 for(const corrupt of [Promise.resolve(new Uint8Array([255,216,1])),Promise.resolve('wrong')]){
  const p=input()
  p.cameras[2].jpeg=corrupt
  assert.equal(await controller.request(p,{},'sync'),undefined)
  assert.equal(controller.failure.reason,'JPEG encoding')
 }
 const p=input(),other=Promise.withResolvers()
 p.cameras[0].jpeg=Promise.reject(Error('encoder'))
 p.cameras[3].jpeg=other.promise
 await controller.request(p,{},'sync')
 other.reject(Error('late'))
 await new Promise(resolve=>setImmediate(resolve))
 assert.equal(controller.last,null)
 assert.equal(controller.completed,12)
 assert.equal(calls.length,0)
 assert.equal(controller.failure.reason,'JPEG encoding')
})
test('worker delay consumes the same bounded deadline as inference',async t=>{
 const {controller,calls}=setup(t)
 let now=1
 t.mock.method(performance,'now',()=>now)
 const job=controller.request(input(),{},'sync')
 now=8003
 assert.equal(await job,undefined)
 assert.equal(controller.failure.reason,'deadline')
 assert.equal(calls.length,0)
})

import {jpegPool} from '../src/sync-jpeg.js'
function fakeCanvas(t){
 const old=Object.getOwnPropertyDescriptor(globalThis,'Worker')
 const harness={spawnError:false,postError:false,closed:0,workers:[],jobs:[]}
 class Encoder {
  constructor(){
   if(harness.spawnError)throw Error('spawn')
   harness.workers.push(this)
  }
  postMessage(data,transfer){
   if(harness.postError)throw Error('transfer')
   assert.deepEqual(transfer,[data.bitmap])
   harness.jobs.push({...data,worker:this,answer:attrs=>this.onmessage({data:{id:data.id,...attrs}})})
  }
  terminate(){this.terminated=true}
 }
 Object.defineProperty(globalThis,'Worker',{value:Encoder,configurable:true})
 t.after(()=>old?Object.defineProperty(globalThis,'Worker',old):delete globalThis.Worker)
 harness.transferToImageBitmap=()=>({close:()=>harness.closed++})
 return harness
}
test('worker construction and transfer failures allow a clean retry and release local ownership',async t=>{
 const h=fakeCanvas(t),pool=jpegPool()
 h.spawnError=true
 await assert.rejects(pool.capture(h),/spawn/)
 assert.equal(h.workers.length,0)
 h.spawnError=false;h.postError=true
 await assert.rejects(pool.capture(h),/transfer/)
 assert.equal(h.closed,1)
 assert.equal(h.workers[0].terminated,true)
 h.postError=false
 const next=pool.capture(h,.92)
 assert.equal(h.jobs[0].quality,.92)
 h.jobs[0].answer({buffer:raw(1).buffer,retried:true})
 assert.deepEqual(await next,raw(1));assert.equal(pool.retries,1)
})
test('message failure only drains the affected worker and its pending transfers',async t=>{
 const h=fakeCanvas(t),pool=jpegPool()
 const jobs=Array.from({length:4},()=>pool.capture(h))
 assert.equal(h.workers.length,3)
 h.jobs[0].worker.onmessageerror()
 h.jobs[1].answer({buffer:raw(1).buffer})
 h.jobs[2].answer({buffer:raw(2).buffer})
 const found=await Promise.allSettled(jobs)
 assert.deepEqual(found.map(r=>r.status),['rejected','fulfilled','fulfilled','rejected'])
 assert.equal(h.jobs[0].worker.terminated,true)
 const next=pool.capture(h)
 h.jobs[0].answer({buffer:raw(0).buffer})
 h.jobs.at(-1).answer({buffer:raw(4).buffer})
 assert.deepEqual(await next,raw(4))
 assert.equal(h.workers.length,4)
})
test('deadline evicts a stalled encoder and ignores late replies',async t=>{
 const h=fakeCanvas(t),pool=jpegPool()
 t.mock.timers.enable({apis:['setTimeout']})
 const waiting=pool.capture(h)
 t.mock.timers.tick(18000)
 await assert.rejects(waiting,/timed out/)
 assert.equal(h.workers[0].terminated,true)
 const retry=pool.capture(h)
 h.jobs[0].answer({buffer:raw(0).buffer,retried:true})
 h.jobs[1].answer({buffer:raw(1).buffer})
 assert.deepEqual(await retry,raw(1))
 assert.equal(pool.retries,0)
})
test('worker transport, encoder and incomplete image failures stay visible',async t=>{
 const h=fakeCanvas(t),pool=jpegPool()
 for(const [data,pattern] of [[{buffer:raw(0)},/Invalid JPEG/],[{error:'worker read failure'},/worker read/],[{buffer:raw(0).slice(0,12).buffer},/Incomplete/]]){
  const job=pool.capture(h)
  h.jobs.at(-1).answer(data)
  await assert.rejects(job,pattern)
 }
 const job=pool.capture(h)
 h.jobs.at(-1).worker.onerror()
 await assert.rejects(job,/unavailable/)
})

