import test from 'node:test'
import assert from 'node:assert/strict'
import {createSim,step,pilot} from '../src/sim.js'
import {Recording,camera,due,unpack} from '../src/data.js'
import {bundle,splitBundle} from '../src/bundle.js'
import {buildIndex,openTimeline} from '../src/timeline.js'
import {metricsCSV,motionProbe,measures,summarize} from '../src/analysis.js'

async function clips(lengths=[66,54,24],interfere=()=>{}){
 const s=createSim(0,{density:1,walkers:1,promenade:0,sideTraffic:0})
 const output=[],rig=[{...camera('fast'),fps:17},{...camera('sparse'),fps:1}]
 const session=Date.now()
 for(const [index,n] of lengths.entries()){
  const rec=new Recording(s,rig,'Route pilot',[])
  Object.assign(rec.meta,{part:index+1,session,scheduleOrigin:0})
  for(let i=0;i<n;i++){
   const images={}
   for(const c of rig)if(due(s.tick,c.fps))images[c.name]='data:image/jpeg;base64,AQID'
   if(s.tick%3===0||Object.keys(images).length){
    rec.push(s,{hour:14,tag:'Été }{ \\"[frames]'},null,images)
   }
   step(s,pilot(s))
  }
  interfere(rec,index)
  const blob=await rec.zip(index===lengths.length-1?'manual':'continuation')
  output.push({blob,part:index+1,id:session+index})
 }
 return output
}
test('TAR preserves exact stored ZIPs including Unicode in actor-state byte ranges',async()=>{
 const parts=await clips()
 const tar=bundle(parts),zips=await splitBundle(tar)
 for(const [i,z] of zips.entries()){
  assert.deepEqual(new Uint8Array(await z.arrayBuffer()),new Uint8Array(await parts[i].blob.arrayBuffer()))
 }
 const run=await openTimeline(zips.reverse())
 assert.equal(run.parts,3);assert.equal(run.rows[0].tick,0)
 const i=run.rows.findIndex(r=>r.tick===66),j=run.sample(i,'sparse')
 assert.equal(run.rows[j].tick,60);assert.equal(run.rows[j].part,1)
 await run.ensure(i,j)
 assert.equal(run.get(i).weather.tag,'Été }{ \\"[frames]')
 assert.deepEqual([...new Uint8Array(await run.image(j,'sparse').arrayBuffer())],[1,2,3])
 assert.equal(run.get(j).tick,60)
 assert.equal(metricsCSV(run.rows).trim().split('\r\n').length,1+run.rows.length)
 await assert.rejects(splitBundle(tar.slice(0,-512)))
})
test('continuous playback rejects gaps, duplicate parts, inconsistent rigs and corrupted bytes',async()=>{
 const parts=await clips()
 const [a,b,c]=parts.map(p=>p.blob)
 await assert.rejects(buildIndex([a,c]),/Missing/)
 await assert.rejects(buildIndex([a,b]),/final/)
 await assert.rejects(buildIndex([a,b,b,c]),/duplicate/)
 const edited=await clips([60,60],(r,i)=>{if(i===1)r.meta.rig[0].width=777})
 await assert.rejects(buildIndex(edited.map(p=>p.blob)),/different/)
 const broken=new Uint8Array(await a.arrayBuffer())
 broken[broken.indexOf(1,54)]^=10
 await assert.rejects(unpack(new Blob([broken])))
 const missing=await clips([60,60],(r,i)=>{if(i===1)r.meta.frames.splice(1,1)})
 await assert.rejects(buildIndex(missing.map(p=>p.blob)))
})
test('a session evicts detailed states and can seek back to their exact source',async()=>{
 const parts=await clips(Array(11).fill(60))
 const run=await openTimeline(parts.map(p=>p.blob))
 for(const i of [1,92,113,177,223,285,301,150,22,300,0]){
  await run.ensure(i)
  assert.equal(run.rows[i].tick,run.get(i).tick)
  assert.ok(run.stats().resident<=4)
 }
})
test('oriented swept bounds distinguish crossing trajectories, staggered misses and diagonal gaps',()=>{
 const box=[2,2,4],a={x:0,z:0,h:0,v:5}
 const probe=b=>motionProbe(a,box,{h:0,v:0,...b},box)
 assert.deepEqual(probe({x:0,z:-14}),{clearance:10,ttc:2})
 assert.deepEqual(probe({x:5,z:-8}),{clearance:5,ttc:null})
 assert.ok(Math.abs(probe({x:-10,z:-10,h:Math.PI/2,v:5}).ttc-1.4)<1e-8)
 assert.equal(probe({x:-10,z:-10,h:Math.PI/2,v:1}).ttc,null)
 assert.equal(probe({x:0,z:-14,v:7}).ttc,null)
 assert.equal(probe({x:0,z:0,h:.7}).clearance,0)
})
test('replay detects a stop-line crossing, centerline and a time-aligned plan displacement',()=>{
 const make=measures({})
 const rows=[0,3,60].map((tick,i)=>make({
  tick,time:tick/60,ego:{x:i===1?.4:1.85,d:i===1?.4:1.85,z:-45-i,h:0,v:10,s:45+i,acc:0},
  people:[],cars:[],signals:[{s:60,state:'red'}],meters:i,contacts:0,
  result:i?null:{origin:{x:1.85,z:-45,h:0},plan:{trajectory:Array(5).fill([2,0])}}
 }))
 const report=summarize(rows)
 assert.ok(report.events.some(e=>e.code==='red'))
 assert.ok(report.events.some(e=>e.code==='margin'))
 assert.equal(report.pairs1,1);assert.ok(report.error1<1e-10);assert.equal(report.error4,null)
})
test('standalone modern ZIP validates clocks, missing exposures and planner provenance',async()=>{
 for(const bad of [
  f=>f.splice(1,1),
  f=>f[0].t_us++,
  f=>f[0].time=.001,
  f=>f[0].result={tick:999,latencyMs:.3},
  f=>f[0].result={tick:0,plan:{t_us:98}},
  f=>f[0].prediction={tick:60}
 ]){
  const [sample]=await clips([60],r=>bad(r.meta.frames))
  await assert.rejects(openTimeline([sample.blob]))
 }
})
test('signal event uses the lateral stop bar and is independent of route flags',()=>{
 const make=measures({})
 for(const side of ['east','west','south','north']){
  const rows=[0,1].map(i=>{
   const dx=18-i,dz=15.5-i
   const [x,z,h]=({east:[-dx,-56.3,Math.PI/2],west:[dx,-63.7,-Math.PI/2],north:[5.5,-60+dz,0],south:[-5.5,-60-dz,Math.PI]})[side]
   return make({tick:i*3,time:i*.05,ego:{x,z,h,enter:true,s:60,d:x,v:20,acc:0},
    people:[],cars:[],signals:[{s:60,state:'red',side:'red'}],meters:i,contacts:0})
  })
  assert.equal(rows[0].approachID,'60/'+side)
  assert.ok(summarize(rows).events.some(e=>e.code==='red'),side)
 }
})
test('reverse acceleration is separate from deceleration and stationary plan error is zero',()=>{
 const make=measures({})
 const rows=[0,3,6,60].map((tick,i)=>make({
  tick,time:tick/60,ego:{x:1.85,d:1.85,z:0,h:1.23,v:[0,-1,-.4,0][i],s:0,gear:-1,acc:[0,-5,9,0][i]},
  people:[],cars:[],signals:[],meters:i,contacts:0,
  result:i?null:{origin:{x:1.85,z:0,h:1.23},plan:{trajectory:Array(5).fill([0,0])}}
 }))
 const report=summarize(rows)
 assert.equal(report.braking,-9)
 assert.ok(report.error1<1e-10)
 assert.equal(report.events.find(e=>e.code==='braking').start,2)
})
