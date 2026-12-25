// Browser evidence. The film uses the simulation clock. Rig timing uses wall time.
import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'
const errors=[],installed=process.argv.includes('--installed')
const file='evidence/'+(installed?'installed-':'')+'campus88'
const {page,close}=await launch(1280,784,'?test&vehicle=q4',p=>{
 p.on('pageerror',e=>errors.push(String(e)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
})
const duration=14
let proc
try{
 const meta=await page.evaluate(async()=>{
  const {createSim,at,pilot,step}=await import('./src/sim.js'),{skies,droneDefault}=await import('./src/view.js')
  const {calibratedRig}=await import('./src/calibrated.js'),{rigCost}=await import('./src/rig.js')
  const {Recording,camera,due}=await import('./src/data.js'),{openTimeline}=await import('./src/timeline.js')
  const {labelRows}=await import('./src/labels.js'),{readMaps}=await import('./src/raster-view.js')
  const {build}=await import('./src/build.js'),{cameraTransform}=await import('./src/projection.js')
  const v=lab.view,w={...skies},cam={...camera(),fps:5,width:640,height:360,maps:true}
  const cfg={cityScan:true,suspension:1,egoModel:'q4',smoothTraffic:true,workCrew:true,orbitPreview:true,repeaters:false}
  const rig=calibratedRig(),scan=v.world.scan
  if(!scan?.count)throw Error('Missing 3DGS tile')
  v.prepareRig(rigCost(rig))
  window.bench88=(on,n)=>{
   const s=createSim(20,{...cfg,cityScan:on}),times=[]
   while(s.ego.s<441)step(s,pilot(s))
   v.resetOptics()
   const passes=scan.passes,sorts=scan.sorts
   for(let j=0;j<n+6;j++){
    for(let i=0;i<5;i++)step(s,pilot(s))
    const start=performance.now()
    v.update(s,w)
    const rgb=v.captureRig(s,w,rig,{},true)
    const elapsed=performance.now()-start
    if(!rig.every(c=>rgb[c.name]?.length>1024))throw Error('Missing camera')
    if(j>=6)times.push(elapsed)
   }
   if((scan.passes>passes)!==on)throw Error('Scan state leaked')
   const sorted=[...times].sort((a,b)=>a-b)
   return {on,n,times,median:(sorted[(n-1)>>1]+sorted[n>>1])*.5,p95:sorted[Math.ceil(.95*n)-1],passes:scan.passes-passes,sorts:scan.sorts-sorts}
  }
  window.compare88=async()=>{
   const sim=createSim(20,cfg)
   while(sim.ego.s<449)step(sim,pilot(sim))
   const result=[]
   for(const flag of [false,true]){
    sim.cfg.cityScan=flag;v.update(sim,w)
    v.resetOptics()
    const rgb=v.captureRig(sim,w,rig,{},true),files={}
    for(const c of rig){
     const r=await v.raster(sim,c)
     files[c.name+'.jpg']=rgb[c.name].split(',')[1]
     files[c.name+'-z.png']=r.depth.toBase64()
     files[c.name+'-id.png']=r.instance.toBase64()
    }
    result.push(files)
   }
   return result
  }
  const sim=createSim(20,cfg),r=new Recording(sim,[cam],'Autopilot',v.world.parked)
  Object.assign(r.meta,w,{build,scheduleOrigin:0,session:Date.now(),part:1,quality:'Balanced',clock:'real-time'})
  let error=0,steps=0
  window.next88=async()=>{
   let film
   for(let k=0;k<3;k++){
    if(steps++)step(sim,pilot(sim))
    if(k)continue
    v.update(sim,w)
    const rgb={},maps={}
    if(due(sim.tick,cam.fps)){
     rgb.front=v.sensor(sim,w,cam)
     const m=v.cam.matrixWorldInverse.elements
     const e=sim.ego,[x,y,z]=[e.x+2,1.3,e.z-17],q=cameraTransform(e,cam)(x,y,z)
     for(let i=0;i<3;i++)error=Math.max(error,Math.abs((i===0?1:-1)*q[i]-(x*m[i]+y*m[i+4]+z*m[i+8]+m[i+12])))
     maps.front=await v.raster(sim,cam)
    }
    r.push(sim,w,null,rgb,maps)
    v.show(sim,w,'front',droneDefault)
    film=v.renderer.domElement.toDataURL('image/jpeg',.952).split(',')[1]
   }
   return film
  }
  window.end88=async()=>{
   if(sim.contacts)throw Error('Contact '+sim.lastEvent)
   const blob=await r.zip('end of scenario')
   const run=await openTimeline([blob])
   let samples=0,labels=0,peakPitch=0,peakRoll=0
   for(let j=0;j<run.rows.length;j++){
    const f=run.get(j)
    if(!f.cityScan||JSON.stringify(f.ego.ride)!==JSON.stringify(r.meta.frames[j].ego.ride))throw Error('Replay mismatch')
    const ride=f.ego.ride
    peakPitch=Math.max(peakPitch,Math.abs(ride.pitch));peakRoll=Math.max(peakRoll,Math.abs(ride.roll))
    if(f.paths.front){
     await readMaps(run,j,cam)
     if(samples++%12===0){v.update(f,w);v.show(f,w,'front',droneDefault)}
    }
   }
   for await(const row of labelRows(run)){
    if(!row.operational.suspension||!row.tactical.lanes)throw Error('Label missing')
    labels++
   }
   const end=run.get(run.rows.length-1)
   return {samples,labels,peakPitch,peakRoll,error,contacts:sim.contacts,frames:run.rows.length,start:run.get(0).ego.s,finish:end.ego.s,scan:{...scan},url:await new Promise(ok=>{
    const reader=new FileReader();reader.onload=()=>ok(reader.result.split(',')[1]);reader.readAsDataURL(blob)
   })}
  }
  return {build,rig,gl:v.renderer.getContext().getParameter(0x9246),count:scan.count}
 })
 const bench=[]
 for(const on of [false,true]){
  const m=await page.evaluate(on=>bench88(on,24),on)
  console.log(on,m.median,m.p95,m.passes,m.sorts);bench.push(m)
 }
 const [off,on]=await page.evaluate(()=>compare88())
 for(const key in on){
  if(!key.includes('-id'))assert.notEqual(on[key]===off[key],true,key)
  for(const [name,files] of [['on',on],['off',off]])await writeFile(file+'-'+name+'-'+key,Buffer.from(files[key],'base64'))
 }
 if(!installed)proc=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate','20','-i','-','-pix_fmt','yuv420p','-preset','fast','-crf','16','-movflags','+faststart','evidence/TaniWorld-campus88.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
 for(let i=0;i<duration*20;i++){
  const jpeg=await page.evaluate(()=>next88())
  if(proc&&!proc.stdin.write(Buffer.from(jpeg,'base64')))await once(proc.stdin,'drain')
 }
 if(proc){const done=once(proc,'close');proc.stdin.end();assert.equal((await done)[0],0)}
 const {url,...metrics}=await page.evaluate(()=>end88())
 console.log(metrics)
 assert.deepEqual(errors,[])
 assert.equal(metrics.samples,duration*5)
 assert.equal(metrics.labels,duration*10)
 assert.ok(metrics.error<1e-6&&metrics.scan.depth>0&&metrics.finish>490)
 await writeFile(file+'.zip',Buffer.from(url,'base64'))
 await writeFile(file+'.json',JSON.stringify({meta,bench,metrics},null,2))
}finally{proc?.stdin.end();await close()}
