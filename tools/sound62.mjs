import {launch} from './browser.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import {openAsBlob} from 'node:fs'
import {digest} from './cases.mjs'
import {labelFile} from '../src/labels.js'
import {openTimeline} from '../src/timeline.js'
import {replayAudio} from '../src/audio-export.js'
import assert from 'node:assert/strict'
const errors=[],layout=[]
const {page,close}=await launch(1500,930,'?test&vehicle=q4',async p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error|processorerror/i.test(m.text()))errors.push(m.text().slice(-460))})
})
try{
 assert.equal(await page.evaluate(()=>lab.audio.active),false)
 for(const width of [1500,1280,1080,920,768,480]){
  await page.setViewportSize({width,height:930})
  const gap=await page.evaluate(()=>{
   const rect=k=>document.querySelector(k).getBoundingClientRect()
   return Math.round(Math.min(rect('#location').left-rect('nav').right,rect('.end').left-rect('#location').right))
  })
  layout.push({width,gap})
 }
 await page.setViewportSize({width:1500,height:930})
 assert.ok(layout.every(x=>x.gap>=0))
 console.log(layout)
 await page.click('#rig')
 await page.click('#brown')
 await page.click('#close')
 await page.click('#weather')
 await page.selectOption('#cycleDocks','Bike sharing')
 await page.click('#close')
 const docks=await page.evaluate(async()=>{
  const {createSim}=await import('./src/sim.js')
  const {skies}=await import('./src/view.js')
  const {camera}=await import('./src/data.js')
  const s=createSim(0,lab.state.cfg)
  const v=lab.view
  const w={...skies,hour:15.5,season:'autumn',streetReflections:true,sideLighting:true,windscreen:true}
  function capture(c,on){
   s.cfg.cycleDocks=on
   v.resetOptics();v.update(s,w)
   const jpeg=v.sensor(s,w,c,false,null,.96).split(',')[1]
   let bikes=0,locks=0
   v.scene.traverseVisible(node=>{
    if(node.name==='City cycle bike')bikes+=node.count
    if(node.name==='City cycle lock')locks+=node.count
   })
   return {bikes,locks,jpeg}
  }
  Object.assign(s.ego,{s:32,z:-32,x:5.12,h:0})
  const side=lab.rig.find(c=>c.name==='CAM_R0')
  if(!side)throw Error('Missing C1 rig')
  const off=capture(side,false),on=capture(side,true)
  const inspection=capture({...camera('Inspection',61,2.1,3.55),width:1536,height:864,fov:66,up:1.55,pitch:-14},true)
  const cfg=s.cfg
  s.cycleDocks=true
  delete s.cfg
  function restore(){
   v.resetOptics();v.update(s,w)
   return v.sensor(s,w,side,false,null,.96).split(',')[1]
  }
  const classic=restore()
  s.cycleProfile=1
  const fitted=restore()
  s.cfg=cfg
  return {off,on,inspection,classic:{jpeg:classic},fitted:{jpeg:fitted}}
 })
 for(const [name,data]of Object.entries(docks)){
  const bytes=Buffer.from(data.jpeg,'base64')
  await writeFile('evidence/docks62-'+name+'.jpg',bytes)
  data.sha256=digest(bytes)
  delete data.jpeg
 }
 console.log(docks)
 const archived=JSON.parse(await readFile('evidence/browser61.json'))
 assert.equal(docks.classic.sha256,archived.docks.on.sha256)
 assert.equal(docks.fitted.sha256,docks.on.sha256)
 assert.notEqual(docks.classic.sha256,docks.on.sha256)
 assert.equal(docks.off.bikes,0)
 assert.ok(docks.on.bikes>0&&docks.on.sha256!==docks.off.sha256)
 await page.keyboard.press('3')
 await page.click('#sound')
 await page.click('#enableSound')
 await page.waitForFunction(()=>lab.audio.active,null,{timeout:5000})
 await page.selectOption('#listening','Cabin')
 await page.selectOption('#station','After Hours')
 await page.evaluate(()=>{
  lab.configure({hour:15,rain:.45,wind:6,streetReflections:true,sideLighting:true,windscreen:true,wipers:'high'})
  lab.startTrip(9,8,'pilot',0)
  if(!lab.state.cfg.cycleDocks)throw Error('Missing cycle dock option')
  lab.advance(300);lab.startRecording()
 })
 for(let i=0;i<32;i++)await page.evaluate(()=>{lab.advance(6);lab.render()})
 const mix=await page.evaluate(()=>lab.audio.mix)
 assert.equal(mix.station,1)
 if(!await page.isVisible('#enableSound'))await page.click('#sound')
 await page.screenshot({path:'evidence/mixer62.jpg',quality:94})
 await page.click('#enableSound')
 await page.waitForFunction(()=>!lab.audio.active)
 await page.click('#close')
 async function save(name,action){
  const download=page.waitForEvent('download',{timeout:15000})
  await action()
  await (await download).saveAs('evidence/'+name)
 }
 const clip='evidence/audio62-pilot.zip'
 await save('audio62-pilot.zip',()=>page.evaluate(async()=>{
  const {download}=await import('./src/data.js')
  const s=await lab.stopRecording('manual')
  if(!s||lab.lastStop.error)throw Error(lab.lastStop?.error||'Missing clip')
  download(s)
  await lab.openRun([s.blob])
  await lab.seek(0)
  lab.render()
 }))
 await page.click('#inspect')
 await save('audio62-labels.jsonl',()=>page.click('#avLabels'))
 await save('audio62-pilot.wav',()=>page.click('#audioWav'))
 const replay=await openTimeline([await openAsBlob(clip)])
 const bytes=await readFile('evidence/audio62-pilot.wav')
 const labels=await readFile('evidence/audio62-labels.jsonl')
 const offline=Buffer.from(await (await replayAudio(replay,'cabin',mix)).arrayBuffer())
 assert.equal(offline.length,bytes.length)
 let peak=0,power=0,worst=0
 for(let i=44;i<bytes.length;i+=2){
  const x=bytes.readInt16LE(i)
  peak=Math.max(peak,Math.abs(x))
  power+=x*x
  worst=Math.max(worst,Math.abs(x-offline.readInt16LE(i)))
 }
 const rows=labels.toString().trim().split('\n').map(l=>JSON.parse(l))
 assert.ok(rows.some(x=>x.operational.wiper_phase>0))
 assert.ok(rows.some(x=>x.tactical.cycle_docks.length>0))
 assert.equal(replay.meta.build,'TaniWorld 0.62.0')
 assert.ok(replay.meta.frames.every(f=>f.cycleProfile===1))
 assert.equal(digest(labels),digest(Buffer.from(await (await labelFile(replay)).arrayBuffer())))
 assert.ok(peak>50&&peak<32767&&worst<=1)
 await page.screenshot({path:'evidence/labels62-panel.jpg',quality:94})
 assert.deepEqual(errors,[])
 const out={layout,docks,mix,errors,samples:rows.length,images:replay.meta.samples,build:replay.meta.build,
  duration:(bytes.length-44)/192000,peak,rms:Math.sqrt(power/((bytes.length-44)/2)),worst,sha256:digest(bytes)}
 console.log(out)
 await writeFile('evidence/browser62.json',JSON.stringify(out,null,2))
}finally{await close()}

