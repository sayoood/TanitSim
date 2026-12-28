// Road users on any OpenDRIVE network: drivers, walkers and robots.
// Deterministic. The only random source is sim.site.rng (a plain number).
import {crossSection,polyAt} from './net.js'
import {dimensions,variant,egoSize} from './catalog.js'
import {restRoll,advanceRoll} from './axles.js'
import {response} from './road-response.js'
import {castFor,byKey} from './people-cast.js'
import {advance,bodyFor,freeSpeed} from './gaits.js'
import {cycleLength,dimensions as robotSize} from './robot-walk.js'
const {sin,cos,abs,min,max,hypot,sqrt,atan2,PI,floor,sign}=Math
const clamp=(v,l,h)=>max(l,min(h,v)),wrap=a=>atan2(sin(a),cos(a))
// mulberry32 with its state kept in the simulation, so a clone continues.
export function draw(site){
 let t=site.rng=(site.rng+0x6D2B79F5)|0
 t=Math.imul(t^t>>>15,1|t);t=t+Math.imul(t^t>>>7,61|t)^t
 return ((t^t>>>14)>>>0)/4294967296
}
// ----------------------------------------------------------------- signals
export function signal(j,arm,time){
 if(j.dark)return null
 if(j.now)return j.now[arm]??'red' // a filmed street: the state that was filmed, or the one the user has chosen
 const p=j.program
 if(!p)return null
 const t=((time+p.shift)%p.cycle+p.cycle)%p.cycle
 for(const r of p.rows)if(r.arm===arm){
  if(t>=r.from&&t<r.to)return 'green'
  if(t>=r.to&&t<r.to+p.amber)return 'amber'
  // Red and amber together: only the last second before green, only where the
  // country has this phase.
  const wait=((r.from-t)%p.cycle+p.cycle)%p.cycle
  if(p.redAmber&&wait>0&&wait<=1)return 'red-amber'
 }
 return 'red'
}
// Which arm feeds a connecting lane, and how that arm ranks.
export function prepare(net){
 for(const j of net.junctions){
  j.armOf=new Map((j.source?.arms??j.arms??[]).map((a,i)=>[(a.road?.id??a[0])+':'+(a.end??a[1]),i]))
  const listed=net.source.junctions?.find(q=>String(q.id)===String(j.id))?.arms
  if(listed)j.armOf=new Map(listed.map(([id,end],i)=>[id+':'+end,i]))
  for(const lane of j.lanes){
   const p=lane.prev[0];if(!p)continue
   lane.arm=j.armOf.get(p.road.id+':'+(p.dir>0?'end':'start'))??-1
   lane.main=!j.main||j.main.includes(lane.arm)
   p.gate=j
   // Distance of the waiting line from the end of the incoming lane.
   let stop=1
   for(const o of p.road.objects??[])if(o.type==='roadMark'&&(p.dir>0?o.s>p.road.length-14:o.s<14))stop=p.dir>0?p.road.length-o.s+.4:o.s+.4
   p.stopBack=stop
  }
 }
 net.samples=[]
 for(const lane of net.lanes)if(!lane.junction&&lane.type!=='exit'&&!lane.road.closed)for(let m=lane.dir<0&&lane.road.cut?8+14*Math.ceil(lane.road.cut/14)-lane.road.cut:8;m<lane.length-6;m+=14){
  const p=net.along(lane,m);if(p.w>2.4)net.samples.push({lane,m,x:p.x,z:p.z})
 }
 footways(net)
 return net
}
// ---------------------------------------------------------------- footways
// Nodes at both ends of every sidewalk, joined along the street, around the
// corners and over the crossings.
function footways(net){
 const nodes=[],edges=[],at=new Map()
 const node=(key,x,z,y,o)=>{const n={i:nodes.length,x,z,y,links:[],...o};nodes.push(n);at.set(key,n);return n}
 const edge=(a,b,points,o={})=>{
  const pts=points.map(p=>[p.x,p.z,p.y]),M=[0]
  for(let i=1;i<pts.length;i++)M.push(M[i-1]+hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]))
  if(M.at(-1)<.2)return
  const e={i:edges.length,a:a.i,b:b.i,pts,M,length:M.at(-1),...o};edges.push(e);a.links.push(e.i);b.links.push(e.i);return e
 }
 for(const road of net.roads){
  if(road.junction!=='-1')continue
  for(const side of [1,-1]){
   const c=crossSection(road,min(.5,road.length/2)),row=c.rows.find(r=>r.lane.type==='sidewalk'&&r.lane.id*side>0)
   if(!row)continue
   const mid=s=>{const q=crossSection(road,clamp(s,.01,road.length-.01)).rows.find(r=>r.lane.type==='sidewalk'&&r.lane.id*side>0),p=net.pose(road,s,q?(q.t0+q.t1)/2:(row.t0+row.t1)/2);return {x:p.x,z:p.z,y:p.y+(q?.lane.height??.15)}}
   const w=row.w,a0=min(3.6,road.length*.2),b0=max(road.length-3.6,road.length*.8)
   const A=node(road.id+':start:'+side,...Object.values(pick(mid(a0))),{road,side,end:'start',walk:w}),B=node(road.id+':end:'+side,...Object.values(pick(mid(b0))),{road,side,end:'end',walk:w})
   const pts=[];for(let s=a0;s<b0;s+=6)pts.push(mid(s));pts.push(mid(b0))
   edge(A,B,pts,{w:max(.4,w-1.1),road,side})
  }
 }
 for(const road of net.roads)for(const o of road.objects??[]){
  if(o.type!=='crosswalk')continue
  const end=o.s<road.length/2?'start':'end',A=at.get(road.id+':'+end+':1'),B=at.get(road.id+':'+end+':-1')
  if(!A||!B)continue
  const link=road.link?.[end==='end'?'successor':'predecessor'],j=link?.type==='junction'?net.junctionById.get(String(link.id)):null
  const y=net.pose(road,o.s).y
  edge(A,B,[{...pick(A)},{...pick(B)}],{w:1.6,cross:true,road,end,junction:j?.id??null,arm:j?.armOf?.get(road.id+':'+end)??null,flat:y,s:o.s,curb:[A.walk/2,B.walk/2]})
 }
 for(const j of net.junctions)for(const c of j.shape?.corners??[]){
  if(!(c.walk>.5))continue
  const sideOf=(arm,left)=>arm.end==='end'?(left?-1:1):(left?1:-1)
  const A=at.get(c.from.road.id+':'+c.from.end+':'+sideOf(c.from,false)),B=at.get(c.to.road.id+':'+c.to.end+':'+sideOf(c.to,true))
  if(!A||!B)continue
  // Outward offset of the kerb line by half the sidewalk.
  const p=c.points,cx=j.shape.arms.reduce((n,a)=>n+a.x,0)/j.shape.arms.length,cz=j.shape.arms.reduce((n,a)=>n+a.z,0)/j.shape.arms.length
  const out=p.map((q,i)=>{const a=p[max(0,i-1)],b=p[min(p.length-1,i+1)],l=hypot(b.x-a.x,b.z-a.z)||1;let nx=(b.z-a.z)/l,nz=-(b.x-a.x)/l;if((q.x-cx)*nx+(q.z-cz)*nz<0){nx=-nx;nz=-nz}return {x:q.x+nx*c.walk*.5,z:q.z+nz*c.walk*.5,y:j.shape.y+.15}})
  edge(A,B,[pick(A),...out,pick(B)],{w:max(.3,c.walk-1.4),corner:true})
 }
 net.foot={nodes,edges}
}
const pick=({x,z,y})=>({x,z,y})
function onEdge(e,m,off){
 let i=1;while(i<e.M.length-1&&e.M[i]<m)i++
 const u=(m-e.M[i-1])/(e.M[i]-e.M[i-1]||1),a=e.pts[i-1],b=e.pts[i],h=atan2(b[0]-a[0],a[1]-b[1])
 return {x:a[0]+(b[0]-a[0])*u+off*cos(h),z:a[1]+(b[1]-a[1])*u+off*sin(h),y:a[2]+(b[2]-a[2])*u,h}
}
// ------------------------------------------------------------------ people
const PEOPLE=30000,ROBOTS=36000
export function addWalker(sim,e,m,dir,o={}){
 const site=sim.site,id=(o.kind==='robot'?ROBOTS:PEOPLE)+site.serial++,u=draw(site),v=draw(site)
 const a={id,kind:'person',edge:e.i,m,dir,off:(u-.5)*e.w,pace:.95+.75*v,v:0,walk:0,stride:u*2,moving:false,crossing:!!e.cross,wait:0,s:0,d:0,...o}
 if(a.kind==='robot'){a.pace=.62+.34*v;[a.w,a.height,a.l]=robotSize(a.model)}
 else{const c=castFor(id,site.cast??0,{us:'us',cn:'cn'}[e.road?.district??site.region]??'eu',a.job??'ped');a.avatar=c.key;a.style=c.style;a.pace=freeSpeed(id,c.style);a.gait=true;a.height=c.height;a.w=.56;a.l=.42}
 place(sim,a);sim.people.push(a);return a
}
function place(sim,a){
 const e=sim.world.net.foot.edges[a.edge],p=onEdge(e,a.m,a.off*a.dir)
 a.x=p.x;a.z=p.z
 // Step down from the kerb onto the crossing and up again.
 a.ground=e.cross?e.flat+.012+.15*clamp(1-min(a.m-e.curb[0],e.length-a.m-e.curb[1])/.3,0,1):p.y
 const h=wrap(p.h+(a.dir<0?PI:0));a.goal=h;return h
}
export function moveWalkers(sim,dt){
 if(!sim.people.length)return
 const {net}=sim.world,{edges,nodes}=net.foot,ego=sim.ego,site=sim.site,people=sim.people,cars=sim.cars
 // Positions in flat arrays reject the far ones first. Cars stand still during this call, a person's entry is renewed after the person has moved.
 const px=Float64Array.from(people,p=>p.x),pz=Float64Array.from(people,p=>p.z),cx=Float64Array.from(cars,c=>c.x),cz=Float64Array.from(cars,c=>c.z),egoAndCars=[ego,...cars]
 for(let i=0;i<people.length;i++){
  const a=people[i]
  if(a.scripted)continue
  if(a.fall){tumble(sim,a,dt);px[i]=a.x;pz[i]=a.z;continue}
  if(a.edge==null)continue
  const e=edges[a.edge],rest=a.dir>0?e.length-a.m:a.m
  let want=a.pace*(e.cross&&a.kind!=='robot'?1.15:1)
  if(a.pause>0){a.pause-=dt;want=0}
  // Give way to people and cars directly ahead.
  const fx=sin(a.h??a.goal),fz=-cos(a.h??a.goal)
  const ax=a.x,az=a.z
  for(let j=0;j<people.length;j++){
   if(j===i)continue
   const dx=px[j]-ax,dz=pz[j]-az
   if(abs(dx)>1.7||abs(dz)>1.7)continue
   const b=people[j],f=dx*fx+dz*fz,r=-dx*fz+dz*fx
   if(f>0&&f<1.35&&abs(r)<.52){
    const same=b.edge===a.edge&&b.dir===a.dir
    if(same)want=min(want,max(0,b.v-.05+(f-.75)*.8))
    a.push=(r>0?-1:1)*.55
    if(!same&&f<.62&&a.id>b.id)want*=.3
   }
  }
  const kept=a.off,room=max(e.w/2+.2,abs(a.off))
  if(e.cross){
   // Walk around a car that stands on the crossing.
   const way=standing(e,a,egoAndCars)
   if(way){want=min(want,way.stop?0:way.beside?1.3:.8);if(way.off!=null)a.off+=clamp(way.off-a.off,-1.15*dt,1.15*dt)}
   else if(abs(a.off)>e.w/2)a.off-=sign(a.off)*min(abs(a.off)-e.w/2,.8*dt)
  }
  if(a.push){a.off=clamp(a.off+a.push*a.dir*dt,-room,room);a.push*=.9;if(abs(a.push)<.05)a.push=0}
  if(!e.cross&&inFront(a.x,a.z,ego,cars,cx,cz,fx,fz))want=0
  a.v+=clamp(want-a.v,-3.4*dt,1.9*dt);if(a.v<.02&&!want)a.v=0
  const was=[a.x,a.z],step=a.v*dt
  a.m+=a.dir*step
  if(rest<=step+.02){
   const n=nodes[a.dir>0?e.b:e.a],go=choose(sim,a,n,e)
   if(go==null){a.m=a.dir>0?e.length:0;a.v=0}
   else{
    const q=edges[go];a.edge=go;a.dir=q.a===n.i?1:-1;a.m=a.dir>0?0:q.length;a.crossing=!!q.cross;a.off=clamp(a.off,-q.w/2,q.w/2)
   }
  }
  const was2=a.h,sideways=e.cross&&edges[a.edge]===e?(a.off-kept)/dt:0,h=wrap(place(sim,a)+(abs(sideways)>.3?clamp(atan2(sideways,max(.5,a.v)),-.8,.8):0))
  a.h=was2==null?h:wrap(was2+clamp(wrap(h-was2),-3.2*dt,3.2*dt))
  px[i]=a.x;pz[i]=a.z
  a.moving=a.v>.05
  if(a.kind==='robot')a.phase=((a.phase??0)+step/max(.08,cycleLength(a.model,max(.2,a.v),0)))%1
  else{const c=byKey.get(a.avatar);a.stride=advance(a.stride,a.v,dt,bodyFor(c.height,c.sex,c.style));a.walk=clamp(a.v/.8,0,1);a.crossT=e.cross?(a.crossT??0)+dt:undefined}
 }
}
// Is the ego, or a car that moves, within 2.9 m straight ahead of the walker?
function inFront(ax,az,ego,cars,cx,cz,fx,fz){
 for(let i=-1;i<cars.length;i++){
  if(i>=0&&(abs(cx[i]-ax)>=3.6||abs(cz[i]-az)>=3.6))continue
  const c=i<0?ego:cars[i]
  if(abs(c.x-ax)<3.6&&abs(c.z-az)<3.6&&(c.v>.3||c===ego)){const f=(c.x-ax)*fx+(c.z-az)*fz;if(f>0&&f<2.9)return true}
 }
 return false
}
function choose(sim,a,n,from){
 const {edges}=sim.world.net.foot,site=sim.site
 if(a.next==null){
  const list=n.links.filter(i=>i!==from.i)
  if(!list.length){a.dir=-a.dir;return null}
  const u=draw(site),cross=list.filter(i=>edges[i].cross)
  a.next=!from.cross&&cross.length&&(u<.55||a.keen)?cross[0]:list[floor(draw(site)*list.length)]
 }
 const e=edges[a.next]
 if(e.cross&&!mayCross(sim,a,e,n)){a.wait+=1/60;return null}
 a.wait=0;const i=a.next;a.next=null;return i
}
// The nearest car at rest across the way of a walker: where to pass it.
function standing(e,a,cars){
 const A=e.pts[0],B=e.pts.at(-1),ch=atan2(B[0]-A[0],A[1]-B[1]),s=sin(ch),k=cos(ch)
 let best=null,near=1e9
 for(const c of cars){
  if(abs(c.v)>.8||abs(c.x-a.x)>8||abs(c.z-a.z)>8||a.ground!=null&&c.ground!=null&&abs(c.ground-a.ground)>2)continue
  const q=c.h-ch,w=(c.w??2)/2,l=(c.l??4.6)/2,long=abs(cos(q))*l+abs(sin(q))*w,wide=abs(cos(q))*w+abs(sin(q))*l
  const ahead=((c.x-a.x)*s-(c.z-a.z)*k)*a.dir,centre=((c.x-A[0])*k+(c.z-A[1])*s)*a.dir
  if(ahead<-long-.2||ahead>long+2.1||ahead>near||abs(a.off-centre)>wide+.75)continue
  near=ahead
  // Beside the car already: keep this line until it is behind.
  if(abs(a.off-centre)>wide+.36){best={off:a.off,stop:false,beside:true};continue}
  const one=centre+wide+.46,two=centre-wide-.46,off=abs(one)<abs(two)?one:two
  best=abs(off)<4.2?{off,stop:ahead<long+.5&&ahead>-long}:{off:null,stop:ahead<long+.7}
 }
 return best
}
function mayCross(sim,a,e,n){
 // Nobody steps out while a car stands on the stripes, except after a long wait.
 if(a.wait<9){
  const p=onEdge(e,e.length/2,0),s=sin(p.h),k=cos(p.h)
  for(const c of [sim.ego,...sim.cars]){
   const dx=c.x-p.x,dz=c.z-p.z;if(abs(dx)>e.length&&abs(dz)>e.length||abs(c.v)>1.5)continue
   const q=c.h-p.h,w=(c.w??2)/2,l=(c.l??4.6)/2
   if(abs(dx*s-dz*k)<e.length/2+abs(cos(q))*l+abs(sin(q))*w-1.2&&abs(dx*k+dz*s)<.7+abs(cos(q))*w+abs(sin(q))*l)return false
  }
 }
 const net=sim.world.net,j=e.junction!=null?net.junctionById.get(String(e.junction)):null
 const need=e.length/(a.pace*1.15)
 if(j?.program&&e.arm!=null){
  const p=j.program,t=((sim.time+p.shift)%p.cycle+p.cycle)%p.cycle
  // Enough red for this arm to reach the other side.
  for(const r of p.rows)if(r.arm===e.arm){
   if(signal(j,e.arm,sim.time)!=='red')return false
   const until=((r.from-t)%p.cycle+p.cycle)%p.cycle
   if(until<need*.72+1)return false
  }
  return true
 }
 // Without lights, step out when every close car can stop comfortably.
 const mid=onEdge(e,e.length/2,0)
 for(const c of [sim.ego,...sim.cars]){
  if(c.v<.4)continue
  const dx=mid.x-c.x,dz=mid.z-c.z,f=dx*sin(c.h)-dz*cos(c.h),r=abs(dx*cos(c.h)+dz*sin(c.h))
  if(f>-2&&f<45&&r<e.length*.75&&f-4<c.v*c.v/(2*(a.bold?6.8:3.2))+c.v*.7)return false
 }
 return true
}
// A person who was struck slides, comes to rest and stays down.
export function tumble(sim,a,dt){
 const f=a.fall;f.t+=dt
 const v=hypot(f.vx,f.vz),drop=5.6*dt
 if(v>drop){f.vx-=f.vx/v*drop;f.vz-=f.vz/v*drop}else f.vx=f.vz=0
 a.x+=f.vx*dt;a.z+=f.vz*dt;a.v=0;a.moving=false
}
export function knock(a,vx,vz){
 if(a.fall)return
 a.fall={t:0,vx:vx*.8,vz:vz*.8,h:atan2(vx,-vz)};a.crossing=false;a.v=0
}
// ----------------------------------------------------------------- drivers
const CARS=40000
export const massOf=a=>a.kind==='truck'?9000:a.kind==='bus'?12500:a.kind==='person'?75:a.kind==='robot'?45:a.kind==='cyclist'?90:1150+190*(a.w??1.9)*(a.l??4.4)/4*(a.height??1.5)/1.5
export function size(a){
 const key=variant(a.kind,a.id),[w,h,l]=dimensions[a.body]??dimensions[key]
 a.w=w;a.height=h;a.l=l;return a
}
export function addCar(sim,lane,m,o={}){
 const site=sim.site,id=CARS+site.serial++,u=draw(site),u2=draw(site),highway=lane.speed>30
 let kind='car';const outer=!lane.outer||lane.outer.type!=='driving'
 if(highway&&outer&&lane.inner&&u<.34)kind='truck'
 else if(!highway&&lane.speed>9&&u<.045&&lane.length>60)kind=u<.028?'bus':'truck'
 if(lane.road.district==='race'||lane.road.district==='offroad')kind='car'
 // Many keys added in one go leave an object with slow dictionary properties. Copying it gives the same keys with fast ones.
 const c={...Object.assign(size({id,kind,...(o.id?{id:o.id}:{})}),{lane:lane.index,m,off:0,path:[],v:0,dir:1,track:0,brake:false,indicator:0,s:0,d:0,style:u2,wait:0,since:0,...o})}
 c.v=o.v??wish(c,lane)*(.75+.2*u)
 if(kind==='car')c.roll=restRoll()
 seat(sim,c)
 // Start at a speed that the traffic ahead and the next light allow.
 extend(site,sim.world.net,c,110)
 const hit=nearestThreat(sim.world.net,c,sim.cars,90)
 if(hit.gap<4)return null
 if(hit.gap<90)c.v=min(c.v,sqrt(hit.speed**2+2*2.2*(hit.gap-3)))
 if(lane.gate)c.v=min(c.v,sqrt(2*2.2*max(0,lane.length-m-(lane.stopBack??1)-c.l)))
 sim.cars.push(c);return c
}
const wish=(c,lane)=>{
 let v=lane.speed*(c.boost??(.88+.18*c.style))
 if(c.kind==='truck')v=min(v,23.2+1.6*c.style);if(c.kind==='bus')v=min(v,22)
 return v
}
function seat(sim,c){
 const net=sim.world.net,lane=net.lanes[c.lane],p=net.along(lane,c.m,c.off)
 c.x=p.x;c.z=p.z;c.ground=p.y+.018;c.h=wrap(p.h+(c.slip??0));c.pitch=p.pitch;c.s=c.m;c.d=c.off;c.k=p.k
}
const open=l=>!l.road.closed&&(!l.junction||l.next.some(n=>!n.road.closed))
// Extend the lane sequence so that it covers the braking distance.
export function extend(site,net,c,metres,pickNext=null){
 const at=net.lanes[c.lane];let last=c.path.length?net.lanes[c.path.at(-1)]:at,sum=at.length-c.m
 for(const i of c.path)sum+=net.lanes[i].length
 while(sum<metres){
  const list=last.next.filter(open)
  if(!list.length)return
  let n=pickNext?.(list,last)??(c.ahead?list.reduce((a,b)=>abs(b.H[b.n-1]-b.H[0])<abs(a.H[a.n-1]-a.H[0])?b:a):null) // ahead: this car follows the main road
  if(!n){
   const weight=l=>l.turn==='straight'?3:l.turn==='uturn'?.05:l.road.type?.[0]?.type==='motorway'&&l.sec?.index===0&&l.lane?.type==='exit'?.6:1
   let u=draw(site)*list.reduce((s,l)=>s+weight(l),0);n=list[0];for(const l of list){u-=weight(l);if(u<=0){n=l;break}}
  }
  c.path.push(n.index);last=n;sum+=n.length
 }
}
// Points along the intended way, two metres apart, starting at the centre.
function corridor(net,c,reach){
 const out=[],lane0=net.lanes[c.lane];let lane=lane0,i=-1,m=c.m,done=0
 const step=reach>60?4:2.2
 for(let s=0;s<=reach;s+=step){
  let q=m+s-done
  while(q>lane.length&&i+1<c.path.length){done+=lane.length-(i<0?m:0);if(i<0){m=0}lane=net.lanes[c.path[++i]];q=s-done}
  if(q>lane.length+1)break
  const fade=c.off?c.off*max(0,1-s/max(abs(c.off)*3.7,c.v*abs(c.off)*.95)):0
  out.push(pointOn(lane,min(q,lane.length),fade,s))
 }
 return out
}
// [x, z, heading, s] of net.along(lane,m,d), without the rest of that pose. Same arithmetic, the tests compare both.
export function pointOn(lane,m,d,s){
 const f=clamp(m,0,lane.length),M=lane.M
 let lo=0,hi=lane.n-1
 while(hi-lo>1){const i=(lo+hi)>>1;if(M[i]<=f)lo=i;else hi=i}
 const u=(f-M[lo])/(M[hi]-M[lo]||1),h=lane.H[lo]+(lane.H[hi]-lane.H[lo])*u,over=m-f
 return [lane.X[lo]+(lane.X[hi]-lane.X[lo])*u+d*cos(h)+over*sin(h),lane.Z[lo]+(lane.Z[hi]-lane.Z[lo])*u+d*sin(h)-over*cos(h),h,s]
}
let px=new Float64Array(64),pz=new Float64Array(64)
// xs, zs: optional copies of the positions of others (same order) so that the far ones are rejected without touching their objects.
export function nearestThreat(net,c,others,reach,margin=.28,xs=null,zs=null,line=null){
 const pts=line??c.points??corridor(net,c,reach),half=(c.w??2)/2,front=(c.l??4.6)/2,first=pts[0]
 let gap=Infinity,speed=0,who=null
 if(!first)return {gap,speed,who}
 const ends=pts.at(-1),mx=(first[0]+ends[0])/2,mz=(first[1]+ends[1])/2,rad=reach/2+12
 const lim=rad+reach/2
 let flat=false
 for(let i=0;i<others.length;i++){
  if(xs&&(abs(xs[i]-mx)>lim||abs(zs[i]-mz)>lim))continue
  const o=others[i]
  if(o===c||o.ghost)continue
  if(abs(o.x-mx)>lim||abs(o.z-mz)>lim)continue
  if(o.ground!=null&&c.ground!=null&&abs(o.ground-c.ground)>3.4)continue
  // Nearest point of the corridor (the first one on a tie), searched in flat arrays.
  if(!flat){if(pts.length>px.length){px=new Float64Array(pts.length);pz=new Float64Array(pts.length)}for(let j=0;j<pts.length;j++){px[j]=pts[j][0];pz[j]=pts[j][1]}flat=true}
  const ox=o.x,oz=o.z
  let best=Infinity,k=-1
  for(let j=0;j<pts.length;j++){const q=(px[j]-ox)**2+(pz[j]-oz)**2;if(q<best){best=q;k=j}}
  const at=pts[k]
  const ch=cos(at[2]),sh=sin(at[2]) // each angle once
  const dx=o.x-at[0],dz=o.z-at[1],side=abs(dx*ch+dz*sh),along=dx*sh-dz*ch
  const turn=o.h-at[2],tc=cos(turn),ts=sin(turn),ow=(o.w??.6)/2,ol=(o.l??.6)/2,wide=abs(tc)*ow+abs(ts)*ol,long=abs(tc)*ol+abs(ts)*ow
  const soft=o.kind==='person'||o.kind==='robot'||o.kind==='cyclist'
  // People who walk toward the lane count before they reach it.
  const drift=soft&&(o.crossing||o.scripted)&&!o.fall&&-(dx*ch+dz*sh)*ts>0?clamp((o.v??0)*(at[3]/max(2.5,c.v??0)+1.1),1.1,6.5):0
  if(side>half+wide+margin+drift)continue
  const s=at[3]+along-long-front
  if(at[3]+along<front*.4)continue
  const v=max(0,(o.vx!=null&&o.loose?o.vx*sh-o.vz*ch:(o.v??0)*tc))
  // Rank by the need to brake, not only by the distance.
  if(s-(v>0?v*v/9:0)<gap-(speed>0?speed*speed/9:0)){gap=s;speed=v;who=o}
 }
 return {gap,speed,who}
}
const idm=(v,v0,gap,dv,T,a,b,s0)=>{
 const want=s0+max(0,v*T+v*dv/(2*sqrt(a*b)))
 return a*(1-(v/max(.1,v0))**4-(gap<Infinity?(want/max(.15,gap))**2:0))
}
// Vehicles that use or approach each connecting lane this tick.
export function usage(sim){
 const net=sim.world.net,map=new Map()
 const add=(lane,row)=>{let l=map.get(lane.index);if(!l)map.set(lane.index,l=[]);l.push(row)}
 for(const c of sim.cars){
  if(c.lane==null||c.loose||c.still)continue
  const lane=net.lanes[c.lane]
  if(lane.junction)add(lane,{c,to:-c.m,v:c.v,inside:true})
  let d=lane.length-c.m
  for(const i of c.path){const l=net.lanes[i];if(d>110)break;if(l.junction)add(l,{c,to:d,v:c.v,inside:false});d+=l.length}
 }
 const e=sim.ego,p=e.site
 if(p?.lane!=null){
  const lane=net.lanes[p.lane]
  if(lane.junction)add(lane,{c:e,to:-p.m,v:e.v,inside:true})
  else{
   const plan=sim.site.path?.length?[net.lanes[sim.site.path[0]]]:lane.next
   const d=lane.length-p.m
   if(d<110)for(const l of plan)if(l?.junction)add(l,{c:e,to:d,v:e.v,inside:false})
  }
 }
 return map
}
// May this vehicle enter the connecting lane? Returns null or the reason.
export function gate(sim,c,via,dist,use){
 const net=sim.world.net,j=net.junctionById.get(via.junction),half=(c.l??4.6)/2,v=c.v
 if(!j)return null
 const light=signal(j,via.arm,sim.time)
 if(light==='red'||light==='red-amber')return 'signal'
 if(light==='amber'&&!(c.committed===via.index)){
  if(dist>v*v/(2*3.6)+v*.4)return 'signal'
  c.committed=via.index
 }
 if(j.rule==='stop'&&!via.free){
  if(c.halted!==j.id){if(v<.25&&dist-(via.prev[0]?.stopBack??1)<1.6)c.halted=j.id;else return 'stop'}
 }
 const waited=c.wait
 for(const k of via.conflicts){
  for(const u of use.get(k.lane.index)??[]){
   const o=u.c
   if(o===c)continue
   const oh=(o.l??4.6)/2
   if(u.inside){
    // Wait until the other one has passed the shared area.
    if(-u.to-oh>k.otherTo+.4)continue
    if(k.merge&&-u.to>k.otherFrom+2)continue
    return 'occupied'
   }
   if(u.to>95)continue
   const first=priority(j,k.lane,via,light?true:false,sim.time)
   if(first<=0){
    // Break a four-way tie with the arrival time.
    if(first===0&&o.v<.5&&u.to<6&&v<.5&&((o.wait??0)>waited+.02||abs((o.wait??0)-waited)<=.02&&o.id<c.id))return 'tie'
    continue
   }
   if(light&&signal(j,k.lane.arm,sim.time)!=='green'&&u.to>u.v*u.v/7)continue
   if(o.v<.4&&u.to>5&&waited>3)continue
   if(o.v<.3&&waited>7)continue
   const a=arrive(u.to+k.otherFrom-oh,o.v,1.6,max(o.v,8)),b=(u.to+k.otherTo+oh)/max(o.v,2.5)
   const mine=arrive(dist+k.from-half,v,2,9),end=arrive(dist+k.to+half,v,1.35,7)
   if(a<end+1.3&&b>mine-1.1)return 'priority'
  }
 }
 // Keep the junction clear when the exit is full.
 const exit=via.next[0]
 if(exit&&via.length<60)for(const o of sim.cars)if(o.lane===exit.index&&o!==c&&o.v<1.2&&o.m-(o.l??4.6)/2<(c.l??4.6)+2.4&&o.m>0)return 'full'
 return null
}
// Seconds to cover d metres from speed v with the acceleration a.
const arrive=(d,v,a,top)=>{if(d<=0)return 0;const t=max(top,v),d1=(t*t-v*v)/(2*a);return d<d1?(sqrt(v*v+2*a*d)-v)/a:(t-v)/a+(d-d1)/t}
// 1 the other lane goes first, −1 this lane goes first, 0 undecided.
function priority(j,other,mine,lit){
 const facing=abs(wrap(other.H[0]-mine.H[0]-PI))<.8,left=mine.turn==='left'||mine.turn==='uturn',oleft=other.turn==='left'||other.turn==='uturn'
 if(!lit&&j.rule!=='right'&&j.rule!=='stop'&&other.main!==mine.main)return other.main?1:-1
 if(facing){if(left&&!oleft)return 1;if(!left&&oleft)return -1;return left?0:0}
 if(lit)return 0
 if(j.rule==='stop')return 0
 // Right before left.
 const turn=wrap(other.H[0]-mine.H[0])
 return turn<-.5&&turn>-2.4?1:turn>.5&&turn<2.4?-1:0
}
export function moveCars(sim,dt){
 const net=sim.world.net,site=sim.site,use=site.use=usage(sim)
 const solid=[...sim.cars,...sim.people,...(sim.objects??[]),{...sim.ego,kind:'ego',id:-1,w:egoSize(sim.ego)[0],l:egoSize(sim.ego)[2],ground:(sim.ego.body?.y??0)}]
 // The cars lead the list, so solid[i] is sim.cars[i]. Keep their positions in step with the moves below.
 const xs=Float64Array.from(solid,o=>o.x),zs=Float64Array.from(solid,o=>o.z)
 for(let ci=0;ci<sim.cars.length;ci++){
  const c=sim.cars[ci]
  if(c.scripted||c.still||c.loose||c.lane==null)continue
  const v=c.v,x=c.x,z=c.z,h=c.h,lane=net.lanes[c.lane]
  const reach=clamp(v*2.2+v*v/6+9,14,120)
  extend(site,net,c,reach+30)
  const hit=nearestThreat(net,c,solid,reach,.28,xs,zs,corridor(net,c,reach))
  const T=.95+.75*(1-c.style)+(c.kind==='car'?0:.4),A=c.kind==='car'?1.5+.9*c.style:.8,B=2.6
  let v0=wish(c,lane)
  // Slow down for bends and lower limits ahead.
  let ahead=lane.length-c.m
  v0=min(v0,bend(net,c,lane,c.m))
  for(const i of c.path){const l=net.lanes[i];if(ahead>reach+10)break;const lim=min(wish(c,l),bend(net,c,l,0));if(lim<v)v0=min(v0,sqrt(lim*lim+2*1.9*max(0,ahead-4)));ahead+=l.length}
  // Leave room to steer around a wreck.
  let a=idm(v,v0,hit.gap,v-hit.speed,T,A,B,(hit.who?.loose||hit.who?.still?7.5:1.9)+(c.kind==='car'?0:.8))
  // Junction ahead.
  let d=lane.length-c.m
  c.reason=null
  if(!lane.junction&&c.path.length){
   const via=net.lanes[c.path[0]],line=d-(lane.stopBack??1)-c.l/2
   if(via.junction&&line<max(26,reach)&&line>-1.6){
    c.reason=gate(sim,c,via,line+(lane.stopBack??1),use)
    if(c.reason){const gap=max(.05,line+.35);a=min(a,line<.12?-4:idm(v,v0,gap,v,.7,A,B,.55))}
    else c.halted=null
    c.indicator=d<48?(via.turn==='left'||via.turn==='uturn'?-1:via.turn==='right'?1:0):0
   }
  }else if(!lane.junction&&!lane.next.length){
   // The lane ends: stop before its end and look for a gap to the left.
   a=min(a,idm(v,v0,max(.1,d-6-(lane.length-usable(lane))),v,.8,A,B,2))
  }
  if(lane.junction&&c.off===0&&c.indicator&&c.m>lane.length*.7)c.indicator=0
  // Two cars inside one junction: the one nearer to the shared area goes.
  if(lane.junction)for(const k of lane.conflicts)for(const u of use.get(k.lane.index)??[]){
   if(!u.inside||u.c===c)continue
   const oh=(u.c.l??4.6)/2,mine=k.from-c.m-c.l/2,other=k.otherFrom+u.to-oh
   if(mine<.2||-u.to-oh>k.otherTo+.3||other>mine+1||abs(other-mine)<=1&&u.c.id>c.id)continue
   if(k.merge&&-u.to-oh>k.otherFrom+1)continue
   a=min(a,idm(v,v0,mine+.9,v,.6,A,B,1.2))
  }
  // Blocked for long by something that will not move: ask for the next lane.
  c.wait=v<.25?c.wait+dt:0
  if(hit.who?.kind==='car'&&hit.gap<2.5&&v<.2&&c.wait>9&&lane.junction&&hit.who.wait>c.wait-3&&c.id<(hit.who.id??0))a=max(a,.6)
  change(sim,c,lane,hit,v0,dt,use)
  a=clamp(a,-7.5,A)
  c.acc=a;c.v=max(0,v+a*dt);if(c.v<.03&&a<=0)c.v=0
  c.brake=a<-.55||c.v===0&&hit.gap<8||c.v===0&&!!c.reason
  c.m+=c.v*dt
  while(c.m>net.lanes[c.lane].length){
   if(!c.path.length){c.m=net.lanes[c.lane].length;c.v=0;break}
   c.m-=net.lanes[c.lane].length;c.lane=c.path.shift();c.committed=null
  }
  if(c.off){
   const rate=min(c.v*.34,1.25),next=abs(c.off)<rate*dt?0:c.off-sign(c.off)*rate*smooth(abs(c.off),c.span)*dt
   c.slip=c.v>1?clamp((next-c.off)/dt/c.v,-.2,.2):0;c.off=abs(next)<.01?0:next
   if(!c.off){c.slip=0;c.indicator=0}
  }
  seat(sim,c)
  xs[ci]=c.x;zs[ci]=c.z
  if(c.kind!=='bus')advanceRoll?.(c,x,z,h,dt,sim.tick)
  response(sim,c,v,h,dt)
 }
}
// Slow start and end of a lane change.
const smooth=(rest,span)=>{const u=clamp(rest/(span||3.5),0,1);return .28+1.5*sqrt(max(0,u*(1-u)))}
const bends=new WeakMap()
// Comfortable speed from the largest curvature within the next metres.
export function bend(net,c,lane,m,comfort=2.5){
 let table=bends.get(lane)
 if(!table){
  table=new Float32Array(lane.n)
  for(let i=0;i<lane.n;i++){const a=max(0,i-2),b=min(lane.n-1,i+2);table[i]=abs(lane.H[b]-lane.H[a])/max(.5,lane.M[b]-lane.M[a])}
  bends.set(lane,table)
 }
 const i0=clamp(floor(m/lane.length*(lane.n-1)),0,lane.n-1);let v=99
 for(let i=i0;i<lane.n&&lane.M[i]<m+70;i++){
  const k=table[i];if(k<1e-4)continue
  const at=sqrt(comfort/k),d=max(0,lane.M[i]-m-1.5)
  v=min(v,sqrt(at*at+2*1.8*d))
 }
 return v
}
// ------------------------------------------------------------ lane changes
// Is something on a lane, or in line with it just before its start or after
// its end? Lanes are cut at every new cross section of the road.
export function inLine(net,to,o,reach=45){
 const q=net.onLane(to,o.x,o.z);if(q.dist<1.9)return true
 if(q.dist>reach||q.m>.01&&q.m<to.length-.01)return false
 const h=to.H[q.m>.01?to.n-1:0],i=q.m>.01?to.n-1:0
 return abs((o.x-to.X[i])*cos(h)+(o.z-to.Z[i])*sin(h))<1.9
}
function change(sim,c,lane,hit,v0,dt,use){
 if(c.off||lane.junction||c.kind==='bus')return
 c.since+=dt
 const net=sim.world.net,left=lane.inner,right=lane.outer
 const ends=!continues(net,lane,c.path),rest=(ends?usable(lane):lane.length)-c.m
 const drive=l=>l&&l.type==='driving'&&!l.road.closed
 const speed=c.v
 const test=(to,must)=>{
  if(!drive(to)&&to?.type!=='exit')return null
  const q=net.onLane(to,c.x,c.z)
  if(q.w<2.6||to.length-q.m<8)return null
  let front=Infinity,vf=0,back=Infinity,vb=0
  for(const o of [...sim.cars,sim.ego]){
   if(o===c)continue
   if(abs(o.x-c.x)>130||abs(o.z-c.z)>130)continue
   if(!(o===sim.ego?o.site?.lane===to.index:o.lane===to.index||o.path?.[0]===to.index)&&!inLine(net,to,o))continue
   const s=(o.x-c.x)*sin(q.h)-(o.z-c.z)*cos(q.h),g=abs(s)-(c.l+(o.l??4.6))/2
   if(s>0){if(g<front){front=g;vf=o.v}}else if(g<back){back=g;vb=o.v}
  }
  const safe=back>2.5+max(0,vb-speed)**2/(must?6.5:4)+vb*(must?.45:.7)&&front>1.8+max(0,speed-vf)*(must?1.5:2.6)+speed*(must?.15:.45)
  return safe?{q,front,vf}:null
 }
 const go=(to,t,dir)=>{
  c.off=t.q.d;c.span=abs(c.off)||3.5;c.lane=to.index;c.m=t.q.m;c.path=[];c.since=0;c.indicator=dir
 }
 if(ends&&rest<260){
  if(c.since<.8)return
  const dir=left?-1:1,to=left??right,t=test(to,rest<110);if(t)return go(to,t,dir);c.indicator=dir;return
 }
 if(right?.type==='exit'){
  if(c.exit!==right.index){c.exit=right.index;c.leaves=draw(sim.site)<(c.kind==='truck'?.25:.4)}
  if(c.leaves&&c.since>.8){const t=test(right,rest<90);if(t)return go(right,t,1)}
 }
 if(lane.type==='exit'||lane.length<40||rest<35||c.since<3.2)return
 const highway=lane.speed>24
 if(highway?rest<120&&lane.gate:rest<70)return
 // Overtake a slower leader.
 if(left&&drive(left)&&hit.gap<max(14,speed*3)&&hit.speed<v0*.9&&hit.who&&hit.who.kind!=='person'&&!(c.kind==='truck'&&left.inner&&c.style<.8)){
  const t=test(left);if(t&&(t.front>hit.gap+12||t.vf>hit.speed+1.2))return go(left,t,-1)
 }
 // Return to the right lane.
 if(highway&&right&&right.type==='driving'&&c.since>5&&hit.gap>speed*1.2){
  const t=test(right);if(t&&t.front>speed*3.6&&(t.vf>v0*.93||t.front>speed*7))return go(right,t,1)
 }
}
const continues=(net,lane,path)=>lane.next.some(open)
// Metres until a closing lane gets too narrow for a car.
const usable=lane=>{if(lane.usable==null){let i=lane.n-1;while(i>1&&lane.W[i]<2.9)i--;lane.usable=lane.M[i]}return lane.usable}
// ---------------------------------------------------------------- populate
// Keep a constant number of vehicles around the ego. New ones start beyond
// the visible range or hidden behind the camera.
export function populate(sim,first=false){
 const {site,world:{net},ego,cfg}=sim,fast=(net.lanes[ego.site?.lane]?.speed??10)>24
 const near=first?26:fast?240:150,far=fast?360:235,out=far+45
 const want=site.quiet?0:round(cfg.density*(site.traffic??1))
 for(let i=sim.cars.length-1;i>=0;i--){const c=sim.cars[i];if(c.pinned||c.scripted)continue;const q=hypot(c.x-ego.x,c.z-ego.z);if(q>out||c.stuck>40&&q>90)sim.cars.splice(i,1)}
 for(let i=sim.people.length-1;i>=0;i--){const p=sim.people[i];if(!p.pinned&&!p.scripted&&hypot(p.x-ego.x,p.z-ego.z)>175)sim.people.splice(i,1)}
 let alive=sim.cars.filter(c=>c.lane!=null&&!c.pinned).length
 const tries=first?want*5:4
 if(alive<want){
  const list=net.samples.filter(p=>{if(p.lane.road.quiet)return false;const q=hypot(p.x-ego.x,p.z-ego.z);return q>near&&q<far})
  if(list.length)for(let i=0;i<tries&&alive<want;i++){
   const p=list[floor(draw(site)*list.length)]
   if(p.lane.type!=='driving'||sim.cars.some(c=>hypot(c.x-p.x,c.z-p.z)<(p.lane.speed>24?26:10)+(c.lane===p.lane.index&&c.m<p.m?1.7*c.v:0)))continue
   if(addCar(sim,p.lane,p.m))alive++
  }
 }
 const crowd=site.quiet?0:round((cfg.walkers+cfg.shopWalkers)*(site.crowd??1)*({cn:2.3,us:1.9}[site.region]??1.7)),foot=net.foot.edges
 let people=sim.people.filter(p=>!p.pinned&&!p.scripted).length
 if(people<crowd){
  const list=foot.filter(e=>!e.cross&&!e.road?.quiet&&e.length>3).filter(e=>{const p=e.pts[e.pts.length>>1],q=hypot(p[0]-ego.x,p[1]-ego.z);return q<(first?115:150)+e.length/2&&(first||q>40)})
  // Half of the new walkers start beside a crossing the ego will meet.
  const fx=sin(ego.h),fz=-cos(ego.h),ahead=list.filter(e=>[e.a,e.b].some(n=>{const q=net.foot.nodes[n],f=(q.x-ego.x)*fx+(q.z-ego.z)*fz,r=abs((q.x-ego.x)*fz-(q.z-ego.z)*fx);return f>(first?12:55)&&f<150&&r<38&&q.links.some(i=>foot[i].cross)}))
  if(list.length)for(let i=0;i<(first?crowd*4:3)&&people<crowd;i++){
   const pool=ahead.length&&draw(site)<.5?ahead:list,e=pool[floor(draw(site)*pool.length)],m=draw(site)*e.length,p=onEdge(e,m,0),q=hypot(p.x-ego.x,p.z-ego.z)
   if(!first&&q<70||q>165||sim.people.some(a=>hypot(a.x-p.x,a.z-p.z)<1.2))continue
   const robot=draw(site)<(cfg.robots??.12)
   addWalker(sim,e,m,draw(site)<.5?1:-1,{...(robot?{kind:'robot',model:draw(site)<.5?'g1':'h1'}:{}),keen:pool===ahead||draw(site)<.3})
   people++
  }
 }
}
const round=Math.round
