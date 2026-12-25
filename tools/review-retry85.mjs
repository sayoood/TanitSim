// Verify installed keyboard captures, fixture coverage and the instrumented model replay.
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {digest} from './cases.mjs'
const read=name=>readFile('evidence/'+name)
const doc=async name=>JSON.parse(await read(name+'.json'))
const version='TaniWorld 0.85.1'
const a=await doc('retry85-before'),b=await doc('retry85-verified')
assert.equal(a.build,'TaniWorld 0.85.0')
assert.equal(b.build,version)
assert.deepEqual(a.actions,b.actions)
for(const run of [a,b]){
 assert.equal(run.frames.length,306)
 assert.deepEqual(run.errors,[])
 assert.equal(run.frames.at(-1).gear,1)
 assert.equal(run.frames.at(-1).v,0)
 const at=t=>run.frames[(t-8340)/2]
 assert.equal(at(8486).contacts,1)
 assert.equal(at(8566).contacts,2)
 assert.equal(at(8566).gear,-1)
 assert.equal(at(8566).v,0)
 assert.equal(at(8886).metres-at(8826).metres,run.delta)
 assert.equal(at(8566).metres,at(8826).metres)
 assert.equal(at(8786).metres,at(8826).metres)
 for(const [i,f] of run.frames.entries()){
  assert.equal(f.tick,8340+i*2)
  assert.equal(f.guard,0)
  assert.equal(f.model,'q4')
  assert.deepEqual(f.held,a.frames[i].held)
  if(f.tick<=8786)for(const k of ['x','z','v','h','steer','gear','throttle','metres','contacts'])assert.equal(f[k],a.frames[i][k])
  if(f.tick>=8786&&f.tick<=8826){
   assert.equal(f.throttle,0)
   assert.ok(Math.abs(f.steer-run.frames[i-1].steer)<=1.55/30+1e-10)
   for(const k of ['x','z','v','h','gear','metres'])assert.equal(f[k],at(8786)[k])
  }
 }
}
assert.equal(a.delta,0)
assert.ok(b.delta>2)
assert.equal(a.frames.at(-1).contacts,3)
assert.equal(b.frames.at(-1).contacts,2)
assert.match(b.frames.find(f=>f.tick===8566).status,/Release accelerator.*Hold Z/)
assert.match(b.frames.find(f=>f.tick===8786).status,/Hold Z/)
assert.match(b.frames.find(f=>f.tick===8826).status,/to back up/)
const video=await doc('retry85-video')
assert.equal(digest(await read('TaniWorld-retry85.mp4')),video.sha256)
assert.equal(+video.info.nb_read_frames,306)
assert.deepEqual(video.input,[a.sha256,b.sha256])
const sweep=await doc('second85'),interim=await doc('second85-interim')
assert.equal(sweep.build,version)
const wanted=[]
for(const kind of ['brake','coast']){
 const d=await doc('sweep83-'+kind+'-after')
 for(const v of d.results)if(v.hint?.includes('Hold'))wanted.push({kind,...v})
}
assert.equal(wanted.length,256)
for(const attempt of [sweep,interim]){
 assert.equal(attempt.rows.length,wanted.length)
 const counts={}
 for(const [i,r] of attempt.rows.entries()){
  for(const field of ['kind','first','brake','begin','duration','hint'])assert.equal(r[field],wanted[i][field])
  counts[r.status]=(counts[r.status]||0)+1
  assert.ok(r.contacts>r.before)
  if(r.status==='clear'){
   assert.ok(r.retreat>2)
   assert.match(r.ready,/to back up/)
  }
 }
 assert.deepEqual(counts,attempt.counts)
}
assert.equal(sweep.counts.clear,256)
assert.equal(interim.counts.clear,240)
const existing=await doc('arrows85'),updated=await doc('repeat85')
assert.equal(updated.build,version)
assert.deepEqual(updated.errors,[])
assert.deepEqual(updated.results,existing.results)
assert.deepEqual(updated.prompts,existing.prompts)
const stages=await doc('stages85'),audit=await doc('stone85-rain-review')
const trace=await read('stone85-rain-trace.jsonl')
assert.equal(digest(trace),audit.traceSHA256)
assert.equal(stages.engine,audit.engine.engine_sha256)
assert.equal(stages.checkpoint,audit.engine.checkpoint)
const log=trace.toString().trim().split(/\r?\n/).map(x=>JSON.parse(x))
assert.equal(stages.rows.length,301)
for(const [i,r] of stages.rows.entries()){
 assert.equal(r.tick,i*6)
 assert.equal(r.sha,log[i].sha)
 assert.ok([r.vision,r.planner,r.rest,r.prep].every(n=>Number.isFinite(n)&&n>0))
 assert.ok(Math.abs(r.vision+r.planner+r.prep+r.rest-r.total)<1e-6)
}
const pct=f=>[.5,.95].map(q=>+stages.rows.map(f).sort((a,b)=>a-b)[Math.ceil(stages.rows.length*q)-1].toFixed(3))
const timers=Object.fromEntries(['total','prep','vision','planner','rest'].map(k=>[k,pct(r=>r[k])]))
const summary={version,firstAttempt:b.frames.find(f=>f.tick===8566).metres-b.frames.find(f=>f.tick===8506).metres,
 prior:a.delta,retry:b.delta,angle:b.frames.find(f=>f.tick===8826).steer,frames:b.frames.length,
 previousStates:updated.results.reduce((n,x)=>n+x.rows.length,0),
 priorSweep:interim.counts,finalSweep:sweep.counts,align:sweep.rows.filter(r=>r.next.includes('Hold Z')).length,
 timers,visionFactorFor100ms:pct(r=>r.vision/(100-r.total+r.vision)),hashes:stages.rows.length}
console.log(summary)
if(process.argv.includes('--write'))await writeFile('evidence/summary-retry85.json',JSON.stringify(summary,null,2))
else assert.deepEqual(await doc('summary-retry85'),summary)
