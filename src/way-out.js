// Way out after an impact or beside the road. The driver looks at the ground
// around the car, tries short arcs forwards and backwards against everything
// that stands there and drives the one that leads back to the route.
import {occupied} from './loop-physics.js'
import {solidsNear} from './site.js'
import {egoSize,rearOffset,wheelbase} from './catalog.js'
const {sin,cos,abs,min,max,hypot,floor,ceil,atan2,tan}=Math
const wrap=a=>atan2(sin(a),cos(a)),clamp=(v,l,h)=>max(l,min(h,v))
const CELL=.25,R=15,N=R*2/CELL,LOCK=.55,steers=[-1,-.66,-.33,0,.33,.66,1]
// Distance in metres from every cell around the car to the nearest obstacle.
export function clearanceField(sim){
 const e=sim.ego,D=new Float32Array(N*N).fill(99),ox=e.x-R,oz=e.z-R,y=e.body?.y??0
 const box=(b,grow=0)=>{
  const w=(b.w??1.9)/2+grow,l=(b.l??4.6)/2+grow,s=sin(b.h??0),c=cos(b.h??0),reach=hypot(w,l)
  if(abs(b.x-e.x)>R+reach||abs(b.z-e.z)>R+reach)return
  const i0=max(0,floor((b.x-reach-ox)/CELL)),i1=min(N-1,ceil((b.x+reach-ox)/CELL)),j0=max(0,floor((b.z-reach-oz)/CELL)),j1=min(N-1,ceil((b.z+reach-oz)/CELL)),edge=CELL*.6
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){const x=ox+(i+.5)*CELL-b.x,z=oz+(j+.5)*CELL-b.z;if(abs(x*c+z*s)<w+edge&&abs(x*s-z*c)<l+edge)D[j*N+i]=0}
 }
 for(const c of [...sim.cars,...(sim.kerb??[])]){
  if(c.ground!=null&&abs(c.ground-y)>2.4)continue
  const run=abs(c.v)>.6?c.v*2.6:0;box({...c,x:c.x+sin(c.h)*run/2,z:c.z-cos(c.h)*run/2,l:(c.l??4.6)+abs(run)})
 }
 for(const p of sim.people)if(!p.fall)box({x:p.x,z:p.z,h:0,w:.5,l:.5},.5)
 for(const o of sim.objects??[])if(o.mass)box(o)
 if(sim.world){for(const b of solidsNear(sim.world,e.x,e.z,R+3)){if(b.gone||b.y!=null&&(y>b.y+b.height-.12||y+1.4<b.y))continue;box(b.r!=null?{x:b.x,z:b.z,h:0,w:b.r*2,l:b.r*2}:b)}}
 else for(let j=0;j<N;j++)for(let i=0;i<N;i++)if(occupied(ox+(i+.5)*CELL,oz+(j+.5)*CELL))D[j*N+i]=0
 // Two sweeps give the distances.
 const a=CELL,b=CELL*1.4142
 for(let j=0;j<N;j++)for(let i=0;i<N;i++){const k=j*N+i;let d=D[k];if(!d)continue;if(i)d=min(d,D[k-1]+a);if(j){d=min(d,D[k-N]+a);if(i)d=min(d,D[k-N-1]+b);if(i<N-1)d=min(d,D[k-N+1]+b)}D[k]=d}
 for(let j=N-1;j>=0;j--)for(let i=N-1;i>=0;i--){const k=j*N+i;let d=D[k];if(!d)continue;if(i<N-1)d=min(d,D[k+1]+a);if(j<N-1){d=min(d,D[k+N]+a);if(i<N-1)d=min(d,D[k+N+1]+b);if(i)d=min(d,D[k+N-1]+b)}D[k]=d}
 return (x,z)=>{const i=floor((x-ox)/CELL),j=floor((z-oz)/CELL);return i<0||j<0||i>=N||j>=N?1.4:D[j*N+i]}
}
// The car as four circles along its length.
function shape(e){
 const [w,,l]=egoSize(e),b=rearOffset(e),q=l/8,r=hypot(w/2,q)-.07
 return {r,at:[-3,-1,1,3].map(k=>b+k*q),wb:wheelbase(e),b}
}
export function findArc(sim,aim,last=0,ban=0){
 const e=sim.ego,D=clearanceField(sim),S=shape(e),goal=aim(16),start={x:e.x-S.b*sin(e.h),z:e.z+S.b*cos(e.h),h:e.h}
 const near=(p,i)=>D(p.x+S.at[i]*sin(p.h),p.z-S.at[i]*cos(p.h)),first=S.at.map((_,i)=>near(start,i))
 const line=[];for(let d=-6;d<=20;d+=2)line.push(aim(d))
 const beside=p=>{const x=p.x+S.b*sin(p.h),z=p.z-S.b*cos(p.h);let q=99;for(const a of line)q=min(q,hypot(a.x-x,a.z-z));return q}
 const move=(p,steer,dir,d)=>{const h=p.h+dir*d*tan(steer*LOCK)/S.wb,m=(h+p.h)/2;return {x:p.x+dir*d*sin(m),z:p.z-dir*d*cos(m),h}}
 const cost=p=>{const dx=goal.x-p.x,dz=goal.z-p.z,far=hypot(dx,dz);return far+4.2*abs(wrap(atan2(dx,-dz)-p.h))*min(1,far/4)}
 const D1=.375
 // Wedged cars accept less room at first.
 for(const [room,rise,slack] of [[.12,.34,.06],[.02,.16,.12],[-.1,.05,.3]]){
  const free=(p,run)=>{for(let i=0;i<4;i++)if(near(p,i)<min(S.r+room,first[i]-slack+rise*run))return false;return true}
  let best=null,least=Infinity
  for(const dir of [1,-1])if(dir!==ban)for(const k of steers){
   let p=start
   for(let s=1;s<=(dir>0?20:15);s++){
    p=move(p,k,dir,D1);const run=s*D1;if(!free(p,run))break
    if(s%4&&s!==2)continue
    const base=run*.12+.4*beside(p)+(dir<0?2.2+run*.35:0)+(last&&dir!==last?1.1:0)+(s===2?1.5:0)
    // What can follow from here?
    let then=cost(p)+(dir<0?6:1.5)
    for(const q of steers){let g=p;for(let t=1;t<=20;t++){g=move(g,q,1,D1);if(!free(g,run+t*D1))break;if(t>5&&t%3===0){const v=cost(g)+t*D1*.12+abs(q-k)*.15;if(v<then)then=v}}}
    if(base+then<least){least=base+then;best={dir,steer:k*LOCK/.57,run,cost:least}}
   }
  }
  if(best)return best
 }
 return null
}
// Free road along the route for a car of this size.
function openAhead(sim,aim,reach=13){
 const D=clearanceField(sim)
 for(let d=2;d<=reach;d+=1){const p=aim(d);if(D(p.x,p.z)<egoSize(sim.ego)[0]/2+.02)return false}
 return true
}
const limits=v=>({throttle:v<2.3?.42:0,brake:v>3.2?.3:0})
export function wayOut(sim,c,aim){
 const e=sim.ego;if(!e.body||!aim||sim.story||sim.parking||sim.site?.park&&!sim.site.park.done)return c
 const r=sim.wayOut??={on:false,last:-99,held:0,t:0,arc:null,from:0,dir:0,rest:0};if(sim.contact)r.last=sim.time
 if(!r.on){
  if(r.rest>0){r.rest-=1/60;return c}
  const s=sin(e.h),k=cos(e.h),slow=abs(e.v)<.45
  // Against something, or behind a wreck that will not move again.
  const wreck=slow&&!c.reason&&sim.cars.some(o=>{if(!o.loose&&!o.moved||abs(o.v)>.3)return false;const dx=o.x-e.x,dz=o.z-e.z,f=dx*s-dz*k;return f>-2&&f<13&&abs(dx*k+dz*s)<7})
  r.held=slow&&!c.reverse&&(sim.time-r.last<5||wreck)?r.held+1/60:0
  if(r.held<1.2)return c
  Object.assign(r,{on:true,held:0,t:0,arc:null,dir:0})
 }
 r.t+=1/60
 if(r.t>50){r.on=false;r.rest=25;return c}
 const q=aim(0),dx=e.x-q.x,dz=e.z-q.z
 if(r.t>1.5&&abs(dx*cos(q.h)+dz*sin(q.h))<.9&&abs(wrap(e.h-q.h))<.3&&e.v>-.2&&openAhead(sim,aim)){r.on=false;r.last=-99;return c}
 const gone=abs(e.wheelTravel-r.from)
 // Wheels turn or push without moving the car: try the other direction.
 r.stall=r.arc&&abs(e.v)<.12?(r.stall??0)+1/60:0;r.ban=max(0,(r.ban??0)-1/60)
 if(r.stall>1.1){r.stall=0;r.ban=3.5;r.no=r.arc.dir;r.arc=null;r.wait=0}
 if(!r.arc||gone>=r.arc.run-.12*abs(e.v)*2||r.arc.dir>0&&gone>1.3||sim.contact&&gone>.6||r.wait>0){
  r.wait=max(0,(r.wait??0)-1/60)
  if(r.wait<=0||!r.arc){r.arc=findArc(sim,aim,r.dir,r.ban>0?r.no:0);r.from=e.wheelTravel;r.wait=r.arc?0:.5;if(r.arc)r.dir=r.arc.dir}
 }
 if(!r.arc)return {...c,steer:0,throttle:0,brake:1,reverse:false}
 const hold=limits(abs(e.v)),a=r.arc
 return {...c,steer:clamp(a.steer,-1,1),throttle:a.dir<0&&e.v<-1.9?0:hold.throttle,brake:hold.brake,reverse:a.dir<0,reason:'way out'}
}
