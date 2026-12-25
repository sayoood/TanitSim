import {createSim,step,pilot,at,overlaps,wrap,width,medianContact} from '../src/sim.js'
import {motionProbe} from '../src/analysis.js'
import {dimensions,variant} from '../src/catalog.js'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const round=n=>Math.round(n*1e4)*.0001
const size=c=>dimensions[variant(c.kind,c.id)]
const runs=[]
const all=process.argv.includes('--long')
for(const seed of all?[1,42,983]:[42]){
 for(const [density,pace,gap] of [[16,.84,1.95],[32,1,1.55],[60,1.15,1.1]]){
  for(const [approach,truckSpeed,drive] of [[49,67,'pilot'],[56,67,'pilot'],[56,67,'yield'],[56,72,'hold'],[68,77,'pilot'],[74,56,'pilot']]){
   const cfg={density,pace,gap,approach,truckSpeed,seed,sideTraffic:0,promenade:0,walkers:0,overhead:0,transit:0,circleCars:0}
   const sim=createSim(13,cfg),a=sim.cars[1]
   const summary={seed,density,pace,gap,approach,truckSpeed,drive,overlaps:0,contacts:0,median:0,edge:0,clamps:0,meters:0,events:[],minCarGap:999,minLeaderGap:999,fullWidthSpeedError:0,fullWidthCartAcc:0,speedError:0,cartAcc:0,peakLateral:0,peakA:0,maxAngle:0,worstRear:0,commits:0,cancels:0,complete:0,brake:0}
   const last=new Map()
   let latest=null
   for(let i=0;i<60*(all?56:33);i++){
    const cmd=pilot(sim)
    if(drive==='yield'&&i>=240&&i<410){cmd.throttle=0;cmd.brake=.155}
    if(drive==='hold'&&i<420){cmd.throttle=0;cmd.brake=1}
    step(sim,cmd)
    const e=sim.ego
    if(drive==='pilot'||i>420)summary.brake=Math.max(summary.brake,-e.acc)
    const lead=motionProbe(e,dimensions.concept,a,size(a))
    summary.minCarGap=Math.min(summary.minCarGap,lead.clearance)
    if(Math.abs(e.d-a.d)<2.33&&a.s>e.s)summary.minLeaderGap=Math.min(summary.minLeaderGap,lead.clearance)
    const events=sim.passingEvents
    if(events&&events.at(-1)!==latest){
     let start=latest?events.indexOf(latest)+1:0
     for(const p of events.slice(start)){
      if(p.type==='commit'){
       summary.commits++;summary.worstRear=Math.max(summary.worstRear,-p.rearAfter)
       assert.ok(!p.veto&&p.rearAfter>=-sim.cfg.rearLimit)
      }
      if(p.type==='cancel')summary.cancels++
      if(p.type==='complete')summary.complete++
      if(p.actor===5203)summary.events.push([p.tick,p.type,p.to,p.follower??null,p.veto??'',p.rearGap==null?null:round(p.rearGap)])
     }
     latest=events.at(-1)
    }
    for(const c of sim.cars){
     if(c.s<695||c.s>2507)continue
     if(sim.cars.some(b=>b.id>c.id&&overlaps(c,b))||overlaps(c,e))summary.overlaps++
     if(medianContact(c,c.s))summary.median++
     if(Math.abs(c.d)+size(c)[0]/2>width(c.s))summary.edge++
     const prev=last.get(c)
     if(prev&&prev.tick===i-1){
      const vd=(c.d-prev.d)*60
      const speed=Math.hypot(c.x-prev.x,c.z-prev.z)*60
      if(c.s<=2498){
       summary.fullWidthSpeedError=Math.max(summary.fullWidthSpeedError,Math.abs(speed-c.v))
       summary.fullWidthCartAcc=Math.max(summary.fullWidthCartAcc,Math.abs(speed-prev.speed)*60)
      }
      summary.speedError=Math.max(summary.speedError,Math.abs(speed-c.v))
      summary.cartAcc=Math.max(summary.cartAcc,Math.abs((speed-prev.speed)*60))
      prev.x=c.x;prev.z=c.z;prev.speed=speed
      summary.peakLateral=Math.max(summary.peakLateral,Math.abs(vd))
      summary.peakA=Math.max(summary.peakA,Math.abs(vd-prev.vd)*60)
      if(c.pass?.phase==='cross')summary.maxAngle=Math.max(summary.maxAngle,Math.abs(wrap(c.h-at(c.s).h-(c.dir<0?Math.PI:0))))
      prev.vd=vd;prev.tick=i;prev.d=c.d
     }else last.set(c,{tick:i,vd:0,d:c.d,x:c.x,z:c.z,speed:c.v})
    }
   }
   Object.assign(summary,{contacts:sim.contacts,clamps:sim.emergencyClamps,meters:sim.meters})
   runs.push(summary)
   if(summary.clamps||summary.contacts||summary.overlaps||summary.edge||summary.median)console.log('inspect',seed,density,approach,truckSpeed,drive,summary.clamps,summary.contacts,summary.overlaps,summary.edge,summary.median)
  }
 }
}
const sum=k=>runs.reduce((a,r)=>a+r[k],0)
const high=k=>Math.max(...runs.map(r=>r[k]))
const low=k=>Math.min(...runs.map(r=>r[k]))
const report={runs:runs.length,meters:sum('meters'),commits:sum('commits'),complete:sum('complete'),cancels:sum('cancels'),contacts:sum('contacts'),overlaps:sum('overlaps'),median:sum('median'),edge:sum('edge'),clamps:sum('clamps'),through2498Error:high('fullWidthSpeedError'),through2498Acc:high('fullWidthCartAcc'),speedError:high('speedError'),cartAcc:high('cartAcc'),peakLateral:high('peakLateral'),peakA:high('peakA'),peakHeading:high('maxAngle'),worstRear:high('worstRear'),closestGap:low('minCarGap'),minLeaderGap:low('minLeaderGap'),peakBrake:high('brake')}
console.log(report)
console.log(runs.filter(r=>r.seed===42&&r.density===32).map(r=>[r.approach,r.drive,r.events.map(x=>x[0]+x[1]).join(' ')]))
await writeFile(all?'evidence/overtakes.json':'trial17.json',JSON.stringify({report,runs},null,2))

