import {launch} from './browser.mjs'
import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
// Control promise settlement to stress queue accounting. No image-quality claim.
const {page,close}=await launch(1280,784,'?test')
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
try{
 const results=await page.evaluate(async()=>{
  const {camera,c1Rig,db}=await import('./src/data.js')
  const sensor=lab.view.sensor
  let release
  const queue=new Promise(ok=>release=ok)
  lab.view.sensor=()=>queue
  lab.setRig([{...camera(),width:1200,height:600}])
  lab.startRecording()
  const finish=lab.stopRecording()
  lab.setRig(c1Rig().map(c=>({...c,width:3840,height:2160})))
  lab.startRecording()
  const deferred=!lab.rec,reason=document.querySelector('#toast').textContent
  release(new Uint8Array([0]))
  const previous=await finish
  await db('delete',previous.id)
  lab.setLimit(1024)
  lab.view.sensor=()=>Promise.resolve(new Uint8Array([1]))
  lab.startRecording()
  const start=lab.rec.meta.session
  await Promise.all(lab.rec.pending)
  lab.rec.bytes=98*1048576
  lab.advance(6)
  const part=lab.rec.meta.part
  await lab.stopRecording()
  lab.view.sensor=sensor
  const saved=[]
  for(const record of await db('getAll'))if(record.session===start){
   saved.push({part:record.part,total:record.total})
   await db('delete',record.id)
  }
  return {deferred,reason,part,saved}
 })
 console.log(results)
 assert.deepEqual(errors,[]);assert.ok(results.deferred);assert.equal(results.part,2)
 assert.deepEqual(results.saved,[{part:1,total:4},{part:2,total:4}])
 await writeFile('evidence/backlog-fixture.json',JSON.stringify(results,null,2))
}finally{await close()}
