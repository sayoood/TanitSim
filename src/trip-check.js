import {planRoute} from './navigator.js'
import {since} from './build.js'
import {navigation} from './sim.js'
import {outcomes,routeFields} from './route-track.js'

const fail=()=>{throw Error('Invalid Navigator itinerary or end state')}
const bounded=(x,high)=>Number.isFinite(x)&&x>=0&&x<=high
export function checkHit(hit,prior,tick){
 if(!hit||!Number.isSafeInteger(hit.tick)||hit.tick<=prior||hit.tick>tick||typeof hit.event!=='string'||
  !hit.event.length||hit.event.length>80||hit.actor!=null&&!Number.isSafeInteger(hit.actor)||
  ![hit.v,hit.x,hit.z,hit.h].every(Number.isFinite))throw Error('Invalid contact onset')
 if(hit.part!=null||hit.feature!=null||hit.steer!=null){
  if(!['body','front left','front right','rear left','rear right'].includes(hit.part)||
    !['core','curb','apron','sign','stem','nose'].includes(hit.feature)||
    !Number.isFinite(hit.steer)||Math.abs(hit.steer)>.571)throw Error('Invalid contact geometry')
 }
}
export function checkTrip(meta){
 const r=meta.route
 if(!r){
  if(meta.frames.some(f=>f?.ego?.route!=null||f?.nav?.destination!=null))fail()
  return
 }
 const mode={pilot:'Route pilot',refe:'External · sync'}[r.driver]
 if(!['pilot','refe'].includes(r.driver)||mode!==meta.mode||meta.zone!==r.from)fail()
 const plan=planRoute(r.from,r.to),{spec}=plan
 if(r.version!==1||spec.start!==r.start||r.destination!==spec.destination||
  !Number.isFinite(r.metres)||Math.abs(r.metres-spec.metres)>.005||
  !Number.isFinite(r.goal?.x)||!Number.isFinite(r.goal?.z)||
  Math.hypot(r.goal.x-spec.goal.x,r.goal.z-spec.goal.z)>.005||JSON.stringify(r.via)!==JSON.stringify(spec.via))fail()
 const last=meta.frames.at(-1),end=r.end
 let previous
 for(const f of meta.frames){
  const u=f?.ego?.route,n=f?.nav
  if(!u||!n||u.to!==r.to||u.name!==r.destination||n.destination!==u.name||
   !bounded(u.remaining,r.metres+.001)||!bounded(u.error,200)||n.remaining!==u.remaining||
   n.status!==u.status||u.status!=='driving'&&(f!==last||u.status!==end?.status)||
   previous&&Math.abs(previous.ego.route.remaining-u.remaining)>(f.tick-previous.tick)*1.5+2)fail()
  if(since(meta,36)||u.exitArm!=null||u.toExit!=null){
   const fields=routeFields(plan,u.remaining)
   for(const key of ['arm','toCircle','exitArm','toExit','toEntry']){
    if(fields[key]===undefined){
     if(Object.hasOwn(u,key))fail()
    }else if(key==='arm'||key==='exitArm'){
     if(u[key]!==fields[key])fail()
    }else if(!Number.isFinite(u[key])||Math.abs(fields[key]-u[key])>1e-7)fail()
   }
  }
  const guide=navigation(f.ego.s,f.ego)
  if(guide.command!==n.command||guide.text!==n.text)fail()
  previous=f
 }
 if(!end){
  if(Object.values(outcomes).includes(meta.stopReason))fail()
  return
 }
 if(!Object.hasOwn(outcomes,end.status)||meta.stopReason!==outcomes[end.status]||
  !Number.isSafeInteger(end.tick)||!bounded(end.tick-last.tick,2)||
  !bounded(end.remaining,r.metres+.001)||!bounded(end.error,200)||
  !bounded(end.speed,52)||!bounded(end.meters,1e7)||!bounded(end.meters-last.meters,1.8)||
  Math.abs(end.remaining-last.nav.remaining)>3.1)fail()
 if('pose'in end||'contacts'in end||'impact'in end){
  const p=end.pose,d=end.tick-last.tick
  if(!p||![p.x,p.z,p.h].every(Number.isFinite)||!Number.isSafeInteger(end.contacts)||end.contacts<0||
   Math.hypot(p.x-last.ego.x,p.z-last.ego.z)>d*.9+.0001||
   Math.abs(Math.atan2(Math.sin(p.h-last.ego.h),Math.cos(p.h-last.ego.h)))>d*.3+.0001)fail()
  if(end.status==='impact'){
   checkHit(end.impact,end.tick-1,end.tick)
   if(end.speed!==0||end.contacts!==1||last.contacts!==Number(d===0)||
    Math.hypot(end.impact.x-p.x,end.impact.z-p.z)>.91)fail()
  }else if('impact'in end||end.contacts!==0)fail()
 }
 if(end.status==='arrived'&&(r.driver!=='pilot'||end.speed!==0||end.remaining>=.85||end.error>1.85))fail()
 if(end.status==='reached'&&(r.driver!=='refe'||end.speed<=0||end.remaining>=.1||end.error>2.25))fail()
 if(end.status==='offline'&&r.driver!=='refe')fail()
 if(end.tick===last.tick&&(end.speed!==last.ego.v||end.error!==last.ego.route.error||end.remaining!==last.nav.remaining))fail()
}
