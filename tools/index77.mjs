// Standalone visual inspection, including the last captured camera frame of each failure.
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {digest} from './cases.mjs'
const labels={
 corridor:'Route ranking + steering',
 seed841:'Same assistance, seed 841',
 guard:'18 cm steering threshold',
 guard841:'18 cm threshold, seed 841',
 slew:'Steering rate limit',
 slew841:'Rate limit, seed 841',
 direct:'Standard feedback',
 preview:'Acceleration preview',
 guided:'Route ranking + preview',
 heading:'Heading estimate + preview'
}
const {runs}=JSON.parse(await readFile('evidence/summary77.json'))
const data=[]
for(const [id,title] of Object.entries(labels)){
 const name='stone77-'+id,base='evidence/'+name
 const {experiment,seed,frontSHA256,frames,result:r,rawSHA256,traceSHA256}=JSON.parse(await readFile(base+'-review.json'))
 const jpg=await readFile(name+'.mjpg'),raw=await readFile(base+'-raw.bin'),text=await readFile(base+'-trace.jsonl')
 assert.equal(digest(jpg),frontSHA256);assert.equal(digest(raw),rawSHA256);assert.equal(digest(text),traceSHA256)
 const tr=text.toString().trim().split(/\r?\n/).map(x=>JSON.parse(x))
 let offset=0
 const snaps=[]
 for(const [i,f] of frames.entries()){
  const end=jpg.indexOf(Buffer.from([255,217]),offset)+2
  assert.ok(end>offset)
  const frame=jpg.subarray(offset,end)
  assert.equal(digest(frame),tr[i].jpeg[0]);offset=end
  if(i%5!==0&&i!==frames.length-1&&i!==Math.ceil((r.firstBreach??-99)/6))continue
  const path=k=>Array.from({length:20},(_,j)=>{
   const at=((i*64+k)*66+j*3)*4
   return [raw.readFloatLE(at),raw.readFloatLE(at+4)]
  })
  snaps.push({i,jpeg:frame.toString('base64'),top:path(f.top),pick:path(f.index),map:tr[i].navigation.routeAhead})
 }
 assert.equal(offset,jpg.length)
 assert.equal(r.meters,runs[id].meters)
 data.push({id,title,experiment,seed,r,frames,snaps,jerk:runs[id].p95LateralJerk10Hz})
}
const template=await readFile('tools/stone77.html','utf8')
await writeFile('evidence/TaniWorld-stone77.html',template.replace('/*RESULTS*/',JSON.stringify(data)))
console.log(data.map(x=>[x.title,x.snaps.length]))
