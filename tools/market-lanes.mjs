// Offline only. Compare the selected DDC and its proposed rear-axle path
// with the physical centre line on the straight section of Palm Promenade.
import {readFile,writeFile} from 'node:fs/promises'
import {start,scenarios,digest} from './cases.mjs'
import {unpack} from '../src/data.js'
import {rearOffset} from '../src/catalog.js'
import {step} from '../src/sim.js'
import {startZ,straight} from '../src/promenade.js'
import {approachBands} from '../src/promenade-paint.js'
import {checkEngine} from '../src/engines.js'
import {verifyTracker} from '../src/track-check.js'
import assert from 'node:assert/strict'
const {updated}=JSON.parse(await readFile('evidence/tires59-turn.json'))
const first=[],recorded=[]
for(const file of updated.files){
 const data=await readFile(file.path)
 assert.equal(digest(data),file.sha256)
 const {meta}=await unpack(new Blob([data]))
 for(const row of meta.frames){
  if(!row.result)continue
  if(row.tick<2232)first.push(row.result)
  else{
   const {tick,result,ego}=row
   const {plan,steer,throttle,brake}=result
   recorded.push({tick,endTick:tick+6,pose:{...ego},plan,applied:{steer,throttle,brake},
    capture:{file:file.path,part:meta.part,t_us:row.t_us,paths:row.paths}})
  }
 }
}
assert.equal(first.length,372)
const median=a=>a.length?a.sort((x,y)=>x-y)[Math.floor(a.length/2)]:null
const totals={}
for(const file of ['fork59','paint60']){
 const {arms,split}=JSON.parse(await readFile('evidence/'+file+'.json'))
 if(file==='fork59')arms.archive={summary:updated.result,rows:recorded}
 assert.equal(split,first.length*6)
 for(const [name,{summary:s,rows}] of Object.entries(arms)){
  const sim=start({...scenarios.find(c=>c.id==='turn'),version:59,egoModel:'q4',marketTires:true},'refe')
  for(const u of first)for(let k=0;k<6;k++)step(sim,u)
  const detail=[]
  let eye=null,rear=null,maxError=0
  for(const row of rows){
   const {tick,plan,pose,applied}=row
   assert.equal(tick,sim.tick)
   const e=sim.ego
   assert.ok(Math.hypot(pose.x-e.x,pose.z-e.z,pose.h-e.h,pose.v-e.v)<1e-8)
   checkEngine('trt-graph',plan,Math.round(sim.time*1e6))
   verifyTracker({ego:e},{tick,plans:[{...plan.cameraBrake.raw,plan}]})
   const h=e.h,dx=Math.sin(h),dz=-Math.cos(h),bias=rearOffset(e)
   const ahead=plan.trajectory.map(([x,y])=>({x:e.x+dx*(x-bias)+dz*y,z:e.z+dz*(x-bias)-dx*y}))
   const m=approachBands()
   const wrong=ahead.findIndex(p=>p.x>m.start&&p.x<m.end&&p.z<startZ)
   // C1's baked 1.4 m origin differs slightly from the Q4 axle.
   const delta=1.4-bias
   const baked=ahead.some(p=>p.x-dx*delta>m.start&&p.x-dx*delta<m.end&&p.z-dz*delta<startZ)
   assert.ok(ahead.every(p=>p.x<straight))
   detail.push({tick,...(row.capture?{capture:row.capture}:{}),ddc:plan.ddc,baked,proposal:plan.index,x:e.x,z:e.z,heading:h,v:e.v,firstPredictedCrossing:wrong<0?null:(wrong+1)*.2})
   assert.ok(row.endTick>tick&&row.endTick<=tick+6)
   while(sim.tick<row.endTick){
    assert.equal(sim.trip.status,'driving')
    step(sim,applied)
    maxError=Math.max(maxError,e.route.error)
    if(e.x>m.start&&e.x<m.end&&e.z<startZ)eye??=sim.tick
    const rearX=e.x-bias*Math.sin(e.h)
    if(rearX>m.start&&rearX<m.end&&e.z+bias*Math.cos(e.h)<startZ)rear??=sim.tick
   }
  }
  assert.equal(sim.tick,s.tick)
  assert.equal(sim.trip.status,s.status)
  assert.ok(Math.abs(maxError-s.maxError)<1e-8)
  const cross=detail.filter(d=>d.firstPredictedCrossing!=null)
  const before=cross.filter(d=>d.tick<(rear??Infinity))
  const result={firstBodyCentreTick:eye,firstRearAxleTick:rear,proposals:detail.length,
   across:cross.length,withBakedOrigin:detail.filter(d=>d.baked).length,acrossBeforeRear:before.length,medianDDCAcross:median(cross.map(d=>d.ddc)),
   highDDCBothOrigins:before.filter(d=>d.ddc>=.99&&d.baked).length,
   highDDCBeforeRear:before.filter(d=>d.ddc>=.99).length,earliest:cross[0]?.tick??null}
  console.log(name,result)
  totals[name]={result,detail}
 }
}
await writeFile('evidence/market-lanes60.json',JSON.stringify(totals))
