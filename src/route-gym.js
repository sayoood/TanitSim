// Navigator routes inside the second world: from a place of the ring to the stop under the big wall of TanitRLGym.
// The plan has the same shape as a plan of the first world (path, distance, spec), so tracking, pilot and records work as before.
import {zones} from './sim.js'
import {siteWorld,laneFrom,siteZones} from './site.js'
const {hypot,ceil,max,min}=Math
export const firstSite=zones.length-siteZones.length
export const gymZone=zones.findIndex(z=>z.name==='TanitRLGym')
// Places that can start a drive to the hall
export const gymOrigins=zones.map((z,i)=>i).filter(i=>i>=firstSite&&zones[i].site==='ring'&&['de','service','gym'].includes(zones[i].region)&&i!==gymZone)
export const isSiteTrip=(from,to)=>zones[to]?.region==='gym'&&zones[from]?.site==='ring'
// The pilot stops at the end of "Gym in", facing the big wall.
export function gymGoal(net){
 const road=net.roads.find(r=>r.id==='g3'),lane=net.lanesOfRoad[road.index].find(l=>l.type==='driving')
 return {lane,m:lane.length-.4}
}
const cache=new Map()
export function planGymRoute(from){
 if(!gymOrigins.includes(from)&&from!==gymZone)throw Error('Choose a start in TaniWorld Ring')
 if(cache.has(from))return clone(cache.get(from))
 const w=siteWorld('ring'),net=w.net,a=laneFrom(net,...zones[from].from),goal=gymGoal(net)
 const lanes=net.route(a.lane,goal.lane)
 if(!lanes)throw Error('No way to TanitRLGym from here')
 const path=[],turns=[],names=[]
 let distance=0
 const push=p=>{
  if(path.length){const q=path.at(-1),d=hypot(q.x-p.x,q.z-p.z);if(d<1e-6)return;distance+=d}
  path.push({x:p.x,z:p.z,m:distance})
 }
 lanes.forEach((lane,k)=>{
  const m0=k?0:a.m,m1=k===lanes.length-1?goal.m:lane.length,n=max(1,ceil((m1-m0)/1.8))
  if(lane.junction&&lane.turn)turns.push({m:distance,turn:lane.turn})
  for(let i=0;i<=n;i++){const p=net.along(lane,m0+(m1-m0)*i/n);push(p)}
  const r=lane.road.name;if(!lane.junction&&r&&names.at(-1)!==r&&lane.length>30)names.push(r)
 })
 if(distance<12)throw Error('Select a longer route')
 const plan={kind:'site',from,to:gymZone,path,distance,entry:null,circle:null,goalLane:goal.lane.index,turns,
  spec:{version:1,from,to:gymZone,start:zones[from].name,destination:'TanitRLGym',metres:distance,via:names.slice(0,4),goal:{x:path.at(-1).x,z:path.at(-1).z}}}
 cache.set(from,plan)
 return clone(plan)
}
const clone=p=>({...p,path:p.path.map(q=>({...q})),turns:p.turns.map(q=>({...q})),spec:{...p.spec,via:[...p.spec.via],goal:{...p.spec.goal}}})
// Lines of the lanes around a plan, for the small map in the Navigator.
export function gymContext(plan){
 const net=siteWorld('ring').net,out=[]
 let x0=1e9,z0=1e9,x1=-1e9,z1=-1e9
 for(const p of plan.path){x0=min(x0,p.x);x1=max(x1,p.x);z0=min(z0,p.z);z1=max(z1,p.z)}
 for(const l of net.lanes){
  if(l.junction||l.type!=='driving')continue
  const line=[];for(let i=0;i<l.n;i+=6){const x=l.X[i],z=l.Z[i];if(x>x0-250&&x<x1+250&&z>z0-250&&z<z1+250)line.push({x,z})}
  if(line.length>1)out.push(line)
 }
 return out
}
