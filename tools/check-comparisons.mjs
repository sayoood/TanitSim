// Offline consistency checks over the complete collection, with no GPU dependency.
import {readFile,readdir,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {unpack} from '../src/data.js'
import {readComparison,parseComparison,separation} from '../src/commands.js'
import assert from 'node:assert/strict'
const stats=[]
for(const name of (await readdir('evidence')).filter(f=>f.endsWith('.commands.json'))){
 const json=await readFile('evidence/'+name)
 const zip=name.replace('.commands.json','.zip')
 const run=await unpack(new Blob([await readFile('evidence/'+zip)]))
 await readComparison(run,new Blob([json]))
 const doc=JSON.parse(json)
 const {summary:s,archive}=doc
 const start=doc.rows[0].tick
 const rows=Array.from(run.comparison.values())
 const spread=i=>{
  const distances=rows.map(r=>({tick:r.tick,m:separation(r.plans,i)})).sort((a,b)=>a.m-b.m)
  const middle=distances.length/2
  return {median:(distances[Math.floor(middle)].m+distances[Math.ceil(middle)-1].m)/2,max:distances.at(-1)}
 }
 const statsRow={name,sha256:createHash('sha256').update(json).digest('hex'),zip,archive,start,frames:rows.length,
  checkedDigests:doc.proofs.length*3,liveSelected:s.logged_exact,spread1:spread(4),spread4:spread(19)}
 console.log(statsRow)
 const first=doc.rows[0]
 for(const modify of [c=>c.proofs[0].digests[0]='0'.repeat(64),c=>c.rows[0].plans[1].throttle=first.plans[1].throttle===.99?.45:.99,
  c=>c.proofs[0].t_us++,c=>c.summary.logged_exact++,c=>c.rows[0].plans[1].steer+=.03]){
  const altered=structuredClone(doc)
  modify(altered)
  assert.throws(()=>parseComparison(run.meta,altered,archive))
 }
 stats.push(statsRow)
}
assert.ok(stats.length>=3)
await writeFile('evidence/comparison-audit.json',JSON.stringify(stats,null,2))
