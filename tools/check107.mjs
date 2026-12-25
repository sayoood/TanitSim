// Independent check of labels, graph decisions and estimated cost of selective native execution.
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const read=name=>readFileSync('evidence/'+name)
const digest=name=>createHash('sha256').update(read(name)).digest('hex')
const json=name=>JSON.parse(read(name+'.json'))
const rows=read('labels107.jsonl').toString().trim().split('\n').map(s=>JSON.parse(s))
const episodes=json('episodes107'),film=json('Orchard-Loop-107')
assert.equal(episodes.sha256,digest('labels107.jsonl'))
assert.equal(film.sha256,digest('Orchard-Loop-107.mp4'))
assert.equal(rows.length,episodes.rows)
assert.equal(episodes.episodes.length,4)
const packets=new Set(),counts={},summaries=[]
const close=(a,b)=>assert.ok(Number.isFinite(a-b)&&Math.abs(a-b)<1e-7,a+' != '+b)
for(const [i,episode] of episodes.episodes.entries()){
 const selected=rows.filter(row=>row.episode===episode.name)
 assert.equal(selected.length,episode.decisions)
 const run=json(selected[0].archive.slice(0,-4))
 assert.equal(episode.sha256,film.chapters[i>>1].files[i%2])
 assert.deepEqual(run.end,episode.terminal)
 const valid=[]
 let boosts=0
 for(const [j,row] of selected.entries()){
  const source=run.rows[j],plan=source.answer.plan
  assert.equal(row.tick,source.tick)
  assert.equal(row.build,run.build)
  assert.deepEqual(row.timing,source.timing)
  packets.add(row.packetId)
  assert.equal(row.strategic.command,source.navigation.command)
  assert.equal(row.tactical.steering_source,run.lateral?'route':'model')
  const {controls,raw_controls,throttle_source}=row.operational
  for(const key of ['brake','steer','throttle'])assert.equal(controls[key],source.answer[key])
  if(run.temporal){
   assert.equal(raw_controls.steer,source.answer.arcSteer)
   assert.equal(raw_controls.throttle,source.answer.originalThrottle)
   assert.equal(throttle_source==='preview',controls.throttle>raw_controls.throttle)
   boosts+=Number(throttle_source==='preview')
  }else assert.deepEqual(controls,raw_controls)
  const l=row.labels
  counts[l.event_4s]=(counts[l.event_4s]??0)+1
  assert.deepEqual(l.predicted_xyh_200ms,plan.trajectory)
  for(let k=0;k<20;k++){
   const point=l.actual_xyh_200ms[k]
   assert.equal(l.valid[k],source.tick+(k+1)*12<=run.end.tick)
   if(l.valid[k]){
    const [x,y]=point,[a,b]=plan.trajectory[k]
    close(Math.hypot(a-x,b-y),l.forecast_residual_m[k])
    if(k===19)valid.push(l.forecast_residual_m[k])
   }else{
    assert.equal(point,null)
    assert.equal(l.forecast_residual_m[k],null)
   }
  }
 }
 summaries.push({name:episode.name,decisions:selected.length,boosts,full_windows:valid.length,
  mean_endpoint_difference_m:valid.length?valid.reduce((s,n)=>s+n,0)/valid.length:null})
}
assert.deepEqual(counts,episodes.counts)
const guard=json('guard73'),native=json('native73'),cadence=json('cadence73'),recent=json('margin107')
assert.equal(guard.reference,digest('native73.json'))
assert.equal(guard.graph,digest('cadence73.json'))
assert.equal(recent.source,digest('review107-raw.json'))
assert.equal(cadence.graph,recent.engine)
assert.equal(native.checkpoint,recent.checkpoint)
assert.equal(native.tracker,recent.tracker)
const archived=guard.rows.map(({audit,name,tick},i)=>{
 const v=native.rows[i],w=cadence.rows[i]
 assert.deepEqual([v.name,v.tick,w.name,w.tick],[name,tick,name,tick])
 assert.equal(w.result.graph.index,audit.mixed_index)
 return {name,tick,native:v.native,graph:{...w.result.graph,margin:audit.margin}}
})
function study(batch){
 return [null,.0001,.0002,.0005,.001,.002,.005].map(threshold=>{
  let reruns=0,ms=0,maxPath=0,maxControl=0,exact=0
  const misses=[]
  for(const {graph,native,name,tick} of batch){
   assert.ok(Number.isFinite(graph.margin)&&graph.margin>=0)
   const fallback=threshold!==null&&graph.margin<=threshold
   const chosen=fallback?native:graph
   reruns+=Number(fallback)
   ms+=graph.ms+(fallback?native.ms:0)
   if(chosen.index!==native.index)misses.push([name,tick])
   if(chosen.sha256===native.sha256)exact++
   for(const [j,[x,y]] of chosen.path.entries())maxPath=Math.max(maxPath,Math.hypot(x-native.path[j][0],y-native.path[j][1]))
   for(const [j,v] of chosen.controls.entries())maxControl=Math.max(maxControl,Math.abs(v-native.controls[j]))
  }
  return {threshold,n:batch.length,reruns,exact,misses,maxPath,maxControl,estimatedMeanMs:ms/batch.length}
 })
}
const original=study(archived),current=study(recent.rows)
for(const [i,row] of current.entries()){
 const r=recent.estimates[i]
 assert.deepEqual(row.misses,r.different_index)
 assert.equal(row.reruns,r.reruns)
 close(row.maxPath,r.max_path_delta_m)
 close(row.maxControl,r.worst_control)
 close(row.estimatedMeanMs,r.mean_estimate_ms)
}
const report={decisions:rows.length,packets:packets.size,counts,summaries,original,current}
console.log(report.decisions,report.packets,summaries)
for(const batch of [original,current])console.table(batch.map(t=>[t.threshold,t.reruns,t.misses.length,t.maxPath.toFixed(5),t.estimatedMeanMs.toFixed(2)]))
writeFileSync('evidence/check107.json',JSON.stringify(report,null,2)+'\n')
