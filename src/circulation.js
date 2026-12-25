// Use a common arc coordinate for giving way, longitudinal following and
// route-specific separation. Positions on the return roads are continuous.
import {accelerate} from './road-response.js'
import {lap,halfLap,returnLength,runLength,midpoint,hub,quarter,toHub,mod,across,loopPose} from './round.js'
const {abs,min,max,sqrt}=Math
const crossing=hub.distance(2),stride=hub.R*quarter
export const hold=hub.line-4.11
export function pass(c){
 if(c.orbit!=null){
  const t=mod(c.orbit+returnLength/2,lap)
  return {arm:t<halfLap?1:3,n:2,q:t%halfLap-returnLength/2}
 }
 if(c.spur)return across(c.spur.t,c.spur.arm)
 if(c.s<432||c.s>665||c.cross||c.flow)return null
 return {arm:c.dir===-1?2:0,n:2,q:c.dir===-1?crossing-toHub(c.s):toHub(c.s)}
}
export function indication(a){
 const p=pass(a)
 if(!p)return 0
 const {n,q}=p,dist=hub.distance(n)
 if(q>dist+3||q< -27)return 0
 if(n===1||q>dist-hub.approach-12.1)return 1
 return n===3?-1:0
}
export function flash(tick,id=0){return (tick+id*13)%43<22}
function armProgress(p,k){
 if(((p.arm+p.n)%4)===k&&p.q>hub.distance(p.n)-hub.approach-3)return p.q-hub.distance(p.n)
 if(p.arm===k&&p.q<hub.approach+3)return returnLength+p.q
 return null
}
function speedForLead(d,other,gap){
 const space=max(0,d-6.46),v=max(0,other.v)
 return min(.51*v+space*(.6/gap),sqrt(v*v+5.73*space),1.5*space)
}
// Return a longitudinal target and a separate stop bound. Traffic that has
// already entered a junction retains priority through the shared arc.
export function itinerary(sim,c,preferred){
 const p=pass(c)
 if(!p)return {speed:preferred,remaining:Infinity}
 const {arm,n,q}=p,dist=hub.distance(n)
 let speed=preferred,remaining=Infinity,priority=null
 const untilArrival=-q,toExit=dist-q
 if(untilArrival<22&&toExit> -1)speed=min(speed,sqrt(6.43**2+3.38*max(0,untilArrival)))
 let branch=0,progress=0
 if(q<hub.approach&&(arm%2)){
  branch=arm;progress=returnLength+q
 }else if(q>dist-hub.approach&&(arm+n)%2){
  branch=(arm+n)%4;progress=q-dist
 }
 if(branch&&progress<returnLength-runLength)
  speed=min(speed,sqrt(5.11**2+3.95*max(0,runLength-progress)))
 const follow=(d,b)=>{
  if(d<=0||d>54)return
  // A stale association can report a stopped lead only a few metres
  // ahead after it has left the shared lane. A path cannot be shorter
  // than its chord, allowing for lateral offset from the lane.
  if(b===sim.ego&&c.orbit!=null&&sim.cfg.orbitPreview)
   d=max(d,Math.hypot(b.x-c.x,b.z-c.z)-2.5)
  speed=min(speed,speedForLead(d,b,sim.cfg.gap))
 }
 function check(other){
  if(other===c||abs(other.x-c.x)>65||abs(other.z-c.z)>65)return
  const b=pass(other)
  if(!b)return
  if(branch){
   const ahead=armProgress(b,branch)
   if(ahead!=null)follow(ahead-progress,other)
  }
  if(c.orbit!=null&&other.orbit!=null){
   follow(mod(other.orbit-c.orbit,lap),other)
  }
  const bdist=hub.distance(b.n)
  if(q< -48||q>dist+38||b.q< -48||b.q>bdist+38)return
  if(b.arm===arm){
   if(b.n===n||max(q,b.q)<min(dist,bdist)-hub.approach+5.5)follow(b.q-q,other)
   return
  }
  if((b.arm+b.n-arm-n)%4===0&&q>dist-hub.approach-18&&b.q>bdist-hub.approach-18)
   follow(toExit-(bdist-b.q),other)
  const before=mod(arm-b.arm,4)
  // B enters from the left and stays in the circle through our merge.
  // Estimate its arrival at the tangent point. An uncommitted B must
  // still yield at its own entrance. Stop with the front behind the line.
  if(before<b.n&&(b.q>hold||b.q+other.v*.37+other.v*other.v/7.72>hold)){
   const merge=hub.approach+before*stride-b.q
   const space=max(0,hold-q),v=max(0,c.v)
   const delay=min(2.7,2*space/(v+sqrt(v*v+4.4*space)+.001))
   const speedAtGap=max(2,other.v,min(6.43,other.v+2.1*(.75+delay)))
   if(q<hold&&merge> -8.5&&merge<speedAtGap*(sim.cfg.yieldGap+delay+1.04)+1.81){
    // The preview buffer may request a stop before an actual conflict.
    // Once fully committed, keep a safe gap by following the shared lane.
    const braking=v*v/13.6
    // Never demand an instantaneous speed reduction for a new arrival.
    // If braking would carry us through the entry, complete the merge.
    if(v>.12&&space<braking&&b.q<hold)return
    remaining=min(remaining,max(braking,space-(c===sim.ego?.56:.19)))
    priority=other.trackId??other.id??'ego'
    speed=min(speed,1.39*remaining,sqrt(5.05*remaining))
   }
  }
  // Following across a shared sector only matters once the other arm
  // has entered. Don't brake for someone who is waiting at their line.
  if(b.q<=hold)return
  for(const k of [-before,4-before]){
   const overlap=min(n,k+b.n)-max(0,k)
   if(overlap<=0)continue
   const gap=b.q+k*stride-q
   if(gap<=0||gap>36)continue
   const last=hub.distance(min(n,k+b.n))-hub.approach
   if(q<=last+3.4&&q+gap<=last+6.85)follow(gap,other)
  }
 }
 for(const a of sim.cars)check(a)
 check(sim.ego)
 return {speed,remaining,priority}
}
function setOrbit(c,t){
 c.orbit=mod(t,lap)
 const p=loopPose(c.orbit)
 Object.assign(c,p,{s:midpoint,d:p.x})
}
export function sideCars(cars,cfg,ego,overlaps){
 // Continuous east-west flow. Phase offsets avoid dropping the first
 // vehicle into the circulating lane at the start of the scenario.
 const count=cfg.circleCars,extra=[]
 for(let i=0;i<count;i++){
  const id=4000+i
  const u=mod((i*lap/count)+lap-91+((cfg.seed%43)-20)*.77,lap)
  const c={id,kind:'car',v:5.7,brake:false}
  setOrbit(c,u)
  const p=pass(c)
  if(p.q>hold-8&&p.q<crossing+5){
   setOrbit(c,u-p.q-9)
   c.v=2.79
  }
  if([ego,...cars].some(a=>overlaps(c,a,4.7)))extra.push(c)
  else cars.push(c)
 }
 // Relocate a blocked spawn on the return legs. Keep requested populations
 // while leaving gaps on the approaches, especially for dense configurations.
 for(const c of extra){
  let widest=0,best=0
  for(let i=0;i<320;i++){
   const t=(i+.5)*lap/320,v=t%halfLap
   if(v<crossing+31||v>halfLap-32)continue
   let d=Infinity
   for(const a of cars)if(a.orbit!=null)d=min(d,abs(t-a.orbit),lap-abs(t-a.orbit))
   if(d>widest){
    const p={...c,...loopPose(t)}
    if(![ego,...cars].some(a=>overlaps(p,a,.42))){widest=d;best=t}
   }
  }
  setOrbit(c,best);c.v=4.27
  if(widest>12)cars.push(c)
 }
}
import {blockActor,intervene} from './interventions.js'
// A vehicle can still obstruct a circulating lane after a map match moves
// it onto a different exit. Look along the follower's actual curved path.
// Restrict this conservative stationary-obstacle preview to slow ego traffic.
export function orbitClearance(c,e,overlaps){
 const dx=e.x-c.x,dz=e.z-c.z
 if(abs(e.v)>1.8||abs(dx)>24||abs(dz)>24||dx*Math.sin(c.h)-dz*Math.cos(c.h)<=0)return Infinity
 const end=min(18,6+c.v*c.v/6+.45*c.v)
 if(dx*dx+dz*dz>(end+6)**2)return Infinity
 const probe={id:c.id,kind:c.kind}
 for(let d=0;d<=end;d+=.5){
  Object.assign(probe,loopPose(c.orbit+d))
  if(!overlaps(probe,e,.14))continue
  let lo=max(0,d-.5),hi=d
  for(let i=0;i<4;i++){
   const mid=.5*(lo+hi)
   Object.assign(probe,loopPose(c.orbit+mid))
   if(overlaps(probe,e,.14))hi=mid
   else lo=mid
  }
  return lo
 }
 return Infinity
}
// hit(list,probe,skip,margin): the first actor of the list that overlaps the probe; the default is the plain search.
export function moveOrbit(sim,c,dt,overlaps,hit=(list,probe,skip,margin)=>list.find(a=>a!==skip&&overlaps(probe,a,margin))??null){
 const desired=(7.52+.22*(c.id%5))*sim.cfg.pace
 let {speed,remaining,priority}=itinerary(sim,c,desired)
 if(sim.cfg.orbitPreview){
  const gap=orbitClearance(c,sim.ego,overlaps)
  if(Number.isFinite(gap)){
   const free=max(0,gap-1.04)
   speed=min(speed,.92*free,sqrt(5.2*free))
  }
 }
 const before=c.v
 const safe=sqrt((3.86*dt)**2+7.72*remaining)-3.86*dt
 const v=accelerate(sim,c,min(remaining/dt,max(0,before-7.2*dt,min(before+2.18*dt,before+(speed-before)*2.12*dt,safe))),dt)
 const proposed={kind:c.kind,id:c.id} // a probe: the pose is all that is read from it
 setOrbit(proposed,c.orbit+v*dt)
 const blocked=overlaps(proposed,sim.ego,.011)||hit(sim.cars,proposed,c,.011)
 c.yieldTo=priority
 if(!blocked)Object.assign(c,{x:proposed.x,z:proposed.z,h:proposed.h,d:proposed.d,orbit:proposed.orbit})
 c.v=blocked?0:v
 if(before-c.v>7.21*dt)intervene(sim,c,before,c.v,'roundabout',blocked?blockActor(sim,c,proposed,overlaps,.011):undefined)
 c.brake=before-c.v>.65*dt||c.v<.35
}

