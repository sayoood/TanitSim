import {launch} from './browser.mjs'
import {unpack} from '../src/data.js'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const {page,close}=await launch(1440,862,'?test')
const errors=[]
const tag=process.argv.includes('--street')?'23-':''
page.on('pageerror',err=>errors.push(String(err)))
try{
 await page.click('#navigator')
 await page.selectOption('#tripFrom','9')
 await page.selectOption('#tripTo','8')
 await page.selectOption('#tripCapture','1024')
 await page.evaluate(()=>{lab.reset(9);lab.chooseView('front');lab.render()})
 await page.waitForTimeout(330)
 await page.screenshot({path:'evidence/'+tag+'navigator-panel.jpg',quality:94})
 await page.click('#tripGo')
 const info=await page.evaluate(async()=>{
  const {db}=await import('./src/data.js')
  const s=lab.state
  if(!lab.rec)throw Error('Recording unavailable')
  const start=performance.now()
  for(let n=0;n<680&&!lab.paused;n++){
   lab.advance(6)
   if(n%4===0)lab.render()
   await new Promise(r=>setTimeout(r,17))
  }
  lab.render()
  if(!lab.paused)throw Error('Trip did not end')
  for(let n=0;n<180;n++){
   const keys=await db('getAllKeys')
   if(keys.length===lab.lastStop?.parts){
    window.saved=await db('getAll')
    return {durationWall:(performance.now()-start)/1000,status:s.trip.status,tick:s.tick,contacts:s.contacts,meters:s.meters,
      v:s.ego.v,commands:s.ego.route,stop:lab.lastStop,parts:keys.length}
   }
   await new Promise(r=>setTimeout(r,150))
  }
  throw Error('Timed out waiting for storage')
 })
 console.log(info)
 assert.equal(info.status,'arrived')
 assert.equal(info.contacts,0)
 await page.click('#record')
 assert.equal(await page.evaluate(()=>lab.paused&&!lab.rec),true)
 await page.evaluate(()=>{document.querySelector('#toast').hidden=true})
 await page.screenshot({path:'evidence/'+tag+'navigator-arrived.jpg',quality:93})
 let previous=-1,frames=0,samples=0
 const commands=new Set()
 for(let i=0;i<info.parts;i++){
  const name='evidence/'+tag+'TaniWorld-navigator-'+(i+1)+'.zip'
  const download=page.waitForEvent('download')
  await page.evaluate(async i=>(await import('./src/data.js')).download(saved[i]),i)
  await (await download).saveAs(name)
  const {meta}=await unpack(new Blob([await readFile(name)]))
  assert.equal(meta.route.to,8)
  for(const f of meta.frames){
   assert.ok(f.tick>previous);previous=f.tick
   assert.equal(f.nav.destination,'Palm Promenade')
   assert.equal(f.ego.route.remaining,f.nav.remaining)
   commands.add(f.nav.command)
  }
  frames+=meta.frames.length;samples+=meta.samples
  if(i===info.parts-1)assert.equal(meta.route.end.status,'arrived')
 }
 assert.ok(commands.has('right')&&commands.has('straight'))
 const replay=await page.evaluate(async()=>{
  await lab.openRun(saved.map(r=>r.blob));lab.render()
  return {rig:lab.clip.meta.rig.length,end:lab.clip.meta.route.end,destination:lab.clip.meta.route.destination,text:document.querySelector('#routeRemaining').textContent}
 })
 assert.equal(replay.destination,'Palm Promenade')
 assert.equal(replay.end.tick,info.tick)
 assert.equal(replay.end.speed,0)
 if(tag){assert.equal(replay.end.contacts,0);assert.ok(Number.isFinite(replay.end.pose.h))}
 console.log({replay,frames,samples,commands})
 await page.screenshot({path:'evidence/'+tag+'navigator-replay.jpg',quality:93})
 await page.evaluate(()=>{lab.exitReplay();lab.render()})
 const packets=[]
 await page.route('http://127.0.0.1:8787/step',async route=>{
  const req=route.request()
  if(req.method()==='POST'){
   const p=req.postDataJSON()
   packets.push({navigation:p.navigation,tick:p.tick,ego:p.ego,cameras:p.cameras.map(c=>c.name),fields:Object.keys(p)})
  }
  await route.fulfill({status:req.method()==='OPTIONS'?204:503,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type','Access-Control-Allow-Methods':'POST, OPTIONS'}})
 })
 for(const dest of [11,12,3]){
  await page.click('#navigator')
  await page.selectOption('#tripFrom','2')
  await page.selectOption('#tripTo',String(dest))
  await page.selectOption('#tripCapture','0')
  await page.selectOption('#tripDriver','refe')
  await page.click('#tripGo')
  await page.evaluate(()=>lab.advance(1))
  await page.waitForFunction(()=>lab.controller.completed===0)
  const res=await page.evaluate(()=>{lab.advance(1);lab.render();return {tick:lab.state.tick,status:lab.state.trip.status,paused:lab.paused}})
  assert.deepEqual(res,{tick:0,status:'offline',paused:true})
 }
 assert.deepEqual(packets.map(p=>p.navigation.command),['right','left','straight'])
 assert.deepEqual(packets.map(p=>p.navigation.one_hot),[[0,0,1,0],[1,0,0,0],[0,1,0,0]])
 assert.ok(packets.every(p=>p.cameras.join(',')==='CAM_F0,CAM_L0,CAM_R0,CAM_B0'))
 assert.deepEqual(errors,[])
 await writeFile('evidence/'+tag+'trip-browser.json',JSON.stringify({info,frames,samples,commands:[...commands],replay,negativeTest:'Stub rejected every request. Command encoding only.',packets},null,2))
 console.log('Recording, replay and offline handling checked')
}finally{await close()}
