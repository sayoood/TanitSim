// Usage: node tools/labels61.mjs output.jsonl part1.zip part2.zip ...
// No args runs the archived, hash-checked Q4 demonstration.
import {openAsBlob} from 'node:fs'
import {readFile,writeFile} from 'node:fs/promises'
import {openTimeline} from '../src/timeline.js'
import {labelRows,labelLine} from '../src/labels.js'
import {digest} from './cases.mjs'
import {createWriteStream} from 'node:fs'
import {once} from 'node:events'
import {finished} from 'node:stream/promises'
import assert from 'node:assert/strict'
const [target,...parts]=process.argv.slice(2)
if(target&&(!target.endsWith('.jsonl')||!parts.length))throw Error('Use output.jsonl and one or more session ZIPs')
const blobs=[]
if(!target){
 const {updated}=JSON.parse(await readFile('evidence/tires59-turn.json'))
 for(const file of updated.files){
  assert.equal(digest(await readFile(file.path)),file.sha256)
  parts.push(file.path)
 }
}
for(const path of parts)blobs.push(await openAsBlob(path))
const run=await openTimeline(blobs),name=target??'evidence/labels61.jsonl'
const summary={build:run.meta.build,parts:parts.length,samples:0,images:0,context:0,operational:0,tactical:0,planner:0,maskedLateral:0,strategic:Array(9).fill(0),
 signals:{},command:{},lateral:{},longitudinal:{},leads:0,pedestrians:0,first:null,last:null}
const index=new Map(run.rows.map((r,i)=>[r.tick,i]))
const output=createWriteStream(name,{flags:target?'wx':'w'})
await once(output,'open')
const done=finished(output)
done.catch(()=>{})
function inc(d,v){if(v!=null)d[v]=(d[v]??0)+1}
try{
 for await(const row of labelRows(run)){
  const {tactical:t,strategic:s,operational:o,tick}=row
  const i=index.get(tick)
  if(!target&&summary.last!=null)assert.equal(tick-summary.last,6)
  summary.first??=tick;summary.last=tick;summary.samples++
  for(const key of Object.keys(row.paths)){
   assert.ok(run.image(i,key)?.size>0)
   summary.images++
  }
  summary.context+=Number(row.context_5hz)
  summary.operational+=Number(o.path_valid)
  summary.tactical+=Number(t.observed_2_6s.valid)
  if(t.observed_2_6s.lat_reason)summary.maskedLateral++
  summary.planner+=Number(row.planner!=null)
  s.ck_valid.forEach((v,j)=>summary.strategic[j]+=Number(v))
  if(t.lead)summary.leads++
  if(t.crossing)summary.pedestrians++
  inc(summary.signals,t.signal?.colour);inc(summary.command,t.command)
  inc(summary.lateral,t.observed_2_6s.lat);inc(summary.longitudinal,t.observed_2_6s.lon)
  if(!output.write(labelLine(row)))await once(output,'drain')
 }
 if(!summary.samples)throw Error('No matching samples')
 output.end()
 await done
}finally{output.destroy()}
console.log(summary)
if(!target){
 assert.equal(summary.images,run.meta.samples)
 assert.equal(summary.planner,800)
 assert.equal(summary.tactical,summary.samples-60)
 assert.equal(summary.strategic[8],summary.samples-300)
 await writeFile('evidence/labels61-summary.json',JSON.stringify({...summary,sha256:digest(await readFile(name))},null,2))
}
