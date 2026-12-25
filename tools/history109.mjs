import {inputs,historical,pairs} from './probes109.mjs'
import {guardedPreview,patchReason} from './guard109.mjs'
import {egoSize} from '../src/catalog.js'
import {verifyArc} from '../src/track-check.js'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const load=n=>JSON.parse(readFileSync('evidence/'+n+'.json'))
const evaluated=name=>{
 const {rows,hashes}=inputs(name)
 const {hashes:prior,results}=load('probes109-'+name)
 assert.deepEqual(prior,hashes)
 assert.equal(results.length,rows.length)
 return rows.map((r,i)=>({...r,...results[i]}))
}
function summary(all){
 const count=test=>all.filter(test).length
 const times=all.map(r=>r.ms).sort((a,b)=>a-b)
 const signals=count(r=>r.red),lights=count(r=>r.red&&r.still)
 const redProposals=all.filter(r=>r.red&&r.proposed)
 return {observations:all.length,signals,lights,proposals:count(r=>r.proposed),added:count(r=>r.applied),
  redProposals:redProposals.length,redAdd:count(r=>r.red&&r.applied),redThrottle:count(r=>r.red&&r.throttle>0),
  redStillThrottle:count(r=>r.red&&r.still&&r.throttle>0),activeBrake:count(r=>r.hold),
  redProposalsVetoedBySignal:redProposals.filter(r=>r.reason==='signal').length,
  medianMs:times[times.length>>1],p95Ms:times[Math.ceil(times.length*.95)-1]}
}
const sets=[],all=[],experiments=[]
for(const key of [...historical,...pairs]){
 const historic=historical.includes(key)
 const reference=historic?new Map(load(key).updated.frames.map(f=>[f.tick,f])):null
 const rows=evaluated(key)
 const decisions=[]
 const front=egoSize({model:historic?rows[0].model:'q4'})[2]/2
 const controller=guardedPreview(front)
 for(const {answer,ego,tick,probe,navigation,ms} of rows){
  const {cameraBrake:old,...plan}=answer.plan
  const raw={...verifyArc(plan.trajectory,ego.vx,plan.wheelbase_m,plan.tracker),plan}
  const before=old?.raw??answer
  assert.ok(Math.abs((before.originalThrottle??before.throttle)-raw.throttle)<1e-7)
  assert.ok(Math.abs(before.brake-raw.brake)<1e-7)
  const entry=controller(raw,ego,tick,probe,navigation.command)
  if(old)assert.deepEqual(entry.trace.heads,old.heads)
  const f=reference?.get(tick)
  if(historic)assert.equal(ego.vx,f.v)
  const red=historic&&f.color==='red'&&f.margin>=0&&f.promenade==null
  const {proposed,reason,applied,throttle,trace}=entry
  assert.ok(!applied||throttle>raw.throttle&&entry.brake===0&&raw.brake===0)
  assert.ok(entry.brake>=raw.brake)
  decisions.push({tick,red,still:ego.vx<.1,proposed,reason,applied,throttle,hold:trace.state.active,ms})
 }
 const report={key,...summary(decisions),extras:decisions.filter(r=>r.applied).map(r=>r.tick)}
 console.log(key,report.proposals,report.added,report.redProposals,report.redAdd,report.redStillThrottle)
 if(historic){all.push(...decisions);sets.push(report)}else experiments.push(report)
}
const totals=summary(all)
console.log(totals)
assert.equal(totals.observations,3474)
assert.equal(totals.redProposals,132)
const obstacles=evaluated('obstacles109-'+(process.argv.includes('--installed')?'installed':'stage'))
const rows=obstacles.map(({path,sha,pose,model,gap,offset,light,probe})=>({path,sha,pose,model,gap,offset,light,reason:patchReason(probe)}))
const obstaclesSummary={obstacles:rows.filter(r=>r.model).length,accepted:rows.filter(r=>r.model&&r.reason==='supported').length,
 rejectedEmpty:rows.filter(r=>!r.model&&r.reason!=='supported').length}
console.log(obstaclesSummary)
writeFileSync('evidence/history109'+(process.argv.includes('--installed')?'-installed':'')+'.json',JSON.stringify({sets,totals,experiments,obstaclesSummary,rows},null,2))
