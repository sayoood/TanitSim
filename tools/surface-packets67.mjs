// Matched C1 observations. One state, two finishes, alternating render order.
import {display66} from './avenue-reference.mjs'
import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import {zipSync,strToU8} from '../vendor/fflate.js'
import assert from 'node:assert/strict'
const lamps=process.argv.includes('--lamps')
const errors=[],files={}
const {page,close}=await launch(1600,930,'?test&vehicle=q4',async p=>{
 if(!lamps)await display66(p)
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-800))})
})
try{
 await page.click('#rig');await page.click('#brown');await page.click('#close')
 const info=await page.evaluate(async lamps=>{
  const {createSim,step,pilot,at,signal}=await import('./src/sim.js')
  const {observation}=await import('./src/data.js'),{build}=await import('./src/build.js')
  const {skies}=await import('./src/view.js')
  const v=lab.view,rig=lab.rig.slice(0,4)
  const w={...skies,hour:15.5,season:'autumn',streetReflections:true,sideLighting:true,windscreen:true}
  if(lamps)Object.assign(w,{hour:22,lensGlare:true,crossLight:true})
  const cfg={smoothTraffic:true,orbitPreview:true,egoModel:'q4',seed:42,density:30,cycleDocks:true,refeMode:'feedback',repeaters:true}
  const s=createSim(0,cfg),a=s.cars[0]
  Object.assign(a,at(15,a.d),{s:15,v:6});s.ego.v=8
  window.surfacePacket=(tick,i)=>{
   while(s.tick<tick)step(s,pilot(s))
   const render=on=>{
    const sky=lamps?{...w,frontOptics:on}:{...w,coachwork:on,roadFilm:on?1:0}
    v.resetOptics();v.update(s,sky)
    const images=Object.fromEntries(rig.map(c=>[c.name,v.sensor(s,sky,c,false,null,.96).split(',')[1]]))
    return observation(s,images,rig)
   }
   const order=i%2?['revised','scan']:['scan','revised']
   if(i%4===0)order.push('repeat')
   const obs=Object.fromEntries(order.map(name=>[name,render(name==='revised')]))
   return {obs,tick:s.tick,leadId:a.id,leadV:a.v,brake:!!(a.brake||a.lamps>0),distance:Math.hypot(s.ego.x-a.x,s.ego.z-a.z),
    signal:signal(186,s.time),contacts:s.contacts,clamps:s.emergencyClamps}
  }
  return {build,cfg,w,treatment:lamps?'frontOptics':'coachwork',initial:{egoSpeed:8,wagonSpeed:6,wagonStation:15},controller:'Route pilot',jpegQuality:.96}
 },lamps)
 const poses=[]
 const times=[1,4,8,11,12,12.4,12.8,13.2,13.7,14.2,15,16,17,18,19,20,21,22,23,23.5,24,24.5,25,25.9]
 for(const [i,t] of times.entries()){
  const tick=Math.round(t*60)
  const {obs,...pose}=await page.evaluate(([tick,i])=>window.surfacePacket(tick,i),[tick,i])
  assert.equal(pose.leadId,0);assert.equal(pose.tick,tick);assert.equal(pose.contacts,0);assert.equal(pose.clamps,0)
  assert.deepEqual(errors,[])
  pose.views={}
  for(const [label,{cameras,...packet}] of Object.entries(obs)){
   assert.equal(packet.ego.wheelbase_m,2.764)
   assert.ok(Number.isFinite(packet.ego.tire_steering_angle))
   assert.deepEqual(cameras.map(c=>c.name),['CAM_F0','CAM_L0','CAM_R0','CAM_B0'])
   const rig=cameras.map(({jpeg,...cal})=>cal)
   info.rig??=rig
   assert.deepEqual(rig,info.rig)
   pose.packet??=packet
   assert.deepEqual(packet,pose.packet)
   pose.views[label]=Object.fromEntries(cameras.map(({name,jpeg})=>{
    const path=tick+'/'+label+'-'+name+'.jpg'
    files[path]=Buffer.from(jpeg,'base64')
    return [name,path]
   }))
  }
  poses.push(pose)
 }
 const braking=poses.filter(p=>p.brake)
 assert.ok(braking.length&&braking.length<poses.length&&poses.at(-1).leadV>4)
 files['manifest.json']=strToU8(JSON.stringify({info,poses},null,2))
 const data=zipSync(files,{level:0})
 console.log(info.build,poses.length,braking.length,Object.keys(files).length,data.length)
 await writeFile(lamps?'evidence/surface-packets68.zip':'evidence/surface-packets67.zip',data)
}finally{await close()}
