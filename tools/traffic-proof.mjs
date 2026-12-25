// The first browser experiment used the initial anticipation rule. Test
// whether later traffic changes alter the whole observed actor history.
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {beginTrip} from '../src/navigator.js'
import {step} from '../src/sim.js'
import {unpack} from '../src/data.js'
import {createHash} from 'node:crypto'
async function timeline(name){
 const base='evidence/REFe-nav-2-11-'+name
 const info=JSON.parse(await readFile(base+'.json','utf8')),frames=[],hash=[]
 for(let i=1;i<=info.parts;i++){
  const {meta,files}=await unpack(new Blob([await readFile(base+'-'+i+'.zip')]))
  for(const f of meta.frames){
   frames.push(f)
   if(f.result)hash.push({tick:f.tick,jpeg:meta.rig.map(c=>createHash('sha256').update(files[f.paths[c.name]]).digest('hex')),
    outcome:JSON.stringify([f.result.steer,f.result.throttle,f.result.brake,f.result.plan.index,f.result.plan.trajectory])})
  }
 }
 return {info,frames,hash}
}
const [prior,trial]=await Promise.all([timeline('smooth'),timeline('oncoming')])
const s=beginTrip(2,11,'refe',{rolling:'smooth',oncoming:'anticipate'})
const ids=new Set()
let cmd,firstChange,firstVehicle9,compared=0,maxDelta=0,maxEgo=0
for(const f of trial.frames){
 while(s.tick<f.tick){assert.ok(cmd&&s.tick-cmd.tick<6);step(s,cmd)}
 const compare=(a,b)=>{
  const d=Math.max(...['x','z','v','h'].map(k=>Math.abs((a[k]??0)-(b[k]??0))))
  assert.ok(Number.isFinite(d))
  return d
 }
 maxEgo=Math.max(maxEgo,compare(s.ego,f.ego))
 for(const group of ['cars','people','elevated']){
  assert.equal(f[group].length,s[group].length)
  for(const [i,actor] of f[group].entries()){
   const sim=s[group][i]
   assert.equal(actor.id,sim.id)
   const d=compare(actor,sim)
   compared++
   maxDelta=Math.max(maxDelta,d)
   if(d>1e-8)ids.add(actor.id)
   if(!firstChange&&d>1e-8)firstChange={tick:f.tick,id:actor.id,d}
   if(!firstVehicle9&&group==='cars'&&actor.id===9&&d>1e-8)firstVehicle9={tick:f.tick,id:actor.id,d}
  }
 }
 if(f.result)cmd=f.result
}
const firstImage=prior.hash.find((p,i)=>p.jpeg.join()!=trial.hash[i].jpeg.join())?.tick
const firstControlOrPath=prior.hash.find((p,i)=>p.outcome!==trial.hash[i].outcome)?.tick
const summary={config:s.cfg.oncoming,recorded:trial.info.actualTrafficMode,frames:trial.frames.length,
 compared,maxEgo,maxDelta,changed:[...ids],firstChange,firstVehicle9,firstImage,firstControlOrPath,
 priorContact:prior.info.tick,end:s.tick,contacts:s.contacts,clamps:s.emergencyClamps,
 finalSpeed:s.ego.v,remaining:s.ego.route.remaining}
console.log(summary)
await writeFile('evidence/traffic-proof.json',JSON.stringify(summary,null,2))

