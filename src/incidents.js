// Unscripted street events, build 0.110. A seeded director places them ahead
// of the ego on the 60 Hz clock. The same seed, settings and commands give
// the same drive. Every participant is an ordinary recorded actor with a
// box, an ID and a label. cfg.incidents: 0 or absent off, 1 occasional,
// 2 frequent.
import {movePhase} from './footfall.js'
import {variant,dimensions} from './catalog.js'
import {wardrobe} from './pedestrians.js'

const {abs,min,max,sqrt,hypot,sin,cos,atan2,PI,floor,sign}=Math
export const kinds=['jaywalk','occluded','delivery','hardbrake','cyclist','animal','debris','breakdown','emergency']
export const objectKinds=['fox','carton','triangle']
export const phases=['ahead','active','clearing']
// Reserved IDs. Pedestrians carry a fixed outfit, so labels, boxes and
// meshes agree even if a recording starts before they appear.
export const reserved=[8900,8959]
const looks=wardrobe.map(w=>w[0])
export const cast=Object.fromEntries([0,1,2,3,4,5,6,7].map(i=>[8900+i,looks[(i*5+2)%looks.length]]))
const stoppingSpeed=(gap,a)=>min(sqrt(2*a*max(0,gap)),1.7*max(0,gap))

function draw(st){st.r=st.r*16807%2147483647;return (st.r-1)/2147483646}
const between=(st,a,b)=>a+(b-a)*draw(st)
export function startIncidents(cfg,seed=cfg.seed){
 const level=cfg.incidents
 if(!level)return {}
 if(level!==1&&level!==2)throw Error('Invalid street event setting')
 const st={r:1+abs(Math.imul(seed|0,48271)^0x5bd1e995)%2147483645,next:0,serial:0,active:[],recent:''}
 for(let i=0;i<4;i++)draw(st)
 st.next=between(st,45,level===2?85:150)
 return {incidents:st}
}
// Compact, validated view for recordings and labels.
export const summary=st=>st.active.map(({serial,type,phase,s,since,ids})=>({serial,type,phase,s,since,ids:[...ids]}))
export function validIncidents(list){
 return Array.isArray(list)&&list.length<=3&&list.every(e=>e&&kinds.includes(e.type)&&phases.includes(e.phase)&&
  Number.isSafeInteger(e.serial)&&e.serial>0&&Number.isSafeInteger(e.since)&&e.since>=0&&Number.isFinite(e.s)&&
  Array.isArray(e.ids)&&e.ids.length<=8&&e.ids.every(i=>Number.isInteger(i)&&i>=0&&i<=65533))
}
export function director(road){
 const {at,norm,delta,width,town,motorway,narrow,crosses,midpoint,spawn,overlaps,DT,limit,passing}=road
 const object=(id,kind,s,d,ground=.008)=>({...at(s,d),id,kind,variant:variant(kind,id),object:true,s:norm(s),d,ground,v:0,vd:0,vy:0,spin:0})
 const person=(id,s,d,role)=>{
  const p={...at(s,d),id,kind:'person',appearance:cast[id],role,s:norm(s),d,v:0,stride:id%7,walk:0,side:-1,crossing:true,moving:false}
  p.h-=sign(d)*PI/2
  return p
 }
 function region(s){
  if(abs(delta(s,midpoint))<150)return null
  if(town(s))return crosses.some(c=>abs(delta(s,c))<19)?null:norm(s)>250&&norm(s)<500?null:'town'
  if(norm(s)<700)return null
  if(motorway(s))return motorway(s+140)?'motorway':null
  return narrow(s)?'narrow':'rural'
 }
 const free=(sim,a,margin=.5)=>!overlaps(a,sim.ego,margin)&&!sim.cars.some(c=>c!==a&&overlaps(a,c,margin))&&!sim.people.some(p=>p!==a&&overlaps(a,p,margin))
 // Kerb gap between two parked cars. They stand every six metres.
 const kerbGap=s=>-225+6*Math.round((delta(s,0)+225-3)/6)+3
 function lead(sim){
  const e=sim.ego
  let best=null
  for(const c of sim.cars){
   if(c.kind!=='car'||c.u!=null||c.cross||c.orbit!=null||c.spur||c.dir!==1||c.meeting||c.pass||c.still||c.halt||abs(c.d-e.d)>1.4)continue
   const gap=delta(c.s,e.s)
   if(gap>9&&gap<62&&c.v>4.5&&(!best||gap<best.gap))best={c,gap}
  }
  return best?.c
 }
 const builders={
  jaywalk(sim,st,s){
   const side=draw(st)<.72?1:-1,p=person(8900+2*floor(draw(st)*3),kerbGap(s),side*10.2,'jaywalker')
   if(!free(sim,p,.3))return null
   p.pace=between(st,1.25,2.35);sim.people.push(p)
   return {ids:[p.id],s:p.s,goal:-side*10.5,trigger:between(st,2.7,4.4)}
  },
  occluded(sim,st,s){
   const van=spawn(8930,s,1,0),p=person(8901+2*floor(draw(st)*4),s+4.15,7.05,'jaywalker')
   Object.assign(van,{still:true,hazard:true,brake:false})
   if(width(s)<7.5||!free(sim,van,1.5)||!free(sim,p,.12))return null
   p.pace=between(st,1.35,2.1);sim.cars.push(van);sim.people.push(p)
   return {ids:[8930,p.id],s:p.s,goal:-10.5,trigger:between(st,2.6,3.8),stay:between(st,16,30)}
  },
  delivery(sim,st,s){
   const track=width(s)>7.4?1:0,van=spawn(8930,s,track,limit(s)/3.6*.7)
   if(!free(sim,van,2.5))return null
   sim.cars.push(van)
   van.halt={s:norm(s+between(st,24,42)),a:2.6,wait:floor(60*(track?between(st,12,26):between(st,5,9)))}
   return {ids:[8930],s:van.halt.s}
  },
  hardbrake(sim,st){
   const c=lead(sim)
   if(!c)return null
   c.halt={hard:true,floor:draw(st)<.45?0:c.v*between(st,.2,.5),until:sim.tick+floor(60*between(st,1.1,2.7))}
   return {ids:[c.id],s:c.s}
  },
  cyclist(sim,st,s){
   const d=width(s)>7.4?7.05:width(s)-.62
   const b={...at(s,d),id:8915,kind:'cyclist',s:norm(s),d,v:between(st,4.6,7.2),ride:true,launched:false,complete:true,pedal:0,lean:0}
   if(!free(sim,b,1.2))return null
   b.pace=b.v;sim.people.push(b)
   return {ids:[8915],s:b.s,leave:width(s)>7.4?Infinity:between(st,9,17)}
  },
  animal(sim,st,s){
   const side=draw(st)<.5?1:-1,a=object(8905,'fox',s,side*(width(s)+2.4))
   if(!free(sim,a,.4))return null
   a.h-=side*PI/2;sim.objects.push(a)
   return {ids:[8905],s:a.s,goal:-side*(width(s)+9),pace:between(st,4.2,7.1),trigger:between(st,2.4,4.2),freeze:draw(st)<.3?between(st,.6,1.5):0}
  },
  debris(sim,st,s){
   const ids=[],n=2+floor(draw(st)*3)
   for(let i=0;i<n;i++){
    // On the lane line or the hard shoulder, clear of both wheel paths.
    const a=object(8910+i,'carton',s+i*between(st,1.6,6.5),draw(st)<.6?3.7+between(st,-.1,.1):between(st,7.75,8.4))
    a.h+=between(st,-1.5,1.5);a.spin=draw(st)<.4?1:0
    sim.objects.push(a);ids.push(a.id)
   }
   return {ids,s:norm(s)}
  },
  breakdown(sim,st,s){
   if(passing(sim))return null
   // On the motorway tight against the rail, elsewhere half on the verge.
   const d=motorway(s)?width(s)-.93:width(s)+.55,car=spawn(8920,s,0,0),t=object(8921,'triangle',s-between(st,48,85),width(s)-.32)
   Object.assign(car,at(s,d),{d,still:true,hazard:true,brake:false})
   const p=person(8906,s-3.4,width(s)+2.9,'roadside');p.h=at(s).h+PI
   if(!free(sim,car,.35)||!free(sim,p,.2))return null
   t.h+=PI;sim.cars.push(car);sim.objects.push(t);sim.people.push(p)
   return {ids:[8920,8921,8906],s:car.s}
  },
  emergency(sim,st,s){
   const c=spawn(8940,s,width(s)>7.4?-1:-2,limit(s)/3.6)
   if(!free(sim,c,3))return null
   c.blue=true;c.urgent=1.38;sim.cars.push(c)
   return {ids:[8940],s:c.s}
  }
 }
 const menu={town:['jaywalk','jaywalk','occluded','delivery','hardbrake','cyclist','emergency'],motorway:['breakdown','breakdown','debris','hardbrake','emergency'],
  rural:['animal','cyclist','hardbrake','breakdown','emergency'],narrow:['animal','cyclist','hardbrake']}
 function remove(sim,ev){
  const gone=new Set(ev.ids.filter(id=>id>=reserved[0]&&id<=reserved[1]))
  for(const list of [sim.cars,sim.people,sim.objects])for(let i=list.length-1;i>=0;i--)if(gone.has(list[i].id))list.splice(i,1)
 }
 // The mesh of a car becomes visible at up to 190 m. Vehicles therefore join
 // the far end of the view, people and boxes closer behind parked cars.
 function launch(sim,st,only,first=false){
  const e=sim.ego
  for(let i=0;i<(town(e.s)?7:2);i++)if(attempt(sim,st,only,first))return true
  return false
 }
 function attempt(sim,st,only,first){
  const e=sim.ego,here=region(norm(e.s+(town(e.s)?90:0)))
  if(!here||!first&&e.v<2.5)return false
  const ahead=here==='town'?between(st,first?34:72,148):here==='motorway'?between(st,first?90:172,188):between(st,first?70:95,150)
  const s=norm(e.s+ahead)
  if(region(s)!==here||here!=='town'&&region(norm(s+22))!==here)return false
  const options=menu[here].filter(k=>k!==st.recent&&(!only||only===k)&&!st.active.some(a=>a.type===k||['occluded','delivery'].includes(a.type)&&['occluded','delivery'].includes(k)))
  if(!options.length)return false
  const type=options[floor(draw(st)*options.length)]
  if(!first&&here==='town'&&(type==='occluded'||type==='delivery')&&ahead<104)return false
  if(type==='delivery'&&region(norm(s+42))!==here)return false
  const built=builders[type](sim,st,type==='emergency'?norm(e.s+186):s)
  if(!built)return false
  if([...built.ids].some(id=>st.active.some(a=>a.ids.includes(id))))throw Error('Street event ID conflict')
  st.active.push({serial:++st.serial,type,phase:'ahead',since:sim.tick,...built});st.recent=type
  return true
 }
 function crossStreet(sim,p,speed,goal){
  const h=p.h,x=p.x,z=p.z,side=sign(goal-p.d),remain=abs(goal-p.d),axis=at(p.s).h
  const want=axis+side*PI/2,err=atan2(sin(want-p.h),cos(want-p.h))
  if(speed>0&&remain>.01)p.h+=max(-2.7*DT,min(2.7*DT,err))
  p.v=speed<=0||abs(err)>.2?0:min(speed,remain/DT,p.v+3.1*DT,stoppingSpeed(remain,3.8))
  const d=p.d+side*p.v*DT,q={...p,...at(p.s,d),h:p.h,d}
  if(overlaps(q,sim.ego,.35)||sim.cars.some(c=>overlaps(q,c,.16)))p.v=0
  else Object.assign(p,q)
  p.moving=p.v>.005
  movePhase(p,h,hypot(p.x-x,p.z-z),x,z)
 }
 const setPhase=(ev,phase)=>{if(ev.phase!==phase)ev.phase=phase}
 function advanceOne(sim,ev){
  const e=sim.ego,gap=delta(ev.s,e.s),eta=gap/max(e.v,1.2)
  if(ev.type==='jaywalk'||ev.type==='occluded'){
   const p=sim.people.find(q=>q.id===ev.ids.at(-1))
   if(ev.phase==='ahead'&&gap>0&&eta<ev.trigger&&gap>4+e.v*e.v/9.4)setPhase(ev,'active')
   if(ev.phase==='active'){
    // A startled pedestrian hurries once a car is close.
    const scare=gap>0&&gap<14&&e.v>3?1.3:1
    crossStreet(sim,p,p.pace*scare,ev.goal)
    if(abs(p.d-ev.goal)<.05)setPhase(ev,'clearing')
   }else crossStreet(sim,p,0,ev.goal)
   if(ev.type==='occluded'&&ev.phase==='clearing'){
    const van=sim.cars.find(c=>c.id===8930)
    if(van?.still&&sim.tick-ev.since>60*ev.stay&&p.d<4){delete van.still;delete van.hazard}
   }
  }else if(ev.type==='delivery'){
   const van=sim.cars.find(c=>c.id===8930)
   if(van?.halt&&van.v<.05&&delta(van.halt.s,van.s)<1.6){
    van.halt.until??=sim.tick+van.halt.wait;van.hazard=true;setPhase(ev,'active')
    if(sim.tick>=van.halt.until){delete van.halt;delete van.hazard;setPhase(ev,'clearing')}
   }else if(van?.halt&&delta(van.halt.s,van.s)<30)van.hazard=true
   if(van)ev.s=van.s
  }else if(ev.type==='hardbrake'){
   const c=sim.cars.find(a=>a.id===ev.ids[0])
   setPhase(ev,'active')
   if(!c||sim.tick>=c.halt?.until||!c.halt){if(c)delete c.halt;setPhase(ev,'clearing')}
   if(c)ev.s=c.s
  }else if(ev.type==='animal'){
   const a=sim.objects.find(o=>o.id===8905)
   if(ev.phase==='ahead'&&gap>0&&eta<ev.trigger&&gap>4+e.v*e.v/9.8)setPhase(ev,'active')
   if(ev.phase==='active'){
    const side=sign(ev.goal-a.d),frozen=ev.freeze>0&&abs(a.d)<1.9
    if(frozen)ev.freeze-=DT
    a.vd=frozen?0:side*min(ev.pace,abs(a.vd)+9*DT)
    a.d+=a.vd*DT;a.v=abs(a.vd);a.spin+=a.v*DT
    const h=at(a.s,0).h+side*PI/2
    Object.assign(a,at(a.s,a.d),{h})
    if(abs(a.d-ev.goal)<.2){a.vd=0;a.v=0;setPhase(ev,'clearing')}
   }
  }else if(ev.type==='cyclist'){
   const b=sim.people.find(p=>p.id===8915)
   if(b){ev.s=b.s;setPhase(ev,gap<45?'active':'ahead');if(b.d>width(b.s)+.9)setPhase(ev,'clearing')}
  }else if(ev.type==='emergency'){
   const c=sim.cars.find(a=>a.id===8940);if(c)ev.s=c.s
   setPhase(ev,gap>-5?'active':'clearing')
  }else setPhase(ev,gap>60?'ahead':gap>-6?'active':'clearing')
 }
 // Riders keep to the edge, stop behind obstacles and pull off a narrow road.
 function moveRide(sim,b){
  const ev=sim.incidents.active.find(a=>a.type==='cyclist'),w=width(b.s)
  const aside=ev&&sim.tick-ev.since>60*ev.leave&&delta(b.s,sim.ego.s)<70
  let goal=w>7.4?7.05:w-.62,v=b.pace
  if(aside){goal=w+1.7;v=b.d>w+1?0:3.1}
  if(region(norm(b.s+14))===null&&!aside)v=max(0,town(b.s)?0:v)
  // Ride around a stopped car or a warning triangle, then return.
  for(const o of [...sim.cars.filter(c=>c.still),...sim.objects.filter(o=>o.kind!=='fox')]){
   const g=delta(o.s,b.s),half=dimensions[o.variant??variant(o.kind,o.id)][0]/2
   if(g> -4.8&&g<19&&abs(o.d-goal)<half+.95)goal=min(goal,o.d-half-.62)
  }
  for(const c of sim.cars){const g=delta(c.s,b.s);if(g>0&&g<16&&abs(c.d-(c.still?goal:b.d))<(c.still?1.25:1.5))v=min(v,stoppingSpeed(g-4.2,2.6))}
  if(abs(goal-b.d)>.35)v=min(v,3.6)
  b.v+=max(-3.4*DT,min(1.4*DT,v-b.v))
  const s=norm(b.s+b.v*DT),d=b.d+max(-1.1*DT,min(1.1*DT,goal-b.d))*min(1,b.v),q={...b,...at(s,d),s,d}
  q.h+=atan2(d-b.d,max(.01,b.v*DT))
  if(overlaps(q,sim.ego,.12)||sim.cars.some(c=>overlaps(q,c,.1)))b.v=0
  else Object.assign(b,q)
 }
 // Traffic in the outer motorway lane moves over for a breakdown.
 function moveOver(sim,c,s){
  if(c.track!==1||!sim.incidents)return 0
  const ev=sim.incidents.active.find(a=>a.type==='breakdown'&&motorway(a.s))
  if(!ev)return 0
  const g=delta(ev.s,s)
  return g>70||g< -16?0:-.62*min(1,(70-g)/38,max(0,(g+16)/9))
 }
 // Speed that keeps a driver clear of an active event. Used by the route
 // pilot and by every traffic car, never by manual or external drivers.
 function limitFor(sim,c){
  const st=sim.incidents
  if(!st)return Infinity
  let v=Infinity
  if(c.halt){
   if(c.halt.hard)v=c.halt.floor
   else v=stoppingSpeed(delta(c.halt.s,c.s),c.halt.a)
  }
  if(c.u!=null||c.cross||c.orbit!=null||c.spur)return v
  const dir=c.dir??1
  for(const ev of st.active){
   const a=ev.type==='animal'?sim.objects.find(o=>o.id===8905):ev.type==='jaywalk'||ev.type==='occluded'?sim.people.find(p=>p.id===ev.ids.at(-1)):null
   if(a&&ev.phase==='active'){
    const gap=dir*delta(a.s,c.s)-2.9
    if(gap<-1.5||gap>75)continue
    const side=sign(ev.goal-a.d),lateral=side*(c.d-a.d)
    if(lateral< -1.95)continue
    const reach=max(0,lateral-1.7)/max(.9,a.v||1),arrive=gap/max(1,c.v)
    if(reach<arrive+1.7)v=min(v,stoppingSpeed(gap-2.2,4.9))
   }else if(ev.type==='cyclist'&&dir===1){
    const b=sim.people.find(p=>p.id===8915)
    if(!b||abs(c.d-b.d)>1.72)continue
    const gap=delta(b.s,c.s)-3.4
    if(gap>-2&&gap<60)v=min(v,max(0,b.v*.96+(gap-2.6)/1.7),sqrt(b.v*b.v+5.2*max(0,gap-2.2)))
   }
  }
  return v
 }
 function advance(sim,only){
  const st=sim.incidents,e=sim.ego
  if(!st)return
  for(const ev of [...st.active])advanceOne(sim,ev)
  for(const ev of [...st.active]){
   const gap=delta(ev.s,e.s),far=gap< -95||gap>260||e.u!=null&&hypot(at(ev.s).x-e.x,at(ev.s).z-e.z)>200
   if(far||ev.type==='hardbrake'&&ev.phase==='clearing'){remove(sim,ev);st.active.splice(st.active.indexOf(ev),1)}
  }
  if(sim.meters<st.next||st.active.length>=(town(e.s)?3:2))return
  if(e.u!=null||e.spur||e.enter||e.leaving||sim.encounter&&sim.encounter.phase!=='released')return
  const placed=launch(sim,st,only)
  const often=sim.cfg.incidents===2
  const [a,b]=placed?town(e.s)?often?[22,60]:[110,260]:often?[70,190]:[180,520]:[5,14]
  st.next=sim.meters+between(st,a,b)
 }
 // An event zone starts with its first events already in the scene.
 function prime(sim){
  const st=sim.incidents
  if(!st||sim.ego.u!=null||sim.encounter)return
  for(let i=0;i<14&&st.active.length<2;i++)launch(sim,st,null,true)
  st.next=between(st,20,60)
 }
 return {advance,limitFor,moveOver,moveRide,region,launch,prime}
}
