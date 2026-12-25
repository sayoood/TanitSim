// Independent JS check of tracker inputs, archived comparisons and local coordinates.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {pilot,step} from '../src/sim.js'
import {beginTrip} from '../src/navigator.js'
import {localPose} from '../src/labels.js'
import {verifyArc} from '../src/track-check.js'
const read=f=>readFileSync('evidence/'+f)
const json=f=>JSON.parse(read(f+'.json'))
const hash=f=>createHash('sha256').update(read(f)).digest('hex')
const near=(a,b)=>assert.ok(Number.isFinite(a-b)&&Math.abs(a-b)<1e-7,a+' != '+b)
const mean=a=>a.reduce((s,n)=>s+n,0)/a.length
const distance=(a,b)=>a.map(([x,y],i)=>Math.hypot(x-b[i][0],y-b[i][1]))
const result=json('infer107'),m=json('orchard107-installed'),origin=json('turns103')
assert.equal(result.checkpoint,origin.model)
assert.equal(result.engine,origin.engine)
assert.equal(result.tracker,'arc-ddc-v2')
for(const [f,digest] of Object.entries(result.sources))assert.equal(hash(f),digest)
const trajectory=beginTrip(2,12,'pilot',{egoModel:'q4',curbMode:'profile',refeMode:'feedback'})
const poses=[]
while(trajectory.tick<=1920){
 const {x,z,h,model}=trajectory.ego
 assert.equal(model,'q4')
 assert.equal(trajectory.contacts,0)
 poses.push({x,z,h,model})
 step(trajectory,pilot(trajectory))
}
const src=result.rows.filter(x=>x.kind==='scene'),repeat=result.rows.filter(x=>x.kind==='restart')
assert.equal(src.length,13)
assert.equal(repeat.length,11)
const clocks=new Map(['day','night'].map(t=>{
 const r=json('drive106-stage-'+t+'-new-branch-continuous')
 return [r.hour,r.rows]
}))
for(const r of result.rows){
 const row=r.kind==='scene'?m.rows.find(o=>o.tick===r.tick&&o.hour===r.hour):clocks.get(r.hour).find(o=>o.tick===r.tick)
 assert.equal(r.command,row.navigation.command)
 for(const engine of ['native','graph'])for(const d of Object.values(r[engine])){
  assert.ok(d.ms>0&&Number.isInteger(d.index)&&d.index>=0&&d.index<64)
  assert.match(d.sha256,/^[a-f0-9]{64}$/)
  assert.equal(d.path.length,20)
  assert.ok(d.path.every(p=>p.length===3&&p.every(Number.isFinite)))
  const ctrl=verifyArc(d.path,row.ego.vx,row.ego.wheelbase_m,result.tracker)
  ;['steer','throttle','brake'].forEach((key,i)=>near(ctrl[key],d.controls[i]))
 }
 for(const [a,b,x] of [[r.native.before,r.native.after,r.native_delta],[r.graph.before,r.graph.after,r.graph_delta],[r.native.after,r.graph.after,r.precision]]){
  assert.equal(a.index===b.index,x.index_same)
  assert.equal(a.sha256===b.sha256,x.raw_same)
  const d=distance(a.path,b.path)
  near(Math.max(...d),x.max_xy_m)
  near(Math.max(...a.controls.map((v,i)=>Math.abs(v-b.controls[i]))),x.max_control)
 }
}
const cases=src.map((r,i)=>{
 const {tick,hour,command}=r,p=poses[tick],a=m.rows[2*i],b=m.rows[2*i+1]
 for(const row of [a,b]){
  assert.deepEqual([tick,hour,command],[row.tick,row.hour,row.navigation.command])
  row.position.forEach((v,j)=>near(v,[p.x,p.z,p.h][j]))
 }
 assert.deepEqual([...r.changed].sort(),Object.keys(a.files).filter(cam=>a.files[cam].sha!==b.files[cam].sha).sort())
 const pilotXY=Array.from({length:20},(_,i)=>localPose(p,poses[tick+(i+1)*12]).slice(0,2))
 const item={tick,hour,command,pilotXY}
 for(const backend of ['native','graph'])for(const view of ['before','after']){
  const {index,path}=r[backend][view],d=distance(path,pilotXY)
  item[backend+'_'+view]={index,ade:mean(d),fde:d[19]}
 }
 return item
})
const stats={}
for(const key of ['native_before','native_after','graph_before','graph_after']){
 stats[key]={ade:mean(cases.map(r=>r[key].ade)),fde:mean(cases.map(r=>r[key].fde))}
}
const report={source:hash('infer107.json'),controls:result.rows.length*4,stats,cases}
console.table(stats)
console.table(cases.map(x=>[x.tick,x.hour,...Object.keys(stats).map(k=>x[k].fde.toFixed(3))]))
writeFileSync('evidence/paths107.json',JSON.stringify(report,null,2)+'\n')
