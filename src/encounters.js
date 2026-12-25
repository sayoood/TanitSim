import {movePhase} from './footfall.js'
import {crossings,deckY} from './spans.js'
import {egoSize,variant} from './catalog.js'

const {sin,cos,abs,min,max,sqrt,PI}=Math
const clip=t=>min(1,max(0,t))
const smooth=t=>clip(t)**2*(3-2*clip(t))
const profile=t=>1.52*smooth((abs(t)-9)/17)
const stoppingSpeed=(dx,a=2.9)=>min(sqrt(2*a*max(0,dx)),1.6*max(0,dx))
export const cases=stone=>[
 {name:'Mill Narrows',s:stone,tag:'Single file · Meet oncoming traffic',type:'passage'},
 {name:'School Crossing',s:123,tag:'Ball · Child at the curb',type:'play'},
 {name:'Civic March',s:1,tag:'Demonstration · Occupied crossing',type:'march'},
 {name:'Loose Load',s:1114,tag:'Truck · Falling cargo',type:'freight'},
 {name:'Viaduct Drop',s:crossings[1]-141,tag:'Overpass · Falling wheel',type:'bridge'}
].map(z=>({...z,scenario:true}))
const pose=(at,a)=>Object.assign(a,at(a.s,a.d))
function object(at,id,kind,s,d,ground){
 return pose(at,{id,kind,variant:variant(kind,id),object:true,s,d,ground,v:0,vd:0,vy:0,spin:0})
}
function walker(at,id,s,d,role){
 const p=pose(at,{id,kind:'person',role,s,d,v:0,stride:id%7,walk:0,side:-1,crossing:true,moving:false})
 p.h-=PI/2
 return p
}
export function populate(type,ego,cars,people,cfg,at,spawn){
 if(!type)return {}
 const s=ego.s,objects=[]
 const event={type,phase:'approach',origin:s,t:0,changes:0}
 // Hold the test corridor clear at spawn. Keep the rest of the town live.
 for(let i=cars.length-1;i>=0;i--){
  const a=cars[i]
  if(abs(a.s-s)<340&&a.u==null&&a.orbit==null)cars.splice(i,1)
 }
 if(type==='play'||type==='march'){
  const base=event.station=type==='play'?177:51
  for(let i=people.length-1;i>=0;i--)if(abs(people[i].s-base)<19)people.splice(i,1)
  if(type==='play'){
   people.push(walker(at,8800,base-.68,10.48,'child'))
   objects.push(object(at,8820,'football',base+.04,10.06,.169))
  }else{
   for(let i=0;i<12;i++){
    const p=walker(at,8801+i,base+(i%3-1)*.92+.065*sin(i),10.18+Math.floor(i/3)*1.089+.024*cos(i),'marcher')
    if(i%3===0)p.placard=i/3+1
    people.push(p)
   }
  }
 }else if(type==='passage'){
  const mid=event.station=s+55
  const car=spawn(8830,mid+(cfg.meeting===1?80:60),-2,5.9)
  car.meeting=true;cars.push(car)
  for(const side of [-1,1])for(let i=0;i<10;i++){
   const j=i+(side===1?10:0)
   const d=side*(2.06+.21*max(0,abs(i-4.5)-2.5))
   objects.push(object(at,8840+j,'chicane',mid+(i-4.5)*1.59,d,.006))
  }
 }else if(type==='freight'){
  const truck=spawn(8870,s+28,0,0)
  truck.kind='truck';truck.laden=true;cars.push(truck)
  objects.push(object(at,8871,'roll',truck.s-1,truck.d+.64,3.21))
 }else{
  event.station=crossings[1]-5.455
  objects.push(object(at,8872,'wheel',event.station,2.4,deckY+1.083))
 }
 return {encounter:event,objects}
}
function setPhase(ev,phase,tick){
 if(ev.phase!==phase){ev.phase=phase;ev.changed=tick;ev.changes++}
}
function meet(sim,ev,dt,at,overlaps){
 const a=sim.cars.find(c=>c.meeting),e=sim.ego,k=ev.station
 if(!a)return
 const x=k-e.s,y=a.s-k
 // Commit when either approach is close. An opposing driver who has
 // already reached the throat keeps it. Relinquish an unused reservation.
 if(!ev.owner&&(x<43||y<43)){
  ev.owner=x<=26?'ego':y<=26?'traffic':sim.cfg.meeting===1?'ego':sim.cfg.meeting===2?'traffic':
     (x-9)/max(e.v,1)+.4<(y-9)/max(a.v,1)?'ego':'traffic'
 }
 if(ev.owner==='ego'&&x>27&&e.v<.36)ev.hold=(ev.hold??0)+dt
 else ev.hold=0
 if(ev.hold>2.8)ev.owner='traffic'
 if(ev.owner==='traffic'&&x<=24&&y>=27)ev.owner='ego'
 // Transfer the priority on the exact tick the opposing driver clears.
 if(ev.owner==='traffic'&&y< -28&&x<51){ev.permit=-1;ev.granted=sim.tick}
 if(ev.owner==='traffic'&&y< -28||ev.owner==='ego'&&x< -28)ev.owner='clear'
 const yieldNow=ev.owner==='ego'
 const speed=yieldNow?stoppingSpeed(y-29.5):5.9
 const before=a.v
 a.v=max(0,before+max(-3.9*dt,min(speed-before,1.8*dt)))
 const s=a.s-a.v*dt,d=-profile(s-k)
 const q=at(s,d)
 q.h+=PI+Math.atan((profile(s-k-.1)-profile(s-k+.1))/.2)
 const other={...a,...q,s,d}
 if(overlaps(other,e,.36)||sim.cars.some(b=>a!==b&&overlaps(other,b,.35)))a.v=0
 else Object.assign(a,q,{s,d})
 a.brake=a.v<.1||a.v<before-.45*dt
 a.yieldTo=yieldNow?-1:null
 if(ev.owner)setPhase(ev,ev.owner==='clear'?'released':yieldNow?'oncoming yields':'ego yields',sim.tick)
 if(y< -54){delete a.meeting;ev.owner='clear';setPhase(ev,'released',sim.tick)}
}

function cross(sim,p,speed,goal,dt,at,overlaps){
 const h=p.h,x=p.x,z=p.z,remain=abs(goal-p.d),side=Math.sign(goal-p.d)
 const desired=side*PI/2
 const err=Math.atan2(sin(desired-p.h),cos(desired-p.h))
 if(remain>.001&&speed>0)p.h+=max(-dt*2.7,min(dt*2.7,err))
 p.v=speed<=0||abs(err)>.18?0:min(speed,remain/dt,p.v+dt*2.82,stoppingSpeed(remain,3.8))
 const d=p.d+side*p.v*dt,q={...p,...at(p.s,d),h:p.h,d}
 if(overlaps(q,sim.ego,.42)||sim.cars.some(a=>overlaps(q,a,.26))||
    sim.people.some(a=>a!==p&&overlaps(q,a,.035)))p.v=0
 else Object.assign(p,q)
 p.moving=p.v>.005
 movePhase(p,h,Math.hypot(p.x-x,p.z-z),x,z)
}
function fall(a,floor,dt,r,drag,restitution,axis){
 a.vy-=9.81*dt
 a.ground+=a.vy*dt
 if(a.ground<floor){
  a.ground=floor
  a.vy=a.vy<-.74?-a.vy*restitution:0
  if(a.vy===0){
   const f=max(0,1-drag*dt/max(.001,Math.hypot(a.v,a.vd)))
   a.v*=f;a.vd*=f
  }
 }
 a.spin+=(axis?a.vd:-a.v)*dt/r
 a.s+=a.v*dt;a.d+=a.vd*dt
}
export function moveMeeting(sim,dt,at,overlaps){meet(sim,sim.encounter,dt,at,overlaps)}
export function advanceEncounter(sim,dt,at,overlaps){
 const ev=sim.encounter
 if(!ev)return
 if(ev.type==='passage')return
 const a=sim.objects[0],e=sim.ego
 const gap=ev.station-e.s
 const launch=ev.type==='freight'?e.s-ev.origin>24:ev.type==='bridge'?gap<85:gap<37
 if(ev.phase==='approach'&&!launch){
  if(ev.type==='freight'){
   const truck=sim.cars.find(c=>c.laden)
   a.s=truck.s-1;a.d=truck.d+.64;pose(at,a)
  }
  return
 }
 ev.t+=dt
 const t=ev.t
 if(ev.type==='march'){
  const group=sim.people.filter(p=>p.role==='marcher')
  for(const [i,p] of group.entries()){
   const goal=-10.56-(3-Math.floor(i/3))*1.085
   cross(sim,p,t>.085*(i%3)?1.21+.034*(i%3):0,goal,dt,at,overlaps)
  }
  setPhase(ev,group.some(p=>p.d> -9.93)?'marching':'released',sim.tick)
  return
 }
 if(ev.type==='play'){
  if(ev.phase==='approach'){a.vd=-5.35;a.vy=2.14;a.v=.19}
  fall(a,.009,dt,.109,.89,.53,true)
  if(a.d< -9.42){a.d=-9.42;a.vd=abs(a.vd)*.23}
  const child=sim.people.find(p=>p.role==='child')
  const retreat=t>4.45
  cross(sim,child,t<.36?0:retreat?1.66:2.55,retreat?10.61:4.62,dt,at,overlaps)
  setPhase(ev,t<.36?'ball rolling':!retreat?'child approaching':child.d<10?'returning':'released',sim.tick)
 }else if(ev.type==='freight'){
  const truck=sim.cars.find(c=>c.laden)
  if(t<.68){
   a.s=truck.s-1;a.d=truck.d+.64+1.26*t*t;a.v=truck.v;a.vd=2.52*t;a.spin=(a.d-truck.d-.64)/.345
   setPhase(ev,'slipping',sim.tick)
  }else{
   fall(a,.008,dt,.345,1.6,.25,true)
   if(a.d>8.08){a.d=8.08;a.vd=-abs(a.vd)*.23}
   setPhase(ev,a.d>4.06?'released':t<1.46?'falling':'obstructed',sim.tick)
  }
 }else{
  if(ev.phase==='approach'){a.v=-1.65;a.vd=.377}
  // Roll off the parapet before free fall so the tyre clears the deck.
  if(t<.28){a.s+=a.v*dt;a.spin-=a.v*dt/.393}
  else fall(a,.008,dt,.393,.123,.36,false)
  setPhase(ev,a.d>3.74?'released':t<1.56?'falling':'obstructed',sim.tick)
 }
 pose(at,a)
}
export function meetingPath(sim,s){
 const ev=sim.encounter
 return ev?.type==='passage'&&abs(s-ev.station)<27?profile(s-ev.station):null
}
export function eventLimit(sim,c){
 const ev=sim.encounter
 if(!ev)return Infinity
 if(c.laden&&ev.t<6)return sim.ego.s===ev.origin&&ev.phase==='approach'?0:5.74
 if(ev.type==='passage'&&(c!==sim.ego||ev.owner==='clear'&&sim.ego.s<ev.station-26))return approachSpeed(ev,c)
 if(c!==sim.ego)return Infinity
 if(ev.type==='passage'){
  const gap=ev.station-c.s
  if(gap< -28)return Infinity
  if(ev.owner==='traffic')return stoppingSpeed(gap-29.5,3.75)
  return 5.25
 }
 if(ev.phase==='released'||ev.phase==='approach'||ev.phase==='slipping')return Infinity
 if(ev.type==='march'||ev.type==='play')return stoppingSpeed(ev.station-c.s-6,3.29)
 const o=sim.objects[0]
 if(o.s<c.s-2||o.d>c.d+1.84)return Infinity
 return stoppingSpeed(o.s-c.s-7,4.2)
}
export function objectHit(sim,next,overlaps){
 for(const a of sim.objects){
  if(a.ground>egoSize(next)[1]||!overlaps(next,a))continue
  return a
 }
}

// After the featured encounter, every later arrival must use the same
// taper. Reserve one crossing at a time, keeping both waiting lines outside
// the swept path. Do not rely on ego contact counters to detect scenery hits.
const trafficId=a=>a.id??-1
const signedStation=(ev,c)=>(c.dir??1)*(c.s-ev.station)
export function managePassage(sim){
 const ev=sim.encounter
 if(ev?.type!=='passage')return
 const waiting=[]
 for(const c of [sim.ego,...sim.cars]){
  if(c.meeting||c.cross||c.flow||c.orbit!=null||c.u!=null)continue
  const p=signedStation(ev,c)
  if(p< -81||p>28)continue
  if(c===sim.ego&&ev.owner!=='clear')continue
  waiting.push(c)
 }
 if(waiting.length===0){
  if(ev.permit!=null)delete ev.permit
  return
 }
 const current=waiting.find(c=>trafficId(c)===ev.permit)
 if(current&&!(current===sim.ego&&current.v<.1&&signedStation(ev,current)<-27&&sim.tick-ev.granted>360))return
 delete ev.permit
 if(ev.owner!=='clear'&&ev.owner!=null)return
 const eta=c=>-signedStation(ev,c)/max(1,c.v)
 const participating=waiting.filter(c=>signedStation(ev,c)>-51&&
   (c!==sim.ego||c.v>.12||signedStation(ev,c)>-27||waiting.length===1))
 // Compare only the heads of the two queues. A fast follower can never
 // acquire the permit while its slower leader waits in front of it.
 const heads=new Map()
 for(const c of participating){
  const dir=c.dir??1,head=heads.get(dir)
  if(!head||signedStation(ev,c)>signedStation(ev,head))heads.set(dir,c)
 }
 const lead=[...heads.values()].sort((a,b)=>{
  const x=signedStation(ev,a),y=signedStation(ev,b)
  if(x> -27||y> -27)return y-x
  return eta(a)-eta(b)||trafficId(a)-trafficId(b)
 })[0]
 if(lead){ev.permit=trafficId(lead);ev.granted=sim.tick}
}
export function approachSpeed(ev,c){
 const p=signedStation(ev,c)
 if(p< -81||p>28||c.meeting||c.cross||c.flow||c.orbit!=null||c.u!=null)return Infinity
 if(p> -26||ev.permit===trafficId(c))return 5.25
 return min(6.5,stoppingSpeed(-p-30,3.55))
}
export function followingPose(sim,c,s,at){
 const ev=sim.encounter
 if(ev?.type!=='passage'||abs(s-ev.station)>27)return null
 const t=s-ev.station,d=c.dir*profile(t),p=at(s,d)
 return {...p,d,h:p.h+Math.atan(c.dir*(profile(t+.1)-profile(t-.1))/.2)}
}
