// SI, displacements from static sag. Body axes right / up / back.
// The four wheel-centre offsets are ordered FL FR RL RR.
import {slopeForce} from './grade.js'
import {rearOffset,wheelbase} from './catalog.js'
import {spec} from './body.js'
const {cos,sin,abs,min,max}=Math
const clip=(x,l,h)=>min(h,max(l,x))
export const pivotHeight=.54
export const rideNames=['Rigid','Comfort','Sport']
export function selectRide(sim,mode){
 if(!Number.isInteger(mode)||mode<0||mode>2)throw Error('Unknown suspension')
 delete sim.damper
 if(mode){
  sim.cfg.suspension=mode
  sim.ego.ride={heave:0,pitch:0,roll:0,heaveRate:0,pitchRate:0,rollRate:0,wheels:[0,0,0,0]}
 }else{
  delete sim.cfg.suspension;delete sim.ego.ride
 }
}
export function checkRide(cfg,r){
 if(!cfg?.suspension&&r==null)return
 if(![1,2].includes(cfg?.suspension)||!r||!Array.isArray(r.wheels)||r.wheels.length!==4||
   ![r.heave,r.pitch,r.roll,...r.wheels].every(v=>Number.isFinite(v)&&abs(v)<=.3)||
   ![r.pitchRate,r.rollRate,r.heaveRate].every(v=>Number.isFinite(v)&&abs(v)<10))throw Error('Invalid suspension pose')
}
// A continuous, world-fixed road profile. Long waves are shared along the
// wheelbase. The rear tyres encounter the same surface after the fronts.
export function surface(x,z){
 const a=sin(.61*x+.77*z),b=sin(1.42*x-.53*z)
 return .0035*a+.0024*b+.0021*cos(2.17*z+1.91*x)+.0015*sin(5.31*x-3.74*z)+
  .0012*sin(7.21*z+5.23*x)*cos(.44*z-.26*x)+.003*max(0,sin(.63*x-1.08*z))**18
}
export function rideStep(sim,dt){
 const e=sim.ego,r=e.ride
 if(!r)return
 const d=sim.damper??={speed:[0,0,0,0],prior:null}
 const h=e.h,cs=cos(h),sn=sin(h),rear=rearOffset(e),front=wheelbase(e)-rear
 const sport=sim.cfg.suspension===2
 const ms=e.model==='q4'?1910:2020,mu=49,k=sport?45600:31500,c=sport?3650:2660
 const base=[],xs=[],zs=[]
 for(let i=0;i<4;i++){
  const x=(i%2?1:-1)*(i<2?.795:.785),z=i<2?-front:rear
  xs.push(x);zs.push(z)
  base.push(surface(e.x+x*cs-z*sn,e.z+x*sn+z*cs))
 }
 // Semi-implicit integration at 240 Hz, linear excitation across a step.
 const sub=4,t=dt/sub
 const load=e.acc-(sim.cfg.rampPhysics&&e.parking?slopeForce(e.parking):0)
 for(let j=1;j<=sub;j++){
  let lift=0,tilt=ms*.455*clip(load,-11,6),lean=ms*.415*clip(e.v*e.yaw,-10,10)
  for(let i=0;i<4;i++){
   const x=xs[i],z=zs[i],prior=d.prior?.[i]??base[i],road=prior+(base[i]-prior)*j/sub
   const gap=r.wheels[i]-r.heave+z*r.pitch-x*r.roll
   const rate=d.speed[i]-r.heaveRate+z*r.pitchRate-x*r.rollRate
   const sway=(r.wheels[i]-r.wheels[i^1]-2*x*r.roll)*(sport?12800:8200)
   const f=k*gap+c*rate+125000*(gap-clip(gap,-.078,.064))+sway
   lift+=f;tilt-=z*f;lean+=x*f
   const tire=225000*(road-r.wheels[i])+192*((base[i]-prior)/dt-d.speed[i])
   d.speed[i]+=(tire-f)*t/mu
  }
  for(let i=0;i<4;i++)r.wheels[i]+=t*d.speed[i]
  r.heaveRate+=t*lift/ms;r.pitchRate+=t*tilt/(ms*1.72);r.rollRate+=t*lean/(ms*.435)
  r.heave+=t*r.heaveRate;r.pitch+=t*r.pitchRate;r.roll+=t*r.rollRate
 }
 d.prior=base
}
// Return origin + world-space basis in Three.js right/up/back convention.
export function bodyBasis(e){
 if(e.body)return rigidBasis(e)
 const p=(e.ride?.pitch??0)+(e.parking?.grade??0),r=(e.ride?.roll??0)+(e.parking?.bank??0),ch=cos(e.h),sh=sin(e.h),cp=cos(p),sp=sin(p),cr=cos(r),sr=sin(r)
 const right=[ch*cr-sh*sp*sr,cp*sr,sh*cr+ch*sp*sr]
 const up=[-ch*sr-sh*sp*cr,cp*cr,-sh*sr+ch*sp*cr]
 const back=[-sh*cp,-sp,ch*cp]
 const origin=[e.x-pivotHeight*up[0],(e.parking?.y??0)+(e.ride?.heave??0)+pivotHeight*(1-up[1]),e.z-pivotHeight*up[2]]
 return {origin,right,up,back}
}
// Rigid body of the second world: e.x and e.z are the centre of mass.
function rigidBasis(e){
 const {pitch:p,roll:r,y}=e.body,g=spec(e).cg,ch=cos(e.h),sh=sin(e.h),cp=cos(p),sp=sin(p),cr=cos(r),sr=sin(r)
 const right=[ch*cr-sh*sp*sr,cp*sr,sh*cr+ch*sp*sr],up=[-ch*sr-sh*sp*cr,cp*cr,-sh*sr+ch*sp*cr],back=[-sh*cp,-sp,ch*cp]
 return {origin:[e.x-g*up[0],y,e.z-g*up[2]],right,up,back}
}
export function localPoint(e,x,y,z){
 const a=bodyBasis(e)
 return a.origin.map((o,i)=>o+x*a.right[i]+y*a.up[i]+z*a.back[i])
}
