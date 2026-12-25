import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import {once} from 'node:events'
import {serve,startOrReuse} from '../server.mjs'
import {readFile} from 'node:fs/promises'
test('a second launcher verifies the running simulator and keeps the recording origin',async t=>{
 const s=serve(0)
 t.after(()=>s.close())
 await once(s,'listening')
 const {port}=s.address()
 for(let n=0;n<3;n++)assert.deepEqual(await startOrReuse(port),{server:null,port,reused:true})
 assert.equal((await fetch('http://127.0.0.1:'+port+'/')).status,200)
 for(const path of ['/Keys.txt','/docs/index.html','/server.mjs','/model/model_final.pt']){
  assert.equal((await fetch('http://127.0.0.1:'+port+path)).status,404)
 }
})
test('unrelated process serving only a matching version file is left alone',async t=>{
 const build=await readFile(new URL('../src/build.js',import.meta.url))
 const s=http.createServer((req,res)=>res.end(req.url==='/src/build.js'?build:'Other application')).listen(0,'127.0.0.1')
 t.after(()=>s.close())
 await once(s,'listening')
 const port=s.address().port
 await assert.rejects(startOrReuse(port),/No process was stopped/)
 assert.equal(await (await fetch('http://127.0.0.1:'+port)).text(),'Other application')
})
test('an available port starts a new server and invalid ports are rejected',async t=>{
 const s=serve(0);await once(s,'listening')
 const port=s.address().port
 await new Promise(resolve=>s.close(resolve))
 const q=await startOrReuse(port);t.after(()=>q.server.close())
 assert.equal(q.reused,false)
 assert.equal(q.server.address().port,port)
 for(const p of [65536,0,-1,NaN])await assert.rejects(startOrReuse(p),/TCP port/)
})
test('a partial simulator without the landing path or physics cannot be reused',async t=>{
 let missing='/'
 const s=http.createServer(async(req,res)=>{
  if(req.url===missing)return res.writeHead(404).end()
  const file=req.url==='/'?'/index.html':req.url
  if(!['/index.html','/src/build.js','/src/main.js','/src/sim.js'].includes(file))return res.writeHead(404).end()
  res.end(await readFile(new URL('..'+file,import.meta.url)))
 }).listen(0,'127.0.0.1')
 t.after(()=>s.close())
 await once(s,'listening')
 for(missing of ['/','/src/sim.js','/src/main.js'])await assert.rejects(startOrReuse(s.address().port),/No process was stopped/)
})
