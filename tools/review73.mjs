// Independent recomputation from raw controls and paths. No Python or GPU needed.
import assert from 'node:assert/strict'
import {readFile, writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {unzipSync,strFromU8} from 'fflate'
const sha = data => createHash('sha256').update(data).digest('hex')
const read = f => readFile('evidence/'+f)
const base = await read('native73.json'), candidate = await read('cadence73.json')
const ref = JSON.parse(base), trial = JSON.parse(candidate)
const guardData=await read('guard73.json'),guard=JSON.parse(guardData)
assert.equal(guard.reference,sha(base))
assert.equal(guard.graph,sha(candidate))
assert.equal(guard.rows.length,224)
const arms = ['graph','pairs','front','alternate']
const decisionData=await read('decision73.json'), decision=JSON.parse(decisionData)
const prevData=await read('pair70.json')
assert.deepEqual(decision.inputs,{'native73.json':sha(base),'cadence73.json':sha(candidate),'pair70.json':sha(prevData)})
const modes = [...arms,'review','decision']
assert.equal(sha(base),trial.reference)
assert.equal(ref.checkpoint,trial.checkpoint)
assert.equal(ref.tracker,trial.tracker)
assert.deepEqual(trial.cameras,['CAM_F0','CAM_L0','CAM_R0','CAM_B0'])
assert.equal(ref.rows.length,224)
assert.equal(trial.rows.length,224)
const action = a => a[1]>0?'power':a[2]>0?'brake':'coast'
function difference(a,b) {
 assert.equal(a.path.length,20)
 assert.equal(b.path.length,20)
 for (const q of [a,b]) {
  assert.equal(q.controls.length,3)
  assert.ok([q.index,q.value,...q.controls,...q.path.flat()].every(Number.isFinite))
  assert.match(q.sha256,/^[a-f0-9]{64}$/)
 }
 const d=a.path.map(([x,y],j)=>Math.hypot(x-b.path[j][0],y-b.path[j][1]))
 const delta=a.controls.map((x,j)=>Math.abs(x-b.controls[j]))
 return {winner:a.index===b.index,action:action(a.controls)===action(b.controls),
  steerSign:Math.sign(a.controls[0])===Math.sign(b.controls[0]),raw:a.sha256===b.sha256,
  exact:Math.max(...delta)===0,maxControl:Math.max(...delta),maxSteer:delta[0],
  peak:Math.max(...d),mean:d.reduce((x,y)=>x+y)/d.length}
}
function validateDecision(row,native,graph){
 const {audit:a,state}=row
 assert.equal(a.first,graph.index)
 let rerun=a.gap<=decision.small
 if(!rerun&&a.gap<=decision.review){
  const [x,y]=a.controls
  assert.deepEqual(x,graph.controls)
  rerun=x[0]*y[0]<0||action(x)!==action(y)||x.some((v,i)=>Math.abs(v-y[i])>=decision.delta)
 }else assert.equal(a.controls.length,0)
 assert.equal(a.triggered,rerun)
 const target=rerun?native:graph
 for(const k of ['sha256','path','index','controls','value'])assert.deepEqual(state[k],target[k])
 return {...state,age:[0,0,0,0],triggered:rerun,margin:a.gap}
}
function quantile(values,f) {
 const a=[...values].sort((a,b)=>a-b),k=(a.length-1)*f,i=Math.floor(k)
 return a[i]+(a[Math.ceil(k)]-a[i])*(k-i)
}
function timing(a) {
 assert.ok(a.length&&a.every(ms=>Number.isFinite(ms)&&ms>0))
 return {n:a.length,p50:quantile(a,.5),p95:quantile(a,.95),max:Math.max(...a),under:a.filter(x=>x<100).length}
}
function score(rows,key,anchor='native'){
 const diffs=rows.map(r=>difference(r[anchor],r[key]))
 const get=k=>diffs.map(d=>d[k])
 return {...timing(rows.map(r=>r[key].ms)),...Object.fromEntries(
 ['winner','action','steerSign','raw','exact'].map(k=>[k,get(k).filter(Boolean).length])),
  maxControl:Math.max(...get('maxControl')),maxSteer:Math.max(...get('maxSteer')),
  meanXY:get('mean').reduce((x,y)=>x+y)/rows.length, p95XY:quantile(get('peak'),.95),
  maxXY:Math.max(...get('peak'))}
}
const names=['turn','follow','signal','bends','circle','unmarked','q4']
const rows=[], images=[], sources={}
for(const name of names){
 const files=JSON.parse(await read('quick54-'+name+'.json')).updated.files
 const frames=[]
 for(const file of files){
  assert.match(file.path,/^evidence\/[a-zA-Z0-9_.-]+\.zip$/)
  const data=await readFile(file.path)
  assert.equal(sha(data),file.sha256)
  const m=JSON.parse(strFromU8(unzipSync(data,{filter:f=>f.name==='manifest.json'})['manifest.json']))
  assert.equal(m.config.refeMode,'feedback')
  assert.deepEqual(m.rig.map(c=>c.name),trial.cameras)
  for(const a of m.frames)if(a.result)frames.push({...a,file})
 }
 const peak=frames.reduce((p,a,i)=>Math.abs(a.ego.yaw)>Math.abs(frames[p].ego.yaw)?i:p,0)
 const start=Math.max(0,Math.min(frames.length-32,peak-16))
 const chosen=frames.slice(start,start+32)
 const jpg=new Map()
 for(const f of new Set(chosen.map(a=>a.file))){
  const target=new Set(chosen.filter(a=>a.file===f).map(a=>a.paths.CAM_F0))
  const bytes=await readFile(f.path)
  assert.equal(sha(bytes),f.sha256)
  const entries=unzipSync(bytes,{filter:z=>target.has(z.name)})
  for(const a of chosen.filter(a=>a.file===f)){
   const image=Buffer.from(entries[a.paths.CAM_F0])
   assert.equal(image.readUInt16BE(),0xffd8)
   jpg.set(a.tick,image)
  }
 }
 sources[name]={first:chosen[0].tick,peak:frames[peak].tick,last:chosen.at(-1).tick}
 const stamps={front:[0,0,0,0],alternate:[0,0,0,0]}
 for(const [i,a] of chosen.entries()){
  const idx=rows.length,{native,...meta}=ref.rows[idx]
  const {result,order,...actual}=trial.rows[idx]
  assert.deepEqual(meta,actual)
  assert.deepEqual([meta.name,meta.source,meta.tick,meta.us,meta.speed,meta.command,meta.peak,meta.yaw_rate],
    [name,a.file.sha256,a.tick,a.t_us,a.ego.v,a.nav.command,start+i===peak,-a.ego.yaw||0])
  assert.equal(a.tick,chosen[0].tick+i*6)
  assert.equal(a.t_us,chosen[0].t_us+i*100000)
  assert.deepEqual(order,[...arms.slice(idx%4),...arms.slice(0,idx%4)])
  if(i===0) assert.equal(new Set(arms.slice(1).map(k=>result[k].sha256)).size,1)
  else {
   stamps.front[0]=i
   stamps.front[1+((i-1)%3)]=i
   for(const j of i%2?[0,3]:[1,2])stamps.alternate[j]=i
  }
  const {audit,state,delta,ms,...log}=guard.rows[idx]
  assert.deepEqual(log,meta)
  assert.equal(audit.triggered,audit.margin<=guard.margin)
  assert.equal(audit.mixed_index,result.graph.index)
  const expected=audit.triggered?native:result.graph
  for(const k of ['sha256','path','index','controls','value'])assert.deepEqual(state[k],expected[k])
  const d=decision.rows[idx]
  assert.equal(d.group,'sequence')
  for(const [k,v] of Object.entries(meta))assert.equal(d[k],v)
  assert.equal(d.audit.gap,audit.margin)
  result.decision=validateDecision(d,native,result.graph)
  result.review={...state,ms,age:[0,0,0,0],triggered:audit.triggered,margin:audit.margin}
  for(const k of modes){
   const ages=stamps[k]?.map(x=>100*(i-x))??[0,0,0,0]
   assert.deepEqual(result[k].age,ages)
  }
  rows.push({...meta,i,native,...result})
  images.push(jpg.get(a.tick).toString('base64'))
 }
}

const report={sources,inputs:{native:sha(base),trial:sha(candidate)},native:timing(rows.map(r=>r.native.ms))}
for(const k of modes){
 const steady=rows.filter(r=>r.i)
 report[k]={all:score(rows,k),ongoing:score(steady,k),initial:timing(rows.filter(r=>!r.i).map(r=>r[k].ms)),
  byName:Object.fromEntries(names.map(n=>[n,score(rows.filter(r=>r.name===n),k)]))}
 if(k==='front'||k==='alternate')report[k].vsFreshPair=score(steady,k,'pairs')
 const missed=rows.filter(r=>r[k].index!==r.native.index)
 report[k].changed=missed.map(r=>[r.name,r.tick])
}
report.inputs.review=sha(guardData)
report.review.reruns=rows.filter(r=>r.review.triggered).map(r=>[r.name,r.tick,r.review.margin,r.review.ms])
report.review.fallback=timing(report.review.reruns.map(r=>r[3]))
report.inputs.decision=sha(decisionData)
report.decision.reruns=rows.filter(r=>r.decision.triggered).map(r=>[r.name,r.tick,r.decision.margin,r.decision.ms])
report.decision.fallback=timing(report.decision.reruns.map(r=>r[3]))
const prev=JSON.parse(prevData).rows.filter(a=>!rows.some(r=>r.tick===a.tick&&r.source===a.source))
assert.equal(decision.rows.length,224+prev.length)
const other=prev.map(({reference:native,deployed:graph,source,tick},i)=>{
 const d=decision.rows[224+i]
 assert.deepEqual([d.group,d.source,d.tick],['other',source,tick])
 return {native,graph,decision:validateDecision(d,native,graph)}
})
report.other={graph:score(other,'graph'),decision:score(other,'decision')}
await writeFile('evidence/review73.json',JSON.stringify(report,null,2))
console.table(Object.fromEntries(modes.map(k=>[k,report[k].all])))
const html=await readFile('tools/compare73.html','utf8')
const data=JSON.stringify({rows,modes,names,report,images}).replaceAll('<','\\u003c')
assert(html.includes('/*DATA*/'))
await writeFile('evidence/TaniWorld-compare73.html',html.replace('/*DATA*/',()=>data))
