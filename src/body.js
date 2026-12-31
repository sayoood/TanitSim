// Rigid-body car on four sprung tyres. SI units. World X east, Y up, Z south.
// Body axes right, up, back, so the car looks along local −Z like its mesh.
// The step is fixed and uses no clock or random source, so drives repeat.
import {rearOffset,wheelbase,egoSize} from './catalog.js'
import {driveGain} from './progress.js'
const {sin,cos,abs,min,max,hypot,sign,PI,asin,atan2,tan,sqrt,tanh}=Math
const clamp=(v,l,h)=>max(l,min(h,v)),wrap=a=>atan2(sin(a),cos(a))
export const G=9.81
// Friction dry and wet, rolling resistance, height of the texture in metres
// and its share of long waves. Snow overrides the friction below.
export const grounds={
 asphalt:[1.02,.74,.012,.0016,.3],concrete:[.98,.70,.012,.0014,.3],cobbles:[.86,.55,.018,.0065,.2],paving:[.88,.62,.014,.003,.3],
 grass:[.56,.33,.075,.022,.8],gravel:[.63,.55,.050,.012,.6],dirt:[.70,.42,.036,.020,.8],sand:[.55,.58,.170,.024,.9],mud:[.42,.30,.150,.030,.9],
 rock:[.85,.62,.030,.060,.5],curb:[.86,.6,.02,.004,.3],racing:[1.18,.80,.012,.0010,.3],water:[.35,.35,.4,.02,.9],
 ford:[.52,.50,.17,.018,.6] // gravel bed under shallow water
}
export function grip(ground,w={}){
 const g=grounds[ground]??grounds.asphalt,wet=clamp(max((w.rain??0)*1.6,w.wet??0),0,1),snow=clamp((w.snow??0)*1.5,0,1)
 return (g[0]+(g[1]-g[0])*wet)*(1-snow)+min(g[1],.30)*snow
}
// Fixed in the world, so both axles meet the same bump.
export function texture(ground,x,z){
 const [, , ,a,long]=grounds[ground]??grounds.asphalt
 if(a<.002)return a*(sin(5.1*x-3.7*z)+sin(2.3*x+4.9*z))
 return a*(long*(sin(.83*x+.57*z)+.8*sin(.41*x-.97*z+1.3)+.5*sin(1.9*z-1.3*x))+(1-long)*(sin(4.3*x+2.9*z)+.7*sin(7.7*x-6.1*z)+.6*sin(12.3*z+3.1*x)))
}
export function spec(e){
 const L=wheelbase(e),b=rearOffset(e),[w,h,l]=egoSize(e),q4=e.model==='q4',audi=!!e.model
 const m=(q4?2150:audi?2250:1750)*(e.massScale??1)
 return {m,a:L-b,b,L,cg:audi?.55:.48,track:1.59,radius:.36,w,h,l,
  ix:m*(l*l+h*h)/12*.92,iy:m*(l*l+w*w)/12*.95,iz:m*(w*w+h*h)/12*1.05,k:audi?52000:46000,c:4300,arb:15000,power:q4?210000:audi?270000:330000}
}
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
function axes(q){
 const [x,y,z,w]=q
 return [[1-2*(y*y+z*z),2*(x*y+w*z),2*(x*z-w*y)],[2*(x*y-w*z),1-2*(x*x+z*z),2*(y*z+w*x)],[2*(x*z+w*y),2*(y*z-w*x),1-2*(x*x+y*y)]]
}
// Euler order YXZ as in the renderer: yaw −h, pitch, roll.
export function quaternion(h,pitch=0,roll=0){
 const a=-h/2,b=pitch/2,c=roll/2,[sy,cy,sx,cx,sz,cz]=[sin(a),cos(a),sin(b),cos(b),sin(c),cos(c)]
 return [sx*cy*cz+cx*sy*sz,cx*sy*cz-sx*cy*sz,cx*cy*sz-sx*sy*cz,cx*cy*cz+sx*sy*sz]
}
// ego.body: {y,pitch,roll,q,v,w,load,slip,air,gear...}. y is the height of the
// ground plane under the rigid body, so an unloaded flat pose has y = road.
export function startBody(e,ground){
 const p=spec(e),g=ground(e.x,e.z,e.body?.y??null),n=g.n??[0,1,0]
 const f=[sin(e.h),0,-cos(e.h)],r=[cos(e.h),0,sin(e.h)]
 const pitch=-asin(clamp(dot(f,n),-1,1)),roll=-asin(clamp(dot(r,n),-1,1))
 const v=e.v??0
 e.body={y:g.y,pitch,roll,q:quaternion(e.h,pitch,roll),v:[v*f[0]*cos(pitch),v*sin(pitch),v*f[2]*cos(pitch)],w:[0,0,0],
  load:[0,0,0,0],slip:0,skid:[0,0,0,0],air:0,wheel:[0,0,0,0],spin:0,ground:g.type}
 return e.body
}
const curve=r=>r/(1+r**4)**.25*(1-.14*clamp((r-1.2)/5,0,1))
// cmd {steer,throttle,brake,reverse,handbrake}. o {weather, esc, abs, drive}
export function stepBody(e,cmd,ground,dt,o={}){
 const B=e.body,p=spec(e),sub=o.sub??4,h=dt/sub,{m}=p
 const esc=o.esc!==false,anti=o.abs!==false,rear=o.drive==='awd'?.6:o.drive==='fwd'?0:1
 const gear=e.gear??1
 let {q,v,w}=B,pos=[e.x,0,e.z]
 let R=axes(q)
 pos[1]=B.y+p.cg*R[1][1]
 const W0=[G*m*p.b/p.L/2,G*m*p.b/p.L/2,G*m*p.a/p.L/2,G*m*p.a/p.L/2]
 const local=[[-p.track/2,-p.a],[p.track/2,-p.a],[-p.track/2,p.b],[p.track/2,p.b]]
 let slip=0,contact=0,type=null
 const skid=[0,0,0,0]
 for(let n=0;n<sub;n++){
  R=axes(q);const [r,u,b]=R,f=[-b[0],-b[1],-b[2]]
  const F=[0,-m*G,0],T=[0,0,0]
  const push=(P,force)=>{F[0]+=force[0];F[1]+=force[1];F[2]+=force[2];const t=cross(P,force);T[0]+=t[0];T[1]+=t[1];T[2]+=t[2]}
  const speed=dot(v,f)
  // Air drag acts at the centre of mass.
  const V=hypot(...v);for(let i=0;i<3;i++)F[i]-=m*.00115*V*v[i]
  const hits=[]
  for(let i=0;i<4;i++){
   const [lx,lz]=local[i],x=pos[0]+lx*r[0]+lz*b[0],y=pos[1]+lx*r[1]+lz*b[1],z=pos[2]+lx*r[2]+lz*b[2]
   const g=ground(x-u[0]*p.cg,z-u[2]*p.cg,y-p.cg),road=g.y+texture(g.type,x,z),normal=g.n??[0,1,0]
   const up=max(.05,dot(u,normal)),d=(y-road)*normal[1]/up
   hits.push({x,z,road,normal,d,g,squash:p.cg-d})
  }
  const pull=cmd.throttle?min(m*driveGain*(o.boost??1)*cmd.throttle,p.power*(o.boost??1)/max(6,abs(speed)))*(gear<0?.55:1):0
  const drive=sign(gear)*pull
  const stop=m*9.5*(cmd.brake??0)
  for(let i=0;i<4;i++){
   const c=hits[i],mate=hits[i^1]
   if(c.squash<-.16){B.load[i]=0;continue}
   const at=[-u[0]*c.d+(local[i][0]*r[0]+local[i][1]*b[0]),-u[1]*c.d+(local[i][0]*r[1]+local[i][1]*b[1]),-u[2]*c.d+(local[i][0]*r[2]+local[i][1]*b[2])]
   const vp=cross(w,at);for(let k=0;k<3;k++)vp[k]+=v[k]
   const close=-dot(vp,c.normal)
   let N=W0[i]+p.k*c.squash+p.c*clamp(close,-3,3)+p.arb*clamp(c.squash-mate.squash,-.2,.2)
   if(c.squash>.085)N+=260000*(c.squash-.085)+6000*max(0,close)
   N=clamp(N,0,90000)
   B.load[i]=N
   if(N<=0)continue
   contact++;type??=c.g.type
   const mu=grip(c.g.type,o.weather)*(o.grip??1),cap=mu*N
   const steer=i<2?e.steer:0
   let fw=[f[0]*cos(steer)+r[0]*sin(steer),f[1]*cos(steer)+r[1]*sin(steer),f[2]*cos(steer)+r[2]*sin(steer)]
   const lift=dot(fw,c.normal);fw=fw.map((a,k)=>a-lift*c.normal[k]);const len=hypot(...fw)||1;fw=fw.map(a=>a/len)
   const side=cross(fw,c.normal),vx=dot(vp,fw),vy=dot(vp,side)
   // Demanded drive and brake force of this wheel, relative to its grip.
   const share=i<2?(1-rear)/2:rear/2
   let demand=drive*share
   if(esc&&demand)demand=clamp(demand,-.82*cap,.82*cap)
   const total=B.load[0]+B.load[1]+B.load[2]+B.load[3]||m*G
   let brake=stop*(.7*N/total+.3*(i<2?.32:.18))
   if(anti)brake=min(brake,.97*cap)
   if(cmd.handbrake&&i>1)brake=2.6*cap
   const roll=grounds[c.g.type]?.[2]??.012
   brake+=roll*N
   demand-=brake*tanh(vx*3.2)
   // Without control, torque beyond the grip spins the wheel up. Its slip
   // then points along the car and the tyre loses its side force.
   const over=esc?0:max(0,abs(drive*share)/cap-.88),sx=demand/cap*(1+7*over),sy=12.5*vy/max(1.6,abs(vx))/max(.35,mu)
   const rho=hypot(sx,sy),k=rho>1e-6?curve(rho)/rho:1
   let Fx=k*sx*cap,Fy=-k*sy*cap
   // Never reverse the motion of the patch within one step.
   const share2=N/G/h*.9
   if(abs(vx)<.6&&!drive)Fx=clamp(Fx,-abs(vx)*share2,abs(vx)*share2)
   Fy=clamp(Fy,-abs(vy)*share2,abs(vy)*share2)
   push(at,[c.normal[0]*N+fw[0]*Fx+side[0]*Fy,c.normal[1]*N+fw[1]*Fx+side[1]*Fy,c.normal[2]*N+fw[2]*Fx+side[2]*Fy])
   const s=max(0,rho-1.05)*(abs(vx)+abs(vy)>1.5?1:.3)
   skid[i]=max(skid[i],min(3,s));slip=max(slip,skid[i])
   if(c.g.sink)push(at,[-vp[0]*c.g.sink*N/8,0,-vp[2]*c.g.sink*N/8])
  }
  // Underbody and roof corners against the ground: landings and rollovers.
  for(const sx of [-1,1])for(const sz of [-1,1])for(const hy of [.2,p.h]){
   const at=[0,1,2].map(k=>sx*p.w*.45*r[k]+sz*p.l*.47*b[k]+(hy-p.cg)*u[k])
   const y=pos[1]+at[1],x=pos[0]+at[0],z=pos[2]+at[2]
   if(y>pos[1]+.2||y-B.y>1.2)continue
   const g=ground(x,z,B.y),deep=g.y-y
   if(deep<=0)continue
   const vp=cross(w,at);for(let k=0;k<3;k++)vp[k]+=v[k]
   const N=min(160000,190000*deep+9000*max(0,-vp[1])),t=hypot(vp[0],vp[2])||1,mu=min(.45*N,t*m/8/h*.3)
   push(at,[-vp[0]/t*mu,N,-vp[2]/t*mu]);contact++
   B.scrape=min(1,(B.scrape??0)+.02)
  }
  if(esc&&!cmd.handbrake&&speed>4&&contact){
   const mu=grip(type??'asphalt',o.weather),want=clamp(speed*tan(e.steer)/(p.L+.0026*speed*speed),-mu*G/speed,mu*G/speed)
   const error=-w[1]-want
   if(abs(error)>.05){const M=clamp(16000*(error-.05*sign(error)),-mu*m*G*.36,mu*m*G*.36);T[1]+=M}
  }
  for(let i=0;i<3;i++)v[i]+=F[i]/m*h
  const wb=R.map(a=>dot(w,a)),tb=R.map(a=>dot(T,a)),I=[p.ix,p.iy,p.iz]
  const gy=cross(wb,[I[0]*wb[0],I[1]*wb[1],I[2]*wb[2]])
  for(let i=0;i<3;i++)wb[i]=clamp((wb[i]+(tb[i]-gy[i])/I[i]*h)*(1-.02*h),-9,9)
  w=[0,1,2].map(k=>wb[0]*r[k]+wb[1]*u[k]+wb[2]*b[k])
  for(let i=0;i<3;i++)pos[i]+=v[i]*h
  const [x,y,z,s]=q,hx=w[0]*h/2,hy=w[1]*h/2,hz=w[2]*h/2
  q=[x+hx*s+hy*z-hz*y,y+hy*s+hz*x-hx*z,z+hz*s+hx*y-hy*x,s-hx*x-hy*y-hz*z]
  const len=hypot(...q);q=q.map(a=>a/len)
 }
 if(cmd.brake>.05&&!cmd.throttle&&contact&&hypot(v[0],v[2])<.03&&abs(w[1])<.03){v=[0,v[1],0];w=[w[0],0,w[2]]}
 B.q=q;B.v=v;B.w=w;B.slip=slip;B.skid=skid;B.air=contact?0:B.air+dt;if(contact)B.ground=type??B.ground
 if(B.scrape)B.scrape=max(0,B.scrape-dt)
 read(e,p,pos)
 return e
}
// Derive the planar fields that the rest of the simulator uses.
export function read(e,p=spec(e),pos=null){
 const B=e.body,[r,u,b]=axes(B.q)
 const h=atan2(-b[0],b[2]),pitch=asin(clamp(-b[1],-1,1)),roll=atan2(r[1],u[1])
 if(pos){e.x=pos[0];e.z=pos[2];B.y=pos[1]-p.cg*u[1]}
 const old=e.v
 e.h=wrap(h);B.pitch=pitch;B.roll=roll
 e.v=B.v[0]*sin(h)-B.v[2]*cos(h);e.vl=B.v[0]*cos(h)+B.v[2]*sin(h);e.yaw=-B.w[1]
 return e.v-old
}
// ------------------------------------------------------------------ impacts
const box=a=>{const s=sin(a.h),c=cos(a.h),x=a.w/2,z=a.l/2;return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>[a.x+i*x*c-j*z*s,a.z+i*x*s+j*z*c])}
// Contact of two upright boxes {x,z,h,w,l}, or a box with a circle {x,z,r}.
// The normal points from b to a. Null when apart.
export function touch(a,b){
 if(b.r!=null){
  const s=sin(a.h),c=cos(a.h),dx=b.x-a.x,dz=b.z-a.z,u=dx*c+dz*s,v=-dx*s+dz*c
  const x=clamp(u,-a.w/2,a.w/2),z=clamp(v,-a.l/2,a.l/2)
  let nx=x-u,nz=z-v,d=hypot(nx,nz)
  if(d>=b.r)return null
  let depth=b.r-d
  if(d<1e-6){const ex=a.w/2-abs(u),ez=a.l/2-abs(v);if(ex<ez){nx=-sign(u)||1;nz=0;depth=b.r+ex}else{nx=0;nz=-sign(v)||1;depth=b.r+ez}d=1}
  nx/=d;nz/=d
  return {x:a.x+x*c-z*s,z:a.z+x*s+z*c,nx:nx*c-nz*s,nz:nx*s+nz*c,depth}
 }
 const reach=(hypot(a.w,a.l)+hypot(b.w,b.l))/2
 if((a.x-b.x)**2+(a.z-b.z)**2>reach*reach)return null
 let depth=Infinity,nx=0,nz=0
 const dx=a.x-b.x,dz=a.z-b.z
 for(const p of [a,b])for(const [ux,uz] of [[cos(p.h),sin(p.h)],[-sin(p.h),cos(p.h)]]){
  const r=q=>abs(ux*cos(q.h)+uz*sin(q.h))*q.w/2+abs(-ux*sin(q.h)+uz*cos(q.h))*q.l/2
  const d=dx*ux+dz*uz,over=r(a)+r(b)-abs(d)
  if(over<=0)return null
  if(over<depth){depth=over;const s=d<0?-1:1;nx=ux*s;nz=uz*s}
 }
 // Centre of the common area is a stable contact point.
 let poly=box(a);const clip=box(b)
 for(let i=0;i<4&&poly.length;i++){
  const [ax,az]=clip[i],[bx,bz]=clip[(i+1)%4],inside=([x,z])=>(bx-ax)*(z-az)-(bz-az)*(x-ax)>=0,out=[]
  for(let k=0;k<poly.length;k++){
   const p=poly[k],q=poly[(k+1)%poly.length],ip=inside(p),iq=inside(q)
   if(ip)out.push(p)
   if(ip!==iq){const ex=q[0]-p[0],ez=q[1]-p[1],t=((ax-p[0])*(bz-az)-(az-p[1])*(bx-ax))/(ex*(bz-az)-ez*(bx-ax));out.push([p[0]+t*ex,p[1]+t*ez])}
  }
  poly=out
 }
 if(!poly.length)return null
 return {x:poly.reduce((n,p)=>n+p[0],0)/poly.length,z:poly.reduce((n,p)=>n+p[1],0)/poly.length,nx,nz,depth}
}
// Masses for a planar partner {x,z,vx,vz,spin,mass,inertia}. spin is clockwise yaw rate.
// Applies one impulse with restitution and friction. Returns the change of
// the closing speed, or 0 when the bodies already part.
export function strike(A,B,c,{bounce=null,mu=.42,height=.5}={}){
 const n=[c.nx,0,c.nz],t=[-c.nz,0,c.nx]
 const side=body=>{
  if(!body)return {v:()=>0,k:()=>0,hit(){}}
  if(body.body){
   const e=body,p=spec(e),q=e.body,R=axes(q.q),at=[c.x-e.x,height-p.cg,c.z-e.z]
   const inv=T=>{const b=R.map(a=>dot(T,a));const s=[b[0]/p.ix,b[1]/p.iy,b[2]/p.iz];return [0,1,2].map(k=>s[0]*R[0][k]+s[1]*R[1][k]+s[2]*R[2][k])}
   return {v:d=>{const a=cross(q.w,at);return dot([a[0]+q.v[0],a[1]+q.v[1],a[2]+q.v[2]],d)},k:d=>1/p.m+dot(cross(inv(cross(at,d)),at),d),
    hit(d,J){for(let i=0;i<3;i++)q.v[i]+=d[i]*J/p.m;const a=inv(cross(at,d));for(let i=0;i<3;i++)q.w[i]+=a[i]*J}}
  }
  const x=c.x-body.x,z=c.z-body.z
  return {v:d=>(body.vx-body.spin*z)*d[0]+(body.vz+body.spin*x)*d[2],k:d=>1/body.mass+(x*d[2]-z*d[0])**2/body.inertia,
   hit(d,J){body.vx+=d[0]*J/body.mass;body.vz+=d[2]*J/body.mass;body.spin+=(x*d[2]-z*d[0])*J/body.inertia}}
 }
 const a=side(A),b=side(B),closing=a.v(n)-b.v(n)
 if(closing>=0)return 0
 // Crumple zones swallow most of the energy of a fast impact.
 const e=bounce??clamp(.34-.022*-closing,.06,.32),J=-(1+e)*closing/(a.k(n)+b.k(n))
 a.hit(n,J);b.hit(n,-J)
 const slide=a.v(t)-b.v(t),Jt=clamp(-slide/(a.k(t)+b.k(t)),-mu*J,mu*J)
 a.hit(t,Jt);b.hit(t,-Jt)
 return -closing
}
// Remember the visible damage. Up to four dents in body coordinates.
export function dent(target,c,speed,height=.55,pose=target){
 const s=sin(pose.h),k=cos(pose.h),dx=c.x-pose.x,dz=c.z-pose.z
 const x=dx*k+dz*s,z=-dx*s+dz*k,nx=c.nx*k+c.nz*s,nz=-c.nx*s+c.nz*k
 const depth=clamp((speed-1.2)*.030,0,.62)
 if(depth<=0)return
 const D=target.damage??={dents:[],level:0},r=clamp(.42+depth*1.15,.4,1.15)
 const old=D.dents.find(d=>hypot(d[0]-x,d[2]-z)<.7)
 const row=[x,height,z,nx,nz,depth,r].map(v=>Math.round(v*1000)/1000)
 if(old){if(depth>old[5])Object.assign(old,row);else old[5]=min(.62,old[5]+depth*.25)}
 else{D.dents.push(row);if(D.dents.length>4)D.dents.sort((a,b)=>b[5]-a[5]).length=4}
 D.level=min(1,max(D.level,speed/17))
}
// A struck car, box or cone slides, turns and comes to rest.
export function slide(a,mu,dt){
 const v=hypot(a.vx,a.vz),drop=mu*G*dt
 if(v>drop){a.vx-=a.vx/v*drop;a.vz-=a.vz/v*drop}else a.vx=a.vz=0
 const spin=mu*G*2.4/max(1,a.l??1)*dt;a.spin=abs(a.spin??0)>spin?a.spin-sign(a.spin)*spin:0
 a.x+=a.vx*dt;a.z+=a.vz*dt;a.h=wrap(a.h+a.spin*dt)
 a.v=a.vx*sin(a.h)-a.vz*cos(a.h)
 return v>.02||a.spin!==0
}
