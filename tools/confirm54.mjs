// Check Market on the installed build. Keep separate from the primary comparison.
import {basename,scenarios,start,measures,assess,digest} from './cases.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import {unpack} from '../src/data.js'
import {step} from '../src/sim.js'
import {verifyTracker} from '../src/commands.js'
import assert from 'node:assert/strict'
const c={...scenarios.find(a=>a.id==='turn'),version:54}
const reference=basename(c)
async function load(base){
 const info=JSON.parse(await readFile(base+'.json'))
 const files=[],frames=[]
 let settings
 for(let i=1;i<=info.parts;i++){
  const path=base+'-'+i+'.zip',zip=await readFile(path)
  files.push({path,sha256:digest(zip)})
  const {meta,files:images}=await unpack(new Blob([zip]))
  const {config,rig,engine,build}=meta
  settings={config,rig,engine,build}
  assert.equal(config.refeMode,'feedback')
  assert.equal(config.repeaters,true)
  for(const f of meta.frames){
   if(!f.result)continue
   verifyTracker(f,{tick:f.tick,plans:[f.result]})
   const cams=Object.fromEntries(Object.entries(f.paths).map(([k,v])=>[k,digest(images[v])]))
   frames.push({tick:f.tick,i:f.result.plan.index,cams,u:f.result})
  }
 }
 return {info,files,frames,settings}
}
const [a,b]=await Promise.all([load(reference),load(reference.replace('REFe-nav-','Confirm54-'))])
const delta=Object.keys(b.settings).filter(k=>JSON.stringify(a.settings[k])!==JSON.stringify(b.settings[k]))
const fields=Object.keys(b.settings.config).filter(k=>JSON.stringify(a.settings.config[k])!==JSON.stringify(b.settings.config[k]))
const identical=(x,y)=>JSON.stringify(x)===JSON.stringify(y)
const firstDiff=fn=>b.frames.find((f,i)=>a.frames[i]&&!fn(f,a.frames[i]))?.tick??null
const sim=start(c,'refe'),rows=[measures(sim,c)]
let u
while(sim.tick<b.info.tick){
 if(!(sim.tick%6))u=b.frames[sim.tick/6].u
 assert.equal(u.tick,sim.tick-sim.tick%6)
 step(sim,u)
 rows.push(measures(sim,c))
}
const result=assess(c,rows)
assert.equal(b.info.status,result.status)
assert.equal(b.info.meters,result.meters)
const out={result,files:b.files,settingsDifferences:delta,configFieldsChanged:fields,
 firstDifferentCameraTick:firstDiff((x,y)=>identical(x.cams,y.cams)),
 firstDifferentPlanTick:firstDiff((x,y)=>identical(x.u.plan.trajectory,y.u.plan.trajectory)),
 firstDifferentWinnerTick:firstDiff((x,y)=>x.i===y.i),
 fullBrake:b.frames.filter(f=>f.u.brake>=.9999).length,requests:b.frames.length,
 medianMs:b.info.medianMs,p95Ms:b.info.p95Ms}
console.log(out)
await writeFile('evidence/confirm54.json',JSON.stringify(out,null,2))
