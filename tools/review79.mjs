import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {digest} from './cases.mjs'
const read=async n=>JSON.parse(await readFile('evidence/'+n+'.json'))
const [a,b]=await Promise.all([78,79].map(n=>read('sweep'+n)))
const summary={}
for(const [n,s] of [[78,a],[79,b]]){
 const cases=new Set(),pinned=[],assisted=[]
 let none=0,clear=0,ordinary=0,tires=0
 for(const [i,r] of s.results.entries()){
  const id=r.begin+'/'+r.duration
  cases.add(id)
  const ref=a.results[i]
  for(const name of ['begin','duration','x','z','steer','h','part'])assert.equal(r[name],ref[name])
  if(r.status==='noContact'){none++;continue}
  if(r.part)tires++
  else ordinary++
  assert.equal(r.gear,-1)
  if(r.moved>2&&r.contacts===1)clear++
  else pinned.push(id)
  if(r.hint.includes('Hold Z'))assisted.push(id)
 }
 assert.equal(cases.size,56*34)
 assert.equal(clear+pinned.length+none,cases.size)
 assert.deepEqual(pinned,n===78?['54/20']:[])
 assert.deepEqual(assisted,n===79?['54/20']:[])
 summary[n]={tested:cases.size,none,tires,ordinary,clear,pinned,assisted}
}
const [prior,stage,live]=await Promise.all(['before','stage','installed'].map(n=>read('pin79-'+n)))
const row=(s,t)=>s.rows.find(r=>r.tick===t)
assert.equal(live.build,'TaniWorld 0.79.0')
assert.deepEqual(live.keys,prior.keys)
assert.deepEqual(live.errors,[])
for(const f of live.rows){
 for(const k of ['tick','v','gear','steer','x','z','h','throttle','contacts','guard','metres']){
  assert.equal(f[k],row(stage,f.tick)[k])
  if(f.tick<=8490)assert.equal(f[k],row(prior,f.tick)[k])
 }
 assert.equal(f.guard,0)
 if(f.tick>=8490&&f.tick<=8550){
  assert.equal(f.throttle,0)
  assert.equal(f.gear,-1)
  for(const k of ['x','z','h','metres'])assert.equal(f[k],row(live,8490)[k])
 }
}
assert.match(row(live,8478).status,/Hold Z/)
assert.match(row(live,8512).status,/Check behind.*W to back up/)
assert.ok(live.moved>2&&prior.moved<.1)
assert.ok(row(live,8610).v<0&&live.rows.at(-1).gear===1)
assert.equal(live.rows.at(-1).contacts,1)
const archived=await read('key78-installed'),latest=await read('key79-installed')
let unchanged=0
for(const [name,q] of Object.entries(latest.checks)){
 assert.deepEqual(q.rows,archived.checks[name].rows)
 unchanged+=q.rows.length
}
assert.equal(unchanged,355)
const result={summary,build:live.build,unchanged,prior:prior.moved,recovered:live.moved,stop:row(live,8478),set:row(live,8512),out:row(live,8610),end:live.rows.at(-1)}
if(process.argv.includes('--media'))for(const movie of ['pin79','keys79']){
 const meta=await read(movie+'-video')
 assert.equal(digest(await readFile('evidence/TaniWorld-'+movie+'.mp4')),meta.sha256)
}
await writeFile('evidence/review79.json',JSON.stringify(result,null,2))
console.log({summary,unchanged,prior:prior.moved,recovered:live.moved})
