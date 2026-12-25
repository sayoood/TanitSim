import {axles} from './axles.js'
import {variant} from './catalog.js'

const {PI,sin,cos,min,max,abs,hypot}=Math
const radius=5.23,ramp=3.0
export const turnStart=111.5,arcLength=PI*radius+ramp,turnSpan=2*turnStart+arcLength
const samples=512,step=arcLength/samples
// Integrate a symmetric pair of clothoids and a constant-radius middle.
// Heading is exact even between stations. The table stores the rear axle.
function angle(u){
 if(u>arcLength/2)return PI-angle(arcLength-u)
 return (u<ramp?.5*u*u/ramp:u-ramp/2)/radius
}
const X=[0],Z=[0]
for(let i=0;i<samples;i++){
 const a=angle((i+.5)*step)
 X.push(X[i]+step*cos(a))
 Z.push(Z[i]-step*sin(a))
}
const half=-Z[samples]/2
export const rear=c=>axles[variant('car',c.id)].rear
export function turnPose(m,side,centre,lane,offset){
 const out=m<=turnSpan/2
 let x,z,theta,scale=1
 if(m>=turnStart&&m<=turnStart+arcLength){
  const u=m-turnStart,i=min(samples-1,Math.floor(u/step)),f=u/step-i
  x=turnStart+X[i]+f*(X[i+1]-X[i])
  z=half+Z[i]+f*(Z[i+1]-Z[i])
  theta=-angle(u)
 }else{
  const a=out?1:-1
  x=out?m:turnSpan-m
  const p=1.864+3.7*(lane||0),t=min(1,max(0,(x-75)/28))
  const slope=(half-p)*6*t*(1-t)/28
  z=a*(p+(half-p)*t*t*(3-2*t))
  theta=(out?0:-PI)+a*Math.atan(slope)
  scale=hypot(1,slope)
 }
 const h=side*PI/2+theta
 return {x:side*(x+offset*cos(theta)),z:centre+side*(z+offset*sin(theta)),h:Math.atan2(sin(h),cos(h)),scale}
}
// Queue along the whole hairpin, including a lead that has already
// turned back. Merge only where the two lanes actually converge.
export function turnSpeed(sim,c,m,side,centre,overlaps){
 const r=rear(c),cornerSpeed=3.12+.09*(c.id%4)
 const distance=max(0,turnStart-m,m-turnStart-arcLength)
 let v=min((9.82+.42*(c.id%4))*sim.cfg.pace,12.4,Math.sqrt(cornerSpeed**2+4.4*distance),
   Math.sqrt(7.6**2+4.4*max(0,distance-38)))
 function follow(gap,speed){
  v=min(v,max(0,speed+gap*.9/sim.cfg.gap),Math.sqrt(speed*speed+7*max(0,gap)))
 }
 for(const a of sim.cars){
  if(a===c||a.cross!==c.cross||a.x*side<0||a.kind!=='car')continue
  const next=a.turnM??(a.dir===side?abs(a.x)-rear(a):turnSpan-abs(a.x)-rear(a))
  const lead=next-m
  if(lead<0||lead===0&&a.id>c.id||lead>48)continue
  if(c.lane!==a.lane){
   if(m>turnSpan-85)continue
   // Leave space to zipper at low relative speed before the taper.
   if(m<85){
    // Separate by more than the swept length before either front
    // corner can reach the adjacent lane. Do not box in a side-by-side
    // arrival if the other driver is still stationary at the merge.
    const spacing=lead-9
    v=min(v,max(min(2,(71-m)*.35),a.v+spacing,0))
    continue
   }
  }
  follow(lead-7,a.v)
 }
 const e=sim.ego
 if(e.x*side>20&&abs(e.z-centre)<12){
  // Sample the upcoming footprint on both sides of the bend, including
  // a stopped driver in the return lane hidden around the corner.
  for(let s=.5;s<=36;s+=1){
   const q=turnPose(m+s,side,centre,c.lane,r)
   if(overlaps({...q,id:c.id,kind:'car'},e,.42)){
    const speed=max(0,e.v*cos(e.h-q.h))
    follow(s-2,speed)
    break
   }
  }
 }
 return max(0,v)
}
