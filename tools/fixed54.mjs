// Paired, one-step counterfactual on identical recorded winning trajectories.
// No kinematics, simulation or model predictions are fed back into a later step.
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {unpack} from '../src/data.js'
import {verifyArc,verifyTracker} from '../src/commands.js'
import {digest,scenarios} from './cases.mjs'
const all=[]
for(const id of [...scenarios.map(x=>x.id),'q4']){
 const {original}=JSON.parse(await readFile('evidence/quick54-'+id+'.json'))
 const n=all.length
 for(const file of original.files){
  const zip=await readFile(file.path)
  assert.equal(digest(zip),file.sha256)
  const {meta}=await unpack(new Blob([zip]))
  for(const f of meta.frames){
   const u=f.result
   if(!u)continue
   const path=u.plan.trajectory
   verifyTracker(f,{tick:f.tick,plans:[u]})
   const next=verifyArc(path,f.ego.v,u.plan.wheelbase_m)
   const {steer,throttle,brake}=u
   all.push({id,tick:f.tick,speed:f.ego.v,p5:path[5].slice(0,2),
     length:path.reduce((d,[x,y],i)=>d+Math.hypot(x-(path[i-1]?.[0]??0),y-(path[i-1]?.[1]??0)),0),
     original:{steer,throttle,brake},next})
  }
 }
 assert.equal(all.length-n,original.result.count)
}
function describe(rows){
 const round=x=>+x.toFixed(5)
 const out={count:rows.length}
 if(!rows.length)return out
 for(const key of ['original','next']){
  const arr=rows.map(r=>r[key])
  out[key]={
   minimumSteer:round(Math.min(...arr.map(x=>x.steer))),
   meanSteer:round(arr.reduce((s,x)=>s+x.steer,0)/arr.length),
   peakBrake:round(Math.max(...arr.map(x=>x.brake))),
   meanBrake:round(arr.reduce((s,x)=>s+x.brake,0)/arr.length),
   fullBrake:arr.filter(x=>x.brake>=.9999).length,
   leftBeyondPointThree:arr.filter(x=>x.steer<-.3).length,
   zeroSteer:arr.filter(x=>x.steer===0).length,
  }
 }
 return out
}
const a6=all.filter(r=>r.id!=='q4')
const report={method:'Fixed original path and speed. No closed-loop feedback.',a6:describe(a6),
 heavy:describe(a6.filter(r=>r.original.brake>=.9999)),
 braking:describe(a6.filter(r=>r.original.brake>.1)),
 shortP5:describe(a6.filter(r=>Math.hypot(...r.p5)<1.5)),
 shortPath:describe(a6.filter(r=>r.length<=1.5)),q4:describe(all.filter(r=>r.id==='q4')),
 example:a6.find(r=>r.id==='turn'&&r.tick===282)}
console.log(report)
await writeFile('evidence/fixed54.json',JSON.stringify({...report,rows:all},null,1)+'\n')
