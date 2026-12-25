import {createSim,step,pilot,zones,overlaps,signal,sideSignal,crosses,delta} from '../src/sim.js'
import {writeFile} from 'node:fs/promises'
const reports=[]
for(const crowded of [false,true])for(const zone of (crowded?[0,6]:zones.map((_,i)=>i))){
 const s=createSim(zone,crowded?{density:75,pace:1.35,gap:.75,seed:1,walkers:28}:{})
 const report={zone,crowded,count:s.cars.length,seconds:90,red:0,pilotRed:0,sideRed:0,sidePasses:0,carCar:0,personCar:0,personPerson:0,egoActor:0,peakDecel:0,snaps:0,events:[]}
 const cars=s.cars,people=s.people,all=cars.concat(people)
 const prev=cars.map(a=>a.v),priorS=cars.map(a=>a.s)
 for(let tick=0;tick<report.seconds*60;tick++){
  const before=s.ego.s
  step(s,pilot(s))
  for(const x of crosses)if(Math.abs(s.ego.x)<9&&delta(x,before)>=12.69&&delta(x,s.ego.s)<12.69&&delta(s.ego.s,before)>0&&signal(x,s.time)==='red')report.pilotRed++
  for(let i=0;i<cars.length;i++){
   const a=cars[i],brake=(prev[i]-a.v)*60
   if(brake>7.21){
    report.snaps++
    if(report.events.length<4)report.events.push({time:s.time,id:a.id,s:a.s,prev:prev[i],v:a.v,brake,neighbors:all.filter(b=>a!==b&&Math.hypot(a.x-b.x,a.z-b.z)<9).map(b=>[b.id,b.s,b.d,b.v])})
   }
   report.peakDecel=Math.max(report.peakDecel,brake)
   if(a.cross){
    if(a.x*a.dir> -15&&a.x*a.dir-a.v/60<=-15){
     report.sidePasses++
     if(sideSignal(a.cross,s.time)==='red')report.sideRed++
    }
   }else for(const x of crosses)if(delta(x,priorS[i])*a.dir>=12.69&&delta(x,a.s)*a.dir<12.69&&signal(x,s.time)==='red')report.red++
   prev[i]=a.v;priorS[i]=a.s
  }
  for(let i=0;i<all.length;i++){
   const a=all[i]
   if(overlaps(s.ego,a))report.egoActor++
   for(let j=0;j<i;j++){
    const b=all[j]
    if(overlaps(a,b))report[a.kind==='person'?b.kind==='person'?'personPerson':'personCar':'carCar']++
   }
  }
 }
 Object.assign(report,{contacts:s.contacts,meters:s.meters,clamps:s.emergencyClamps})
 console.log(zone,crowded,Math.round(s.meters),s.contacts,report.red,report.pilotRed,report.sideRed,report.sidePasses,report.snaps,Math.round(report.peakDecel),report.carCar,report.personPerson)
 reports.push(report)
}
await writeFile(process.argv.includes('--junction')?'evidence/traffic-junction.json':process.argv.includes('--circle')?'evidence/traffic-circle.json':'evidence/traffic.json',JSON.stringify(reports,null,2))
