// Racing line, speed profile and the two circuit pilots.
import {crossSection} from './net.js'
import {G,grip} from './body.js'
import {wheelbase,rearOffset} from './catalog.js'
const {sin,cos,abs,min,max,hypot,sqrt,atan2,atan,floor,sign}=Math
const clamp=(v,l,h)=>max(l,min(h,v)),wrap=a=>atan2(sin(a),cos(a))
// Shortest-curvature line inside the track limits, found by relaxation.
export function racingLine(net,road,half=6,margin=1.55){
 const step=4,n=Math.round(road.length/step),d=road.length/n,P=Array.from({length:n},(_,i)=>net.pose(road,i*d)),t=new Float64Array(n)
 const pt=i=>{const k=(i+n)%n,p=P[k];return [p.x-cos(p.h)*t[k],p.z-sin(p.h)*t[k]]}
 const lim=half-margin
 for(const stride of [8,4,2,1])for(let it=0;it<260;it++)for(let i=0;i<n;i++){
  const a=pt(i-stride),b=pt(i+stride),a2=pt(i-2*stride),b2=pt(i+2*stride),p=P[i]
  // Fourth difference: curvature should change slowly.
  const gx=(4*(a[0]+b[0])-a2[0]-b2[0])/6,gz=(4*(a[1]+b[1])-a2[1]-b2[1])/6
  const want=-((gx-p.x)*cos(p.h)+(gz-p.z)*sin(p.h))
  t[i]=clamp(t[i]+.55*(want-t[i]),-lim,lim)
 }
 const X=new Float64Array(n),Z=new Float64Array(n),Y=new Float64Array(n),K=new Float64Array(n),S=new Float64Array(n+1)
 for(let i=0;i<n;i++){[X[i],Z[i]]=pt(i);Y[i]=P[i].y}
 for(let i=0;i<n;i++){const j=(i+1)%n;S[i+1]=S[i]+hypot(X[j]-X[i],Z[j]-Z[i])}
 for(let i=0;i<n;i++){
  const a=(i-2+n)%n,b=(i+2)%n,h0=atan2(X[i]-X[a],Z[a]-Z[i]),h1=atan2(X[b]-X[i],Z[i]-Z[b])
  K[i]=wrap(h1-h0)/(.5*(hypot(X[i]-X[a],Z[i]-Z[a])+hypot(X[b]-X[i],Z[b]-Z[i])))
 }
 return {road,n,d,t,X,Z,Y,K,S,length:road.length,cache:new Map()}
}
// Fastest speed at each point for a given share of the available grip.
export function speedProfile(line,mu,share=.86,power=125,top=68){
 const key=mu.toFixed(3)+share.toFixed(2);if(line.cache.has(key))return line.cache.get(key)
 const {n,K,S}=line,v=new Float64Array(n),A=mu*G*share,ds=i=>S[i+1]-S[i]
 for(let i=0;i<n;i++)v[i]=min(top,sqrt(A/max(1e-4,abs(K[i])+.0002)))
 for(let r=0;r<2;r++)for(let i=n-1;i>=0;i--){const j=(i+1)%n,lat=min(1,v[j]*v[j]*abs(K[j])/A);v[i]=min(v[i],sqrt(v[j]**2+2*A*.9*sqrt(max(.02,1-lat*lat))*ds(i)))}
 for(let r=0;r<2;r++)for(let i=0;i<n;i++){const j=(i+1)%n,lat=min(1,v[i]*v[i]*abs(K[i])/A);v[j]=min(v[j],sqrt(v[i]**2+2*min(4.2,power/max(5,v[i]))*sqrt(max(.02,1-lat*lat))*ds(i)))}
 line.cache.set(key,v);return v
}
const nearestOn=(line,x,z,hint)=>{
 let best=1e18,at=0;const from=hint==null?0:hint-12,to=hint==null?line.n:hint+30
 for(let k=from;k<to;k++){const i=(k+line.n)%line.n,q=(line.X[i]-x)**2+(line.Z[i]-z)**2;if(q<best){best=q;at=i}}
 return hint!=null&&best>900?nearestOn(line,x,z,null):at
}
export function racePilot(sim){
 const e=sim.ego,{line}=sim.world,site=sim.site,mu=grip('racing',site.weather??{})
 const share=site.raceShare??.80,V=speedProfile(line,mu,share),b=rearOffset(e),v=max(0,e.v)
 const i=site.lineAt=nearestOn(line,e.x,e.z,site.lineAt??null),L=clamp(5+v*.42,6,30)
 let k=i,sum=0;while(sum<L){sum+=line.S[k+1]-line.S[k];k=(k+1)%line.n}
 const dx=line.X[k]-e.x-(-b)*sin(e.h)*1,dz=line.Z[k]-e.z-b*cos(e.h),err=wrap(atan2(dx,-dz)-e.h),D=hypot(dx,dz)
 // Feed forward for understeer and catch a sliding rear axle.
 const slip=atan2(e.vl??0,max(3,v)),steer=atan(2*wheelbase(e)*sin(err)/D*(1+.0021*v*v))+.55*slip
 let a=min(...[0,1,2,3].map(j=>(V[(i+1+j*2)%line.n]-v)*(j?1.1:1.5)+(j?j*.5:0)))
 const lat=abs(e.v*(e.yaw??0))/(mu*G),room=sqrt(max(.04,1-min(1,lat)**2))
 return {steer:clamp(steer/.57,-1,1),throttle:clamp(a*.5+(a>0?.2:0),0,room),brake:clamp(-a*.18,0,room),reverse:false,esc:true,boost:1.25,line:i}
}
// A steady drift around a centre. The front wheels follow the direction of
// travel (counter-steer) plus a small slip angle that holds the attitude,
// the throttle keeps the rear axle beyond its grip. Rear drive, ESC off.
export const driftGains={front:.106,attitude:.371,rate:1.236,radial:.042,speed:.029,base:1.142,push:.629,goal:.397,pace:.835}
export function driftPilot(sim,g=driftGains){
 const e=sim.ego,s=sim.site,mu=grip('racing',s.weather??{}),c=s.drift??={x:e.x+24*cos(e.h),z:e.z+24*sin(e.h),r:24,t:0,phase:'run',held:0,best:0}
 c.t+=1/60
 const u=max(.5,e.v),v=hypot(e.v,e.vl??0),beta=-atan2(e.vl??0,u),yaw=e.yaw??0,dx=e.x-c.x,dz=e.z-c.z,R=hypot(dx,dz),miss=R-c.r
 // Clockwise around the centre. "off" is the error of the way of travel.
 const way=atan2(-dz/R,-dx/R),off=wrap(e.h-beta-way),W=wheelbase(e),a=W*.5,lock=.72
 const out={reverse:false,esc:false,drive:'rwd',lock,boost:1.9,brake:0},pace=sqrt(mu*G*c.r)*g.pace
 if(c.phase==='run'){
  const err=wrap(way+clamp(miss*.10,-.5,.5)-e.h)
  if(v>pace*.93&&abs(miss)<5&&abs(err)<.3){c.phase='flick';c.t=0}
  return {...out,steer:clamp((W/c.r+err*1.4)/lock,-1,1),throttle:clamp((pace-v)*.6,0,.9)}
 }
 if(c.phase==='flick'){
  if(c.t>.8||beta>.36){c.phase='hold';c.t=0}
  return {...out,steer:.62,throttle:c.t<.30?0:1,handbrake:c.t<.42}
 }
 if(v<4.5||beta<.06&&c.t>1.2||beta>1.35){c.phase='run';c.t=0;c.held=0}
 c.held+=1/60;c.best=max(c.best,c.held)
 const want=v/max(9,R)-g.radial*(off*6-miss*.5)*.5,goal=g.goal+clamp(miss*.02,-.12,.12)
 const slip=clamp(g.front+g.attitude*(goal-beta)+g.rate*(want-yaw),-.30,.30)
 return {...out,steer:clamp((atan2(a*yaw+(e.vl??0),u)+slip)/lock,-1,1),throttle:clamp(g.base+g.speed*(pace-v)+g.push*(goal-beta)-.012*miss,.12,1)}
}
