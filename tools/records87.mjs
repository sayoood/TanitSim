import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const {page,close}=await launch(1280,784,'?test&vehicle=q4')
const errors=[]
page.on('pageerror',err=>errors.push(String(err)))
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
const drives=[['play',16,28],['march',17,32],['load',18,10],['bridge',19,10],['passage',15,28],['yield',15,22,1],['works',1,21]]
try{
 for(const [name,zone,duration,meeting=0] of drives){
  if(process.argv.some(s=>s.startsWith('--only='))&&!process.argv.includes('--only='+name))continue
  const result=await page.evaluate(async([zone,duration,meeting])=>{
   const {createSim,step,pilot}=await import('./src/sim.js'),{skies}=await import('./src/view.js')
   const {Recording,camera,due}=await import('./src/data.js')
   const {openTimeline}=await import('./src/timeline.js')
   const {labelRows}=await import('./src/labels.js')
   const {readMaps}=await import('./src/raster-view.js')
   const {build}=await import('./src/build.js')
   const v=lab.view,w={...skies},cam={...camera(),fps:5,width:640,height:360,maps:true}
   const sim=createSim(zone,{workCrew:true,egoModel:'q4',smoothTraffic:true,orbitPreview:true,repeaters:false,meeting})
   const r=new Recording(sim,[cam],'Autopilot',v.world.parked)
   Object.assign(r.meta,w,{build,scheduleOrigin:0,session:Date.now(),part:1,quality:'Balanced',clock:'real-time'})
   v.resetOptics()
   for(let i=0;i<duration*60;i++){
    if(i>0)step(sim,pilot(sim))
    if(i%3)continue
    const rgb={},maps={}
    if(due(i,cam.fps)){
     v.update(sim,w)
     rgb.front=v.sensor(sim,w,cam)
     maps.front=await v.raster(sim,cam)
    }
    r.push(sim,w,null,rgb,maps)
   }
   if(sim.contacts)throw Error('Contact '+sim.lastEvent)
   const blob=await r.zip('end of scenario')
   const run=await openTimeline([blob]),visible={},phases=new Set()
   let samples=0
   for(let j=0;j<run.rows.length;j++){
    const f=run.get(j)
    if(!f.paths.front)continue
    const maps=await readMaps(run,j,cam)
    if(JSON.stringify(f.objects)!==JSON.stringify(r.meta.frames[j].objects)||JSON.stringify(f.people)!==JSON.stringify(r.meta.frames[j].people))throw Error('Replay mismatch')
    for(const a of maps.visible)if(a.id>=8700&&a.id<8900)visible[a.id]=Math.max(visible[a.id]??0,a.count)
    if(samples++%25===0){v.update(f,w);v.show(f,w,'front',{})}
   }
   let labels=0
   for await(const row of labelRows(run)){
    labels++;phases.add(row.tactical.encounter?.phase??'crew')
   }
   return {samples,labels,visible,phases:[...phases],url:await new Promise(ok=>{
    const reader=new FileReader();reader.onload=()=>ok(reader.result.split(',')[1]);reader.readAsDataURL(blob)
   })}
  },[zone,duration,meeting])
  assert.deepEqual(errors,[])
  const {url,...metrics}=result
  const zip=Buffer.from(url,'base64')
  assert.equal(metrics.samples,duration*5)
  assert.equal(metrics.labels,duration*10)
  assert.ok(Object.keys(metrics.visible).length>0)
  await writeFile('evidence/road87-replay-'+name+'.zip',zip)
  console.log(name,zip.length,JSON.stringify(metrics))
 }
}finally{await close()}
