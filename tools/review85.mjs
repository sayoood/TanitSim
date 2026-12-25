// Offline, independently recheck the archived outputs, camera bytes and replay state.
import {readFile,writeFile} from 'node:fs/promises'
import {unzipSync} from '../vendor/fflate.js'
import {digest} from './cases.mjs'
import {stepBody,format} from '../src/observation-wire.js'
import {unpack} from '../src/data.js'
import assert from 'node:assert/strict'
import {openTimeline} from '../src/timeline.js'
import {trackHistory} from '../src/imprints.js'
import {sprayPackets} from '../src/spray-path.js'
const read=f=>readFile('evidence/'+f)
const get=async f=>JSON.parse(await read(f+'.json'))
const version='TaniWorld 0.85.0',summary={version}
const q=(xs,f=.5)=>[...xs].sort((a,b)=>a-b)[Math.ceil(xs.length*f)-1]
function stats(rows){
 const out={pairs:rows.length}
 for(const k of ['json','binary']){
  const a=rows.map(r=>r[k])
  const pct=fn=>[.5,.95].map(p=>+q(a.map(fn),p).toFixed(3))
  out[k]={total:a.reduce((n,r)=>n+r.bytes,0),request:pct(r=>r.ms),inference:pct(r=>r.inference_ms),residual:pct(r=>r.ms-r.inference_ms)}
 }
 out.percentSaved=+(100-100*out.binary.total/out.json.total).toFixed(3)
 const diffs=rows.map(({json:a,binary:b})=>a.ms-a.inference_ms-(b.ms-b.inference_ms))
 out.pairedResidualReduction=+q(diffs).toFixed(3)
 out.lowerResidual=diffs.filter(d=>d>0).length
 return out
}
const sockets=await get('wire85-sockets')
assert.ok(sockets.oneOwner&&sockets.sameInputs&&sockets.rejections===13&&sockets.verifiedCalls===6)
assert.equal(sockets.overlapMs.length,4)
for(const v of Object.values(sockets.preconnectMs))assert.equal(v.length,5)
assert.ok(Math.max(...sockets.preconnectMs.new)<400&&Math.min(...sockets.preconnectMs.old)>400)
summary.idleMedianMs=['old','new'].map(k=>+q(sockets.preconnectMs[k]).toFixed(3))
const model=await get('infer84')
for(const [f,h] of Object.entries(model.sources))assert.equal(digest(await read(f)),h)
const visual=await get('spray84-rain')
const rig=(await unpack(new Blob([await read(visual.name+'-1.zip')]))).meta.rig
const logs=(await read(visual.name+'-trace.jsonl')).toString().trim().split(/\r?\n/).map(x=>JSON.parse(x))
const images=unzipSync(await read('spray84-rain.zip'))
const packet=(tick,log,cameras)=>({protocol:'tani.observation/1',tick,t_us:log.t_us,ego:log.ego,navigation:log.navigation,cameras})
for(const [label,count] of [['pairs',52],['installed',6]]){
 const doc=await get('wire85-'+label)
 assert.deepEqual(doc.sources,model.sources)
 assert.equal(doc.installed,label==='installed')
 assert.equal(doc.build,version)
 assert.equal(doc.rows.length,count)
 const unique=new Set()
 for(const [j,row] of doc.rows.entries()){
  const {i,tick,key,json,binary}=row
  assert.ok(['on','off'].includes(key)&&row.reverse===(j%2===1))
  assert.equal(tick,i*6)
  unique.add(i+'-'+key)
  const ref=model.rows.find(x=>x.i===i)
  const {path,index,controls,value}=ref.graph[key]
  for(const entry of [json,binary]){
   assert.deepEqual(entry.selected,{path,index,controls,value})
   assert.ok(entry.ms>0&&entry.inference_ms>0&&entry.ms>=entry.inference_ms-.01)
  }
  assert.equal(json.transport,'json')
  assert.equal(binary.transport,format)
  const p=packet(tick,logs[i],rig.map((c,m)=>{
   const jpg=Buffer.from(images[i+'-'+key+'-'+c.name+'.jpg'])
   assert.equal(digest(jpg),visual.samples[i][key].sha[m])
   return {...c,jpeg:'data:image/jpeg;base64,'+jpg.toString('base64')}
  }))
  assert.equal(Buffer.byteLength(JSON.stringify(p)),json.bytes)
  assert.equal(stepBody(p,true).body.length,binary.bytes)
 }
 assert.equal(unique.size,count)
 summary[label]=stats(doc.rows)
}

const keys=await get('arrows85'),prev=await get('arrows84')
assert.equal(keys.build,version)
assert.deepEqual(keys.errors,[])
let states=0
for(const [j,test] of keys.results.entries()){
 const old=prev.results[j]
 assert.deepEqual(test.actions,old.actions)
 assert.equal(test.rows.length,old.rows.length)
 for(const [i,{status,...row}] of test.rows.entries()){
  const {status:before,...ref}=old.rows[i]
  assert.deepEqual(row,ref)
  states++
 }
}
assert.equal(states,527)
assert.equal(keys.prompts.braking.metres,0)
assert.ok(keys.prompts.released.metres>.08)
summary.keyboard={states,movements:keys.results.map(({name,delta})=>[name,delta])}
const film=await get('drive85-video')
assert.equal(digest(await read('TaniWorld-drive85.mp4')),film.sha256)
assert.equal(+film.info.nb_read_frames,301)
const driveLog=(await read('stone85-rain-trace.jsonl')).toString().trim().split(/\r?\n/).map(x=>JSON.parse(x))
let bodyBytes=0,photos=0
const n='stone85-rain',log=await get(n),audit=await get(n+'-review'),edge=await get(n+'-edge80')
assert.equal(audit.engine.checkpoint,model.checkpoint)
assert.equal(audit.engine.engine_sha256,model.engine)
assert.equal(audit.frontSHA256,film.input[0])
assert.equal(audit.rawSHA256,digest(await read(n+'-raw.bin')))
assert.equal(audit.traceSHA256,digest(await read(n+'-trace.jsonl')))
assert.equal(log.build,version)
assert.deepEqual(log.errors,[])
const clips=[]
for(const src of log.files){
 assert.match(src.path,/^evidence\/stone85-rain-[1-4]\.zip$/)
 const bytes=await readFile(src.path)
 assert.equal(digest(bytes),src.sha256)
 clips.push(new Blob([bytes]))
}
const run=await openTimeline(clips.reverse())
const a=audit.frames,r=audit.result
assert.equal(a.length,301)
assert.equal(run.rows.length,601)
let historyRows=0
for(let i=run.rows.length-1;i>=0;i--){
 await run.ensure(i)
 const row=run.get(i)
 assert.equal(row.tick,i*3)
 assert.ok(row.weather.tyreSpray&&row.weather.roadWeather)
 const pose={...row,snowTracks:trackHistory(run.rows,i)}
 const count=sprayPackets(pose,row.weather,()=>{})
 if(count)historyRows++
 if(i%2===0){
  const source=driveLog[i/2],cams=[]
  for(const [j,{maps,...c}] of run.meta.rig.entries()){
   const jpeg=new Uint8Array(await run.image(i,c.name).arrayBuffer())
   assert.equal(digest(jpeg),source.jpeg[j])
   cams.push({...c,jpeg})
   photos++
  }
  assert.equal(row.result.transport,format)
  const expected=stepBody(packet(row.tick,source,cams),true).body.length
  assert.equal(row.result.wireBytes,expected)
  bodyBytes+=expected
  const f=a[i/2]
  assert.equal(f.index,row.result.plan.index)
  assert.equal(f.latency,row.result.latencyMs)
  assert.equal(f.tick,row.tick)
  assert.ok(Math.abs(f.v-row.ego.v)<1e-8)
  assert.deepEqual(f.measurement,edge[i/2].estimated)
 }
}
assert.equal(r.assists,a.filter(f=>Math.abs(f.requested-f.steer)>1e-7).length)
assert.ok(r.pass&&r.assists>0&&r.under100===0&&r.contacts===0&&r.clamps===0)
assert.equal(r.inference50,q(a.map(f=>f.inference)))
summary.assisted={photos,bodyBytes,...r,historyRows,edgeP95:q(edge.map(f=>Math.abs(f.edge-f.estimated.offset)),.95)}
console.log(summary)
if(process.argv.includes('--write'))await writeFile('evidence/summary85.json',JSON.stringify(summary,null,2))
else assert.deepEqual(await get('summary85'),summary)

