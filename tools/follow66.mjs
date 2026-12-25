// Closed simulator-driver pass. Both camera renders consume one physics state.
// Camera extrinsics are stored in the moving wagon frame for reprojection.
import {display66} from './avenue-reference.mjs'
import {launch} from './browser.mjs'
import {writeFile,mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const dir='comparison66/follow'
await mkdir(dir,{recursive:true})
const errors=[]
const {page,close}=await launch(1600,930,'?test&vehicle=q4',async p=>{
 await display66(p)
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-800))})
})
try{
 await page.click('#rig');await page.click('#brown');await page.click('#close')
 const info=await page.evaluate(async()=>{
  const {createSim,step,pilot,at,signal}=await import('./src/sim.js')
  const {calibrate}=await import('./src/data.js'),{build}=await import('./src/build.js')
  const {cameraTransform}=await import('./src/projection.js')
  const {skies}=await import('./src/view.js')
  const v=lab.view,c=lab.rig.find(c=>c.name==='CAM_F0')
  const w={...skies,hour:15.5,season:'autumn',streetReflections:true,sideLighting:true,windscreen:true}
  const cfg={smoothTraffic:true,orbitPreview:true,egoModel:'q4',seed:42,density:30,cycleDocks:true}
  const s=createSim(0,cfg),a=s.cars[0]
  Object.assign(a,at(15,a.d),{s:15,v:6});s.ego.v=8
  const pack=b=>{let str='';for(let i=0;i<b.length;i+=16000)str+=String.fromCharCode(...b.subarray(i,i+16000));return btoa(str)}
  window.driveFrame=async i=>{
   while(s.tick<720+i*6)step(s,pilot(s))
   const opt=cameraTransform(s.ego,c)
   const local=(x,y,z)=>opt(a.x+Math.cos(a.h)*x-Math.sin(a.h)*z,y+(a.ground??.018),a.z+Math.sin(a.h)*x+Math.cos(a.h)*z)
   const origin=local(0,0,0)
   const rot=[[1,0,0],[0,1,0],[0,0,1]].map(p=>local(...p).map((v,i)=>v-origin[i]))
   const data=[]
   for(const on of [false,true]){
    const sky={...w,coachwork:on,roadFilm:on?1:0}
    v.resetOptics();v.update(s,sky)
    const rgb=v.sensor(s,sky,c,false,null,.96).split(',')[1]
    const {depth,instance}=await v.raster(s,c)
    data.push([rgb,pack(depth),pack(instance)])
   }
   const e=s.ego
   return {i,tick:s.tick,sec:s.time,origin,rot,c:calibrate(c),data,leadId:a.id,leadV:a.v,brake:!!(a.brake||a.lamps>0),
    lead:[a.x,a.z,a.h],egoV:e.v,ego:[e.x,e.z,e.h],distance:Math.hypot(e.x-a.x,e.z-a.z),
    signal:signal(186,s.time),contacts:s.contacts,clamps:s.emergencyClamps}
  }
  return {build,cfg,initial:{egoSpeed:8,wagonSpeed:6,wagonStation:15},controller:'Route pilot',fps:10}
 })
 const poses=[]
 for(let i=0;i<140;i++){
  const {data,...pose}=await page.evaluate(i=>window.driveFrame(i),i)
  assert.equal(pose.leadId,0);assert.equal(pose.contacts,0);assert.equal(pose.clamps,0)
  assert.deepEqual(errors,[])
  for(const [k,name] of ['a','b'].entries()){
   const [rgb,z,ids]=data[k].map(str=>Buffer.from(str,'base64'))
   await writeFile(dir+'/'+i+'-'+name+'.jpg',rgb)
   await writeFile(dir+'/'+i+(k?'-z2':'-depth')+'.png',z)
   await writeFile(dir+'/'+i+(k?'-id2':'-id')+'.png',ids)
   await writeFile(dir+'/'+(k?'separated':'scan')+'.mjpg',rgb,{flag:i===0?'w':'a'})
  }
  poses.push(pose)
 }
 const braking=poses.filter(p=>p.brake)
 assert.ok(braking.length&&braking.length<poses.length&&poses.at(-1).leadV>4)
 await writeFile(dir+'/poses.json',JSON.stringify(poses))
 const summary={frames:poses.length,minCenterDistance:Math.min(...poses.map(p=>p.distance)),firstBrake:braking[0].sec,lastBrake:braking.at(-1).sec,braking:braking.length}
 console.log(info,summary)
 await writeFile('evidence/follow66.json',JSON.stringify({info,summary,poses},null,2))
}finally{await close()}
