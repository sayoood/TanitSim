// Aggregate only like-for-like drives. Keep the extra Q4 route separate.
import {scenarios,digest} from './cases.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const round=n=>+n.toFixed(3)
const names=[...scenarios.map(x=>x.id),'q4']
const data={}
for(const id of names){
 const f='evidence/quick54-'+id+'.json'
 data[id]=JSON.parse(await readFile(f))
 assert.equal(id,data[id].scenario.id)
 for(const run of [data[id].original,data[id].updated]){
  assert.equal(run.result.count,run.commands.length)
  for(const z of run.files)assert.equal(digest(await readFile(z.path)),z.sha256)
 }
}
function aggregate(ids,which){
 const runs=ids.map(id=>data[id][which])
 const sum=f=>runs.reduce((total,x)=>total+f(x),0)
 const rows=runs.flatMap(x=>x.commands)
 const latency=rows.map(c=>c.ms).sort((a,b)=>a-b)
 const pct=q=>round(latency[Math.floor(q*latency.length)])
 const full=rows.filter(c=>c.brake>=.9999)
 const braking=rows.filter(c=>c.brake>.1)
 const outside=rows.filter(c=>c.ax< -3.5||c.ax>2.5)
 assert.equal(sum(x=>x.stats.fullBrake),full.length)
 assert.equal(sum(x=>x.result.under100),latency.filter(t=>t<=100).length)
 return {
  runs:ids.length,passes:sum(x=>Number(x.result.pass)),contacts:sum(x=>x.result.contacts),trafficClamps:sum(x=>x.result.clamps),
  replies:rows.length,cameraImages:sum(x=>x.result.cameras),simSeconds:round(sum(x=>x.result.tick/60)),
  medianMs:pct(.5),p95Ms:pct(.95),underOrAt100:latency.filter(t=>t<=100).length,
  fullBrakeReplies:full.length,stopRestartCycles:sum(x=>x.stats.cycles),brakingReplies:braking.length,
  minimumAx:round(Math.min(...rows.map(r=>r.ax))),outsideAxBounds:outside.length,
  maximumAbsSteer:round(Math.max(...rows.map(r=>Math.abs(r.steer)))),
  peakLeftWhenBraking:braking.length?round(Math.min(...braking.map(r=>r.steer))):null,
  rightOnNonJunctionRuns:ids.filter(id=>id==='follow'||id==='unmarked').reduce((n,id)=>n+data[id][which].stats.right,0)
 }
}
const result={}
for(const [group,ids] of Object.entries({a6:names.slice(0,-1),q4:['q4'],all:names})){
 result[group]={}
 for(const side of ['original','updated'])result[group][side]=aggregate(ids,side)
}
console.log(result.a6,result.all.updated)
await writeFile('evidence/summary54.json',JSON.stringify(result,null,2)+'\n')
