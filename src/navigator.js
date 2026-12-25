// Build directed routes from drivable lane paths. Each instruction is
// indexed by metres on the selected path, including any connector.
import {at,zones,length,norm,narrow,createSim} from './sim.js'
import {hub,runLength,tour,mainEntry} from './round.js'
import {boulevard,laneCentre,span,corner,near,quarter,entryPath,exitPath} from './promenade.js'
import {trackTrip} from './route-track.js'
import {planGymRoute,isSiteTrip,gymOrigins,gymZone} from './route-gym.js'
export {gymOrigins,gymZone,isSiteTrip}

export const origins=[0,7,1,20,2,3,13,4,14,5,6,9,8,10]
export const destinations=[0,7,1,20,2,11,12,3,13,4,14,5,6,8,10]
const {min,max,ceil,hypot}=Math
const market=length-92
const ease=t=>{t=min(1,max(0,t));return t*t*(3-2*t)}
function roadLane(s,enter,outer){
 const t=norm(market-s)
 const d=enter&&t<165?(outer?1:ease((148-t)/77)):0
 return at(s,(narrow(s)?1.52:1.85)+3.27*d)
}
export function planRoute(from,to){
 if(isSiteTrip(from,to))return planGymRoute(from)
 if(!origins.includes(from)||!destinations.includes(to)||from===to)throw Error('Choose a different destination')
 const a=zones[from],b=zones[to],path=[]
 let distance=0,entry=null,circle=null
 const push=(p,kind)=>{
  if(path.length){
   const q=path.at(-1),d=hypot(q.x-p.x,q.z-p.z)
   if(d<1e-6)return
   if(d>6)throw Error('Discontinuous road geometry')
   distance+=d
  }
  path.push({x:p.x,z:p.z,m:distance,kind})
 }
 const section=(start,end,pose,kind)=>{
  const n=max(1,ceil((end-start)/1.8))
  for(let i=0;i<=n;i++)push(pose(start+(end-start)*i/n),kind)
 }
 const link=(u,v,dir)=>section(dir*u,dir*v,t=>{
  const z=dir*t,blend=ease((min(z,span-z)-corner)/20)
  return boulevard(z,dir*(near+(laneCentre(z,1)-near)*blend))
 },'link')
 const route=()=>{
  let start=a.s
  if(a.u!=null){
   const dir=a.returning?-1:1
   if(b.u!=null&&(b.u-a.u)*dir>0){link(a.u,b.u,dir);return}
   link(a.u,dir===1?span-corner:corner,dir)
   section(0,quarter,t=>exitPath(t,dir),'exit')
   start=(dir>0?186:market)+corner
   section(start,start+40,s=>at(s,5.12-3.27*ease((s-start)/40)),'merge')
   start+=40
  }
  const main=(finish,enter=false)=>{
   const size=norm(finish-start)
   const outer=enter&&norm(market-start)<90
   const offset=norm(mainEntry-start)
   section(start,start+size,s=>roadLane(norm(s),enter,outer),'road')
   if(!b.arm&&offset<size){
    // Interpolate on the existing sampled road. Do not insert points into
    // old itineraries because that would change the recorded route length.
    const n=max(1,ceil(size/1.8)),index=offset*n/size
    const base=path.length-n-1+Math.min(n-1,Math.floor(index))
    const a=path[base],q=path[base+1]
    circle=a.m+(q.m-a.m)*(index-Math.floor(index))
   }
  }
  if(b.u!=null){
   main(market-corner,true)
   entry=distance
   section(0,quarter,entryPath,'entry')
   link(corner,b.u,1)
  }else if(b.arm){
   main(mainEntry)
   circle=distance
   section(0,hub.distance(b.arm)+runLength-34,t=>tour(t,b.arm),'circle')
  }else main(b.s)
 }
 route()
 if(distance<12)throw Error('Select a longer route')
 return {from,to,path,distance,entry,circle,arm:b.arm??(circle!=null?2:undefined),
  spec:{version:1,from,to,start:a.name,destination:b.name,metres:distance,
   via:[...(a.u!=null?['Palm Promenade']:[]),...(entry!=null?['Market right turn']:[]),...(b.arm?['Orchard exit '+b.arm]:[])],
   goal:{x:path.at(-1).x,z:path.at(-1).z}}}
}
export function beginTrip(from,to,driver='pilot',cfg={}){
 if(!['pilot','refe'].includes(driver))throw Error('Invalid route driver')
 const plan=planRoute(from,to),s=createSim(from,cfg),e=s.ego
 if(plan.kind==='site'){
  s.site.goal=plan.goalLane
  s.trip={...plan,spec:{...plan.spec,driver},driver,cursor:0,station:0,best:0,progressTick:0,off:0,status:'driving'}
  trackTrip(s)
  return s
 }
 // The free-drive museum preset always turns. In Navigator the
 // destination chooses the branch. Set the departure lane before tick 0.
 delete e.enter
 if(zones[from].u==null){
  e.d=plan.entry!=null&&plan.entry<90?5.12:narrow(e.s)?1.52:1.85
  Object.assign(e,at(e.s,e.d))
 }
 s.trip={...plan,spec:{...plan.spec,driver},driver,cursor:0,station:0,best:0,progressTick:0,off:0,status:'driving'}
 trackTrip(s)
 return s
}
export function contextRoads(){
 const line=(n,f)=>Array.from({length:Math.ceil(n/5)+1},(_,i)=>f(min(i*5,n)))
 return [line(length,t=>at(t)),line(span,t=>boulevard(t)),...[1,3].map(arm=>line(hub.distance(arm)+runLength,t=>tour(t,arm)))]
}
