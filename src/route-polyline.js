import {rearOffset} from './catalog.js'
import {tripPoint} from './route-track.js'

// Convert the planned road centre into Q4 rear axle coordinates at 1 m spacing.
// No future pilot state, participants, traffic lights or timing enter this input.
export function routePolyline(s){
 const t=s.trip,e=s.ego,d=rearOffset(e),sn=Math.sin(e.h),cs=Math.cos(e.h)
 const path=[]
 for(let j=0;j<=60;j++){
  const m=Math.min(t.station+j,t.distance)
  const p=tripPoint(t,m),q=tripPoint(t,Math.min(m+.7,t.distance))
  const a=m+.0001>=t.distance?tripPoint(t,m-.3):p
  const dx=q.x-a.x,dz=q.z-a.z,l=Math.hypot(dx,dz)
  if(l<1e-8)break
  const x=p.x-d*dx/l-e.x+d*sn,z=p.z-d*dz/l-e.z-d*cs
  path.push([x*sn-z*cs,-x*cs-z*sn])
  if(m>=t.distance){
   const [f,left]=path.at(-1)
   for(let r=1;r<=60-j;r++)path.push([f+r*(dx*sn-dz*cs)/l,left-r*(dx*cs+dz*sn)/l])
   break
  }
 }
 return path
}

// Diagnostic only. Separates the longitudinal task from the steering task.
// A 4-9 m preview smooths the lane samples through the exit transition.
export function routeSteer(line,speed,wheelbase){
 const ahead=Math.max(4,Math.min(9,3+.45*speed))
 const i=Math.floor(ahead),t=ahead-i
 const [x,y]=line[i].map((v,j)=>v+(line[i+1][j]-v)*t)
 return Math.max(-1,Math.min(1,-Math.atan2(2*wheelbase*y,x*x+y*y)/.57))
}
