// Independent cold launches. Compare every shared tick. Terminal states and
// extra images count separately, even if a common prefix is identical.
import {inspect,basename,scenarios,digest} from './cases.mjs'
import {unpack} from '../src/data.js'
import {verifyTracker} from '../src/commands.js'
import {sensorOrder} from '../src/camera-check.js'
import {readFile,writeFile,copyFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const constants=JSON.parse(await readFile('evidence/quick54-turn.json'))
async function collect(key){
 const historic=['archive','confirm'].includes(key)
 const c={...scenarios.find(s=>s.id==='turn'),version:historic?54:55}
 const base=basename(c).replace('REFe-nav-',key==='archive'?'REFe-nav-':key==='confirm'?'Confirm54-':'Repeat55-'+key+'-')
 const run=await inspect(c,base)
 if(key==='a'||key==='b'){
  const file='comparison55/turn-'+(key==='a'?'original':'updated')
  await copyFile('comparison55/turn-refe.mjpg',file+'.mjpg')
  await writeFile(file+'.json',JSON.stringify({...run,version:55}))
 }
 if(key==='archive')assert.deepEqual(run.files,constants.updated.files)
 const states=[],decisions=[],cameras=[]
 let settings,launch=null
 for(const file of run.files){
  const payload=await readFile(file.path)
  assert.equal(digest(payload),file.sha256)
  const {meta,files}=await unpack(new Blob([payload]))
  const {config,rig,engine,quality}=meta
  const spec={config,rig,engine,quality}
  settings??=spec
  assert.deepEqual(settings,spec)
  if(!historic&&meta.part===1){
   assert.ok(meta.cameraCheck);launch=meta.cameraCheck
  }
  for(const f of meta.frames){
   states.push({tick:f.tick,hash:digest(JSON.stringify([f.ego,f.people,f.cars,f.nav,f.weather]))})
   if(f.tick%6===0)cameras.push({tick:f.tick,hash:sensorOrder.map(k=>digest(files[f.paths[k]]))})
   if(!f.result)continue
   const u=f.result
   verifyTracker(f,{tick:f.tick,plans:[u]})
   assert.equal(u.plan.tracker,'arc-ddc-v1')
   decisions.push({tick:f.tick,trajectory:digest(JSON.stringify(u.plan.trajectory)),winner:u.plan.index,
    score:u.plan.predicted_score,ddc:u.plan.ddc,controls:[u.steer,u.throttle,u.brake]})
  }
 }
 return {settings,launch,files:run.files,result:run.result,states,decisions,cameras}
}
const keys=['archive','confirm',...process.argv.slice(2)]
assert.ok(keys.length>2&&keys.slice(2).every(t=>/^[abci]$/.test(t)))
assert.equal(keys.length,new Set(keys).size)
const out={keys,runs:{},pairs:{}}
for(const k of keys)out.runs[k]=await collect(k)
for(const [i,t] of keys.entries()){
 for(const u of keys.slice(i+1)){
  const a=out.runs[t],b=out.runs[u]
  assert.deepEqual(a.settings,b.settings)
  const compare=(id,field)=>{
   const l=a[id],r=b[id],n=Math.min(l.length,r.length)
   let matched=0,first=null
   for(let j=0;j<n;j++){
    assert.equal(l[j].tick,r[j].tick)
    const v=l[j][field],w=r[j][field]
    if(JSON.stringify(v)===JSON.stringify(w))matched++
    else first??=l[j].tick
   }
   return {matched,common:n,first,extra:Math.abs(l.length-r.length)}
  }
  const images=compare('cameras','hash'),scene=compare('states','hash')
  const result={images,scene}
  for(const q of ['trajectory','winner','score','ddc','controls'])result[q]=compare('decisions',q)
  result.sameEnd=a.result.tick===b.result.tick&&a.result.status===b.result.status&&a.result.event===b.result.event&&a.result.meters===b.result.meters
  result.allMatch=result.sameEnd&&Object.values(result).filter(k=>typeof k==='object').every(k=>k.first===null&&k.extra===0)
  out.pairs[t+'-'+u]=result
  console.log(t,u,result.allMatch,images,scene.first,result.winner.first)
 }
}
for(const k of keys){
 const {result:r,launch}=out.runs[k]
 console.log(k,r.tick,r.crossTick,r.crossColor,r.event,launch)
}
await writeFile('evidence/repeat55.json',JSON.stringify(out))
