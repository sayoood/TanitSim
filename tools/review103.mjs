import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {unzipSync} from '../vendor/fflate.js'
import {beginTrip} from '../src/navigator.js'
import {step,pilot} from '../src/sim.js'
import {localPose} from '../src/labels.js'
const read=f=>readFileSync('evidence/'+f)
const json=f=>JSON.parse(read(f+'.json'))
const sha=b=>createHash('sha256').update(b).digest('hex')
const turns=json('turns103'),res=json('orchard103-responses')
function verify(name,report){
 const data=read(name+'.zip')
 assert.equal(report.source,sha(data))
 const zip=unzipSync(data),m=json(name)
 assert.deepEqual(JSON.parse(new TextDecoder().decode(zip['manifest.json'])),m)
 const rows=m.samples??m.rows
 assert.deepEqual(m.errors,[])
 assert.equal(Object.keys(zip).length,1+rows.length*4)
 for(const r of rows){
  assert.deepEqual(Object.keys(r.files).sort(),['CAM_B0','CAM_F0','CAM_L0','CAM_R0'])
  for(const f of Object.values(r.files))assert.equal(f.sha,sha(zip[f.path]))
  if(r.path)assert.equal(sha(readFileSync(r.path)),r.files.CAM_F0.sha)
 }
 return m
}
const j=verify('junction103-installed',turns),o=verify('orchard103-installed',res)
assert.equal(j.build,'TaniWorld 0.102.0')
assert.equal(o.build,'TaniWorld 0.103.0')
assert.equal(turns.model,res.model)
assert.equal(j.samples.length,40)
assert.equal(turns.rows.length,40)
assert.deepEqual(j.rig,o.rig)
assert.equal(o.rows.length,16)
assert.equal(o.repeated.length,8)
for(const item of o.repeated)assert.equal(new Set(item.identical).size,4)
for(const [i,t] of turns.rows.entries()){
 const r=j.samples[i]
 assert.deepEqual([t.origin,t.destination,t.tick,t.command,t.status],[r.from,r.to,r.tick,r.navigation.command,r.status])
 assert.ok(t.exact&&t.index_match&&!r.contacts)
 for(const key of ['path','logits','control','index'])assert.equal(t.stock[key],t.fused[key])
 assert.equal(t.trt.index,t.stock.index)
 assert.equal(t.waypoint_m.length,20)
 assert.equal(t.max_m,Math.max(...t.waypoint_m))
}
for(const mode of ['stock','fused','trt']){
 const times=turns.rows.map(r=>r[mode].ms).sort((a,b)=>a-b)
 const t=turns.summary[mode]
 assert.equal(t.median,(times[19]+times[20])/2)
 assert.equal(t.p95,times[37])
 assert.equal(t.under100,times.filter(x=>x<100).length)
}
const control=json('orchard103-repeat')
for(const [i,r] of res.rows.entries())for(const k of ['new','old'])for(const field of ['path','logits','control','index'])assert.equal(control.rows[i][k][field],r[k][field])
const interventions=json('exit103')
assert.equal(interventions.model,res.model)
assert.equal(interventions.source,res.source)
assert.equal(interventions.rows.length,4)
for(const trial of interventions.rows){
 const sample=res.rows.find(r=>r.tick===trial.tick&&r.hour===trial.hour)
 assert.equal(trial.tests.left.hash,sample.new.control)
 assert.equal(trial.native,sample.command)
}
const route=beginTrip(2,12,'pilot',j.cfg),poses=[]
while(route.tick<=1920){
 assert.equal(route.contacts,0)
 const {x,z,h,model}=route.ego
 assert.equal(model,'q4')
 poses.push({x,z,h,model})
 step(route,pilot(route))
}
const mean=a=>a.reduce((s,n)=>s+n,0)/a.length
const cases=res.rows.map((r,i)=>{
 const pair=o.rows.slice(i*2,i*2+2)
 const {tick,hour}=r,p=poses[tick]
 for(const [k,view] of pair.entries()){
  assert.equal(view.current,!!k)
  assert.equal(view.hour,hour)
  assert.equal(view.tick,tick)
  assert.equal(view.navigation.command,r.command)
  assert.ok(view.position.every((v,i)=>Math.abs(v-[p.x,p.z,p.h][i])<1e-8))
  for(const field of ['ego','navigation','position','t_us'])assert.deepEqual(view[field],pair[0][field])
 }
 const pilotXY=Array.from({length:20},(_,i)=>localPose(p,poses[tick+(i+1)*12]).slice(0,2))
 const errors=(a,b)=>a.map(([x,y],i)=>Math.hypot(x-b[i][0],y-b[i][1]))
 const summary=mode=>{
  const {trajectory,index}=r[mode],d=errors(trajectory,pilotXY)
  assert.equal(d.length,20)
  return {trajectory,index,ade:mean(d),fde:d[19]}
 }
 const delta=errors(r.old.trajectory,r.new.trajectory)
 assert.ok(Math.abs(Math.max(...delta)-r.max_m)<1e-8)
 return {tick,hour,command:r.command,before:summary('old'),after:summary('new'),pilotXY,change:r.max_m,peak:delta.indexOf(Math.max(...delta))+1}
})
const report={checkedJpegs:224,repeatImages:32,repeatPredictions:16,model:res.model,cases}
for(const mode of ['before','after'])report[mode]={ade:mean(cases.map(s=>s[mode].ade)),fde:mean(cases.map(s=>s[mode].fde))}
console.log(report.before,report.after)
console.table(cases.map(s=>[s.tick,s.hour,s.peak,...[s.before.ade,s.after.ade,s.before.fde,s.after.fde].map(a=>a.toFixed(3))]))
writeFileSync('evidence/review103.json',JSON.stringify(report,null,2))

writeFileSync('docs/orchard-data.js','const orchardCases='+JSON.stringify(cases)+'\n')
