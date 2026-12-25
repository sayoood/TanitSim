// Independent geometry is used only after the drives finish. This module
// must never be imported by a controller, bridge or renderer.
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {zc,roadHalf} from '../src/round.js'
import {rearOffset} from '../src/catalog.js'
import assert from 'node:assert/strict'
const get=n=>JSON.parse(readFileSync('evidence/'+n+'.json'))
const sha=b=>createHash('sha256').update(b).digest('hex')
const samples=process.argv.slice(2)
const reports=[],series=new Map(),edges=roadHalf-.218
const digest=values=>{
 if(!values.length)return null
 const v=values.map(Math.abs).sort((a,b)=>a-b),n=v.length
 return {n,median:(v[(n-1)>>1]+v[n>>1])*.5,p95:v[Math.ceil(n*.95)-1],max:v.at(-1)}
}
const offset=rearOffset({model:'q4'})
assert.equal(offset,1.324)
for(const trial of samples){
 assert.match(trial,/^[a-z]+-(stage|installed)$/)
 const result=get('review108-'+trial)
 assert.equal(result.length,2)
 const entries=[]
 for(const [index,test] of result.entries()){
  const source='drive108-'+trial+'-'+test.name
  const run=get(source)
  assert.equal(sha(readFileSync('evidence/'+source+'.zip')),test.digest)
  assert.deepEqual(run.experiment.variant,trial.split('-')[0])
  assert.equal(run.hour,index?21.5:14.2)
  assert.equal(run.lateral||run.assisted||run.branch,false)
  assert.equal(run.rows.length,test.count)
  const rows=run.rows
  const laneError=[],angleError=[],widthError=[]
  let considered=0,painted=0,heading=0,throttle=0,firstAssist=null
  for(const [i,row] of rows.entries()){
   const pose=i?rows[i-1].states.at(-1):run.initial
   assert.equal(pose.tick,row.tick)
   const {answer:a}=row
   assert.ok(!a.route_selection&&!row.navigation.polyline)
   if(Math.abs((a.prePaintSteer??a.steer)-(a.arcSteer??a.steer))>1e-7)heading++
   if(Math.abs((a.prePaintSteer??a.steer)-a.steer)>1e-7){
    painted++
    firstAssist??=i
   }
   if(a.temporal?.applied)throttle++
   if(!test.camera||pose.x> -42||pose.x< -132||Math.abs(pose.h+Math.PI/2)>.35)continue
   considered++
   if(!a.lane)continue
   // Mill Road runs west. Stripe centres lie at zc and zc-3.882.
   // The sensor fits the midpoint of these stripes. The surveyed pilot
   // line is offset from it, so route error is a different quantity.
   const {z,h}=pose,s=Math.sin(h),c=Math.cos(h)
   const rearZ=z+offset*c,targetZ=zc-edges/2
   const target=(rearZ-8*c-targetZ)/s
   laneError.push(a.lane.left_m+8*a.lane.slope-target)
   angleError.push((Math.atan(a.lane.slope)-Math.atan(-c/s))*180/Math.PI)
   widthError.push(a.lane.width_m-edges/Math.abs(s))
  }
  assert.equal(throttle,test.adjustments??0)
  assert.equal(painted,test.camera?.used??0)
  const obj={trial,source,hour:run.hour,decisions:rows.length,seconds:test.seconds,firstAssist,heading,painted,throttle,
   peak:test.peak,contacts:run.end.contacts,status:run.end.status,remaining:run.end.remaining,medianMs:test.median_ms,
   p95Ms:test.p95_ms,cycleMs:test.timing.totalMs.median,under100:test.under100,
   straight:{considered,detected:laneError.length,centerAt8m:digest(laneError),angleDegrees:digest(angleError),width:digest(widthError)}}
  entries.push(obj)
  series.set(trial+index,rows)
  console.log(trial,index,test.count,run.end.status,heading,painted,throttle,considered,laneError.length,obj.straight.centerAt8m)
 }
 reports.push(...entries)
}
const comparisons=[]
for(const [a,b] of [['preview-stage','paint-stage'],['paint-stage','paint-installed'],['paint-installed','vision-installed'],['both-stage','yaw-installed'],['paint-installed','mill-installed']]){
 if(!samples.includes(a)||!samples.includes(b))continue
 for(const index of [0,1]){
  const l=series.get(a+index),r=series.get(b+index)
  const first=fn=>{
   const n=Math.min(l.length,r.length)
   for(let i=0;i<n;i++)if(fn(l[i],r[i]))return l[i].tick
   return null
  }
  comparisons.push({a,b,hour:index?21.5:14.2,overlap:Math.min(l.length,r.length),
   image:first((u,v)=>Object.keys(u.sha).some(k=>u.sha[k]!==v.sha[k])),
   nav:first((u,v)=>u.navigation.command!==v.navigation.command),
   candidate:first((u,v)=>u.answer.plan.index!==v.answer.plan.index),
   control:first((u,v)=>['steer','throttle','brake'].some(k=>Math.abs(u.answer[k]-v.answer[k])>1e-7)),
   pose:first((u,v)=>['x','z','v','h','steer'].some(k=>Math.abs(u.states.at(-1)[k]-v.states.at(-1)[k])>1e-7))})
 }
}
if(!samples.length)throw Error('Provide trial names')
const audit={reports,comparisons}
if(samples.length===8){
 const labels=readFileSync('evidence/labels108.jsonl')
 const meta=get('episodes108')
 assert.equal(sha(labels),meta.sha256)
 const records=labels.toString().trim().split('\n').map(s=>JSON.parse(s))
 assert.equal(records.length,meta.rows)
 assert.equal(meta.episodes.length,reports.length)
 assert.equal(meta.rows,reports.reduce((n,r)=>n+r.decisions,0))
 for(const item of reports){
  const rows=records.filter(r=>r.archive===item.source+'.zip')
  assert.equal(rows.length,item.decisions)
  assert.equal(rows.filter(r=>r.tactical.lane_adjusted).length,item.painted)
  assert.equal(rows.filter(r=>r.tactical.yaw_adjusted).length,item.heading)
  assert.equal(rows.filter(r=>r.operational.throttle_source==='preview').length,item.throttle)
  assert.ok(rows.every(r=>Object.keys(r.cameras).length===4&&r.operational.controls.brake===r.operational.raw_controls.brake))
 }
 audit.labels={sha256:meta.sha256,decisions:meta.rows,images:4*meta.rows}
 writeFileSync('evidence/audit108.json',JSON.stringify(audit,null,2))
}
console.log(comparisons)
