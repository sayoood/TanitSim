import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const errors=[],id=process.argv.find(a=>a.startsWith('--tag='))?.split('=')[1]||'trial'
assert.match(id,/^[a-z0-9]+$/)
const name='evidence/garage92-'+id
const {page,close}=await launch(1500,930,'?test&vehicle=q4',p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
})
try{
 await page.evaluate(async()=>{
  const {camera}=await import('./src/data.js')
  lab.setRig([camera(),camera('rear',180,0,-1.92)].map(c=>({...c,width:640,height:360,fps:4,maps:true})))
 })
 await page.click('#runGraph')
 await page.selectOption('#gfPreset','Parking')
 await page.click('#gfApply')
 await page.click('#gfExit')
 await page.click('#garageLaunch')
 await page.click('#parkDialog [data-index="0"]')
 await page.screenshot({path:name+'-menu.png'})
 await page.click('#parkRec')
 console.log(await page.evaluate(()=>({recording:!!lab.rec,zone:lab.state.zone,gear:lab.state.ego.gear})))
 for(let i=0;i<12;i++){
  await page.evaluate(async()=>{if(!lab.rec)throw Error('Missing recording '+JSON.stringify(lab.lastStop));lab.advance(60);await Promise.all(lab.rec.pending);lab.render()})
  if(i===4){
   await page.screenshot({path:name+'-drive.png'})
   await page.keyboard.press('g')
   await page.evaluate(()=>lab.render())
   await page.screenshot({path:name+'-map.png'})
   await page.keyboard.press('g')
  }
 }
 const result=await page.evaluate(async()=>{
  const {unpack,validateManifest}=await import('./src/data.js')
  const s=lab.state,run=await lab.stopRecording()
  if(!run)throw Error('No run '+JSON.stringify(lab.lastStop))
  const {meta,files}=await unpack(run.blob)
  if(meta.runGraph?.config?.nodes?.length!==8||lab.graph.count!==120)throw Error('Missing graph or samples')
  for(const item of [meta.parking.goal,meta.frames[1].ego.parking,meta.frames[4].cars[1]]){
   const key='clearance' in item?'clearance':'x',saved=item[key]
   item[key]+=.05
   let rejected=false
   try{validateManifest(meta,files)}catch{rejected=true}
   item[key]=saved
   if(!rejected)throw Error('Accepted inconsistent parking measurements')
  }
  window.garageBlob=run.blob
  return {contacts:s.contacts,parked:s.ego.parking.parked,tick:s.tick,first:meta.frames[0].tick,frames:meta.frames.length,images:meta.samples,maps:meta.mapSamples}
 })
 console.log(result)
 assert.ok(result.parked===1&&result.contacts===0&&result.tick===720&&result.first===0&&result.maps===result.images&&result.images>90)
 await writeFile(name+'.zip',Buffer.from(await page.evaluate(async()=>new Uint8Array(await garageBlob.arrayBuffer()).toBase64()),'base64'))
 await page.evaluate(async()=>{await lab.openRun(garageBlob);await lab.seek(Math.floor(lab.clip.rows.length/2));lab.render()})
 await page.screenshot({path:name+'-replay.png'})
 console.log(await page.evaluate(()=>({replay:lab.clip.index,tick:lab.clip.current.tick})))
 const n=await page.evaluate(async()=>{
  const {labelRows}=await import('./src/labels.js')
  let n=0
  for await(const row of labelRows(lab.clip)){
   if(row.tactical.intent!=='PARK'||row.operational.deck!==1||row.strategic.mission.destination!=='P1-B6'||row.tactical.tracks.some(t=>t.level!==1))throw Error('Inconsistent label')
   n++
  }
  return n
 })
 assert.equal(n,121)
 const packets=[]
 await page.route('http://127.0.0.1:8787/**',async route=>{
  const req=route.request()
  if(req.method()!=='POST')return route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':'Content-Type'}})
  const {tick,cameras,parking}=req.postDataJSON()
  packets.push([tick,cameras.length,parking.bay,parking.gear])
  await route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*'},json:{tick,steer:0,brake:0,throttle:.25,reverse:true}})
 })
 await page.evaluate(()=>{lab.exitReplay();lab.setMode(4);lab.reset(21,{...lab.state.cfg,parkingTask:0});lab.advance(1)})
 await page.waitForFunction(()=>lab.controller.completed===0)
 await page.evaluate(()=>lab.advance(6))
 await page.waitForFunction(()=>lab.controller.completed===6)
 assert.deepEqual(packets.slice(0,2),[[0,4,'P1-B6',1],[6,4,'P1-B6',-1]])
 assert.ok(await page.evaluate(()=>lab.state.ego.v<0))
 console.log('Passed parking graph, 121 labels, 3 tamper checks and local mock with four cameras and reverse',packets)
 await page.evaluate(()=>{lab.setMode(0);lab.reset(0);lab.render()})
 assert.equal(await page.evaluate(()=>lab.state.zone),0)
 assert.deepEqual(errors,[])
}finally{if(errors.length)console.log(errors.slice(0,3));await close()}
