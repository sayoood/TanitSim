// Compare the native plans with observed motion and the driver's actual
// target. Audit a transport failure as a separate event from physics.
import {readFile,writeFile} from 'node:fs/promises'
import {unpack} from '../src/data.js'
import {beginTrip} from '../src/navigator.js'
import {finishTrip} from '../src/route-track.js'
import {step} from '../src/sim.js'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
const run=async root=>{
 const summary=JSON.parse(await readFile(root+'.json','utf8')),frames=[],fingerprints=[]
 let spec
 for(let i=1;i<=summary.parts;i++){
  const {meta,files}=await unpack(new Blob([await readFile(root+'-'+i+'.zip')]))
  spec=meta.route
  for(const f of meta.frames){
   frames.push(f)
   if(f.result){
    const sha=createHash('sha256')
    for(const c of meta.rig)sha.update(files[f.paths[c.name]])
    const {plan,steer,throttle,brake}=f.result
    sha.update(JSON.stringify([f.tick,f.nav.command,plan.index,plan.predicted_score,plan.trajectory,steer,throttle,brake]))
    fingerprints.push(sha.digest('hex'))
   }
  }
 }
 const s=beginTrip(spec.from,spec.to,'refe',{oncoming:'legacy'})
 let cmd,maxError=0
 const audit=[]
 for(const f of frames){
  while(s.tick<f.tick){assert.ok(cmd&&s.tick-cmd.tick<6);step(s,cmd)}
  const e=f.ego
  maxError=Math.max(maxError,Math.hypot(s.ego.x-e.x,s.ego.z-e.z),Math.abs(s.ego.v-e.v))
  if(f.result){
   cmd=f.result
   const target=Math.min(32,Math.max(0,cmd.plan.trajectory[4][0]))
   const forward=cmd.plan.trajectory.at(-1)[0]
   const ahead=f.cars.map(a=>{
    const dx=a.x-e.x,dz=a.z-e.z
    return {id:a.id,longitudinal:dx*Math.sin(e.h)-dz*Math.cos(e.h),lateral:dx*Math.cos(e.h)+dz*Math.sin(e.h),speed:a.v}
   }).filter(a=>a.longitudinal>0&&Math.abs(a.lateral)<2.05).sort((a,b)=>a.longitudinal-b.longitudinal)[0]
   audit.push({tick:f.tick,speed:e.v,target,forward,throttle:cmd.throttle,brake:cmd.brake,steer:cmd.steer,
    startAccel:4.3*cmd.throttle-9.5*cmd.brake-.13-.00115*e.v*e.v,index:cmd.plan.index,
    meters:f.meters,remaining:f.nav.remaining,ahead:ahead&&ahead.longitudinal<50?ahead:null})
  }
 }
 if(summary.status==='offline'){
  assert.equal(frames.at(-1).request,'failedOrCancelled')
  finishTrip(s,'offline')
 }
 while(s.tick<summary.tick){assert.ok(cmd&&s.tick-cmd.tick<6);step(s,cmd)}
 assert.equal(s.trip.status,summary.status)
 assert.ok(maxError<1e-8)
 const windows=[]
 for(let i=0;i<audit.length;i+=50){
  const w=audit.slice(i,i+50),next=audit[i+50]
  const mean=k=>w.reduce((a,b)=>a+b[k],0)/w.length
  windows.push({start_s:w[0].tick/60,count:w.length,travel_m:(next?.meters??summary.meters)-w[0].meters,
   meanSpeed:mean('speed'),meanDesired:mean('target'),meanPlan4s:mean('forward'),pedalUnderResistance:w.filter(x=>x.startAccel<=0).length,
   alignedCarWithin50:w.filter(x=>x.ahead).length})
 }
 const info={summary,maxError,windows,audit}
 await writeFile(root+'-motion.json',JSON.stringify(info,null,2))
 console.log(root,windows.map(w=>[w.start_s,...[w.travel_m,w.meanSpeed,w.meanDesired,w.meanPlan4s].map(x=>x.toFixed(3)),w.pedalUnderResistance,w.alignedCarWithin50]))
 return fingerprints
}
const base='evidence/REFe-nav-2-11'
const first=await run(base)
if(process.argv.includes('--repeat')){
 const second=await run(base+'-repeat')
 const checked=Math.min(first.length,second.length),same=first.slice(0,checked).filter((h,i)=>h===second[i]).length
 console.log({checked,same})
 await writeFile(base+'-prefix.json',JSON.stringify({checked,same,first,second},null,2))
}
