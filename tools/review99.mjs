// Independent acceptance check over the stored digests, controls, timings and archive.
import {createHash} from 'node:crypto'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {checkEngine,kernelDigest,adapterDigest,modelDigest} from '../src/engines.js'
import {unpack} from '../src/data.js'
const read=name=>JSON.parse(fs.readFileSync('evidence/'+name+'.json','utf8'))
const sha=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex')
const a=read('check99'),b=read('bench99'),h=read('verify99')
assert.equal(a.elements,756940800)
assert.equal(a.mismatches,0)
assert.equal(a.per_block.length,24)
for(const row of a.per_block)assert.deepEqual(row,[7884800,7884800,7884800,7884800])
assert.equal(sha('tools/vision99.cu'),kernelDigest)
assert.equal(sha('tools/vision99.py'),adapterDigest)
assert.equal(a.kernel,kernelDigest)
assert.equal(b.kernel,kernelDigest)
assert.equal(a.model,modelDigest)
assert.equal(b.model,modelDigest)
assert.equal(b.adapter,adapterDigest)
assert.equal(b.rows.length,42)
assert.equal(new Set(b.rows.map(r=>r.jpeg.join())).size,42)
for(const [i,r] of b.rows.entries()){
 assert.equal(r.jpeg.length,4)
 assert.equal(r.tag,i<21?'rear':'rain')
 assert.equal(r.tick,i<21?480+i*60:(i-21)*90)
 assert.equal(r.t_us,Math.round(r.tick*1e6/60))
 for(const key of ['path','logits','control']){
  assert.match(r.stock[key],/^[a-f0-9]{64}$/)
  assert.equal(r.stock[key],r.fused[key])
 }
 assert.equal(r.stock.index,r.fused.index)
}
for(const key of ['stock','fused']){
 const t=b.rows.map(r=>r[key].ms).sort((a,b)=>a-b)
 assert.ok(t.every(v=>Number.isFinite(v)&&v>0))
 assert.deepEqual(b.summary[key],{median:(t[20]+t[21])/2,p95:t[39],peak:Math.max(...b.rows.map(r=>r[key].peak)),under100:t.filter(x=>x<100).length})
}
assert.ok(b.summary.fused.peak<=b.summary.stock.peak)
assert.ok(b.summary.fused.p95<b.summary.stock.p95)
assert.deepEqual(h.rows.map(r=>r.command),['straight','right','left','unknown'])
assert.equal(h.unavailable,409)
assert.equal(h.available.default,'reference')
for(const row of h.rows){
 for(const mode of ['reference','fp32-fused']){
  const ans=row[mode].reply
  const p=ans.plan
  assert.equal(ans.tick,row.tick)
  checkEngine(mode,p,Math.round(row.tick*1e6/60))
  for(const k of ['steer','brake','throttle'])assert.equal(ans[k],row.reference.reply[k])
  for(const k of ['index','predicted_score','trajectory','tracker','wheelbase_m','ddc'])assert.deepEqual(p[k],row.reference.reply.plan[k])
 }
}
console.log('Sampled parity 42/42, commands 4/4. Peak and p95 checks passed.',b.summary)
if(!process.argv.includes('--offline')){
 const run=read('fusion99-'+(process.argv.includes('--stage')?'stage':'installed'))
 assert.deepEqual(run.errors,[])
 assert.equal(run.files.length,1)
 const file=run.files[0]
 assert.equal(sha(file.path),file.sha256)
 const {meta}=await unpack(new Blob([fs.readFileSync(file.path)]))
 assert.equal(meta.engine,'fp32-fused')
 assert.equal(meta.syncTicks,6)
 assert.equal(meta.variants.ego,'q4')
 const decisions=meta.frames.filter(r=>r.result)
 if(!process.argv.includes('--stage')){
  const replay=read('recheck99')
  assert.equal(replay.source,file.sha256)
  assert.equal(replay.rows.length,decisions.length)
  for(const [i,{tick,native}] of replay.rows.entries()){
   const actual=decisions[i].result
   assert.equal(tick,actual.tick)
   assert.equal(native.plan.profile,'reference')
   for(const k of ['steer','brake','throttle'])assert.equal(native[k],actual[k])
   for(const k of ['index','trajectory','predicted_score','ddc','tracker','wheelbase_m'])assert.deepEqual(native.plan[k],actual.plan[k])
  }
 }
 assert.equal(decisions.length,31)
 for(const [i,r] of decisions.entries()){
  assert.equal(r.tick,6*i)
  checkEngine(meta.engine,r.result.plan,i*100000)
  assert.equal(r.result.plan.index,run.info.choices[i])
 }
 assert.ok(run.info.metres>0&&run.info.replay>0)
 console.log('Synchronized browser run',run.info.decisions,run.info.metres,run.info.contacts,run.info.replay)
}
