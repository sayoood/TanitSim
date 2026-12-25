import {createSim,step,pilot,overlaps,sideSignal,signal,crosses,delta,DT} from '../src/sim.js'
import {span,laneCentre,divider} from '../src/promenade.js'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const configs=[{},...process.argv.slice(2).map(seed=>({seed:+seed,density:75,pace:1.35,gap:.75,promenade:48,sideTraffic:5,walkers:28}))]
const cases=[]
for(const cfg of configs)for(const zone of [8,9,10]){
 const sim=createSim(zone,cfg),e=sim.ego,seconds=188
 const row={zone,seconds,cfg:sim.cfg,cars:sim.cars.length,walkers:sim.people.length,red:0,redSide:0,pilotRed:0,passes:0,contacts:0,overlaps:0,peak:0,clamps:0,events:[],minMedianGap:100,maxLaneError:0,exitTime:null,stops:{}}
 const prev=sim.cars.map(a=>[a.v,a.x,a.s]),all=[...sim.cars,...sim.people]
 for(let i=0;i<60*seconds;i++){
  const x=e.x,z=e.z
  step(sim,pilot(sim))
  if(e.u!=null&&e.u>75&&e.u<span-75){
   row.minMedianGap=Math.min(row.minMedianGap,Math.abs(e.lateral)-divider(e.u)-1.105)
   row.maxLaneError=Math.max(row.maxLaneError,Math.abs(Math.abs(e.lateral)-laneCentre(e.u,1)))
  }
  if(e.u==null&&e.z<(zone===10?77:-201)&&row.exitTime==null)row.exitTime=sim.time
  if(z>104.69&&e.z<=104.69&&Math.abs(e.x)<9&&signal(crosses[2],sim.time)==='red')row.pilotRed++
  if(x>15&&e.x<=15&&Math.abs(e.z+(zone===10?-92:186))<8&&sideSignal(crosses[zone===10?2:1],sim.time)==='red')row.pilotRed++
  for(let n=0;n<all.length;n++){
   const a=all[n]
   for(let j=0;j<n;j++){
    const b=all[j]
    if(Math.abs(a.x-b.x)<=11&&Math.abs(a.z-b.z)<=11&&overlaps(a,b)){
     row.overlaps++
     if(row.events.length<5)row.events.push({time:sim.time,a:a.id,b:b.id})
    }
   }
   if(a.kind==='person')continue
   const old=prev[n],acc=(old[0]-a.v)/DT
   row.peak=Math.max(row.peak,acc)
   if(acc>7.21){row.clamps++;if(row.events.length<5)row.events.push({time:sim.time,id:a.id,x:a.x,z:a.z,acc,before:old[0],v:a.v})}
   if(a.cross){
    if(old[1]*a.dir<=-15&&a.x*a.dir> -15){
     row.passes++
     if(sideSignal(a.cross,sim.time)==='red'){row.redSide++;if(row.events.length<5)row.events.push({red:true,time:sim.time,id:a.id,x:a.x,z:a.z})}
    }
   }else for(const c of crosses)if(delta(c,old[2])*a.dir>=12.69&&delta(c,a.s)*a.dir<12.69&&signal(c,sim.time)==='red')row.red++
   if(a.kind==='bus'&&a.wait&&a.v<.06){
    const key=a.id+'-'+(a.station||0)
    if(!row.stops[key])row.stops[key]={position:a.flow>0?a.u:span-a.u,seconds:0}
    row.stops[key].seconds+=DT
   }
   old[0]=a.v;old[1]=a.x;old[2]=a.s
  }
 }
 row.meters=sim.meters;row.contacts=sim.contacts
 cases.push(row)
 console.log(zone,cfg.seed,row.meters.toFixed(1),row.exitTime,row.red,row.redSide,row.pilotRed,row.contacts,row.overlaps,row.peak,row.clamps,row.events)
}
await writeFile('evidence/link-traffic.json',JSON.stringify(cases,null,2))
for(const row of cases){
 assert.ok(row.exitTime&&row.meters>1250)
 assert.equal(row.red+row.redSide+row.pilotRed+row.contacts+row.overlaps+row.clamps,0)
}
