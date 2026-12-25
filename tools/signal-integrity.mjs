// Replay mutation tests on a real stopped frame. Keep the ZIPs intact.
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {unpack,validateManifest} from '../src/data.js'
import {buildIndex} from '../src/timeline.js'
import {digest} from './cases.mjs'
const source=JSON.parse(await readFile('evidence/assist57-signal.json')).updated
const blobs=[]
for(const part of source.files){
 const raw=await readFile(part.path)
 assert.equal(digest(raw),part.sha256)
 blobs.push(new Blob([raw]))
}
const index=await buildIndex([...blobs].reverse())
assert.equal(index.rows.length,source.result.states)
const output={parts:blobs.length,states:index.rows.length,checks:{}}
for(const blob of blobs){
 const {meta,files}=await unpack(blob)
 const target=meta.frames.find(f=>f.result?.plan?.cameraBrake?.action==='hold')
 if(!target)continue
 output.tick=target.tick
 const test=(label,fn)=>{
  const copy=structuredClone(meta)
  fn(copy)
  try{validateManifest(copy,files)}
  catch(e){output.checks[label]=e.message;return}
  assert.fail('Unexpectedly accepted '+label)
 }
 const edit=fn=>m=>{
  const rows=m.frames.flatMap(f=>[f.result,f.prediction]).filter(v=>v?.tick===target.tick)
  assert.ok(rows.length>=2)
  for(const u of rows)fn(u.plan.cameraBrake)
 }
 validateManifest(structuredClone(meta),files)
 test('raw throttle replaced in all plan copies',edit(x=>{x.raw.throttle=.999}))
 test('fabricated hold range',edit(x=>{x.state.range+=.1}))
 test('rig order reversed',m=>m.rig.reverse())
 test('assist tag stripped',m=>{delete m.signalAssist})
 test('late schedule origin',m=>{m.scheduleOrigin+=6})
 break
}
assert.equal(Object.keys(output.checks).length,5)
console.log(output)
await writeFile('evidence/signal57-integrity.json',JSON.stringify(output,null,2))

