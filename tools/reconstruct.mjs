// Independent of the browser and GPU, replay the logged synchronized controls at 60 Hz.
import {readFile,writeFile} from 'node:fs/promises'
import {unpack} from '../src/data.js'
import {createSim,step} from '../src/sim.js'
import {summarize,measures,metricsCSV} from '../src/analysis.js'
import assert from 'node:assert/strict'
const suffix=process.argv[2]||'circle'
if(!/^[a-z0-9-]+$/.test(suffix))throw Error('Use an evidence recording name')
const {meta}=await unpack(new Blob([await readFile('evidence/REFe-'+suffix+'.zip')]))
const frames=meta.frames, s=createSim(meta.zone,{curbMode:'rectangle',shopWalkers:0,walkways:false,...meta.config})
assert.equal(meta.clock,'synchronized')
if(suffix.endsWith('-next')){
 const prior=JSON.parse(await readFile('evidence/refe-'+suffix.slice(0,-5)+'.json','utf8'))
 for(const cmd of prior.results)for(let k=0;k<6;k++)step(s,cmd)
}
assert.equal(frames[0].tick,s.tick)
const rows=frames.map(measures(meta))
const report={zone:s.zone,ticks:frames.at(-1).tick,contacts:[],maxPoseDifference:0,states:0,applied:0,metrics:summarize(rows),snapshots:[]}
const seen=new Map(frames.map(f=>[f.tick,f]))
const pose=e=>({s:e.s,x:e.x,z:e.z,h:e.h,v:e.v,throttle:e.throttle,steer:e.steer,brake:e.braking})
let cmd
function check(){
 const f=seen.get(s.tick)
 if(!f)return
 report.states++
 const e=s.ego
 const gap=Math.max(...['x','z','v','h','steer','braking','throttle','yaw','acc'].map(k=>Math.abs(e[k]-f.ego[k])))
 report.maxPoseDifference=Math.max(gap,report.maxPoseDifference)
 assert.ok(gap<1e-8,'State mismatch at '+s.tick+' · '+gap)
 assert.equal(f.contacts,s.contacts)
 if(s.tick%30===0)report.snapshots.push({tick:s.tick,...pose(e),next:f.nav.command,plan:f.result?.plan?.trajectory?.[5]})
 if(f.result){
  const r=f.result
  assert.ok(r.plan?.profile==='reference'&&r.plan?.dtype==='torch.float32'&&r.tick===s.tick)
  cmd={throttle:r.throttle,steer:r.steer,brake:r.brake}
  report.applied++
 }
}
check()
while(s.tick<report.ticks){
 const before={...pose(s.ego)},n=s.contacts
 step(s,cmd)
 if(s.contacts>n)report.contacts.push({tick:s.tick,time:s.time,event:s.event,before,...s.impacts.at(-1),control:cmd,responseTick:Math.floor((s.tick-1)/6)*6})
 check()
}
console.log(report.zone,report.states,report.applied,report.contacts,report.metrics)
console.table(report.snapshots.map(r=>[r.tick,r.v.toFixed(2),r.x.toFixed(2),r.brake.toFixed(2),r.plan?.[1].toFixed(2)]))
await writeFile('evidence/refe-'+suffix+'-audit.json',JSON.stringify(report,null,2))
await writeFile('evidence/refe-'+suffix+'.csv',metricsCSV(rows))
