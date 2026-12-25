import {progressLimit} from './progress.js'
import {toHub,hub} from './round.js'
const {min,max,abs,hypot,sin,cos,sqrt}=Math
export const outcomes={arrived:'Arrived',reached:'Destination crossed',offRoute:'Off route',blocked:'No progress for 45 s',impact:'Contact',offline:'REFe unavailable',cancelled:'Route cancelled'}
// The last 20 Hz sample may precede the stop by one or two physics ticks.
export function tripEnd(s){
 const {tick,meters,contacts,ego:e,trip:t}=s
 const end={status:t.status,tick,meters,remaining:e.route.remaining,error:e.route.error,speed:e.v,
  pose:{x:e.x,z:e.z,h:e.h},contacts}
 if(t.status==='impact')end.impact=structuredClone(s.impacts.at(-1))
 return end
}
export function finishTrip(s,status){
 const t=s.trip
 if(!t||t.status!=='driving')return
 t.status=status;t.endTick=s.tick
 s.ego.route.status=status
}
// Turn instructions follow itinerary progress, independent of which road
// the physical map matcher assigns to a drifting vehicle.
export function routeFields(t,remaining){
 const at=t.distance-remaining
 const toEntry=t.entry==null?Infinity:t.entry-at
 const toCircle=t.circle==null?Infinity:t.circle-at
 const toExit=t.arm?hub.distance(t.arm)+toCircle:Infinity
 return {...(toEntry>0&&toEntry<152?{toEntry}:{}),
  ...(toCircle>0&&toCircle<110?{arm:t.arm,toCircle}:{}),
  ...(t.arm&&toCircle<=0&&(t.arm!==2||toExit> -6)?{exitArm:t.arm,toExit:max(0,toExit)}:{})}
}
const exits={1:['right','first'],2:['straight','second'],3:['left','third']}
// The policy has no stop instruction. A directed gate crossing is a separate
// outcome from the built-in driver's stop. Never modify a model command.
export function trackTrip(s){
 const t=s.trip,e=s.ego
 if(!t||t.status!=='driving')return
 const p=t.path
 let error=Infinity,at=t.station,cursor=t.cursor,heading=0
 for(let i=max(0,t.cursor-5);i<min(p.length-1,t.cursor+7);i++){
  const a=p[i],b=p[i+1],m=b.m-a.m,dx=(b.x-a.x)/m,dz=(b.z-a.z)/m
  const x=e.x-a.x,z=e.z-a.z,u=min(m,max(0,x*dx+z*dz))
  const d=hypot(x-dx*u,z-dz*u)
  if(d<error){at=a.m+u;error=d;cursor=i;heading=sin(e.h)*dx-cos(e.h)*dz}
 }
 t.cursor=cursor;t.station=at
 const remaining=max(0,t.distance-at)
 const goal=p.at(-1),prev=p.at(-2),len=goal.m-prev.m
 const signed=((e.x-goal.x)*(goal.x-prev.x)+(e.z-goal.z)*(goal.z-prev.z))/len
 const crossed=t.gate<0&&signed>=0
 t.gate=signed
 if(at>=t.best+1){t.best=at;t.progressTick=s.tick}
 t.off=error>5.9||heading<-.1?t.off+1:0
 const toEntry=t.entry==null?Infinity:t.entry-at
 const toCircle=t.circle==null?Infinity:t.circle-at
 if(toEntry<52&&toEntry>0&&e.u==null)e.enter=true
 if(t.arm&&t.arm!==2&&toCircle<65&&toCircle>0&&!e.spur)e.spur={arm:t.arm,t:toHub(e.s),d:e.d-1.85}
 e.route={to:t.to,name:t.spec.destination,remaining,error,status:t.status,...routeFields(t,remaining),...(t.turns?turnField(t,at):{})}
 if(s.contact)finishTrip(s,'impact')
 else if(t.off>=60)finishTrip(s,'offRoute')
 else if(error<=1.85&&heading>.75&&remaining<.85&&t.driver==='pilot'&&abs(e.v)<(s.site?.04:.00001))finishTrip(s,'arrived')
 else if(error<=2.25&&heading>.75&&remaining<.1&&crossed&&e.v>0&&t.driver==='refe')finishTrip(s,'reached')
 else if(s.tick-t.progressTick>=progressLimit)finishTrip(s,'blocked')
}
// Second world: the next turn of the planned lanes
function turnField(t,at){
 for(const q of t.turns)if(q.m>at-4&&q.turn!=='straight')return {turn:q.turn,toTurn:max(0,q.m-at)}
 return {}
}
export function routeNav(e,n){
 const r=e?.route
 if(!r)return n
 const base={...n,destination:r.name,remaining:r.remaining,status:r.status}
 if(r.status!=='driving')return {...base,text:outcomes[r.status]||'Route ended',command:'unknown'}
 if(r.toEntry!=null&&r.toEntry<95)return {...base,next:'Market junction',distance:r.toEntry,command:'right',text:'Turn right at Market'}
 if(r.toCircle!=null||r.toExit>3){
  const [command,ordinal]=exits[r.arm??r.exitArm]??[]
  return {...base,next:r.name,distance:r.toCircle??r.toExit,limit:r.exitArm?30:n.limit,command,text:'Take the '+ordinal+' exit'}
 }
 if(r.exitArm===2)return {...base,limit:30,command:'straight',text:'Continue straight'}
 if(r.exitArm)return {...base,next:r.name,distance:r.remaining,limit:30,command:'straight',text:'Continue to destination'}
 if(r.remaining<min(n.distance,68))return {...base,next:r.name,distance:r.remaining,command:'straight',text:'Continue to destination'}
 return base
}
export function tripSpeed(sim,v){
 const trip=sim.trip
 if(!trip||trip.driver!=='pilot')return v
 const d=max(0,trip.distance-trip.station-.22)
 return min(v,sqrt(3.55*d),1.2*d)
}
export function tripPoint(t,m){
 let i=t.cursor
 while(i<t.path.length-2&&t.path[i+1].m<m)i++
 const a=t.path[i],b=t.path[i+1],d=(m-a.m)/(b.m-a.m)
 return {x:a.x+(b.x-a.x)*d,z:a.z+(b.z-a.z)*d}
}
