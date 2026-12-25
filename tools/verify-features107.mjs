import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const read=name=>readFileSync('evidence/'+name)
const digest=name=>createHash('sha256').update(read(name)).digest('hex')
const json=name=>JSON.parse(read(name+'.json'))
const feature=json('features107'),review=json('selective107')
for(const [name,sha] of Object.entries({...feature.data,...review.sources}))assert.equal(digest(name),sha)
const infer=json('infer107'),now=json('margin107'),old=json('native73'),cadence=json('cadence73'),extra=json('pair70')
assert.equal(review.engine,feature.engine)
assert.equal(review.engine,now.engine)
assert.equal(review.checkpoint,feature.checkpoint)
assert.equal(review.checkpoint,old.checkpoint)
assert.equal(review.tracker,old.tracker)
assert.equal(review.threshold,.002)
const keyed=new Map()
function register(group,name,tick,source,native,graph){
 const key=JSON.stringify([group,name,tick,source])
 assert.ok(!keyed.has(key))
 keyed.set(key,{native,graph})
}
for(const v of now.rows)register('orchard',v.name,v.tick,null,v.native,v.graph)
for(const [i,v] of old.rows.entries())register('sequence',v.name,v.tick,v.source,v.native,cadence.rows[i].result.graph)
for(const v of extra.rows){
 if(old.rows.some(q=>q.source===v.source&&q.tick===v.tick))continue
 register('other',v.scenario,v.tick,v.source,v.reference,v.deployed)
}
assert.equal(keyed.size,454)
assert.equal(feature.rows.length,8)
for(const v of feature.rows){
 const ref=v.name==='day-pilot'?infer.rows.find(q=>q.tick===v.tick&&q.hour===14.2):
   now.rows.find(q=>q.tick===v.tick&&q.name===v.name)
 assert.equal(v.cases.length,16)
 assert.equal(v.cases[0].sha256,(ref.graph.after??ref.graph).sha256)
 assert.equal(v.cases[15].sha256,(ref.native.after??ref.native).sha256)
 for(const [i,test] of v.cases.entries()){
  assert.equal(test.mask,i)
  assert.deepEqual(test.native_views,feature.order.filter((_,k)=>i&(1<<k)))
  assert.equal(test.matches,test.index===v.native)
 }
}
const close=(a,b)=>assert.ok(Number.isFinite(a-b)&&Math.abs(a-b)<1e-8,a+' != '+b)
function compare(a,b,x){
 assert.equal(a.index===b.index,x.index_same)
 assert.equal(a.sha256===b.sha256,x.raw_same)
 assert.equal(a.path.length,20)
 assert.equal(b.path.length,20)
 close(Math.max(...a.path.map(([u,v],i)=>Math.hypot(u-b.path[i][0],v-b.path[i][1]))),x.max_xy_m)
 close(Math.max(...a.controls.map((v,i)=>Math.abs(v-b.controls[i]))),x.max_control)
}
for(const v of review.rows){
 const key=JSON.stringify([v.group,v.name,v.tick,v.source])
 const {native,graph}=keyed.get(key)
 keyed.delete(key)
 assert.equal(native.index,v.native)
 assert.equal(graph.sha256,v.graph_hash)
 assert.equal(v.reviewed,v.gap<=review.threshold)
 if(!v.reviewed)assert.equal(v.result.sha256,graph.sha256)
 compare(native,graph,v.before)
 compare(native,v.result,v.after)
}
assert.equal(keyed.size,0)
function stats(rows){
 const times=rows.map(v=>v.ms).sort((a,b)=>a-b),n=times.length
 const pct=q=>{const k=(n-1)*q,i=Math.floor(k);return times[i]+(k-i)*(times[Math.ceil(k)]-times[i])}
 return {n,reviewed:rows.filter(v=>v.reviewed).length,median_ms:pct(.5),p95_ms:pct(.95),mean_ms:times.reduce((x,y)=>x+y)/n,
  under100:times.filter(t=>t<100).length,graph_changes:rows.filter(v=>!v.before.index_same).length,
  changes:rows.filter(v=>!v.after.index_same).length,exact:rows.filter(v=>v.after.raw_same).length,
  peak_m:Math.max(...rows.map(v=>v.after.max_xy_m)),max_control:Math.max(...rows.map(v=>v.after.max_control))}
}
for(const [group,expected] of Object.entries(review.groups)){
 const actual=stats(review.rows.filter(r=>r.group===group))
 for(const [k,v] of Object.entries(actual))close(v,expected[k])
}
const report={all:stats(review.rows),reruns:stats(review.rows.filter(v=>v.reviewed)),direct:stats(review.rows.filter(v=>!v.reviewed)),
 selective:digest('selective107.json'),features:digest('features107.json')}
console.log(report.all)
writeFileSync('evidence/verify-features107.json',JSON.stringify(report,null,2)+'\n')
