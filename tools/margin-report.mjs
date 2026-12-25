// Offline selection simulation. These numbers cannot predict changed future states.
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const rows=[]
for(const name of ['36-orchard','36-museum','31']){
 const {rows:sample}=JSON.parse(await readFile('evidence/route-audit-'+name+'.json','utf8'))
 for(const threshold of [0,.0001,.0005,.001,.002,.005,1]){
  const cold=sample.filter(r=>r.fp16.margin>threshold),reviews=sample.length-cold.length
  const misses=cold.filter(r=>!r.delta.index_same).map(r=>r.tick)
  assert.ok(sample.every(r=>Number.isFinite(r.fp16.margin)&&r.fp16.margin>=0&&r.delta.valid))
  rows.push({name,threshold,N:sample.length,reviews,misses,
   missedIndices:misses.length,exactControls:reviews+cold.filter(r=>r.delta.controls_same).length,
   maxXY_m:Math.max(0,...cold.map(r=>r.delta.max_xy_m)),maxControl:Math.max(0,...cold.map(r=>r.delta.max_control))})
 }
}
console.table(rows.filter(r=>r.threshold<=.001))
await writeFile('evidence/margin-36.json',JSON.stringify(rows,null,2))
