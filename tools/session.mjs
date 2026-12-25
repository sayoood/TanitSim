import {launch} from './browser.mjs'
import {resolve} from 'node:path'
import {writeFile,readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {openAsBlob} from 'node:fs'
import {unpack} from '../src/data.js'
import {splitBundle} from '../src/bundle.js'
import assert from 'node:assert/strict'
const {page,close}=await launch(1504,908,'?test')
const errors=[]
page.on('pageerror',err=>errors.push(err.message))
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
const file=resolve('evidence/TaniWorld-session.tar')
const report={}
async function download(click,path){
 const ready=page.waitForEvent('download')
 await click()
 await (await ready).saveAs(path)
}
try{
 report.capture=await page.evaluate(async()=>{
  const {camera,lensPreset,db}=await import('./src/data.js')
  const rig=[
   {...camera('front'),...lensPreset,fps:13},
   {...camera('right',75,.8),...lensPreset,width:512,height:288,fps:7},
   {...camera('sparse',180,0,-1.62),fps:1,width:640,height:360}]
  lab.reset(7);lab.setMode(1);lab.setRig(rig);lab.setLimit(1024,3.8)
  lab.advance(9);lab.startRecording()
  const key=lab.rec.meta.session
  for(let i=0;i<200;i++){
   lab.advance(4)
   if(!lab.rec)throw Error('Capture stopped early')
   await Promise.all(lab.rec.pending)
   if(i%20===0)lab.render()
  }
  await lab.stopRecording()
  const list=(await db('getAll')).filter(r=>r.session===key)
  return list.map(r=>({part:r.part,id:r.id,images:r.total,first:r.firstTick,last:r.lastTick}))
 })
 console.log('Parts',report.capture)
 assert.ok(report.capture.length>=3)
 await page.click('#library')
 await page.getByText('Export TAR',{exact:true}).waitFor()
 await page.screenshot({path:'evidence/session-library.jpg',quality:94,animations:'disabled'})
 await download(()=>page.getByText('Export TAR',{exact:true}).click(),file)
 await page.getByText('Play session',{exact:true}).click()
 await page.waitForFunction(()=>lab.clip?.parts>1)
 report.local=await page.evaluate(()=>({parts:lab.clip.parts,duration:lab.clip.summary.duration,rows:lab.clip.rows.length}))
 await page.click('#exit')
 const parts=await splitBundle(await openAsBlob(file)),samples=[],checks=[]
 for(const p of parts){
  const {meta,files}=await unpack(p)
  for(const f of meta.frames){
   samples.push(f)
   if(f.paths.front)checks.push([samples.length-1,sha(files[f.paths.front])])
  }
 }
 console.log('Imported',report.local)
 assert.equal(samples.length,report.local.rows)
 const t0=Date.now()
 await page.setInputFiles('#upload',file)
 await page.waitForFunction(()=>lab.clip?.parts>1)
 report.importMs=Date.now()-t0
 report.seeks=await page.evaluate(async indices=>{
  const run=lab.clip,checks=[]
  document.querySelector('#channel').value='front'
  for(const i of indices){
   await lab.seek(i)
   const source=document.querySelector('#raw').src
   const blob=await (await fetch(source)).arrayBuffer()
   const digest=await crypto.subtle.digest('SHA-256',blob)
   const hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')
   checks.push({index:run.index,tick:run.current.tick,part:run.rows[i].part,stats:run.stats(),hash,x:run.current.ego.x})
  }
  return checks
 },checks.map(c=>c[0]).filter((i,j)=>j%8===0).reverse())
 for(const c of report.seeks){
  assert.equal(c.tick,samples[c.index].tick)
  assert.equal(c.hash,checks.find(([id])=>id===c.index)[1])
  assert.equal(c.x,samples[c.index].ego.x)
  assert.ok(c.stats.resident<=4)
 }
 await page.selectOption('#channel','sparse')
 await page.waitForFunction(()=>lab.clip.channel==='sparse')
 await page.click('#truth')
 report.scrub=await page.evaluate(async()=>{
  const run=lab.clip
  const i=run.rows.findIndex((r,i)=>i>4&&r.tick%60!==9&&!r.images?.sparse&&r.part>1)
  await Promise.all([0,72,run.rows.length-1,0,110,i].map(k=>lab.seek(k)))
  return {expected:i,index:run.index,tick:run.current.tick,age:document.querySelector('#imageAge').textContent,heldTick:run.rows[run.image].tick}
 })
 assert.equal(report.scrub.index,report.scrub.expected)
 assert.ok(report.scrub.age.includes('held'))
 await page.selectOption('#channel','front')
 await page.waitForFunction(()=>lab.clip.channel==='front')
 await page.click('#inspect')
 await page.evaluate(async()=>{
  await lab.seek(lab.clip.rows.findIndex(r=>r.tick>=299));lab.render()
  document.getElementById('toast').hidden=true
 })
 await page.screenshot({path:'evidence/session-analysis.jpg',quality:95,animations:'disabled'})
 await download(()=>page.click('#csv'),'evidence/session.csv')
 const csv=(await readFile('evidence/session.csv','utf8')).trim().split(/\r?\n/)
 assert.equal(csv.length,samples.length+1)
 assert.deepEqual(csv.slice(1).map(l=>+l.split(',')[0]),samples.map(f=>f.tick))
 report.csvRows=samples.length
 await page.click('#exit')
 await page.setInputFiles('#upload',resolve('evidence/REFe-canal.zip'))
 await page.waitForFunction(()=>lab.clip?.summary?.responses>0)
 await page.selectOption('#channel','CAM_F0')
 await page.waitForFunction(()=>lab.clip.channel==='CAM_F0')
 await page.click('#inspect')
 await page.getByText('Across center or median edge',{exact:true}).click()
 await page.waitForFunction(()=>!lab.clip.loading)
 report.refe=await page.evaluate(()=>{
  lab.render()
  return {summary:lab.clip.summary,index:lab.clip.index,tick:lab.clip.current.tick,age:document.querySelector('#imageAge').textContent}
 })
 assert.equal(report.refe.index,207)
 assert.equal(report.refe.summary.responses,120)
 assert.ok(Math.abs(report.refe.summary.margin+.446)<.001)
 await page.screenshot({path:'evidence/refe-analysis.jpg',quality:96,animations:'disabled'})
 await download(()=>page.click('#csv'),'evidence/refe-canal.csv')
 await page.click('#stepFwd')
 await page.waitForFunction(()=>lab.clip.index===208)
 assert.deepEqual(errors,[])
 await writeFile('evidence/session.json',JSON.stringify(report,null,2))
 console.log('Verified',report.seeks.length,'JPEGs,',report.csvRows,'rows,',report.importMs,'ms import.',report.scrub,report.refe)
}finally{await close()}
