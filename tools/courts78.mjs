// Re-render the same controls through both versions of Stone Lane.
// The recorded REFe responses are replayed unchanged. This is a camera test.
import {launch} from './browser.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import {unpack} from '../src/data.js'
import {digest} from './cases.mjs'
import {entrances,planVillage} from '../src/court-layout.js'
import assert from 'node:assert/strict'
const pass=process.argv.find(a=>a.startsWith('--pass='))?.split('=')[1]||'trial'
assert.match(pass,/^[a-z0-9-]+$/)
const quick=process.argv.includes('--quick')
const prefix='evidence/courts78-'+pass
const {meta}=await unpack(new Blob([await readFile('evidence/stone77-corridor-1.zip')]))
const {frames}=JSON.parse(await readFile('evidence/stone77-corridor-review.json'))
const snapshots=[],errors=[],gates=entrances(planVillage().houses)
const {page,close}=await launch(1440,874,'?test&vehicle=q4',async p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-800))})
})
try{
 const settings=await page.evaluate(async({cfg,w,frames,gates})=>{
  const {build}=await import('./src/build.js')
  const {createSim,at,step,zones}=await import('./src/sim.js')
  const {beginTrip}=await import('./src/navigator.js')
  const {calibratedRig}=await import('./src/calibrated.js')
  const rig=calibratedRig(),v=lab.view,r=v.renderer,info=r.info
  const states=[],s=beginTrip(5,6,'refe',cfg)
  for(const f of frames){
   if(s.tick!==f.tick||Math.abs(s.meters-f.m)>1e-8||Math.abs(s.ego.v-f.v)>1e-8)throw Error('Pose drift')
   states.push(structuredClone(s))
   for(let j=0;j<6&&s.tick<1800;j++)step(s,f)
  }
  const clock=(state,sky,mode)=>{
   const prior=info.autoReset;info.autoReset=false;info.reset()
   const t=performance.now()
   v.resetOptics();v.update(state,sky)
   const imgs=mode?v.captureRig(state,sky,rig):{detail:v.sensor(state,sky,window.detail78,false,null,.96)}
   const ms=performance.now()-t
   const {calls,triangles}=info.render
   info.autoReset=prior
   return {imgs,ms,calls,triangles,geometry:info.memory.geometries,textures:info.memory.textures}
  }
  const weather=[w,{...w,rain:.72,clouds:.97,hour:15},{...w,season:'winter',snow:.82,clouds:.97,hour:10},{...w,hour:21.5}]
  window.courts78=(i,legacy=false,sky=0)=>{
   const a=states[i],state=legacy?{...a,courtyards:false}:a
   const {ego:{x,z,h},tick}=state
   return {i,tick,x,z,h,...clock(state,weather[sky],true)}
  }
  window.gate78=(index,sky,legacy=false)=>{
   const g=gates[index],q=createSim(5,{...cfg,density:0,walkers:0,shopWalkers:0})
   const s=g.s-2.9
   Object.assign(q.ego,at(s,.35),{s,d:.35})
   if(legacy)q.courtyards=false
   window.detail78={name:'gate',width:1440,height:810,right:0,up:1.55,forward:0,yaw:g.side*61,pitch:-4,roll:0,fov:78,exposure:1,auto:false}
   return clock(q,weather[sky],false)
  }
  const stat=v.world.courts?.stats
  return {build,stat,gpu:r.getContext().getParameter(r.getContext().getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}
 },{cfg:meta.config,w:meta.frames[0].weather,frames,gates})
 console.log(settings)
 const bytes=s=>Buffer.from(s.split(',')[1],'base64')
 const sample=async(i,old=false,sky=0)=>page.evaluate(([i,old,sky])=>window.courts78(i,old,sky),[i,old,sky])
 const indices=[0,1,2,45,46,47]
 for(const [j,g] of indices.entries()){
  const {imgs}=await page.evaluate(g=>window.gate78(g,0),g)
  await writeFile(prefix+'-gate'+j+'.jpg',bytes(imgs.detail))
 }
 for(const sky of [1,2,3]){
  const {imgs}=await page.evaluate(s=>window.gate78(46,s),sky)
  await writeFile(prefix+'-sky'+sky+'.jpg',bytes(imgs.detail))
 }
 const sampleAt=[0,35,75,100,150,180,210,270,300],stream=[],right=[]
 for(const i of [0,75,130,160])await sample(i)
 for(const i of quick?sampleAt:frames.keys()){
  const {imgs,...record}=await sample(i)
  record.hash={}
  for(const [name,url] of Object.entries(imgs)){
   const img=bytes(url)
   record.hash[name]=digest(img)
   if(name==='CAM_F0')stream.push(img)
   if(name==='CAM_R0')right.push(img)
   if(sampleAt.includes(i))await writeFile(prefix+'-'+i+'-'+name+'.jpg',img)
  }
  snapshots.push(record)
 }
 if(!quick){
  await writeFile('courts78-'+pass+'-front.mjpg',Buffer.concat(stream))
  await writeFile('courts78-'+pass+'-right.mjpg',Buffer.concat(right))
 }
 const legacy=[]
 for(const i of sampleAt){
  const {imgs}=await sample(i,true)
  legacy.push({i,hash:Object.fromEntries(Object.entries(imgs).map(([k,v])=>[k,digest(bytes(v))]))})
 }
 console.log('Captured',snapshots.length,'samples',errors)
 assert.deepEqual(errors,[])
 await writeFile(prefix+'.json',JSON.stringify({settings,quick,snapshots,legacy,errors},null,1))
}finally{await close()}
