// Controlled continuation of a real 0.59 drive from its first straight
// instruction. The archive seeds the prefix only. All later images, controls,
// actors, collisions and physics are freshly generated, independently per arm.
import {launch} from './browser.mjs'
import {display63} from './avenue-reference.mjs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {readFile,writeFile,mkdir,open} from 'node:fs/promises'
import {unpack} from '../src/data.js'
import {verifyTracker} from '../src/track-check.js'
import {start,measures,assess,digest,scenarios} from './cases.mjs'
import {step} from '../src/sim.js'
import {egoSize} from '../src/catalog.js'
import {brakeStep} from '../src/signal-assist.js'
import assert from 'node:assert/strict'
const paint=process.argv.includes('--paint60')
const dir=paint?'comparison60/paint':'comparison59/fork'
await mkdir(dir,{recursive:true})
const {updated}=JSON.parse(await readFile('evidence/tires59-turn.json'))
const scenario={...scenarios.find(c=>c.id==='turn'),version:59,egoModel:'q4',marketTires:true}
const prefix=[]
let weather,prior,origin,archived
for(const f of updated.files){
 const payload=await readFile(f.path)
 assert.equal(digest(payload),f.sha256)
 const {meta,files}=await unpack(new Blob([payload]))
 if(!weather)weather=meta.frames[0].weather
 for(const s of meta.frames){
  if(!s.result)continue
  if(s.nav.command==='straight'){
   origin=s.ego
   archived=meta.rig.map(c=>digest(files[s.paths[c.name]]))
   break
  }
  assert.equal(s.tick,prefix.length*6)
  assert.equal(s.nav.command,'right')
  const {tick,result:{steer,throttle,brake,plan}}=s
  prefix.push({tick,steer,throttle,brake})
  prior=plan.cameraBrake.state
 }
 if(origin)break
}
assert.equal(prefix.length,372)
assert.equal(prior.active,false)
const split=prefix.length*6
const timeLimit=4800
const arms=paint?['dashed','solid']:['distance','heading']
const errors=[]
const {page,close}=await launch(1280,790,'?test&vehicle=q4',async p=>{
 await display63(p,paint?60:59)
 p.on('pageerror',e=>errors.push(String(e)))
})
const proc=spawn(process.env.TANI_PYTHON||'python',['-B','tools/bridge.py','--policy','refe','--ui-port',new URL(page.url()).port],{env:{...process.env,TANI_REFE_MODE:'reference'},windowsHide:true,stdio:['ignore','pipe','inherit']})
try{
 await Promise.race([once(proc.stdout,'data'),once(proc,'exit').then(()=>{throw Error('Bridge exited')})])
 await page.evaluate(async({weather,prefix,prior,origin,paint})=>{
  const {Controller,calibrate,decodeURL,observation}=await import('./src/data.js')
  const {jpegReader,brakeStep}=await import('./src/signal-assist.js')
  const {prepareEngine}=await import('./src/engines.js')
  const {calibratedRig}=await import('./src/calibrated.js')
  const {beginTrip}=await import('./src/navigator.js')
  const {egoSize,wheelbase}=await import('./src/catalog.js')
  const {step}=await import('./src/sim.js')
  const {build}=await import('./src/build.js')
  if(build!==(paint?'TaniWorld 0.60.0':'TaniWorld 0.59.0')||lab.state.ego.model!=='q4')throw Error('Unexpected render build or car')
  const rig=calibratedRig(),v=lab.view
  const sha=async data=>new Uint8Array(await crypto.subtle.digest('SHA-256',data)).toHex()
  await prepareEngine('trt-graph',rig.map(calibrate))
  window.branch=async arm=>{
   const s=beginTrip(9,8,'refe',{...(arm==='solid'?{flowPaint:true}:{}),marketTires:true,orbitPreview:true,egoModel:'q4',refeMode:'feedback',repeaters:true})
   for(const u of prefix)for(let k=0;k<6;k++)step(s,u)
   if(Math.hypot(s.ego.x-origin.x,s.ego.z-origin.z,s.ego.h-origin.h)>1e-8||s.tick!==2232)throw Error('Fork pose mismatch')
   const controller=new Controller()
   controller.selectEngine('trt-graph')
   let state=structuredClone(prior),hold=arm==='heading'
   const assist={read:jpegReader(calibrate(rig[0])),apply(obs,speed,raw){
    const row=brakeStep(state,obs,speed,egoSize(s.ego)[2]/2,raw)
    state=row.trace.state
    return row
   }}
   v.resetOptics()
   window.nextSet=async()=>{
    const e=s.ego,tick=s.tick
    const pose={x:e.x,z:e.z,h:e.h,v:e.v,meters:s.meters,error:e.route.error}
    v.update(s,weather)
    const images=Object.fromEntries(rig.map(c=>[c.name,v.sensor(s,weather,c,false,null,.92)]))
    const packet=observation(s,images,rig)
    if(packet.navigation.command!=='straight')throw Error('Unexpected post-turn command')
    // Keep the existing turn only while the entrance maneuver is
    // incomplete. Latch off within ten degrees or after two wheelbases.
    if(e.h>=80*Math.PI/180||e.x>=origin.x+2*wheelbase(e))hold=false
    if(hold)packet.navigation={command:'right',instruction:'Complete the right turn',one_hot:[0,0,1,0]}
    const hashes=Promise.all(Object.values(images).map(data=>sha(decodeURL(data))))
    const r=await controller.request(packet,{x:e.x,z:e.z,h:e.h},'sync',null,assist)
    if(!r)throw Error(JSON.stringify(controller.failure))
    for(let i=0;i<6&&s.trip.status==='driving';i++)step(s,r.control)
    return {tick,pose,hashes:await hashes,front:images.CAM_F0,nav:packet.navigation.command,
     ms:r.received-r.sent,plan:r.plan,applied:r.control,end:s.trip.status,endTick:s.tick}
   }
  }
 },{weather,prefix,prior,origin,paint})
 const out={split,archived,arms:{},...(paint?{experiment:'Promenade markings',build:'TaniWorld 0.60.0'}:{})}
 for(const arm of arms){
  await page.evaluate(arm=>window.branch(arm),arm)
  const sim=start(scenario,'refe'),path=[measures(sim,scenario)]
  function advance(u){
   for(let i=0;i<6&&sim.trip.status==='driving';i++){step(sim,u);path.push(measures(sim,scenario))}
  }
  for(const u of prefix)advance(u)
  let state=prior,hold=arm==='heading'
  const rows=[]
  const movie=await open(dir+'/'+arm+'.mjpg','w')
  const t=Date.now()
  try{
   while(sim.tick<timeLimit&&sim.trip.status==='driving'){
    const {front,...r}=await page.evaluate(()=>window.nextSet())
    assert.equal(r.tick,sim.tick)
    const p=sim.ego
    assert.ok(Math.hypot(p.x-r.pose.x,p.z-r.pose.z,p.h-r.pose.h,p.v-r.pose.v)<1e-8)
    if(p.h>=80*Math.PI/180||p.x>=origin.x+2*2.764)hold=false
    assert.equal(r.nav,hold?'right':'straight')
    assert.equal(r.hashes.length,4)
    const bytes=Buffer.from(front.slice(front.indexOf(',')+1),'base64')
    assert.equal(digest(bytes),r.hashes[0])
    await movie.writeFile(bytes)
    const tr=r.plan.cameraBrake
    const calc=brakeStep(state,tr,p.v,egoSize(p)[2]/2,tr.raw)
    assert.deepEqual(calc.trace,tr)
    assert.deepEqual(calc.applied,r.applied)
    verifyTracker({ego:p},{tick:r.tick,plans:[{...tr.raw,plan:r.plan}]})
    state=tr.state
    rows.push(r)
    advance(r.applied)
    assert.equal(r.endTick,sim.tick)
    assert.equal(r.end,sim.trip.status)
    if(rows.length%40===0)console.log(arm,rows.length,r.tick,r.nav,p.x,p.z,p.h,sim.ego.route.error)
   }
  }finally{await movie.close()}
  const ms=rows.map(r=>r.ms).sort((a,b)=>a-b)
  const summary=assess(scenario,path,{elapsed:(Date.now()-t)/1000,live:rows.length,right:rows.filter(r=>r.nav==='right').length,
   released:rows.find(r=>r.nav==='straight')?.tick,median:ms[Math.floor(ms.length*.5)],p95:ms[Math.floor(ms.length*.95)],
   under100:ms.filter(x=>x<=100).length,interventions:rows.filter(r=>r.plan.cameraBrake.raw.brake!==r.applied.brake||r.plan.cameraBrake.raw.throttle!==r.applied.throttle).length,
   endPose:path.at(-1),firstError:path.find(p=>p.error>=1.85)?.tick??null})
  console.log(arm,summary)
  out.arms[arm]={summary,rows}
  await writeFile(dir+'/'+arm+'.json',JSON.stringify({summary,rows}))
 }
 assert.deepEqual(errors,[])
 const [a,b]=arms.map(k=>out.arms[k].rows[0])
 if(paint)assert.notDeepEqual(a.hashes,b.hashes)
 else assert.deepEqual(a.hashes,b.hashes)
 assert.deepEqual(a.pose,b.pose)
 out.matchArchive=a.hashes.every((h,i)=>h===archived[i])
 console.log('Same fork pose. First control images match full drive:',out.matchArchive)
 await writeFile(paint?'evidence/paint60.json':'evidence/fork59.json',JSON.stringify(out))
}finally{proc.kill();await close()}
