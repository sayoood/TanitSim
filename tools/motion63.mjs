import {createSim,step,footHeight,wrap,phase,overlaps,pilot,cycleSite,delta} from '../src/sim.js'
import {footPose} from '../src/footfall.js'
import {audit} from './crossing-audit.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'

const empty={density:0,walkers:3,shopWalkers:0,sideTraffic:0,promenade:0,transit:0,bike:0,circleCars:0,overhead:0}
const idle={steer:0,brake:1,throttle:0}
export function gaitAudit(){
 const sim=createSim(0,empty),all=[]
 for(const p of sim.people)all.push({id:p.id,departures:0,arrivals:0,maxStepDeg:0,maxV:0,street:[],curve:[],pivot:[],other:[],peakLift:0,feet:[],heading:p.h})
 while(sim.tick<114*60){
  step(sim,idle)
  for(const [i,p] of sim.people.entries()){
   const row=all[i]
   if(p.moving&&!row.was){
    assert.ok(phase(p.base,sim.time)>=16.18&&phase(p.base,sim.time)<16.7)
    row.departures++
   }
   if(!p.moving&&row.was)row.arrivals++
   row.was=p.moving
   const dh=Math.abs(wrap(p.h-row.heading))
   row.maxStepDeg=Math.max(row.maxStepDeg,dh*180/Math.PI);row.heading=p.h
   row.maxV=Math.max(row.maxV,p.v)
   if(p.moving&&Math.abs(p.d)<8.1)assert.ok(phase(p.base,sim.time)>=16.18)
   for(const leg of [0,1]){
    const a=footPose(p,leg,footHeight),prev=row.feet[leg],c=Math.cos(p.h),s=Math.sin(p.h)
    const x=p.x+c*a.center+s*a.forward,z=p.z+s*a.center-c*a.forward
    row.peakLift=Math.max(row.peakLift,a.lift)
    assert.ok(Number.isFinite(a.y)&&Math.abs(a.c*a.c+a.s*a.s-1)<1e-10)
    if(a.stance&&prev?.stance&&(dh>0||p.v>0)){
     const slip=Math.hypot(x-prev.x,z-prev.z)*1000
     const key=p.moving&&p.walk===1?'street':p.landing!=null&&dh>0&&p.walk===1?'curve':p.wait>0&&dh>0?'pivot':'other'
     row[key].push(slip)
    }
    row.feet[leg]={x,z,stance:a.stance}
   }
  }
 }
 for(const r of all){
  delete r.feet;delete r.heading;delete r.was
  for(const key of ['street','curve','pivot','other']){
   const values=r[key].sort((a,b)=>a-b)
   r[key]={n:values.length,p95_mm_tick:values[Math.floor(values.length*.95)],max_mm_tick:values.at(-1)}
  }
 }
 return all
}
export function riderAudit(smoothTraffic){
 const s=createSim(7,{smoothTraffic}),rider=s.people.find(p=>p.kind==='cyclist')
 let yieldTicks=0,peakLean=0,minGap=Infinity,firstAcc=null
 for(let i=0;i<60*20;i++){
  const prior=rider.v
  step(s,pilot(s))
  if(firstAcc==null&&rider.v>0)firstAcc=(rider.v-prior)*60
  assert.ok(!overlaps(s.ego,rider))
  peakLean=Math.max(peakLean,Math.abs(rider.lean??0))
  if(rider.launched&&Math.abs(rider.d-s.ego.d)<2){
   minGap=Math.min(minGap,delta(cycleSite,s.ego.s))
   if(s.ego.v<.4)yieldTicks++
  }
 }
 return {smoothTraffic,firstAcc,peakLean,yieldTicks,minGap,completed:rider.complete,contacts:s.contacts,guards:s.emergencyClamps}
}
export function trafficAudit(smoothTraffic,zone=0){
 const s=createSim(zone,{smoothTraffic,orbitPreview:true}),prev=new Map()
 const counts={},samples=[],jerk=[]
 let hard=0,lamps=0,starts=0
 for(let i=0;i<60*36;i++){
  step(s,pilot(s))
  for(const a of s.cars){
   const id=a.trackId??a.id,last=prev.get(id)
   if(last){
    const acc=(a.v-last.v)*60
    if(acc< -4)hard++
    if(a.lamps>0&&!a.brake)lamps++
    if(a.v>0&&last.v===0){starts++;samples.push(acc)}
    if(last.acc!=null&&acc>0)jerk.push(Math.max(0,acc-Math.max(0,last.acc))*60)
    if(smoothTraffic)assert.ok(Math.abs(a.longAcc-acc)<1e-8)
    prev.set(id,{v:a.v,acc})
   }else{
    counts[a.kind]=(counts[a.kind]??0)+1
    prev.set(id,{v:a.v})
   }
  }
 }
 jerk.sort((x,y)=>x-y)
 return {smoothTraffic,zone,counts,starts,peakStartAcc:Math.max(0,...samples),positiveJerkP99:jerk[Math.floor(jerk.length*.99)],positiveJerkMax:jerk.at(-1),lampHoldTicks:lamps,hardBrakeTicks:hard,meters:s.meters,contacts:s.contacts,interventions:s.emergencyClamps}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const walkers=gaitAudit(),bicycle=[false,true].map(riderAudit)
 const traffic=[0,7,9,13].flatMap(zone=>[false,true].map(enabled=>trafficAudit(enabled,zone)))
 const junction=[]
 for(const opts of [{mode:'keys',seed:42},{seed:132,dest:177.6},{seed:42,dest:194.4},{seed:983,dest:177.6}]){
  const {sample,...r}=audit({...opts,cfg:{smoothTraffic:true,orbitPreview:true},hold:100,end:160})
  junction.push(r)
 }
 await writeFile('evidence/ped63-tests.json',JSON.stringify({walkers,bicycle,traffic,junction},null,2))
 console.log(walkers[0],bicycle,traffic.map(t=>[t.zone,t.smoothTraffic,t.starts,t.peakStartAcc,t.positiveJerkP99,t.contacts,t.interventions]))
}