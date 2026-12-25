import {launch} from './browser.mjs'
import {display70} from './avenue-reference.mjs'
import {writeFile,mkdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const ref=process.argv.includes('--ref'),film=process.argv.includes('--film')
const name=ref?'old':process.argv.includes('--installed')?'installed':'new'
const dir='comparison71/'+name
await mkdir(dir,{recursive:true})
const errors=[]
const {page,close}=await launch(1280,784,'?test&vehicle=q4',async p=>{
 if(ref)await display70(p)
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-800))})
})
try{
 const record=process.argv.includes('--record')
 if(record)assert.ok(film&&!ref)
 const sample=await page.evaluate(async record=>{
  const {createSim,step,wrap}=await import('./src/sim.js'),{camera,Recording,due,download}=await import('./src/data.js')
  const {skies}=await import('./src/view.js'),{build}=await import('./src/build.js')
  const {decodePair}=await import('./src/raster.js')
  const v=lab.view,s=createSim(0,{...lab.state.cfg,smoothTraffic:true,density:0,walkers:0,shopWalkers:0,circleCars:0,promenade:0,sideTraffic:1,transit:0,overhead:0,bike:0})
  s.cars=s.cars.filter(c=>c.id===310)
  const a=s.cars[0],z0=-60.6
  Object.assign(a,{x:50,d:50,v:10.66,brake:false,released:true})
  const observer=x=>Object.assign(s.ego,{x,d:x,z:z0,s:-z0,v:0,h:Math.PI/2})
  observer(87)
  const w={...skies,hour:15.5,season:'autumn',streetReflections:true,sideLighting:true,frontOptics:true}
  const camera0={...camera('Front',0,0,0),width:1280,height:720,fov:38,up:1.55,pitch:-.5}
  const hash=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('')
  const rec=record?new Recording(s,[{...camera0,fps:5,maps:true}],'Stationary observer',v.world.parked):null
  if(rec){
   Object.assign(rec.meta,{...w,build,quality:'Balanced',clock:'fixed-step',session:7100310,part:1,scheduleOrigin:0})
   window.finishPortal=async()=>{
    const blob=await rec.zip('manual')
    const {openTimeline}=await import('./src/timeline.js')
    const clip=await openTimeline([blob])
    download({blob,id:'portal71'})
    return {bytes:blob.size,frames:rec.meta.frames.length,images:rec.meta.samples,maps:rec.meta.mapSamples,build:clip.meta.build}
   }
  }
  let maxStep=0,maxYaw=0,tracks=new Set([a.trackId]),maxWheelStep=0
  window.portal=async(t,night=false,maps=false,location=87,wide=false)=>{
   observer(87)
   while(s.tick<t){
    const {x,z,h}=a,before=a.roll?.[2]??0
    step(s,{steer:0,throttle:0,brake:1})
    tracks.add(a.trackId)
    maxStep=Math.max(maxStep,Math.hypot(a.x-x,a.z-z))
    maxYaw=Math.max(maxYaw,Math.abs(wrap(a.h-h))*60)
    maxWheelStep=Math.max(maxWheelStep,Math.abs((a.roll?.[2]??0)-before))
   }
   observer(location)
   const weather=night?{...w,hour:22,rain:.31,crossLight:true}:w
   v.resetOptics();v.update(s,weather)
   const lens=wide?{...camera0,fov:66,pitch:4.5}:camera0
   const start=performance.now()
   const jpeg=v.sensor(s,weather,lens,false,null,.96).split(',')[1]
   const row={tick:s.tick,x:a.x,z:a.z,h:a.h,v:a.v,steer:a.roll?.[4],indicator:a.indicator,trackId:a.trackId,
    maxStep,maxYaw,maxWheelStep,tracks:[...tracks],contacts:s.contacts,clamps:s.emergencyClamps,ms:performance.now()-start}
   const push=rec&&!night&&!wide
   const take=push&&due(s.tick,5)
   const pair=maps||take?await v.raster(s,lens):null
   if(push)rec.push(s,w,null,take?{Front:'data:image/jpeg;base64,'+jpeg}:{},take?{Front:pair}:{})
   if(maps){
    const {depth,instance}=pair
    const {depth:d,instance:i}=decodePair(depth,instance,camera0.width,camera0.height)
    let pixels=0,empty=0
    for(let k=0;k<i.length;k++)if(i[k]===a.id+1){pixels++;if(!d[k])empty++}
    Object.assign(row,{pixels,empty,depth:await hash(depth),instance:await hash(instance)})
   }
   return {row,jpeg}
  }
  return {build,camera0,model:s.ego.model}
 },record)
 const frames=[],stills={}
 const capture=async (t,night=false,maps=false,x=87,wide=false)=>{
  const {jpeg,row}=await page.evaluate(args=>window.portal(...args),[t,night,maps,x,wide])
  const file=Buffer.from(jpeg,'base64')
  row.sha256=createHash('sha256').update(file).digest('hex')
  return {row,file}
 }
 const shots=[0,318,426,552,624,708,795,894,1020]
 const ticks=film?Array.from({length:341},(_,i)=>i*3):shots
 for(const [i,t] of ticks.entries()){
  const snap=shots.includes(t)
  const {row,file}=await capture(t,false,snap)
  frames.push(row)
  if(film)await writeFile(dir+'/'+String(i).padStart(4,'0')+'.jpg',file)
  if(snap){
   await writeFile('evidence/portal71-'+name+'-'+t+'.jpg',file)
   stills[t]=row
   console.log(t,row.x.toFixed(2),row.z.toFixed(2),row.pixels,row.tracks)
  }
  if(t===0||t===624){
   for(const dark of [false,true]){
    const {row:wide,file:image}=await capture(t,dark,true,75,true)
    const key=t+(dark?'wideNight':'wide')
    stills[key]=wide
    await writeFile('evidence/portal71-'+name+'-'+key+'.jpg',image)
   }
   const {row:night,file:photo}=await capture(t,true,true)
   assert.equal(row.depth,night.depth)
   assert.equal(row.instance,night.instance)
   stills[t+'night']=night
   await writeFile('evidence/portal71-'+name+'-'+t+'night.jpg',photo)
  }
 }
 if(record){
  const done=page.waitForEvent('download',{timeout:60000})
  const archive=await page.evaluate(()=>window.finishPortal())
  await (await done).saveAs('evidence/TaniWorld-portal71.zip')
  sample.archive=archive
  console.log(archive)
 }
 assert.deepEqual(errors,[])
 const end=frames.at(-1)
 if(!ref){
  assert.ok(end.maxStep<.25&&end.maxYaw<.7&&end.maxWheelStep<.25)
  assert.deepEqual(end.tracks,[310])
  assert.equal(end.contacts+end.clamps,0)
  assert.ok(stills[624].pixels>1000&&stills[624].empty===0)
 }else assert.ok(end.maxStep>230)
 await writeFile('evidence/portal71-'+name+'.json',JSON.stringify({...sample,stills,frames,errors},null,2))
}finally{await close()}
