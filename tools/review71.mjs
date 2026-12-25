// Independent readback. This script never calls the traffic controller or renderer.
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {openTimeline} from '../src/timeline.js'
import {decodePair} from '../src/raster.js'
const file=n=>readFile('evidence/'+n)
const json=async n=>JSON.parse(await file(n+'.json'))
const sha=b=>createHash('sha256').update(b).digest('hex')
const installed=process.argv.includes('--installed'),id=installed?'installed':'new'
const old=await json('portal71-old'),current=await json('portal71-'+id),meta=await json('portal71')
const results=[]
function pass(test,ok,measure){assert.ok(ok,test);results.push({test,measure})}
assert.equal(old.build,'TaniWorld 0.70.0')
assert.equal(current.build,'TaniWorld 0.71.0')
for(const [k,s] of [['old',old],[id,current]]){
 assert.equal(s.frames.length,341)
 assert.deepEqual(s.errors,[])
 for(const [key,f] of Object.entries(s.stills))assert.equal(f.sha256,sha(await file('portal71-'+k+'-'+key+'.jpg')))
 for(const key of ['0','624','0wide','624wide']){
  const night=s.stills[key+(key.endsWith('wide')?'Night':'night')]
  assert.equal(s.stills[key].instance,night.instance)
  assert.equal(s.stills[key].depth,night.depth)
  assert.notEqual(s.stills[key].sha256,night.sha256)
 }
}
pass('Day and wet night change RGB while preserving depth and ownership',true,8)
const bytes=await file('TaniWorld-portal71.zip')
const tape=await openTimeline([new Blob([bytes])])
const rig=tape.meta.rig[0]
assert.equal(tape.rows.length,current.frames.length)
let frames=0,labels=0,visible=0,turn=0,maxTravel=0,maxSteer=0,past
const arr=async blob=>new Uint8Array(await blob.arrayBuffer())
for(const [i,row] of current.frames.entries()){
 await tape.ensure(i)
 const f=tape.get(i),c=f.cars[0]
 assert.ok(f.railYards&&f.streetEnds&&f.ego.model==='q4')
 assert.equal(f.tick,3*i)
 assert.equal(c.trackId,310)
 assert.ok(!f.contacts&&!f.guards)
 for(const key of ['x','z','v','h','trackId'])assert.equal(c[key],row[key])
 if(past){
  maxTravel=Math.max(maxTravel,Math.hypot(c.x-past.x,c.z-past.z))
  maxSteer=Math.max(maxSteer,Math.abs(c.roll[4]-past.roll[4]))
  for(let k=0;k<4;k++)assert.ok(c.roll[k]>past.roll[k]&&c.roll[k]-past.roll[k]<.61)
  turn+=Math.atan2(Math.sin(c.h-past.h),Math.cos(c.h-past.h))
 }
 past=c
 if(i%4)continue
 assert.equal(sha(await arr(tape.image(i,'Front'))),row.sha256)
 const depth=await arr(tape.mapBlob(i,'Front','depth')),instance=await arr(tape.mapBlob(i,'Front','instance'))
 if(row.depth){assert.equal(sha(depth),row.depth);assert.equal(sha(instance),row.instance)}
 const maps=decodePair(depth,instance,rig.width,rig.height)
 let p=0
 for(let k=0;k<maps.instance.length;k++){
  if(maps.instance[k]!==311)continue
  p++
  assert.ok(maps.depth[k]>0&&maps.depth[k]<65535)
  // Sensor looks east from x=87. A loose bound includes orientation,
  // height, body length and the camera's half-degree downward pitch.
  assert.ok(Math.abs(.01*maps.depth[k]-(c.x-87))<3.1)
 }
 if(p)visible++
 labels+=p
 frames++
}
pass('ZIP pose and wheel continuity at 20 Hz',maxTravel<.55&&maxSteer<.079&&turn< -3,{maxTravel,maxSteer,turn})
pass('Recorded RGB, depth and instance frames at 5 Hz',frames===86&&labels>300000&&visible>25,{frames,visible,labels})
pass('One physical identity through turnaround',old.frames.at(-1).maxStep>230&&current.frames.at(-1).maxStep<.2&&current.frames.at(-1).tracks.length===1,{old:old.frames.at(-1).maxStep,current:current.frames.at(-1).maxStep})
const traffic=await json('traffic71')
for(const r of traffic){
 pass('Three minutes of '+r.name+' traffic',r.seconds===180&&r.completed>30&&Object.keys(r.turnsByArm).length===4&&
   r.teleports+r.trackChanges+r.overlaps+r.curbCrossings===0&&r.maxBrake<6.51&&r.maxYaw<.66&&r.haltSeconds<15,r)
}
if(installed){
 const keys=await json('roll71-installed')
 assert.equal(keys.build,current.build)
 assert.deepEqual(keys.errors,[])
 assert.equal(keys.results.length,2)
 for(const r of keys.results){
  pass('Installed keyboard '+r.gas+' / '+r.right,r.still.tick===r.mid.tick&&r.end.x>=26&&r.end.contacts===0&&r.end.v>10&&r.end.model==='q4',
   {x:r.end.x,z:r.end.z,h:r.end.h,speed:r.end.v,contacts:r.end.contacts})
 }
 const stage=await json('portal71-new')
 let equal=0
 for(const [i,f] of stage.frames.entries()){
  const b=current.frames[i]
  for(const k of ['tick','x','z','h','v','trackId','steer','indicator','contacts','clamps'])assert.equal(f[k],b[k])
  if(f.sha256===b.sha256)equal++
 }
 pass('Staging and installation have the same track history',true,{poses:stage.frames.length,sameJPEG:equal})
}
pass('Video checksums and frame count',meta.segments[1].id===id&&+meta.info.nb_read_frames===418&&meta.sha256===sha(await file('TaniWorld-portal71.mp4')),meta)
const report={build:current.build,installed,passed:results.length,archive:sha(bytes),results}
console.log(report.passed,'checks passed',{frames,visible,labels,maxTravel,maxSteer,turn})
await writeFile('evidence/review71-'+id+'.json',JSON.stringify(report,null,2))
