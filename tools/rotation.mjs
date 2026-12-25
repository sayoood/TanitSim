import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {once} from 'node:events'
const test=await launch(1280,784,'?test'),{page}=test
const origin=new URL(page.url()).origin
let release
const gate=new Promise(r=>{release=r})
const fake=createServer(async(req,res)=>{
 if(req.headers.origin!==origin||req.url!=='/step'){res.writeHead(403).end();return}
 res.setHeader('Access-Control-Allow-Origin',origin)
 res.setHeader('Access-Control-Allow-Headers','Content-Type')
 res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS')
 if(req.method==='OPTIONS'){res.writeHead(200).end();return}
 const body=[]
 for await(const b of req)body.push(b)
 const packet=JSON.parse(Buffer.concat(body))
 await gate
 res.setHeader('Content-Type','application/json')
 res.end(JSON.stringify({tick:packet.tick,brake:0,steer:0,throttle:.25,plan:{fixture:true}}))
})
try{
 fake.listen(8787,'127.0.0.1');await once(fake,'listening')
 await page.evaluate(()=>{
  lab.reset(0);lab.setMode(2);lab.setLimit(1024,4);lab.startRecording()
 })
 const part=await page.evaluate(()=>{
  lab.advance(60)
  return [lab.rec.meta.part,!!lab.controller.abort]
 })
 assert.deepEqual(part,[2,true])
 release()
 await page.waitForFunction(()=>!lab.controller.abort)
 const log=await page.evaluate(async()=>{
  const {db,unpack}=await import('./src/data.js')
  const session=lab.rec.meta.session
  await lab.stopRecording()
  const records=(await db('getAll')).filter(r=>r.session===session).sort((a,b)=>a.part-b.part)
  const rows=[]
  for(const rec of records){
   const {meta}=await unpack(rec.blob)
   const f=meta.frames[0]
   rows.push({part:rec.part,tick:f.tick,samples:meta.samples,speed:f.ego.v,request:f.request,result:f.result,clock:meta.scheduleOrigin})
   await db('delete',rec.id)
  }
  return rows
 })
 assert.equal(log.length,2)
 assert.equal(log[0].request,'received');assert.ok(log[0].result.plan.fixture)
 assert.equal(log[0].result.tick,0);assert.equal(log[0].samples,40)
 assert.equal(log[1].speed,0);assert.equal(log[1].tick,60);assert.equal(log[1].samples,4)
 console.log(log);await writeFile('evidence/rotation-fixture.json',JSON.stringify(log,null,2))
}finally{release();fake.close();await test.close()}
