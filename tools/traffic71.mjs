import {createSim,step,at,overlaps,wrap,DT} from '../src/sim.js'
import {dimensions,variant} from '../src/catalog.js'
import {writeFileSync} from 'node:fs'
const report=[]
for(const [n,config] of Object.entries({default:{},dense:{sideTraffic:5,promenade:48,pace:1.26,gap:1.15},slow:{pace:.68,sideTraffic:5,promenade:48,gap:2}})){
 const sim=createSim(0,{...config,smoothTraffic:true})
 const r={name:n,config,seconds:180,completed:0,turnsByArm:{},teleports:0,trackChanges:0,overlaps:0,curbCrossings:0,maxStep:0,maxYaw:0,maxBrake:0,haltSeconds:0}
 const cars=sim.cars.filter(c=>c.kind==='car'&&c.cross)
 let prior=cars.map(c=>({...c})),stopped=cars.map(()=>0)
 for(let t=0;t<r.seconds*60;t++){
  step(sim,{brake:1,steer:0,throttle:0})
  for(const [i,c] of cars.entries()){
   const p=prior[i],d=Math.hypot(c.x-p.x,c.z-p.z)
   if(d>1)r.teleports++
   if(c.trackId!==p.trackId)r.trackChanges++
   r.maxStep=Math.max(r.maxStep,d)
   if(p.turnM!=null&&c.turnM==null){
    r.completed++
    const arm=at(c.cross).z+','+Math.sign(c.x)
    r.turnsByArm[arm]=(r.turnsByArm[arm]||0)+1
   }
   prior[i]={x:c.x,z:c.z,h:c.h,turnM:c.turnM,trackId:c.trackId,v:c.v}
   if(c.turnM==null){stopped[i]=0;continue}
   stopped[i]=c.v<.05?stopped[i]+1:0
   r.haltSeconds=Math.max(r.haltSeconds,stopped[i]*DT)
   r.maxYaw=Math.max(r.maxYaw,Math.abs(wrap(c.h-p.h))/DT)
   r.maxBrake=Math.max(r.maxBrake,(p.v-c.v)/DT)
   const [w,,l]=dimensions[variant(c.kind,c.id)]
   if(Math.abs(c.z-at(c.cross).z)+.5*(w*Math.abs(Math.sin(c.h))+l*Math.abs(Math.cos(c.h)))>7.5)r.curbCrossings++
   if(sim.cars.some(a=>a!==c&&overlaps(a,c)))r.overlaps++
  }
 }
 console.log(r)
 report.push(r)
}
writeFileSync('evidence/traffic71.json',JSON.stringify(report,null,2))
