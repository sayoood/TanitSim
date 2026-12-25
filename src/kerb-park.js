// Parking beside normal roads: parallel bays at the kerb and rows of bays.
// The way of the rear axle is planned once, then tracked in both directions.
import {egoSize,wheelbase,rearOffset} from './catalog.js'
import {touch,G} from './body.js'
import {solidsNear} from './site.js'
const {sin,cos,abs,min,max,hypot,sqrt,atan2,atan,tan,acos,ceil,PI,sign}=Math
const clamp=(v,l,h)=>max(l,min(h,v)),wrap=a=>atan2(sin(a),cos(a))
// Points [x,z,h,k] with the vehicle heading h and curvature k (right positive).
function arc(from,length,k,dir,step=.12){
 const out=[],n=max(1,ceil(length/step));let {x,z,h}=from
 for(let i=0;i<n;i++){const d=length/n*dir,m=h+k*d/2;x+=sin(m)*d;z-=cos(m)*d;h+=k*d;out.push([x,z,h,k])}
 return {pts:out,end:{x,z,h}}
}
const rearOf=(e,p)=>({x:p.x-rearOffset(e)*sin(p.h),z:p.z+rearOffset(e)*cos(p.h),h:p.h})
// lane {x,z,h}: a point of the lane centre and its direction beside the bay.
export function planBay(e,slot,lane,{reverse=true,radius=5.15}={}){
 const side=sign((slot.x-lane.x)*cos(lane.h)+(slot.z-lane.z)*sin(lane.h))||1
 const h=lane.h,back=rearOffset(e)
 if(slot.parallel){
  const goal=rearOf(e,{x:slot.x,z:slot.z,h}),D=abs((goal.x-lane.x)*cos(h)+(goal.z-lane.z)*sin(h)),turn=acos(1-min(D,2*radius)/(2*radius)),X=2*radius*sin(turn)
  const start={x:goal.x+X*sin(h)-side*D*cos(h),z:goal.z-X*cos(h)-side*D*sin(h),h}
  const a=arc(start,radius*turn,side/radius,-1),b=arc(a.end,radius*turn,-side/radius,-1)
  return {start,legs:[{dir:-1,pts:[...a.pts,...b.pts]}],goal:{x:slot.x,z:slot.z,h},side}
 }
 // Rows of bays. The bay heading points away from the lane.
 const inward=slot.h,face=reverse?wrap(inward+PI):inward,goal=rearOf(e,{x:slot.x,z:slot.z,h:face})
 const m0=reverse?h+PI:h,turn=wrap(inward-m0),r=radius+(reverse?0:.55),t=r*tan(abs(turn)/2)
 // Where the axis of the bay meets the lane centre.
 const ux=sin(inward),uz=-cos(inward),vx=sin(h),vz=-cos(h),den=ux*vz-uz*vx
 const q=((lane.x-goal.x)*vz-(lane.z-goal.z)*vx)/den,cx=goal.x+q*ux,cz=goal.z+q*uz
 const start={x:cx-t*sin(m0),z:cz+t*cos(m0),h},straight=-q-t,dir=reverse?-1:1
 if(straight<-.3)return null
 const a=arc(start,r*abs(turn),sign(turn)/r*dir,dir),b=arc(a.end,max(.01,straight),0,dir)
 return {start,legs:[{dir,pts:[...a.pts,...b.pts]}],goal:{x:slot.x,z:slot.z,h:face},side}
}
// Everything the car must not touch around a bay.
export function obstacles(sim,slot,reach=17){
 const near=o=>abs(o.x-slot.x)<reach&&abs(o.z-slot.z)<reach,out=[]
 for(const c of [...sim.cars,...(sim.objects??[])])if(near(c)&&(c.w||c.r))out.push({x:c.x,z:c.z,h:c.h??0,w:c.w??2*c.r,l:c.l??2*c.r})
 for(const b of sim.world?.solids?solidsNear(sim.world,slot.x,slot.z,reach):[])out.push(b.r?{x:b.x,z:b.z,h:0,w:2*b.r,l:2*b.r}:{x:b.x,z:b.z,h:b.h,w:b.w,l:b.l})
 for(const o of out)o.reach=hypot(o.w,o.l)/2
 return out
}
function overlap(a,b){
 const dx=a.x-b.x,dz=a.z-b.z,ca=cos(a.h),sa=sin(a.h),cb=cos(b.h),sb=sin(b.h),c=abs(ca*cb+sa*sb),s=abs(ca*sb-sa*cb)
 return abs(dx*ca+dz*sa)<a.w/2+c*b.w/2+s*b.l/2&&abs(-dx*sa+dz*ca)<a.l/2+s*b.w/2+c*b.l/2&&abs(dx*cb+dz*sb)<b.w/2+c*a.w/2+s*a.l/2&&abs(-dx*sb+dz*cb)<b.l/2+s*a.w/2+c*a.l/2
}
// Test of one rear-axle pose: car box with margin, and wheels off the kerb.
function clearance(e,slot,lane,side,list,margin){
 const [w,,l]=egoSize(e),R=rearOffset(e),W=wheelbase(e),reach=hypot(w,l)/2+margin,box={x:0,z:0,h:0,w:w+2*margin,l:l+2*margin}
 const ox=slot.parallel?side*cos(lane.h):sin(slot.h),oz=slot.parallel?side*sin(lane.h):-cos(slot.h),limit=(slot.x*ox+slot.z*oz)+(slot.parallel?slot.w:slot.l)/2-.04
 const lx=side*cos(lane.h),lz=side*sin(lane.h),left=lane.x*lx+lane.z*lz
 return (x,z,h)=>{
  const sx=sin(h),cz=cos(h),cx=x+R*sx,cy=z-R*cz
  if((cx*lx+cy*lz)-left<-3.1)return false
  for(const v of [0,W])for(const u of [-.8,.8])if((x+v*sx+u*cz)*ox+(z-v*cz+u*sx)*oz>limit)return false
  box.x=cx;box.z=cy;box.h=h
  for(const b of list)if((b.x-cx)**2+(b.z-cy)**2<(reach+b.reach)**2&&overlap(box,b))return false
  return true
 }
}
// Search from the parked pose back to the lane over arcs in both directions
// (hybrid A*). Turned around, the way out is the way in.
export function searchBay(e,slot,lane,list,{reverse=true,radius=5.2,limit=60000}={}){
 const side=sign((slot.x-lane.x)*cos(lane.h)+(slot.z-lane.z)*sin(lane.h))||1
 const face=slot.parallel?lane.h:reverse?wrap(slot.h+PI):slot.h,goal={x:slot.x,z:slot.z,h:face},g=rearOf(e,goal)
 let free=null;for(const m of [.16,.10,.05]){free=clearance(e,slot,lane,side,list,m);if(free(g.x,g.z,g.h))break;free=null}
 if(!free)return null
 const STEP=.42,K=[-1,-.5,0,.5,1].map(k=>k/radius),sh=sin(lane.h),ch=cos(lane.h),lat=(x,z)=>(x-lane.x)*ch+(z-lane.z)*sh
 // The lane line is met by the rear axle.
 const need=(x,z,h)=>{const a=abs(wrap(h-lane.h)),d=abs(lat(x,z));return max(d*1.05,a*radius*.95)}
 const key=(x,z,h)=>Math.round((x-g.x)*3.6)+400+(Math.round((z-g.z)*3.6)+400)*800+(Math.round(wrap(h)*40/PI)+40)*640000
 const nodes=[{x:g.x,z:g.z,h:g.h,g:0,from:-1,k:0,d:0}],heap=[],best=new Map()
 const push=(f,i)=>{let c=heap.length;heap.push([f,i]);while(c){const p=(c-1)>>1;if(heap[p][0]<=f)break;heap[c]=heap[p];c=p}heap[c]=[f,i]}
 const pop=()=>{const top=heap[0],last=heap.pop();if(heap.length){let c=0;for(;;){let q=2*c+1;if(q>=heap.length)break;if(q+1<heap.length&&heap[q+1][0]<heap[q][0])q++;if(heap[q][0]>=last[0])break;heap[c]=heap[q];c=q}heap[c]=last}return top}
 push(need(g.x,g.z,g.h),0);let end=-1
 for(let n=0;n<limit&&heap.length;n++){
  const [,i]=pop(),a=nodes[i],q=key(a.x,a.z,a.h);if((best.get(q)??1e9)<a.g-1e-9)continue
  if(abs(lat(a.x,a.z))<.13&&abs(wrap(a.h-lane.h))<.05&&(a.d>0||a.from<0||!slot.parallel||reverse)){end=i;break}
  for(const d of [1,-1])for(const k of K){
   let {x,z,h}=a,ok=true
   for(let s=0;s<3&&ok;s++){const u=STEP/3*d,m=h+k*u/2;x+=sin(m)*u;z-=cos(m)*u;h+=k*u;ok=free(x,z,h)}
   if(!ok||abs(x-slot.x)>15||abs(z-slot.z)>15)continue
   const off=lat(x,z)*side,cost=a.g+STEP*(off<-.5?1.5:1)+(a.d&&a.d!==d?3.2:0)+abs(k-a.k)*radius*.16+abs(k)*radius*.05,t=key(x,z,h)
   if((best.get(t)??1e9)<=cost)continue
   best.set(t,cost);nodes.push({x,z,h,g:cost,from:i,k,d});push(cost+need(x,z,h)*1.12,nodes.length-1)
  }
 }
 if(end<0)return null
 // Walk from the lane to the bay. Every arc is driven the other way round.
 const legs=[];let a=nodes[end];const start={x:a.x,z:a.z,h:a.h}
 while(a.from>=0){
  const b=nodes[a.from],dir=-a.d,p=arc(a,STEP,a.k,dir,.12);let leg=legs.at(-1);if(!leg||leg.dir!==dir)legs.push(leg={dir,pts:[]});leg.pts.push(...p.pts);a=b
 }
 // Curvature ramps over half a metre, as steering takes time.
 for(const l of legs){const k=l.pts.map(p=>p[3]);l.pts.forEach((p,i)=>{let n=0,q=0;for(let j=max(0,i-2);j<=min(k.length-1,i+2);j++){n+=k[j];q++}p[3]=n/q})}
 return {start,legs,goal,side,nodes:nodes.length}
}
export const free=(e,slot,lane,plan,list)=>{const open=clearance(e,slot,lane,plan.side,list,.11);return plan.legs.every(l=>l.pts.every((p,i)=>i%2||open(p[0],p[1],p[2])))}
// Speed and steering that keep the rear axle on the path.
export function track(e,leg,state,limit=1.35){
 const p=rearOf(e,e),pts=leg.pts,n=pts.length;let i=state.i??0,best=1e18
 for(let k=i;k<min(n,i+30);k++){const q=(pts[k][0]-p.x)**2+(pts[k][1]-p.z)**2;if(q<best){best=q;i=k}}
 state.i=i
 const g=pts[i],end=pts[n-1],along=((end[0]-p.x)*sin(end[2])-(end[1]-p.z)*cos(end[2]))*leg.dir,rest=i>n-8?along:max(along,(n-1-i)*.12)
 const ey=(p.x-g[0])*cos(g[2])+(p.z-g[1])*sin(g[2]),th=wrap(e.h-g[2]),ahead=pts[min(n-1,i+4)][3]
 let k=ahead-1.55*th*leg.dir-.95*ey
 if(leg.cruise&&rest>5){const v0=max(0,e.v),q=pts[min(n-1,i+ceil((2.6+.62*v0)/.12))],dx=q[0]-p.x,dz=q[1]-p.z;k=2*sin(wrap(atan2(dx,-dz)-e.h))/max(2,hypot(dx,dz))*(1+.0009*v0*v0)}
 const want=min(limit,sqrt(max(0,rest-.012)*1.5)),v=e.v*leg.dir,a=clamp((want-v)*2.4,-3,1.3)
 const need=a+.13+G*sin(e.body?.pitch??0)*leg.dir
 const settled=abs(e.steer-clamp(atan(wheelbase(e)*k),-.57,.57))
 const wait=abs(e.v)<.05&&settled>.12
 return {steer:clamp(atan(wheelbase(e)*k)/.57,-1,1),throttle:wait||rest<.03?0:need>0?clamp(need/4.3,0,.5):0,brake:wait||rest<.03?.7:need<0?clamp(-need/9.5,0,1):0,reverse:leg.dir<0,done:rest<.05&&abs(e.v)<.04,rest,offset:ey}
}
export const bayFits=(e,s)=>{const [w,,l]=egoSize(e);return s.parallel?s.l>=l+1.15:s.w>=w+.18&&s.l>=l-.35}
// Bays without a car, nearest first along the road ahead.
export function freeBays(sim,reach=160,around=false){
 const e=sim.ego,w=sim.world,out=[]
 for(const s of w.slots){
  if(abs(s.x-e.x)>reach||abs(s.z-e.z)>reach||!bayFits(e,s))continue
  if(s.car&&!sim.site.cleared?.includes(s.i))continue
  const box={x:s.x,z:s.z,h:s.h,w:s.w-.2,l:s.l-.2}
  if([...sim.cars,...(sim.objects??[])].some(c=>c.w&&touch(box,c)))continue
  const f=(s.x-e.x)*sin(e.h)-(s.z-e.z)*cos(e.h),r=(s.x-e.x)*cos(e.h)+(s.z-e.z)*sin(e.h)
  if(!around&&(f<9||r<0))continue
  out.push({s,f,rank:abs(f)+abs(r)*1.5})
 }
 return out.sort((a,b)=>a.rank-b.rank).map(o=>o.s)
}
export function startParking(sim,slot=null,reverse=null){
 const net=sim.world.net,e=sim.ego,s=sim.site
 slot??=freeBays(sim)[0];if(!slot)return null
 const lane=net.lanes[slot.lane];if(!lane)return null
 const q=net.along(lane,slot.m),back=reverse??slot.reverse??true,list=obstacles(sim,slot);let plan=planBay(e,slot,q,{reverse:back});if(!plan||!free(e,slot,q,plan,list))plan=searchBay(e,slot,q,list,{reverse:back});if(!plan)return null
 // Drive on the lane to the point where the first leg starts.
 const at=net.onLane(lane,plan.start.x,plan.start.z),from=net.onLane(lane,rearOf(e,e).x,rearOf(e,e).z)
 const pts=[];for(let m=from.m+1;m<at.m;m+=.12){const p=net.along(lane,m);pts.push([p.x,p.z,p.h,p.k])}
 const b=plan.start;for(let i=Math.max(0,pts.length-40);i<pts.length;i++){const u=(i-(pts.length-41))/40;pts[i][0]+=(b.x-net.along(lane,at.m).x)*u;pts[i][1]+=(b.z-net.along(lane,at.m).z)*u}
 if(pts.length<4)return null
 s.pilot='park';s.park={slot:slot.i,legs:[{dir:1,pts,cruise:true},...plan.legs],leg:0,state:{},goal:plan.goal,done:false,t:0}
 return slot
}
// Metres along a route: every lane change takes some road.
function drive(r,m){
 let sum=-m,enter=m,changed=false
 for(let i=1;i<r.length;i++){
  if(r[i-1].next.includes(r[i])){sum+=r[i-1].length;enter=0;changed=false}
  else{enter+=42;changed=true;if(enter>r[i].length)return null}
 }
 return {sum,enter,changed}
}
// The bay with the shortest drive along the lanes, not the shortest line.
export function closestBay(sim){
 const net=sim.world.net,from=net.lanes[sim.ego.site?.lane],m=sim.ego.site?.m??0,all=freeBays(sim,320,true);if(!from)return freeBays(sim)[0]
 const way=new Map();let best=null,least=Infinity
 for(const s of all){
  const lane=net.lanes[s.lane];if(!lane)continue
  if(lane===from&&s.m>m+10){if(s.m-m<least){least=s.m-m;best=s}continue}
  if(!way.has(lane)){if(way.size>=24)continue;let r=null;if(lane!==from)r=net.route(from,lane);else for(const n of lane.next){const q=net.route(n,lane);if(q&&(!r||q.length<r.length))r=[lane,...q]}
   way.set(lane,r?drive(r,m):null)}
  // A bay right after a lane change cannot be reached.
  const w=way.get(lane);if(!w||s.m<w.enter+(w.changed?14:0))continue
  const d=w.sum+s.m;if(d<least){least=d;best=s}
 }
 return best??freeBays(sim)[0]
}
// Drive to a bay by the rules of the road and start the manoeuvre there.
export function seekParking(sim,slot=null,reverse=null){
 const s=sim.site;slot??=closestBay(sim);if(!slot||slot.lane==null)return null
 s.pilot='park';s.park={pending:true,slot:slot.i,reverse,t:0}
 if(sim.ego.site?.lane!==slot.lane||slot.m<sim.ego.site.m+9){s.goal=slot.lane;s.path=[]}
 return slot
}
// True while the normal driver keeps control.
export function approach(sim){
 const s=sim.site,p=s.park,e=sim.ego,slot=sim.world.slots[p.slot];p.t+=1/60
 const ahead=e.site?.lane===slot.lane?slot.m-e.site.m:null
 if(ahead!=null&&ahead>9&&ahead<46){s.goal=null;if(!startParking(sim,slot,p.reverse)&&ahead<16){s.pilot=null;s.park={done:true,failed:true,slot:slot.i}}else if(!s.park.pending)return false}
 else if(ahead!=null&&ahead<=9&&s.goal==null){s.goal=slot.lane;s.path=[]}
 if(p.t>240){s.pilot=null;s.goal=null;s.park={done:true,failed:true,slot:slot.i}}
 return true
}
// Leave a bay on the way in, driven backwards.
export function leaveBay(sim){
 const p=sim.site?sim.site.park:sim.parking;if(!p?.done||!p.legs)return false
 const legs=p.legs.filter(l=>!l.cruise).map(l=>({dir:-l.dir,pts:[...l.pts].reverse()})).reverse();if(!legs.length)return false
 Object.assign(p,{legs,leg:0,state:{},done:false,leaving:true,t:0});return true
}
export function parkPilot(sim){
 const p=sim.site?sim.site.park:sim.parking,e=sim.ego
 if(!p||p.done)return {steer:0,throttle:0,brake:1}
 const leg=p.legs[p.leg],c=track(e,leg,p.state,leg.cruise?6.5:1.25);p.t+=1/60
 // Wait for people and cars in the way of travel.
 const dir=leg.dir,blocked=[...sim.people,...sim.cars,...(sim.kerb??[])].some(o=>{if((o.slot!=null||o.kerb)&&!leg.cruise)return false;const f=((o.x-e.x)*sin(e.h)-(o.z-e.z)*cos(e.h))*dir,r=abs((o.x-e.x)*cos(e.h)+(o.z-e.z)*sin(e.h));return f>0&&f<egoSize(e)[2]/2+(leg.cruise?2.5+e.v*1.1:1.2)+(o.l??.5)/2&&r<egoSize(e)[0]/2+.35+(o.kind==='car'?.55:.2)})
 if(blocked)return {...c,throttle:0,brake:.8,indicator:1}
 if(c.done){p.leg++;p.state={};if(p.leg>=p.legs.length){p.done=true;p.leg=p.legs.length-1;if(p.leaving){if(sim.site)sim.site.pilot=null;else sim.parking=null}else p.result=parked(e,p.goal)}}
 return {...c,indicator:1}
}
export function parked(e,goal){
 const dx=e.x-goal.x,dz=e.z-goal.z
 return {offset:dx*cos(goal.h)+dz*sin(goal.h),long:dx*sin(goal.h)-dz*cos(goal.h),angle:wrap(e.h-goal.h)*180/PI}
}
