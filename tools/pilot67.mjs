// Replay independent simulator motion offline. No future information reaches REFe.
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {unzipSync} from '../vendor/fflate.js'
import assert from 'node:assert/strict'
import {createSim,step,pilot,at,signal,junctionRoom} from '../src/sim.js'
import {rearOffset} from '../src/catalog.js'
const lamps=process.argv.includes('--lamps'),rev=lamps?68:67
const file=await readFile('evidence/surface-packets'+rev+'.zip')
const {info,poses}=JSON.parse(Buffer.from(unzipSync(file)['manifest.json']))
const network=await readFile('evidence/surface-inference'+rev+'.json')
const report=JSON.parse(network)
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')
assert.equal(sha(file),report.fixture)
const sim=createSim(0,info.cfg),a=sim.cars[0],init=info.initial
Object.assign(a,at(init.wagonStation,a.d),{s:init.wagonStation,v:init.wagonSpeed})
sim.ego.v=init.egoSpeed
const trace=[],clearance=[]
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,JSON.stringify([x,y]))
while(sim.tick<=poses.at(-1).tick+240){
 const e=sim.ego,h=e.h
 assert.equal(sim.contacts,0);assert.equal(sim.emergencyClamps,0)
 const p=poses.find(v=>v.tick===sim.tick)
 if(p){
  close(e.v,p.packet.ego.vx);close(e.acc,p.packet.ego.ax);close(-e.yaw,p.packet.ego.yaw_rate)
  close(-e.steer,p.packet.ego.tire_steering_angle)
  close(a.v,p.leadV);close(Math.hypot(e.x-a.x,e.z-a.z),p.distance)
  assert.equal(!!(a.brake||a.lamps>0),p.brake)
  assert.equal(signal(186,sim.time),p.signal)
 }
 if(sim.tick>=1500&&sim.tick%30===0){
  const room=s=>junctionRoom(s,e,186,186-e.s)
  clearance.push({time:sim.time,green:signal(186,sim.time)==='green',speed:e.v,room:room(sim),roomWithoutLead:room({...sim,cars:sim.cars.filter(v=>v!==a)})})
 }
 trace.push({h,x:e.x-Math.sin(h)*rearOffset(e),z:e.z+Math.cos(h)*rearOffset(e)})
 step(sim,pilot(sim))
}
const mean=v=>v.reduce((a,b)=>a+b,0)/v.length
const modes=lamps?['native','mixed']:['native','mixed','fp8','mlp8']
const rows=report.rows.map((r,j)=>{
 assert.equal(r.tick,poses[j].tick)
 const p=trace[r.tick],c=Math.cos(p.h),s=Math.sin(p.h)
 const future=Array.from({length:20},(_,i)=>{
  const q=trace[r.tick+12*(i+1)],x=q.x-p.x,z=q.z-p.z
  return [s*x-c*z,-c*x-s*z]
 })
 const result={tick:r.tick,future}
 for(const key of modes){
  result[key]={}
  for(const name of ['scan','revised']){
   const est=r[key][name].path
   assert.equal(est.length,20)
   const errors=future.map(([x,y],i)=>Math.hypot(x-est[i][0],y-est[i][1]))
   result[key][name]={ade:mean(errors),fde:errors[19],one:errors[4]}
  }
 }
 return result
})
const stats={}
for(const mode of modes){
 const stat=stats[mode]={}
 for(const k of ['ade','fde','one']){
  stat[k]={}
  for(const name of ['scan','revised'])stat[k][name]=mean(rows.map(r=>r[mode][name][k]))
  stat[k].revisedCloser=rows.filter(r=>r[mode].revised[k]<r[mode].scan[k]).length
 }
}
console.log(stats.native,rows[19].future.at(-1),rows[19].native)
await writeFile('evidence/pilot'+rev+'.json',JSON.stringify({stats,fixture:report.fixture,network:sha(network),info:{sample:0.2,horizon:4,reference:'Q4 route pilot rear axle',traceLength:trace.length},clearance,rows},null,2))
