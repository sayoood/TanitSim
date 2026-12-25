import {readFile,writeFile} from 'node:fs/promises'
import {unpack} from '../src/data.js'
import {forecast,separation,readComparison} from '../src/commands.js'
import {measures,summarize} from '../src/analysis.js'
import assert from 'node:assert/strict'
const get=async name=>new Blob([await readFile('evidence/REFe-'+name)])
const source=await unpack(await get('circle.zip'))
await readComparison(source,await get('circle.commands.json'))
const {meta,comparison}=source
const frames=meta.frames.filter(f=>comparison.has(f.tick))
const metrics=meta.frames.map(measures(meta))
const result=summarize(metrics)
const sample=frames.map(f=>{
 const {plans}=comparison.get(f.tick)
 const byCommand=plans.map(p=>{
  const traj=p.plan.trajectory
  const risk=forecast(f.ego,traj)
  return {command:p.command,proposal:p.plan.index,score:p.plan.predicted_score,steer:p.steer,
   target:traj[5],endpoint:traj[19],splitter:risk?.seconds??null,
   narrow:forecast(f.ego,traj,[1.8,1.31,4.357])?.seconds??null}
 })
 return {tick:f.tick,speed:f.ego.v,x:f.ego.x,h:f.ego.h,spread1:separation(plans,4),spread4:separation(plans),byCommand}
})
const span=sample.filter(f=>f.tick>=588&&f.tick<=852)
const summary={frames:sample.length,firstEncroachment:metrics.find(r=>r.middle<0)?.tick,
 minimumCenter:result.margin,closestTick:metrics.find(r=>r.middle===result.margin)?.tick,
 firstRisk:sample.find(r=>r.byCommand[1].splitter!=null)?.tick,windowTicks:[588,852],length:span.length,
 maximumSeparation:Math.max(...sample.map(r=>r.spread4)),nearStop:sample.find(r=>r.tick===480),
 byCommand:span[0].byCommand.map(({command},k)=>({command,intersection:span.filter(r=>r.byCommand[k].splitter!=null).length,
  narrow:span.filter(r=>r.byCommand[k].narrow!=null).length}))}
console.log(summary)
assert.equal(summary.firstRisk,588)
assert.equal(summary.frames,171)
assert.deepEqual(summary.byCommand.map(c=>c.intersection),[40,41,45])
assert.ok(Math.abs(result.margin+.24513286)<1e-7)
await writeFile('evidence/circle-predictions.json',JSON.stringify({summary,sample},null,2))
