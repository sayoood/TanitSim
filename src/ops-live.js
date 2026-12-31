// The fleet in TaniWorld. The operation center (ops-center.js) decides missions, stops and releases; here every system really moves:
// taxis in their lanes with the rules of the town, bots and humanoids on pavements and crossings. Same settings and seed, same drive.
//   const live=opsLive(sim,{taxis:12,…});   stepSite(sim,…) then calls live.step(sim,dt)
import {groundAt} from './site.js'
import {Center,DAY} from './ops-center.js'
import {signal,nearestThreat,gate,draw,addCar,addWalker,knock,size} from './traffic.js'
import {cycleLength,dimensions as robotSize} from './robot-walk.js'
import {advance,bodyFor} from './gaits.js'
import {castFor,byKey} from './people-cast.js'
import {restRoll} from './axles.js'
import {taxiPath,footRoute,footPath,worldTown,at,wrap,laneRoute} from './ops-path.js'
import {onPath,TAXIW} from './ops-site.js'
import {play,cases,point,unit} from './ops-cases.js'
import {Rng} from './ops-random.js'
import {Walls,gapOf} from './ops-walls.js'
export {gapOf}
import {PLAZA,ROAD,X0,bays,columns} from './ops-plan.js'
const {max,min,abs,hypot,sqrt,sin,cos,atan2,PI,floor,sign,round}=Math
const DOOR=1.71 // free height of the taxi door above the road (tools/ops-taxi.py), 3 cm for the hair
const clamp=(v,a,b)=>max(a,min(b,v))
export const ids={taxi:52000,bot:53000,humanoid:54000,guest:55000,actor:56000,parked:57000}
export const bodies={taxi:{w:TAXIW,l:4.7,height:2.07},bot:{w:.575,l:.77,height:1.16}}
const idm=(v,v0,gap,dv,T,a,b,s0)=>{const want=s0+max(0,v*T+v*dv/(2*sqrt(a*b)));return a*(1-(v/max(.1,v0))**4-(gap<Infinity?(want/max(.15,gap))**2:0))}
export function opsLive(sim,config={},o={}){
 const w=sim.world;if(!w?.ops)throw Error('The operation center needs the world of the ring')
 const town=worldTown(w,config.area??'de');let mover
 const center=new Center(config,{town,start:o.start??10*3600,ready:true,mover:c=>mover=new WorldMover(c,sim,town),...o.center})
 const live={center,mover,town,sim,time:0,on:true,step(s,dt){if(this.on){mover.tick(s,dt);this.time+=dt}},stop(){mover.clear(sim);delete sim.ops},units:mover.units}
 Object.defineProperty(sim,'ops',{value:live,enumerable:false,configurable:true,writable:true})
 mover.place(sim);if(o.parked)mover.parkTown(sim);if(o.spread!==false)mover.spread();mover.fill(sim,true)
 // The day has already begun: some guests and parcels wait at the start, one for every third system.
 if(o.waiting!==false)for(const kind of ['taxi','bot','humanoid'])for(let i=0;i<Math.ceil(center.systems.filter(s=>s.kind===kind).length/3);i++)center.reserve(kind)
 return live
}
/** What a fleet learned in fast mode goes into the center of the world: software, stored cases, incidents, reports. */
export function adopt(center,old){
 center.versions=old.versions;center.live=old.live;center.library.push(...old.library);center.cases.push(...old.cases);center.reports.push(...old.reports);center.caseN=old.caseN;center.scenarioIndex=old.scenarioIndex;for(const s of center.systems)s.version=old.live
 const v=center.versions[center.live];v.stats={...v.stats}
}
// Events with a longer wait: the taxi looks for a parking space first
const ASIDE=new Set(['wish','medical','mrc','officer','stuck','team'])
const box2=(o,t)=>{const s=abs(sin(o.h-t)),k=abs(cos(o.h-t)),w=(o.w??1.9)/2,l=(o.l??4.6)/2;return {w:s*l+k*w,l:k*l+s*w}}
/** Free space between two boxes in metres; negative when they lie in each other. */
// The body of a walking person is slimmer than its box.
const slim=o=>o.kind==='person'?.7:1,boxGap=(x,z,h,l,w,o)=>gapOf(x,z,h,l,w,o.x,o.z,o.h??0,(o.l??.4)*slim(o),(o.w??.5)*slim(o))
/** Critical moments that can be played on the road or the pavement. The others exist only in the replay of the incident room. */
export const onRoad=new Set(['child','dark','cutin','brake','phone','scoot','step','slip'])
export class WorldMover{
 constructor(center,sim,town){
  this.c=center;this.w=sim.world;this.O=this.w.ops;this.town=town;this.units=new Map();this.rng=new Rng(center.config.seed*104729+7);this.time=0;this.spots=new Map();this.guests=new Map();this.actors=[];this.moments=[];this.cones=0;this.log=[];this.stages=onRoad
  this.stats={contacts:0,staged:0,skipped:0,stuck:0,trips:[]};this.origin=this.w.net.origin;this.yard=null;this.corners=this.findCorners()
  this.walls=new Walls(this.w,(x,z)=>{const X=x-this.origin.x,Y=this.origin.z-z;return X>-1150&&X<-540&&Y>-250&&Y<1300});this.pavement=(x,z,y)=>groundAt(this.w,x,z,y).at?.type==='sidewalk'
  for(const s of center.systems)this.unit(s)
 }
 unit(s){
  const i=s.index,O=this.O,taxi=s.kind==='taxi',home=taxi?O.homes[i%O.homes.length]:O.docks[s.kind][i%O.docks[s.kind].length],model=s.h1?'h1':'g1'
  const base={id:ids[s.kind]+i,name:s.id,ops:s.kind,x:home.x,z:home.z,h:home.h,v:0,ground:home.y+(taxi?.018:0),pinned:true,scripted:true,s:0,d:0}
  const body=taxi?{...base,kind:'car',...bodies.taxi,lane:null,m:0,off:0,path:[],dir:1,track:0,style:.6,wait:0,since:0,indicator:0,brake:false,hazard:false,roll:restRoll(),door:0,seats:0,pitch:0}
   :{...base,kind:'robot',model:s.kind==='bot'?'bot':model,...(s.kind==='bot'?bodies.bot:(([w,height,l])=>({w,height,l}))(robotSize(model))),phase:0,edge:null,dir:1,off:0,moving:false,crossing:false,wait:0,lid:0,pace:1}
  const u={s,kind:s.kind,i,body,home,at:'home',path:null,S:0,leg:null,hold:null,off:0,spot:null,cursor:{},scan:0,wait:0,odo:0};this.units.set(s.id,u);s.unit=undefined;return u
 }
 place(sim){for(const u of this.units.values())(u.kind==='taxi'?sim.cars:sim.people).push(u.body)}
 /** The day has already begun: every second robot and every third taxi stands free at a stop in the town, the others in the hall. A bot needs 12 minutes from the hall into the town. */
 spread(){
  const n={taxi:0,bot:0,humanoid:0},seed=this.c.config.seed
  for(const u of this.units.values()){const s=u.s,i=n[s.kind]++;if(s.state!=='free'||(s.kind==='taxi'?i%3!==1:i%2!==0))continue
   const T=s.kind==='taxi'?this.town.taxi:this.town.foot,b=u.body;let k=null
   for(let j=0;j<T.stops.length&&k==null;j++){const q=1+(i*5+seed*3+j+(s.kind==='humanoid'?9:0))%(T.stops.length-1),key=(s.kind==='taxi'?'taxi':s.kind[0]+'f')+q+(s.kind==='taxi'?'':'/0');if(!this.spots.has(key)&&(s.kind!=='taxi'||T.stops[q].kind==='bay')&&!(s.kind!=='taxi'&&(this.spots.has('bf'+q+'/0')||this.spots.has('hf'+q+'/0'))))k=q}
   if(k==null||!(s.kind==='taxi'?this.path(u,{stop:T.stops[k]},k):this.footway(u,k)))continue
   const p=at(u.path,u.kind==='taxi'?u.path.length:u.end,{});let off=0;if(u.kind!=='taxi'){u.S=u.end;const [lo,hi]=this.room(u,u.path),W0=u.path.W[p.i],f=hi-lo>.5?.2:0;off=clamp((W0+.32)*this.houseSide(u,u.path,W0),lo+f,hi-f)}Object.assign(b,{x:p.x+cos(p.t??0)*off,z:p.z+sin(p.t??0)*off,h:wrap(p.h??p.t),ground:p.y+(u.kind==='taxi'?.018:0),v:0});u.path=null;u.at='stop';u.off=0
   if(u.kind!=='taxi')u.foot={e:u.goal.e,m:proj(this.O.foot.edges[u.goal.e],b.x,b.z).m}
   s.place=k;s.home=false;s.x=T.stops[k].x;s.z=T.stops[k].z}
 }
 clear(sim){const mine=new Set([...this.units.values()].map(u=>u.body)),gone=a=>mine.has(a)||a.opsTown;sim.cars=sim.cars.filter(a=>!gone(a));sim.people=sim.people.filter(a=>!gone(a))}
 // ------------------------------------------------------------ orders of the operation center
 go(s){
  const u=this.units.get(s.id);if(!u)return;this.c.hazard(s)
  u.jam=false;if(u.pull){u.pull=null;if(this.inBay(u))u.own=u.later=true;else{u.own=false;u.path=null}}
  if(u.leg===s.leg&&u.path){u.hold=null;u.hazard=false;return}
  u.leg=s.leg;u.hold=null;u.retry=0
  if(this.inBay(u)){u.hazard=false;u.own=u.later=true;return}
  u.path=null;u.own=false
 }
 /** Metres to a stop for a system that is on the road without an order; 0: it stands. */
 away(s,to){const u=this.units.get(s.id);if(!u||u.at!=='road')return 0;const T=(u.kind==='taxi'?this.town.taxi:this.town.foot).stops[to];return max(5,1.3*hypot(T.x-u.body.x,T.z-u.body.z))}
 /** In the curve between lane and parking bay there is no lane to plan from, and half in a parking space there is no room to turn out again: the taxi first ends this manoeuvre, then it takes the new order. */
 inBay(u){return u.kind==='taxi'&&u.at==='road'&&!!u.path&&(u.part==null||!!u.to?.stop&&u.path.length-u.S<9)}
 /** A taxi on its way to a parking space does not stop in the lane while the operator reads the next mission. */
 stop(s){const u=this.units.get(s.id);if(u&&!(u.kind==='taxi'&&u.own&&!s.leg&&!s.event))u.hold='stop'}
 hold(s,why){const u=this.units.get(s.id);if(u){u.hazard=why==='mrc'||why==='contact';if(why==='blocked'&&u.jam){u.hold=null;u.since=u.S}else if(ASIDE.has(why)&&this.aside(u,why)){}else{u.hold=why;u.held=this.time}}}
 /** A taxi that must wait for long does not stay in the lane: it drives to the next free parking space, slowly and with hazard lights, and waits there (state of least risk, § 1d (4) StVG, R185 6.1.4). */
 aside(u,why){
  if(u.kind!=='taxi'||u.at!=='road'||u.pull||u.moment||u.part==null)return false
  if(this.inBay(u)){u.pull=why;u.own=true;u.hold=null;u.hazard=true;return true} // it is parking already
  const k=this.free(u,null);if(k==null||!this.path(u,{stop:this.town.taxi.stops[k]},k))return false
  u.pull=why;u.own=true;u.hold=null;u.hazard=true;(this.stats.aside??={})[why]=(this.stats.aside[why]??0)+1;return true}
 /** The way is free again before a person answered: the system drives on and the request is closed (as Waymo reports it for most requests). */
 freed(u){const s=u.s,ev=s.event;u.jam=false;u.wait=0;if(ev?.k==='blocked'&&ev.state==='open'&&!ev.busy)this.c.on_alone(s,ev)}
 resume(s){this.go(s)}
 // ------------------------------------------------------------ one step
 tick(sim,dt){
  this.sim=sim;this.time+=dt;this.c.advance(this.c.t+dt)
  const ego=sim.ego,list=this.list=[...sim.cars,...sim.people,...(sim.objects??[])];if(!ego.ghost)list.push({...ego,kind:'ego',id:-1,w:1.93,l:4.6,ground:ego.body?.y??0})
  this.xs=Float64Array.from(list,o=>o.x);this.zs=Float64Array.from(list,o=>o.z)
  // Who has the yard for leaving a bay backwards gives it back in every case, also when its order changed on the way.
  const Y=this.yard;if(Y&&(Y.at==='stop'||Y.at==='home'&&!Y.path||hypot(Y.body.x-Y.home.x,Y.body.z-Y.home.z)>15||Y.path&&Y.path.cusp<0))this.yard=null
  this.blind();this.skirt(dt);this.settle(dt);this.sign(dt)
  for(const u of this.units.values()){this.state(u,dt);if(u.kind==='taxi')this.drive(u,dt);else this.walk(u,dt)}
  this.polite(dt);this.people(dt);if((this.beat=(this.beat??0)+1)%60===0)this.fill(sim);if(this.beat%30===0)for(const u of this.units.values())if(u.kind==='taxi')this.inform(u)
 }
 /** A walker at the end of a blind pavement turns round here, a step before the end. The old rule of the town sets it to the other end of the same pavement,
  up to 140 m away and sometimes into a robot. */
 blind(){
  const F=this.w.net.foot,N=this.deadEnds??=new Set(F.nodes.filter(n=>n.links.length<2).map(n=>n.i))
  for(const a of this.sim.people){if(a.edge==null||a.scripted||a.fall)continue;const e=F.edges[a.edge];if(!e||(a.dir>0?e.length-a.m:a.m)>.6||!N.has(a.dir>0?e.b:e.a))continue
   a.dir=-a.dir;a.off=-a.off;a.next=null;a.pause=max(a.pause??0,.9)}
 }
 /** The people of the fleet's town walk round benches, bins and posts. The old rule of the town knows only cars and people. */
 skirt(dt){
  const F=this.w.net.foot.edges
  for(const a of this.sim.people){if(!a.opsTown&&!a.opsOut||a.edge==null||a.scripted||a.fall)continue;const e=F[a.edge];if(!e||e.cross)continue
   const c=this.walls.pavement(e,a.edge,a.dir,this.pavement),i=clamp(floor((a.dir>0?a.m:e.length-a.m)/e.length*c.n),0,c.n),j=min(c.n,i+2);let lo=c.lo[i],hi=c.hi[i];for(let k=i+1;k<=j;k++){lo=max(lo,c.lo[k]);hi=min(hi,c.hi[k])}if(lo>hi){lo=c.lo[i];hi=c.hi[i]}
   if(a.off<lo){a.off=min(lo,a.off+.75*dt);a.push=0}else if(a.off>hi){a.off=max(hi,a.off-.75*dt);a.push=0}}
 }
 /** Everybody waits for everybody: three cars where right goes before left, or two that turn left at the same green light. The town traffic starts all of them
  after seven seconds, each sees another one move, and all stop again, for ever. Here one after the other gets a sign and goes first, as real drivers do it.
  "wait" is what the rule of the junction reads: who has waited long may pass others that stand; the others keep waiting for the moment. */
 sign(dt){
  const net=this.w.net,S=this.signs??=new Map(),row=new Map()
  for(const c of this.sim.cars){if(c.parked||c.lane==null||!c.opsTown&&!c.ops)continue;const j=c.path?.length?net.lanes[c.path[0]]?.junction:null
   if(j==null||net.lanes[c.lane]?.junction!=null||(c.v??0)>1.5){c.stuckAt=null;continue}
   const waits=c.reason==='priority'||c.reason==='tie';if(!waits&&!c.stuckAt)continue
   if(c.stuckAt?.j!==j)c.stuckAt={j,t:0,seen:this.time};if(waits){c.stuckAt.t+=dt;c.stuckAt.seen=this.time}
   // red light: the count goes on at the next green
   if(this.time-c.stuckAt.seen>1.5)continue
   if(!row.has(j))row.set(j,[]);row.get(j).push(c)}
  for(const [j,q] of S)if(!row.get(j)?.includes(q.c)||this.time-q.at>9)S.delete(j)
  for(const [j,l] of row){let q=S.get(j);if(!q){const c=l.reduce((a,b)=>b.stuckAt.t>a.stuckAt.t?b:a);if(l.length<2||c.stuckAt.t<(net.junctionById.get(j)?.rule==='signals'?4:9))continue;c.stuckAt.t=0;S.set(j,q={c,at:this.time});this.stats.signs=(this.stats.signs??0)+1}
   for(const c of l)c.wait=c===q.c?99:min(c.wait??0,2)}
 }
 /** The people of the town have moved. A step that brings a person into a robot or into a standing taxi is taken back, before the robots move: so all of them see where everybody really is. */
 settle(dt){
  const near=this.beside=[]
  for(const u of this.units.values()){const taxi=u.kind==='taxi',b=u.body,R=taxi?5:3.2;if(u.at==='home'||taxi&&(b.v>5||u.at==='stop'))continue
   for(const a of this.sim.people){if(a.scripted||a.fall||a.edge==null||abs(a.x-b.x)>R||abs(a.z-b.z)>R||taxi&&b.v>.3&&!passing(b,a))continue
    near.push([u,a]);const old=a.stood;if(a.taken===this.time)continue
    const G=boxGap(b.x,b.z,b.h,b.l,b.w,a);if(G<.01&&old&&this.time-a.stoodAt<dt*1.5&&boxGap(b.x,b.z,b.h,b.l,b.w,{...a,x:old.x,z:old.z,h:old.h})>G+1e-6){Object.assign(a,old);a.v=0;a.taken=this.time;a.tight=min(20,(a.tight??0)+dt);if(a.tight>3&&this.time-(a.round??-99)>5){a.round=this.time;a.dir=-a.dir;a.off=-a.off;a.h=wrap(a.h+PI);a.goal=a.h;a.next=null}}}}
  for(const [,a] of near)if(a.stoodAt!==this.time){a.stood={x:a.x,z:a.z,h:a.h,ground:a.ground,edge:a.edge,m:a.m,off:a.off,dir:a.dir,crossing:a.crossing};a.stoodAt=this.time;if(a.taken!==this.time&&a.tight)a.tight=max(0,a.tight-dt*.5)}
  for(let i=0;i<this.list.length;i++){this.xs[i]=this.list[i].x;this.zs[i]=this.list[i].z}
 }
 /** People and a robot in their way: they step aside early; when there is no room they stop for a moment and let it pass, then they turn back. Nobody walks through a robot. */
 polite(dt){
  const F=this.w.net.foot.edges
  for(const [u,a] of this.beside){const e=F[a.edge],taxi=u.kind==='taxi',b=u.body;if(!e)continue
   const h=a.h??0,fx=sin(h),fz=-cos(h),dx=b.x-a.x,dz=b.z-a.z,f=dx*fx+dz*fz,r=-dx*fz+dz*fx,B=taxi?box2(b,h):null,W=(taxi?B.w*2:b.w)/2+.41,L=(taxi?B.l:b.l/2)+.3
   if(f<-L||f>L+2||abs(r)>W)continue
   // the taxi is already past with its front: a person does not walk into its side, but waits a moment
   if(taxi&&b.v>.3){if(f>0&&f<L+1&&abs(r)<W){a.v=max(0,a.v-9*dt);a.pause=max(a.pause??0,.1)}continue}
   // "off" is the distance to the right of the walker, whatever the direction of the edge
   const g=boxGap(b.x,b.z,b.h,b.l,b.w,a),room=e.w/2+(e.cross?.6:.45)+(a.tight>4?.9:0);let side=r>0?-1:1
   // no room on this side, or no way there for a while: the other one
   if(abs(a.off+side*.1)>room&&g<.1||a.tight>1.2&&floor(a.tight/1.2)%2)side=-side
   a.off=clamp(a.off+side*(g<.02?1.3:.7)*dt,min(-room,a.off),max(room,a.off));a.push=0
   if(f>0&&f<L+.9&&abs(r)<W-.1){a.v=max(0,a.v-(g<.05?9:3.4)*dt);a.pause=max(a.pause??0,.1);if(a.letAt===this.time)continue;a.letBy=this.time-(a.letAt??-9)<dt*1.5?(a.letBy??0)+dt:0;a.letAt=this.time;if(a.letBy>(e.cross?6:u.wait>3?1.5:4)){a.letBy=0;a.dir=-a.dir;a.off=-a.off;a.pause=0;a.h=wrap(h+PI);a.goal=a.h;a.next=null}}}
 }
 /** Differences between what the center knows and where the system stands. */
 state(u,dt){
  const s=u.s,b=u.body
  if(u.moment)return
  if(s.state==='workshop'&&u.at!=='home'){ // the service team brings it back
   u.tow=(u.tow??0)+dt;u.hazard=true;if(u.tow>25){u.tow=0;this.home(u)}return}
  u.tow=0
  if(!s.leg&&u.leg){u.leg=null;if(u.path&&!u.own){if(this.inBay(u))u.own=u.later=true;else u.path=null}}
  if(u.later&&!this.inBay(u)){u.later=false;if(u.at==='road'){u.path=null;u.own=false}}
  if(!s.event&&s.state!=='mrc'&&s.state!=='team'&&u.pull&&!s.leg){u.pull=null;u.hazard=false}
  // no answer for 40 s or a team is on the way: make the lane free
  if(u.hold&&u.kind==='taxi'&&u.at==='road'&&u.hold!=='contact'&&u.hold!=='stop'&&this.time-(u.held??0)>40){const why=u.hold;u.held=this.time;if(this.aside(u,why))return}
  // The trip ended early and somebody sits inside: first a parking space, then the door
  if(u.kind==='taxi'){if(s.leg&&s.stage==='trip')u.aboard=s.mission?.party??1;else if(s.stage!=='trip'&&s.mission)u.aboard=u.seated===s.mission.id?s.mission.party??1:0
   if(u.aboard&&!s.leg&&!s.mission&&(u.at==='stop'||u.at==='home')&&!u.path&&!u.letout)u.letout=this.time;if(u.letout)return}
  if(u.seek&&s.leg&&u.path&&u.part!=null&&!u.hold&&this.w.net.lanes[u.part].junction==null){u.retry=(u.retry??0)-dt;if(u.retry<=0){u.retry=2;if(this.free(u,s.leg.to)!=null||this.makePlace(s.leg.to)){u.path=null;u.own=false;u.retry=0}}}
  if(s.leg&&!u.path&&!u.hold){u.retry-=dt;if(u.retry<=0){this.plan(u);if(!u.path)u.retry=3}}
  // A taxi without a mission does not stay in the lane: it looks for the next free parking space.
  // The same at a stop that lies in the lane. No free space: back to the hall.
  if(u.kind==='taxi'&&!s.leg&&!u.path&&(u.at==='road'||u.at==='stop'&&this.town.taxi.stops[u.spot]?.kind==='kerb'&&b.door<.02)&&(s.state==='free'||s.state==='parking')){u.retry=(u.retry??0)-dt;if(u.retry<=0){u.retry=3;const k=this.free(u,null);if(k!=null?this.path(u,{stop:this.town.taxi.stops[k]},k):this.path(u,{bay:u.home},null))u.own=true}}
 }
 home(u){const b=u.body;Object.assign(b,{x:u.home.x,z:u.home.z,h:u.home.h,ground:u.home.y+(u.kind==='taxi'?.018:0),v:0,lane:null,path:[],loose:false,hazard:false,pitch:0});this.leave(u);u.path=null;u.leg=null;u.at='home';u.hold=null;u.hazard=false;u.off=0;u.rebirth=true;u.aboard=0}
 leave(u){if(u.spot!=null){if(this.spots.get(u.kind+u.spot)===u)this.spots.delete(u.kind+u.spot);u.spot=null}}
 /** The place of a taxi: the wanted stop, or the nearest free one. */
 free(u,want){
  const S=this.town.taxi.stops,ok=k=>k>0&&(want!=null||S[k].kind==='bay')&&(!this.spots.has('taxi'+k)||this.spots.get('taxi'+k)===u);if(want!=null&&ok(want))return want
  const p=want!=null?S[want]:u.body;let best=null,d=1e9;for(let k=1;k<S.length;k++){if(!ok(k))continue;const q=hypot(S[k].x-p.x,S[k].z-p.z);if(q<d){d=q;best=k}}return best
 }
 /** All places are taken: the nearest taxi without a mission gives its place up and drives to the yard. */
 makePlace(to){
  const T=this.town.taxi.stops;let best=null,d=1e9
  for(const v of this.units.values()){const s=v.s;if(v.kind!=='taxi'||v.at!=='stop'||v.path||v.spot==null||s.leg||s.mission||s.event||s.state!=='free'||v.hold||v.letout||v.aboard||v.body.door>.02||this.guests.get(s.id))continue;const q=hypot(T[v.spot].x-T[to].x,T[v.spot].z-T[to].z);if(q<d){d=q;best=v}}
  if(!best||!this.path(best,{bay:best.home},null))return false
  best.own=true;this.stats.gave=(this.stats.gave??0)+1;return true
 }
 plan(u){
  const to=u.s.leg.to
  if(u.kind==='taxi'){
   if(to===this.town.taxi.depot){this.path(u,{bay:u.home},null);return}
   let k=this.free(u,to);if(k==null&&this.makePlace(to))k=this.free(u,to)
   if(k!=null)this.path(u,{stop:this.town.taxi.stops[k]},k)
   else if(u.at==='road'&&u.part!=null&&this.path(u,{bay:u.home},null))u.own=u.seek=true // every place is taken: keep moving towards the yard and look again, never stand in the lane
  }else this.footway(u,to)
 }
 path(u,to,k){
  const b=u.body,net=this.w.net;let from
  if(u.at==='home')from={bay:u.home}
  else if(u.at==='stop'){const q=this.town.taxi.stops[u.spot];from={lane:q.lane,m:q.m,d:q.d}}
  else{const l=u.part??b.lane;if(l==null)return false;const q=net.onLane(net.lanes[l],b.x,b.z);from={lane:l,m:q.m,d:q.d}}
  const P=taxiPath(this.w,from,to);if(!P)return false
  u.seek=false;this.leave(u);if(k!=null){u.spot=k;this.spots.set('taxi'+k,u)}
  u.path=P;u.S=0;u.cursor={};u.start=u.at;u.at='road';u.to=to;u.wait=0;u.began=this.time;u.next=0;u.walk=0;return true
 }
 footway(u,to){
  const F=this.O.foot,T=this.town.foot,b=u.body,stop=T.stops[to],own=F.edges.at(-1);let before=null,from
  const y0=PLAZA.y0,o=this.origin,yard=home=>{const X=home.x,z=o.z-(y0+4.6),q=proj(own,X,z);return {m:q.m,line:[[home.x,home.z,home.y],[X,z,home.y],[q.x,q.z,q.y]]}}
  if(u.at==='home'){const y=yard(u.home);before=y.line;from={e:own.i,m:y.m}}else{from=u.foot??near(F,b.x,b.z);from={e:from.e,m:proj(F.edges[from.e],b.x,b.z).m}}
  let after=null,goal={e:stop.edge,m:stop.m};if(to===T.depot){const y=yard(u.home);after=y.line.reverse();goal={e:own.i,m:y.m}}
  const r=footRoute(F,from.e,from.m,goal.e,goal.m);if(!r)return false
  // several systems at one stop stand behind each other
  let k=0;if(to!==T.depot){while(this.spots.has(u.kind[0]+'f'+to+'/'+k)&&k<8)k++}
  const P=footPath(F,r,{before,after});if(!P)return false
  if(u.fspot)this.spots.delete(u.fspot);u.fspot=null;if(to!==T.depot){u.fspot=u.kind[0]+'f'+to+'/'+k;this.spots.set(u.fspot,u)}
  u.path=P;u.S=0;u.cursor={};u.at='road';u.end=max(1,P.length-(to===T.depot?0:k*1.25));u.goalTo=to;u.goal=goal;u.wait=0;u.began=this.time;u.zone=0;u.back=null;u.go=false;u.want=null;u.scan=0
  // the way may lead back: then right and left change
  this.leaveCorners(u);u.pass=this.passes(u,P);u.turn=0;if(before)u.off=0;else{const p=at(P,0,{});u.off=(b.x-p.x)*cos(p.t)+(b.z-p.z)*sin(p.t)}return true
 }
 // ------------------------------------------------------------ street corners: narrow places that the center coordinates
 /** Ends of crossings that lie together are one corner. */
 findCorners(){
  const C=[];for(const e of this.O.foot.edges)if(e.cross)for(const m of [0,e.length]){const p=onPath(e,m),c=C.find(c=>hypot(c.x-p.x,c.z-p.z)<7.5);if(c){c.x=(c.x*c.n+p.x)/(c.n+1);c.z=(c.z*c.n+p.z)/(c.n+1);c.n++}else C.push({x:p.x,z:p.z,n:1})}
  for(const c of C)c.in=new Map();return C
 }
 /** Corners on the way: from s0 to s1, and the place where the robot waits until it may go in (before the kerb when a crossing leads there). */
 passes(u,P){
  const out=[],q={};let now=null;for(let S=0;S<=u.end;S+=.8){at(P,S,q);let c=null;for(const k of this.corners)if(abs(k.x-q.x)<5&&abs(k.z-q.z)<5&&hypot(k.x-q.x,k.z-q.z)<5){c=k;break}
   if(c!==now?.c){if(now)out.push(now);now=c?{c,s0:S,s1:S,hold:0}:null}else if(now)now.s1=S}
  if(now)out.push(now);for(const w of out){const z=P.zones.find(z=>z.s0<w.s0+.8&&z.s1>w.s0-2.5);w.hold=z?z.s0-u.body.l/2-.1:w.s0-1.2}return out
 }
 leaveCorners(u){for(const w of u.pass??[])w.c.in.delete(u);u.pass=null}
 /** Two robots at a time in one corner. Returns the free way to the waiting line, or null when the robot may go on. */
 corner(u,dt){
  const L=u.pass;if(!L)return null;while(L.length&&L[0].s1<u.S)L.shift().c.in.delete(u)
  for(let j=0;j<2&&j<L.length;j++){const w=L[j],d=w.hold-u.S;if(w.c.in.has(u))continue;if(d>2.5)break
   const here=j?L[0].c:null,n=w.c.in.size,swap=here&&[...w.c.in.keys()].filter(m=>m.pass?.[1]?.c===here&&m.turn>0).length;u.turn=(u.turn??0)+dt
   if(d<-.4||n<2||n<3&&u.turn>20||n-swap<2&&n<4||u.turn>90&&![...w.c.in.keys()].some(m=>m.jam)){w.c.in.set(u,true);u.turn=0;continue}
   return max(0,d)}
  u.turn=0;return null
 }
 // ------------------------------------------------------------ taxi
 drive(u,dt){
  const b=u.body,s=u.s,P=u.path
  this.doors(u,dt)
  if(b.loose){if(!u.struck){u.struck=true;if(!s.event&&s.service&&!s.locked){s.resume=s.leg?'travel':null;this.c.happen(s,'fault');s.event&&(s.event.why='hit by another car')}}b.scripted=true;return}
  u.struck=false;b.hazard=!!u.hazard
  if(u.moment){this.moment(u,dt);return}
  if(!P){b.v=0;b.brake=u.at!=='home';b.indicator=0;b.path=[];return}
  const c=at(P,u.S,u.cursor),net=this.w.net,v=b.v,others=this.list,A=1.5,B=2.5
  const wet=this.c.weather.kind==='rain'||this.c.weather.kind==='snow'?this.c.versions[s.version].rules.wet:1
  let v0=c.v*wet,reach=clamp(v*2.4+v*v/5+10,12,60);const line=[]
  for(let q=0;q<=reach;q+=2){const p=at(P,u.S+q,scratch);if(P.cusp>=0&&u.S<=P.S[P.cusp]&&scratch.i>P.cusp)break;line.push([p.x,p.z,p.t,q]);if(u.S+q>=P.length)break}
  let a
  if(u.pull)v0=min(v0,5.6)
  if(u.hold){a=v>.05?-2.4:-3;if(u.hold!=='stop'&&u.hazard)a=min(a,-2.4)}
  else{
   const quiet=this.still(u,P),hit=nearestThreat(net,b,others,reach,.26,this.xs,this.zs,line);for(const o of quiet)o.ghost=false;u.hit=hit;if(quiet.length)v0=min(v0,1.2)
   a=idm(v,max(.12,v0),hit.gap,v-hit.speed,1.25,A,B,hit.who?.kind==='person'||hit.who?.kind==='robot'?1.6:P.cusp>=0&&u.S<P.S[P.cusp]+.5?.35:1.5)
   if(v>c.v+.05)a=min(a,-min(2.6,(v-c.v)*2.2))
   const S=min(this.sweep(u,P,v),u.start==='stop'&&u.S<9?this.merging(u,P,v):Infinity);if(S<Infinity)a=min(a,S<.3?-5:idm(v,v0,S,v,.5,A,B,.3))
   // a queue behind a crossing: wait before the crossing until there is room behind it
   while(u.walk<P.walks.length&&P.walks[u.walk].front<u.S+b.l/2-.3)u.walk++
   {const w=P.walks[u.walk];if(w&&hit.who&&hit.who.kind!=='person'&&hit.who.kind!=='robot'&&hit.speed<1.2&&hit.gap<40&&(w.lane<0||net.lanes[w.lane].junction==null)){const d=w.front-u.S-b.l/2;if(d<hit.gap&&hit.gap-(w.back-u.S-b.l/2)<b.l+1.6)a=min(a,d<.1?-4:idm(v,v0,max(.05,d+.3),v,.7,A,B,.4))}}
   // In the junction, before the place where two ways meet: who is there earlier goes first, also when the guess at the entry was wrong (§ 9 (4) StVO).
   const own=c.lane>=0?net.lanes[c.lane]:null;if(own?.junction!=null)for(const k of own.conflicts){const d=k.from-c.m-b.l/2;if(d<-.4)continue
    for(const q of this.sim.site.use?.get(k.lane.index)??[]){const o=q.c,half=(o.l??4.6)/2;if(o===b||q.v<.3||!q.inside&&q.to-half>4||-q.to-half>k.otherTo+.3||k.merge&&-q.to>k.otherFrom+2)continue
     const his=max(0,k.otherFrom+q.to-half)/max(1.5,q.v),mine=max(0,d)/max(1.5,v);if(o.ops==='taxi'?his<mine||his===mine&&o.id<b.id:his<mine+2)a=min(a,d<.3?-5:idm(v,v0,d,v,.5,A,B,.4))}}
   // junctions
   b.reason=null
   while(u.next<P.gates.length&&P.S[P.gates[u.next].i]<=u.S){u.next++;b.committed=null;b.halted=null}
   const g=P.gates[u.next]
   if(g){
    const via=net.lanes[g.via],d=P.S[g.i]-u.S,rest=d-g.stop-b.l/2;b.indicator=d<42?(via.turn==='left'||via.turn==='uturn'?-1:via.turn==='right'?1:0):0
    if(rest<max(26,reach)&&rest>-1.6){
     b.reason=via.road.district==='ops'?this.clear(u,via,d):gate(this.sim,b,via,rest+g.stop,this.sim.site.use??new Map())
     if(b.reason){const gap=max(.05,rest+.35);a=min(a,rest<.12?-4:idm(v,v0,gap,v,.7,A,B,.55))}else b.halted=null
    }
   }else if(!u.turning)b.indicator=0
   // away from a parking space: only into a free lane; backwards out of a bay: only when the yard behind is free
   if(u.S<.4&&v<.3){
    if(u.start==='stop'&&!this.lane(u))a=-3,b.indicator=-1
    if(P.cusp>=0&&!this.yardFree(u))a=-3
   }
   if(u.S<.4&&(b.door>.02||this.guests.get(s.id)?.phase==='in'))a=-3 // nobody is left behind, no door is open
   if(u.start==='stop'&&u.S<6)b.indicator=-1
   if(u.to?.stop&&P.length-u.S<26)b.indicator=1
   if(P.cusp>=0&&u.S>P.S[P.cusp]+5&&this.yard===u)this.yard=null
   // others leave a bay: wait before the place
   if(this.yard&&this.yard!==u&&c.lane===this.O.loop.index&&P.cusp<0||this.yard&&this.yard!==u&&P.cusp>=0&&u.S>P.S[P.cusp]&&c.lane===this.O.loop.index){const z=this.yard.zone,gap=z-9-c.m-b.l/2;if(gap>-1&&gap<14)a=min(a,gap<.3?-3:idm(v,v0,gap,v,.7,A,B,.6))}
  }
  a=clamp(a,-7,A);b.acc=a;b.v=max(0,v+a*dt);if(b.v<.03&&a<=0)b.v=0
  b.brake=a<-.5||b.v===0
  const step=b.v*dt;u.S+=step;u.odo+=step
  // waiting for long: the taxi asks the operation center
  // Behind another car that waits it is only a queue: the first one asks, not all.
  u.wait=b.v<.2&&!u.hold?u.wait+dt:0;b.wait=b.v<.25&&b.reason?b.wait+dt:0;const who=u.hit?.gap<5?u.hit.who:null,queue=who&&(who.ops==='taxi'||who.lane!=null&&!who.parked)
  if(u.jam&&u.S-u.since>2.5)this.freed(u)
  // The same thing stands still in front: ask after 45 s. People who walk by or traffic: that is waiting, ask only after a long time.
  u.same=who&&who===u.before&&(who.v??0)<.1&&b.v<.2?(u.same??0)+dt:0;u.before=who
  if(u.wait>(u.start==='home'&&u.S<.4?300:!queue&&u.same>45?45:180)&&b.reason!=='signal'&&!s.event&&s.leg&&!u.own){u.wait=-60;this.stats.stuck++;(this.stats.where??=[]).push([s.id,b.x|0,(-9000-b.z)|0,b.reason??(who?who.name??who.kind:'?')]);s.resume='travel';u.jam=true;this.c.happen(s,'blocked')}
  const p=at(P,u.S,u.cursor);b.x=p.x;b.z=p.z;b.h=wrap(p.h);b.ground=p.y+.018;b.pitch=p.rev?0:-0+p.pitch;b.steer=clamp(p.k*2.9,-.6,.6);b.dir=p.rev?-1:1;this.roll(b,step*(p.rev?-1:1))
  const l=p.lane>=0?net.lanes[p.lane]:null;u.part=p.lane>=0?p.lane:null;if(l){b.lane=l.alias??l.index;b.m=(l.from??0)+p.m;b.s=b.m;this.ahead(u,P,p)}else{b.lane=null;b.path=[]}
  b.speeding=0
  if(s.leg&&!u.own&&step>0){this.c.drove(s,step);s.x=b.x;s.z=b.z;if(s.fate<=0&&!s.event&&!u.hold&&p.lane>=0&&!p.rev&&P.length-u.S>12&&net.lanes[p.lane].junction==null&&!(P.gates[u.next]&&P.S[P.gates[u.next].i]-u.S<(b.v*b.v/3+9))){s.fate=.02;this.c.meet(s)}}
  if(u.path===P&&P.length-u.S<.22&&b.v<.35){
   b.v=0;b.indicator=0;u.path=null;u.at=u.to.bay?'home':'stop';b.lane=null;b.path=[];if(this.yard===u)this.yard=null
   // it parked without an order: the center gets the new place
   if(u.own&&!s.leg&&(u.to.bay||u.spot!=null)){s.place=u.to.bay?this.town.taxi.depot:u.spot;s.home=!!u.to.bay;s.x=b.x;s.z=b.z}
   if(u.own){u.own=false;if(u.pull){u.hold=u.pull;u.held=this.time+1e9;u.pull=null}return}
   if(s.leg){if(s.leg.from!==s.leg.to)this.stats.trips.push([s.leg.dist,this.time-u.began,'taxi',s.leg.time]);this.arrived(u)}
  }
 }
 /** Free way in metres for the exact outline of the taxi (into and out of a parking space, past cars that stand): in a tight curve the front corner swings out further than the corridor round the centre line. */
 sweep(u,P,v){
  const b=u.body,park=P.length-u.S<22||u.S<14
  // On the lane only cars that stand: the corridor watches everything that moves.
  const near=[];for(let i=0;i<this.list.length;i++){if(abs(this.xs[i]-b.x)>13||abs(this.zs[i]-b.z)>13)continue;const o=this.list[i];if(o!==b&&!o.fall&&(park||o.kind!=='person'&&o.kind!=='robot'&&abs(o.v??0)<.6))near.push(o)}if(!near.length)return Infinity
  const now=near.map(o=>boxGap(b.x,b.z,b.h,b.l,b.w,o))
  for(let q=.4;q<v*v/4+3.2&&u.S+q<P.length;q+=.4){const p=at(P,u.S+q,scratch);const lane=p.lane>=0&&u.part!=null,h=wrap(p.h)
   for(let i=0;i<near.length;i++){if(lane&&(near[i].kind==='person'||near[i].kind==='robot'||abs(near[i].v??0)>=.6))continue;const g=boxGap(p.x,p.z,h,b.l,b.w,near[i]);if(g<(lane?0:.03)&&g<now[i]-.01)return max(0,q-.4)}}
  return Infinity
 }
 /** A robot or person who stands still beside the lane for more than 6 s: when the outline of the taxi keeps 35 cm all along, it passes at walking speed.
  The same for a car that stands in the junction (12 cm).
  Without this rule both wait for ever: the taxi for the robot at the kerb, the robot for the taxi on its crossing. */
 still(u,P){
  const b=u.body,L=u.quiet??=new Set(),who=u.hit?.who;const cross=u.part!=null&&this.w.net.lanes[u.part].junction!=null,soft=who&&(who.kind==='robot'||who.kind==='person');if(who&&u.same>6&&(soft&&!who.fall&&!who.crossing||!soft&&cross)){L.add(who);u.same=0}
  const out=[];for(const o of L){const far=hypot(o.x-b.x,o.z-b.z),room=o.kind==='robot'||o.kind==='person'?.35:.12;let ok=far<14&&(o.v??0)<.15&&!o.ghost;for(let q=0;ok&&q<11&&u.S+q<P.length;q+=.4){const p=at(P,u.S+q,scratch);if(boxGap(p.x,p.z,wrap(p.h),b.l,b.w,o)<room)ok=false}if(ok){o.ghost=true;out.push(o)}else L.delete(o)}
  return out
 }
 /** What the screens in the cabin tell the guests (R185 6.2: next stop, time, how to get help). */
 inform(u){
  const s=u.s,b=u.body,T=this.town.taxi.stops,k=s.leg?.to??s.place,name=T[k]?.name??'Operation Center',P=u.path;if(!s.mission){b.info=null;return}
  const left=P?P.length-u.S:0,min_=max(1,round(left/5.2/60)),going=s.leg&&P,done=s.state==='leaving'
  b.info={id:s.id,head:s.event||u.hold?'Please stay seated':done?'You are here':going?'Next stop':'Welcome',stop:name.replace(/ \d$/,''),time:s.event||u.hold?'We wait a moment':done?'Goodbye':going?min_+' min':'Please sit down',kmh:round(b.v*3.6)}
 }
 arrived(u){const s=u.s;u.leg=null;const b=u.body;this.c.on_arrive(s);s.x=b.x;s.z=b.z}
 roll(b,step){if(b.roll)for(let i=0;i<b.roll.length;i++)b.roll[i]=(b.roll[i]??0)+step/.36}
 ahead(u,P,p){const list=[];let i=P.seq.findIndex((q,k)=>q.lane===p.lane&&(P.seq[k+1]?.i??1e9)>p.i);for(let k=i+1;k<P.seq.length;k++){if(P.S[P.seq[k].i]-u.S>110)break;const l=this.w.net.lanes[P.seq[k].lane],x=l.alias??l.index;if(x!==list.at(-1)&&x!==u.body.lane)list.push(x)}u.body.path=list}
 /** Entrance of the hall: who drives on the Waldweg goes first. */
 clear(u,via,d){
  const id=via.road.id,net=this.w.net;if(!/^o1[1-4]$/.test(id)){return gate(this.sim,u.body,via,d,this.sim.site.use??new Map())}
  if(id==='o11')return null
  const W=this.O.parts,west=W.fromTown.alias,east=W.fromForest.alias,check=id==='o12'?[[west,1]]:id==='o13'?[[west,0]]:[[west,1],[east,0]],need=(d+via.length)/max(2.6,u.body.v)+1.6
  for(const o of this.list){if(o===u.body||o.kind==='person'||o.kind==='robot'||(o.v??0)<.4&&o.kind!=='ego')continue
   for(const [l] of check){const q=net.onLane(net.lanes[l],o.x,o.z);if(q.dist>2.2||cos(q.h-o.h)<.3)continue;const e=net.onLane(net.lanes[l],via.X[id==='o14'&&l===west?via.n>>1:via.n-1],via.Z[id==='o14'&&l===west?via.n>>1:via.n-1]).m,far=e-q.m;if(far>-6&&far/max(1,o.v)<need+1)return 'priority'}}
  return null
 }
 /** Is the lane beside a parked taxi free of traffic from behind? */
 lane(u){const b=u.body,fx=sin(b.h),fz=-cos(b.h);for(const o of this.list){const slow=(o.v??0)<.5;if(o===b||o.kind==='person'||slow&&(o.kind==='robot'||o.parked))continue;const dx=o.x-b.x,dz=o.z-b.z,f=dx*fx+dz*fz,r=dx*cos(b.h)+dz*sin(b.h);if(r>-4.4&&r<-.6&&f<(slow?2.5:4.5)&&f>-(slow?(o.l??4.6)/2+b.l/2-.3:7+o.v*4.2)&&cos(o.h-b.h)>.3)return false}return true}
 /** Free way of a taxi that leaves a parking space, against cars that drive beside it: both are moved on in time, and the taxi gives way (§ 10 StVO). A queue that starts beside it is the usual case. */
 merging(u,P,v){
  const b=u.body,mine=max(v,.8)
  for(const o of this.list){if(o===b||o.kind==='person'||o.kind==='robot'||o.parked||o.fall||(o.v??0)<.05||abs(o.x-b.x)>13||abs(o.z-b.z)>13)continue
   const now=boxGap(b.x,b.z,b.h,b.l,b.w,o),fx=sin(o.h),fz=-cos(o.h);for(let t=.3;t<2.6;t+=.3){const q=min(P.length,u.S+mine*t),p=at(P,q,scratch),g=boxGap(p.x,p.z,wrap(p.h),b.l,b.w,{x:o.x+fx*o.v*t,z:o.z+fz*o.v*t,h:o.h,l:o.l,w:o.w});if(g<.15&&g<now-.01)return max(0,mine*(t-.3))}}
  return Infinity
 }
 yardFree(u){
  if(this.yard===u)return true;if(this.yard)return false
  const net=this.w.net,L=this.O.loop,z=net.onLane(L,u.home.x,u.home.z).m
  for(const o of this.units.values()){if(o===u||o.kind!=='taxi'||o.at==='home'||o.start==='home'&&o.S<.4&&o.path)continue;const q=o.part===L.index?o.body.m:null;if(q!=null&&q>z-17&&q<z+7)return false;if(o.part==null&&o.at==='road'){const k=net.onLane(L,o.body.x,o.body.z);if(abs(k.m-z)<13)return false}}
  this.yard=u;u.zone=z;return true
 }
 doors(u,dt){
  const s=u.s,b=u.body,st=s.state,left=(s.until??0)-this.c.t,since=this.c.t-s.since;let want=0
  if((u.at==='stop'||u.at==='home'&&!u.path)&&b.v===0){if(st==='boarding'||st==='leaving')want=since>1.2&&left>4?1:0;const G=this.guests.get(s.id);if(G?.phase==='in'||G?.phase==='out'&&this.time-G.since<25&&G.list.some(a=>boxGap(b.x,b.z,b.h,b.l,b.w,a)<.12))want=1;if(st==='asks'&&s.event&&['belt','door'].includes(s.event.k))want=s.event.k==='door'?.6:0;if(u.letout)want=u.aboard?1:0}
  if(st==='contact'||st==='team')want=0
  // Exit warning: the door waits for a bicycle or scooter (R185 6.2, rule "door")
  if(want>b.door&&b.door<.05&&u.at==='stop'&&!this.lane(u)&&u.kind==='taxi')want=b.door
  b.door+=clamp(want-b.door,-dt/2.2,dt/2.2)
 }
 // ------------------------------------------------------------ bots and humanoids
 walk(u,dt){
  const b=u.body,s=u.s,P=u.path,bot=u.kind==='bot',rules=this.c.versions[s.version].rules
  if(bot){const open=(s.state==='loading'||s.state==='handover')&&this.c.t-s.since>2&&(s.until??0)-this.c.t>3?1:0;b.lid+=clamp(open-b.lid,-dt/1.6,dt/1.6);const left=(s.until??0)-this.c.t;b.goods=s.state==='handover'?left>5.5:s.state==='loading'?left<5.5:s.stage==='trip'}
  const fallen=s.state==='asks'&&s.event?.k==='fall'||s.state==='team'&&s.event?.k==='fall'
  if(fallen&&!b.fall)b.fall={t:0,vx:0,vz:0,h:b.h+PI/2};if(!fallen&&b.fall&&!u.moment)b.fall=null;if(b.fall)b.fall.t+=dt
  if(u.moment){this.moment(u,dt);return}
  b.hazard=!!u.hazard
  if(!P){b.v=0;b.moving=false;b.crossing=false;if(u.pass)this.leaveCorners(u);return}
  const c=at(P,u.S,u.cursor),line=this.corner(u,dt),limit=(bot?min(rules.near+.0,5.7):min(rules.stride,4.4))/3.6*(this.c.context().rain||this.c.context().snow?.85:1)
  let v0=min(c.v,limit)*(bot?1:1);const W0=P.W[c.i],hx=sin(c.t),hz=-cos(c.t),rx=cos(c.t),rz=sin(c.t),zone=P.zones[u.zone],on=zone&&u.S>=zone.s0
  while(P.zones[u.zone]&&u.S>P.zones[u.zone].s1)u.zone++
  // near the end stand at the edge, so that people can pass
  const rest=u.end-u.S,W=max(.1,W0+(on?.5:rest<4&&u.goalTo!==this.town.foot.depot?.32:0)),detour=on&&u.wait>3?2.6:0,wide=!on&&u.wait>5?this.edgeOf(u,P):0,stand=rest<4&&u.goalTo!==this.town.foot.depot,[lo,hi]=this.room(u,P),free=hi-lo>.5?.2:0,pref=clamp(stand?(W0+.32)*this.houseSide(u,P,W0):line!=null&&!zone_(P,u)?W0*this.edgeOf(u,P):min(W0,.34),lo+free*(stand?1:.5),hi-free*(stand?1:.5))
  if((u.scan-=dt)<=0){
   u.scan=.1;const near=[],round=u.round=[],v=max(.5,b.v)
   for(let i=0;i<this.list.length;i++){const dx=this.xs[i]-b.x,dz=this.zs[i]-b.z;if(abs(dx)>6||abs(dz)>6)continue;const o=this.list[i];if(o===b||o.ghost&&(o.guestOf==null||o.guestOf===s.id))continue
    if(abs(dx)<4&&abs(dz)<4)round.push(o)
    const car=o.kind==='car'||o.kind==='truck'||o.kind==='bus'||o.kind==='ego';if(car&&!on&&!(o.parked||o.ops==='taxi'))continue
    const f=dx*hx+dz*hz,r=dx*rx+dz*rz,vv=o.v??0,h=o.h??0,wx=vv*sin(h),wz=-vv*cos(h),vf=wx*hx+wz*hz;if(f<-.7&&!(vf>b.v+.25&&f>-3.5))continue
    const mate=!!o.ops;near.push({o,car,mate:mate?this.units.get(o.name):null,vf,f,r,x:o.x,z:o.z,wx,wz,...(car?box2(o,c.t):{w:(o.w??.5)/2,l:(o.l??.4)/2}),soft:!car&&!mate,gap:mate?.05:.16})}
   // After two seconds without a way: first to the side at rest, then ahead.
   let best={k:pref,t1:9},cost=1e9;const slow=u.wait>2
   if(near.length){
    // own way of the next three seconds, also round a bend
    const way=[];for(let t=0;t<3;t+=.25){const q=at(P,min(P.length,u.S+v*t),scratch2);way.push([q.x,q.z,sin(q.t),-cos(q.t),q.t])}
    // a car that stands on the crossing: walk round it
    const k0=clamp(-W-detour-(wide<0?.35:0),lo,hi),k1=clamp(W+detour+(wide>0?.35:0),lo,hi);for(let k=k0;k<=k1+.001;k+=max(.12,W/4)){
     let t1=9;for(const q of near)for(let n=0;n<way.length;n++){const t=n*.25;if(t>=t1)break;const [wx,wz,fx,fz,T]=way[n],lat=slow?k:u.off+clamp(k-u.off,-.45*t-.05,.45*t+.05);if(q.car){if(gapOf(wx-fz*lat,wz+fx*lat,T,b.l+.3,b.w+.3,q.x+q.wx*t,q.z+q.wz*t,q.o.h,q.o.l??4.6,q.o.w??2)<0){t1=t;break}continue}const X=q.x+q.wx*t-wx,Z=q.z+q.wz*t-wz,f=X*fx+Z*fz,r=-X*fz+Z*fx-lat;if(f>-.05&&f<q.l+b.l/2+.18&&abs(r)<q.w+b.w/2+q.gap){t1=t;break}}
     const x=(t1<9?5/(t1+.35):0)+.7*abs(k-pref)+.45*abs(k-(u.want??pref));if(x<cost){cost=x;best={k,t1}}}
   }
   u.want=best.k;u.block=best.t1;u.slip=slow&&best.t1>1.2&&abs(best.k-u.off)>.1;u.near=near;this.giveWay(u,near,b)
   let close=9;for(const q of near)if(q.soft&&q.f>-.2&&abs(q.r)<1.1)close=min(close,hypot(q.f,q.r)-q.l-b.l/2);u.close=close
  }
  // slow beside people, stop when no side is free
  if(u.close<1.6)v0=min(v0,max(.45,limit*.45+.4*u.close))
  if(u.slip)v0=0
  if(u.block<1.3)v0=min(v0,max(0,(u.block-.45)*1.1))
  if(rest<3)v0=min(v0,sqrt(2*.6*max(0,rest-.02)))
  // crossings
  if(zone&&!on&&zone.s0-u.S<2.4){const d=zone.s0-u.S-b.l/2-.05;if(!u.go){v0=min(v0,sqrt(2*.8*max(0,d)));if(d<.5){u.kerb=(u.kerb??0)+dt;if(this.crossFree(this.O.foot.edges[zone.e],(zone.s1-zone.s0)/limit,rules.zebra,u.kerb))u.go=true}}}
  if(!zone||on&&u.S>zone.s1-.5){u.go=false;u.kerb=0}
  if(line!=null&&!on)v0=min(v0,sqrt(2*.8*line))
  if(u.hold)v0=0
  if(u.back&&this.backUp(u,P,W,dt))return
  const turn=abs(wrap(c.t-b.h));if(turn>.5)v0=min(v0,.35)
  const v=b.v,a=clamp((v0-v)*3,-2.6,bot?1:.9);b.v=max(0,v+a*dt);if(b.v<.02&&v0<.02)b.v=0
  // To the side a robot turns a little and drives across; at rest it starts to do so after a moment.
  const S0=u.S,off0=u.off,h0=b.h,rate=.45*min(1,max(b.v*2,u.wait>.8&&!u.hold?.5:0)),side=clamp((u.want??pref)-off0,-rate*dt,rate*dt)
  const pose=(S,off,slant,turning)=>{const p=at(P,S,u.cursor);return {p,S,off,x:p.x+cos(p.t)*off,z:p.z+sin(p.t)*off,h:turning?wrap(h0+clamp(wrap(p.t+slant-h0),-2.4*dt,2.4*dt)):h0}}
  const slant=abs(side)>1e-6?atan2(side/dt,max(.3,b.v)):0,S1=S0+b.v*dt
  // The last word: no step into somebody else, whatever was planned. The first of these poses that is free counts.
  let q=null;for(const [S,off,l,t] of [[S1,off0+side,slant,true],[S1,off0,0,true],[S1,off0+side,0,false],[S1,off0,0,false],[S0,off0+side,0,false],[S0,off0,0,true],...(u.wait>2&&!u.hold?[[S0-.3*dt,off0,0,false],[S0,off0+.2*dt,0,false],[S0,off0-.2*dt,0,false]]:[])]){const c=pose(max(0,S),off,l,t);if(this.may(u,c)){q=c;break}}
  if(!q)q={...pose(S0,off0,0,false),x:b.x,z:b.z};const step=q.S-S0;if(step<=0)b.v=0;if(q.S===S0&&S1===S0&&u.wait>3&&this.may(u,pose(S0+.004,off0,0,false)))b.v=max(b.v,.06)
  u.off=q.off
  u.S=S0+step;u.odo+=step;const p=q.p;b.x=q.x;b.z=q.z;b.ground=p.y;b.h=q.h;b.goal=b.h;b.crossing=!!on;b.moving=b.v>.05;b.pitch=0
  if(bot)b.rolled=(b.rolled??0)+step;else b.phase=((b.phase??0)+step/max(.08,cycleLength(b.model,max(.2,b.v),0)))%1
  u.wait=b.v<.08&&!u.hold&&!(zone&&!on&&!u.go&&zone.s0-u.S<2.4)&&line==null?u.wait+dt:0 // waiting for cars at the kerb does not count
  if(u.jam&&u.S-u.since>1.2)this.freed(u)
  if(u.wait>40&&!s.event&&s.leg){u.wait=-60;this.stats.stuck++;(this.stats.where??=[]).push([s.id,b.x|0,(-9000-b.z)|0,'way']);s.resume='travel';u.jam=true;u.tries=abs(u.S-(u.tryS??-99))<6?(u.tries??0)+1:1;u.tryS=u.S;if(u.tries>3){u.tries=0;u.jam=false;this.stats.fetched=(this.stats.fetched??0)+1;this.c.fetch(s,'Stands stuck, brought back by the service team')}else this.c.happen(s,'blocked')}
  const e=P.L[p.i];if(e>=0)u.foot={e,m:null}
  if(s.leg&&step>0){this.c.drove(s,step);s.x=b.x;s.z=b.z;if(s.fate<=0&&!s.event&&!u.hold&&!on&&rest>4){s.fate=.004;this.c.meet(s)}}
  if(rest<.06&&u.path===P){b.v=0;b.moving=false;u.path=null;u.at=u.goalTo===this.town.foot.depot?'home':'stop';u.foot=u.at==='stop'?{e:u.goal.e,m:proj(this.O.foot.edges[u.goal.e],b.x,b.z).m}:null;if(u.at==='home')b.h=u.home.h;if(s.leg){if(s.leg.from!==s.leg.to)this.stats.trips.push([s.leg.dist,this.time-u.began,u.kind,s.leg.time]);this.arrived(u)}}
  else if(u.foot){const q=proj(this.O.foot.edges[u.foot.e],b.x,b.z);u.foot.m=q.m}
 }
 /** How far left and right the robot may stand here and on the next metre, so that it gets past all solid things. Worked out for 50 m at a time. */
 room(u,P){
  let c=u.cor;if(!c||c.P!==P||u.S<c.s0||u.S>c.s1-12&&c.s1<P.length){const b=u.body,s0=max(0,u.S-3),s1=min(P.length,s0+50),pts=[],q={},cross=[];for(let s=s0;s<=s1+.001;s+=.5){const p=at(P,s,q);pts.push([p.x,p.z,p.y,p.t,P.W[p.i]]);cross.push(P.zones.some(z=>s>=z.s0-.1&&s<=z.s1+.1)?2.8:0)}
   c=u.cor={P,s0,s1,...this.walls.corridor(pts,{l:b.l,w:b.w,wide:i=>pts[i][4],also:i=>cross[i],pavement:this.pavement,want:.3})}}
  const n=c.lo.length-1,i=clamp(floor((u.S-c.s0)*2),0,n),j=min(n,i+2);let lo=c.lo[i],hi=c.hi[i];for(let k=i+1;k<=j;k++){lo=max(lo,c.lo[k]);hi=min(hi,c.hi[k])}
  return lo>hi?[c.lo[i],c.hi[i]]:[lo,hi]
 }
 /** May the robot take this pose? Not when it comes closer than 2 cm to something, unless that makes more room than now. */
 may(u,q){
  const b=u.body,wall=this.walls.gap(q.x,q.z,q.h,b.l,b.w,b.ground);if(wall<.02&&wall<this.walls.gap(b.x,b.z,b.h,b.l,b.w,b.ground)-1e-5)return false
  for(const o of u.round??[]){if(o.ghost&&(o.guestOf==null||o.guestOf===u.s.id)||abs(o.x-q.x)>4||abs(o.z-q.z)>4)continue;const g=boxGap(q.x,q.z,q.h,b.l,b.w,o);if(g<.02&&g<boxGap(b.x,b.z,b.h,b.l,b.w,o)-1e-5)return false}
  return true
 }
 /** Two robots in a narrow place: one has to make room. A robot that stands at its stop cannot; a robot on a crossing goes first; then the lower number. */
 giveWay(u,near,b){
  if(u.back||u.block>1.2||b.v>.15){return}
  for(const n of near){const m=n.mate;if(!m||n.f<-.3||n.f>1.7||abs(n.r)>1||cos(n.o.h-b.h)>.3&&n.vf>.02)continue
   if(!m.path||m.back||m.hold)continue
   const mine=(u.body.crossing?-1e3:0)+u.i+(u.kind==='bot'?0:.5),other=(m.body.crossing?-1e3:0)+m.i+(m.kind==='bot'?0:.5)
   const cant=u.cant>this.time,his=m.cant>this.time;if(!cant&&(mine>other||his)){u.face=(u.face??0)+.1;if(u.face>.6){u.face=0;u.back={left:1.5,until:this.time+14,mate:m};(this.stats.gave??=0);this.stats.gave++}return}}
  u.face=0
 }
 /** Drives back a little towards the edge of the pavement and lets the other one pass. */
 backUp(u,P,W,dt){
  const b=u.body,B=u.back,m=B.mate.body,fx=sin(b.h),fz=-cos(b.h),f=(m.x-b.x)*fx+(m.z-b.z)*fz,d=hypot(m.x-b.x,m.z-b.z)
  if(this.time>B.until||f<-.5||d>3.2||!B.mate.path){u.back=null;return false}
  const [lo,hi]=this.room(u,P),edge=clamp(this.edgeOf(u,P)*(W+(b.crossing?0:.3)),lo,hi),v=B.left>0?.4:0,step=v*dt,S0=u.S,back=max(min(u.S,this.kerb(u,P,b)),u.S-step),side=u.off+clamp(edge-u.off,-.3*dt,.3*dt)*(v>0?1:0)
  let q=null;if(v)for(const [S,off] of [[back,side],[back,u.off],[S0,side]]){if(S===S0&&abs(off-u.off)<1e-6)continue;const p=at(P,S,u.cursor),k={p,S,off,x:p.x+cos(p.t)*off,z:p.z+sin(p.t)*off,h:b.h};if(this.may(u,k)){q=k;break}}
  if(q){const p=q.p;u.S=q.S;u.off=q.off;b.x=q.x;b.z=q.z;b.ground=p.y;B.left-=step;b.v=0;b.moving=true;if(u.kind==='bot')b.rolled=(b.rolled??0)-step;else b.phase=((b.phase??0)-step/max(.08,cycleLength(b.model,.4,0))+1)%1}else{if(B.left>.3){u.cant=this.time+12;u.back=null}B.left=0;b.v=0;b.moving=false} // something is behind it: now the other one has to drive back
  return true
 }
 /** The place on the way behind which a robot does not drive back: a crossing that it has left. */
 kerb(u,P,b){let s=0;for(const z of P.zones)if(z.s1<=u.S+.5&&!b.crossing)s=max(s,z.s1+b.l/2+.05);return s}
 edgeOf(u,P){const p=at(P,u.S,{}),d=P.W[p.i]+1.1,road=k=>{const g=groundAt(this.w,p.x+cos(p.t)*d*k,p.z+sin(p.t)*d*k,p.y);return g.at&&g.at.type!=='sidewalk'};return road(1)&&!road(-1)?-1:1}
 /** The side of the pavement away from the road at the end of a way: there a robot stands in nobody's way. */
 houseSide(u,P,W0){
  if(u.sideOf===P)return u.side;u.sideOf=P;const p=at(P,u.end,{}),road=k=>{const d=(W0+1.1)*k,g=groundAt(this.w,p.x+cos(p.t)*d,p.z+sin(p.t)*d,p.y);return g.at&&g.at.type!=='sidewalk'},r=road(1),l=road(-1)
  return u.side=r&&!l?-1:l&&!r?1:r&&l?0:1
 }
 crossFree(e,need,zebra,waited){
  const net=this.w.net,p=onPath(e,e.length/2),j=e.junction!=null?net.junctionById.get(String(e.junction)):null,cars=this.list.filter(o=>['car','truck','bus','ego','cyclist'].includes(o.kind)&&!o.parked&&abs(o.x-p.x)<70&&abs(o.z-p.z)<70)
  if(waited<30)for(const c of cars){if(abs(c.v)>1.5)continue;const s=sin(p.h),k=cos(p.h),dx=c.x-p.x,dz=c.z-p.z,q=c.h-p.h,w=(c.w??2)/2,l=(c.l??4.6)/2;if(abs(dx*s-dz*k)<e.length/2+abs(cos(q))*l+abs(sin(q))*w-1.2&&abs(dx*k+dz*s)<.7+abs(cos(q))*w+abs(sin(q))*l)return false}
  if(j?.program&&e.arm!=null){const g=j.program,t=((this.sim.time+g.shift)%g.cycle+g.cycle)%g.cycle;for(const r of g.rows)if(r.arm===e.arm){if(signal(j,e.arm,this.sim.time)!=='red')return false;if(((r.from-t)%g.cycle+g.cycle)%g.cycle<need*.72+1)return false}return true}
  for(const c of cars){if(c.v<.4)continue;const dx=p.x-c.x,dz=p.z-c.z,f=dx*sin(c.h)-dz*cos(c.h),r=abs(dx*cos(c.h)+dz*sin(c.h));if(f<-2||r>e.length*.75)continue;if(waited<20?f/c.v<need*.55+zebra:f-4<c.v*c.v/6.4+c.v*.7)return false}
  return true
 }
 // ------------------------------------------------------------ critical moments: the same physics as in the incident room, on the road
 /** Called by the center instead of an instant result. True: the moment is played here. */
 stage(s,forced=null){
  const u=this.units.get(s.id),b=u.body,P=u.path;if(!P)return false
  let q=forced??this.c.pickCase(s);const kmh=b.v*3.6
  if(!onRoad.has(q.id)){this.stats.skipped++;return false}
  const r=cases[q.id].p.v?.range;if(r&&u.kind==='taxi')q.p.v=+clamp(min(q.p.v,max(kmh,24)),r[0],r[1]).toFixed(1)
  const w=play(q.id,q.p,this.c.versions[s.version].rules,{series:true});if(!w.series?.length||w.series.at(-1).s>P.length-u.S-6){this.stats.skipped++;return false}
  if(this.free_(u)<w.series.at(-1).s+18){this.stats.skipped++;return false}
  // a child comes out behind a car that really stands there
  let place=null;if(q.id==='child'){place=this.behindCar(u,q.p.d+b.l/2+3,min(46,this.free_(u)-w.series.at(-1).s+q.p.d));if(place==null){this.stats.skipped++;return false}}
  if(u.kind!=='taxi'){for(let s=0,l=w.series.at(-1).s+1.5;s<=l;s+=.5){const p=at(P,min(P.length,u.S+s),{});if(this.walls.gap(p.x+cos(p.t)*u.off,p.z+sin(p.t)*u.off,p.t,b.l,b.w,p.y)<.05){this.stats.skipped++;return false}}
   for(const q of w.series)for(const A of q.at){if(!A)continue;const p=at(P,clamp(u.S+1.5+b.l/2+A[0],0,P.length),{}),o=u.off-A[1];if(this.walls.gap(p.x+cos(p.t)*o,p.z+sin(p.t)*o,p.t,.4,.4,p.y)<0){this.stats.skipped++;return false}}}
  this.stats.staged++;u.moment={q,w,place,phase:'approach',t:0,v:w.series[0].v,s0:null,id:q.id,sys:s.id,actors:[]};s.resume='travel';s.seq++;s.moving=0
  this.c.stamp(s,'hazard seen',cases[q.id].name);return true
 }
 free_(u){const h=u.hit;return h?.who?h.gap:60}
 /** Station of the way just behind a parked car on the right side, between from and to metres ahead. */
 behindCar(u,from,to){
  const P=u.path,b=u.body,cars=this.w.slots.filter(s=>s.car&&hypot(s.x-b.x,s.z-b.z)<to+12),ends=[],p={}
  for(let S=u.S+from-6;S<u.S+to+4&&S<P.length-4;S+=.5){at(P,S,p);for(const c of cars){const dx=c.x-p.x,dz=c.z-p.z,f=dx*sin(p.t)-dz*cos(p.t),r=dx*cos(p.t)+dz*sin(p.t);if(abs(f)<=.25&&r>1.7&&r<4.2&&abs(sin(c.h-p.t))<.2)ends.push([S+f,2.3])}}
  for(const [S,l] of ends){const x=S+l+.5;if(x>=u.S+from&&x<=u.S+to&&!ends.some(([q,k])=>x>q-k-.35&&x<q+k+.35))return x}
  return null
 }
 moment(u,dt){
  const M=u.moment,b=u.body,P=u.path,net=this.w.net,taxi=u.kind==='taxi'
  const put=()=>{const p=at(P,u.S,u.cursor);if(taxi){b.x=p.x;b.z=p.z;b.h=wrap(p.h);b.ground=p.y+.018;if(p.lane>=0){const l=net.lanes[p.lane];b.lane=l.alias??l.index;b.m=(l.from??0)+p.m;u.part=p.lane}}else{b.x=p.x+cos(p.t)*u.off;b.z=p.z+sin(p.t)*u.off;b.ground=p.y;b.h=wrap(b.h+clamp(wrap(p.t-b.h),-2.4*dt,2.4*dt))}}
  if(M.phase==='approach'){
   const a=clamp((M.v-b.v)*2,-2,1.6);b.v=max(0,b.v+a*dt);b.acc=a;b.brake=a<-.4;const d=b.v*dt;u.S+=d;this.c.drove(u.s,d);if(taxi)this.roll(b,d);put();M.t+=dt
   if(M.place!=null?u.S>=M.place-b.l/2-M.q.p.d:M.t>6||abs(b.v-M.v)<.12){M.phase='run';M.t=0;M.s0=u.S;M.y0=u.off;this.cast(u,M)}
   return
  }
  // after the moment the system comes to rest softly; only then the center takes over
  if(M.phase==='end'){b.v=max(0,b.v-2.2*dt);b.acc=b.v?-2.2:0;b.brake=true;const d=b.v*dt;u.S+=d;if(taxi)this.roll(b,d);else if(u.kind==='humanoid')b.phase=((b.phase??0)+d/max(.08,cycleLength(b.model,max(.2,b.v),0)))%1;else b.rolled=(b.rolled??0)+d;this.c.drove(u.s,d);put();for(const a of M.actors)if(a.kind==='person'&&!a.fall)this.pose(a,a.x,a.z,a.ground,0,dt);if(!b.v)this.over(u,M);return}
  M.t+=dt;const L=M.w.series,k=min(L.length-1.001,M.t/(L[1].t-L[0].t)),i=floor(k),f=k-i,A=L[i],B=L[min(L.length-1,i+1)],s=A.s+(B.s-A.s)*f
  const d=max(0,M.s0+s-u.S);u.S+=d;b.v=A.v+(B.v-A.v)*f;b.acc=A.a;b.brake=A.a<-.4;if(taxi)this.roll(b,d);else if(u.kind==='humanoid')b.phase=((b.phase??0)+d/max(.08,cycleLength(b.model,max(.2,b.v),0)))%1;else b.rolled=(b.rolled??0)+d
  this.c.drove(u.s,d);put()
  if(M.w.falls&&A.fall>.02&&!b.fall)b.fall={t:0,vx:0,vz:0,h:b.h};if(b.fall)b.fall.t+=dt
  const front=(taxi?b.l:b.l)/2
  M.actors.forEach((a,n)=>{const q=A.at[n],r=B.at[n];if(!q||a.fall)return;let Y=q[1]+(r[1]-q[1])*f,still=false;if(a.far!=null&&Y*a.far>a.farY){Y=a.far*a.farY;still=true}
   const S=M.s0+front+q[0]+(r[0]-q[0])*f,p=at(P,S,{}),off=(taxi?0:u.off)-Y,x=p.x+cos(p.t)*off,z=p.z+sin(p.t)*off,vf=q[2],vl=q[3],sp=still?0:hypot(vf,vl)
   if(sp>.1)a.h=wrap(a.kind==='car'&&abs(vf)>.3||a.kind!=='car'?p.t-atan2(vl,vf):a.h??p.t);else if(a.h==null)a.h=wrap(p.t+PI/2)
   this.pose(a,x,z,p.y,sp,dt)})
  const hit=M.w.hit
  if(hit&&!M.struck&&M.t>=hit.t){M.struck=true;const a=M.actors[hit.i??0];if(a&&(a.kind==='person'||a.kind==='cyclist')&&hit.v>1.2&&taxi){const p=at(P,u.S,{});knock(a,sin(p.t)*hit.v*.7+cos(p.t)*-(hit.side??0)*.3,-cos(p.t)*hit.v*.7);a.scripted=false;a.edge=null}}
  if(k>=L.length-1.01){
   if(b.v>.05&&!hit){M.phase='end';return}
   this.over(u,M)
  }
 }
 over(u,M){
  const b=u.body,hit=M.w.hit,q=M.q;b.v=0;u.moment=null;u.last=M
  for(const a of M.actors){a.until=this.time+(hit?90:24);a.walkOff=!a.fall;a.path_=null}
  const c=this.c.critical(u.s,{id:q.id,p:q.p,from:q.from});if(c?.hit)this.stats.contacts++
  if(c)for(const a of M.actors)a.case=c.id;if(b.fall&&!hit)b.fall=null
 }
 cast(u,M){
  const c=cases[M.id],sim=this.sim,n=M.w.series[0].at.length
  for(let i=0;i<n;i++){
   const id=ids.actor+(this.actorN=(this.actorN??0)+1)%900,who=M.id==='brake'||M.id==='cutin'?'car':c.victim==='child'?'child':c.victim==='cyclist'?'cyclist':'adult';let a
   if(who==='car')a={...Object.assign(size({id,kind:'car'}),{x:0,z:0,h:null,v:0,s:0,d:0,dir:1,track:0,off:0,path:[],lane:null,style:.5,ground:0,brake:true,indicator:M.id==='cutin'?-1:0,roll:restRoll()})}
   else if(who==='cyclist')a={id,kind:'cyclist',vehicle:'bicycle',x:0,z:0,h:null,v:0,s:0,d:0,w:.6,l:1.75,height:1.75,ground:0}
   else a=this.person(id,who==='child'?'male-child-01':null)
   Object.assign(a,{pinned:true,scripted:true,opsTown:true,opsActor:true,role_:M.id});(a.kind==='person'?sim.people:sim.cars).push(a);M.actors.push(a);this.actors.push(a)
   // somebody who crosses the road stops on the pavement of the other side, not in the house behind it
   const v=M.w.series.at(-1).at[i]??M.w.series[0].at[i];if(who!=='car'&&u.kind==='taxi'&&v){const f=Math.sign(v[1])||1,p=at(u.path,M.s0+u.body.l/2+v[0],{});for(let y=2.2;y<14;y+=.1){const x=p.x-cos(p.t)*f*y,z=p.z-sin(p.t)*f*y;if(this.pavement(x,z,p.y)&&this.walls.gap(x,z,p.t,.5,.5,p.y)>.12){a.far=f;a.farY=y+.45;if(this.walls.gap(p.x-cos(p.t)*f*a.farY,p.z-sin(p.t)*f*a.farY,p.t,.5,.5,p.y)<.12)a.farY=y;break}}}
  }
 }
 person(id,key=null){const c=byKey.get(key)??castFor(id,this.c.config.seed,'eu','ped');return {id,kind:'person',avatar:c.key,style:c.style,height:c.height,w:.52,l:.4,v:0,walk:0,stride:(id*37%100)/100,gait:true,moving:false,crossing:false,wait:0,s:0,d:0,x:0,z:0,h:null,ground:0,edge:null,m:0,dir:1,off:0,pace:1.2}}
 pose(a,x,z,y,v,dt){a.x=x;a.z=z;a.ground=y+(a.kind==='car'?.018:0);a.v=v;a.moving=v>.05;if(a.kind==='person'){const c=byKey.get(a.avatar);a.stride=advance(a.stride,v,dt,bodyFor(c.height,c.sex,c.style));a.walk=clamp(v/.8,0,1)}else if(a.kind==='car')this.roll(a,v*dt);else a.dist=(a.dist??0)+v*dt}
 // ------------------------------------------------------------ guests, helpers, actors that go home
 people(dt){
  const sim=this.sim
  for(let i=this.actors.length-1;i>=0;i--){const a=this.actors[i]
   if(a.walkOff&&!a.fall){const step=(a.kind==='person'?1.1:a.kind==='cyclist'?3:min(8,(a.v??0)+1.2*dt))*dt;a.v=step/dt;if(a.kind==='person'){if(a.home==null){const l=this.nearFoot(a);a.home=l}const dx=a.home.x-a.x,dz=a.home.z-a.z,D=hypot(dx,dz);if(D>.3){a.h=atan2(dx,-dz);this.pose(a,a.x+dx/D*step,a.z+dz/D*step,a.home.y-(D>2?.1:0),1.1,dt)}else this.pose(a,a.x,a.z,a.home.y,0,dt)}else{const q=this.w.net.nearestLane(a.x,a.z,a.h,8);if(q){const p=this.w.net.along(q.lane,q.m+step+1.2),d=wrap(atan2(p.x-a.x,-(p.z-a.z))-a.h);a.h=wrap(a.h+clamp(d,-1.2*dt,1.2*dt));this.pose(a,a.x+sin(a.h)*step,a.z-cos(a.h)*step,p.y,a.v,dt)}}}
   if(this.time>(a.until??1e9)&&!this.seen(a)||this.time>(a.until??1e9)+60){this.actors.splice(i,1);for(const l of [sim.people,sim.cars]){const k=l.indexOf(a);if(k>=0)l.splice(k,1)}}}
  for(const u of this.units.values()){if(u.kind==='humanoid')continue;this.guest(u,dt)}
 }
 /** The place beside the taxi in its charging bay, and the way from there to the pavement in front of the hall: [x,z] each. */
 bayStop(u){
  if(u.bay)return u.bay
  const o=this.origin,h=u.home.h,side=columns.map(x=>(X0+x-u.home.x+o.x)*cos(h)).find(q=>q>1.2&&q<2.2),w=side?(.98+side-.17)/2:1.7,X=u.home.x+cos(h)*w,Z=u.home.z+sin(h)*w,at=(x,y)=>[o.x+x,o.z-y],x=X-o.x,row=bays.filter(b=>b.row==='B'),way=[[X,Z]]
  // the row at the south lane: through the nearest gap of the other row, between two chargers
  let gap=x;if(o.z-u.home.z<1111){gap=row.map(b=>b.x-1.7).filter(q=>!columns.some(c=>abs(X0+c-q)<.7)).reduce((p,q)=>abs(q-x)<abs(p-x)?q:p);way.push(at(x,1109.4),at(gap,1109.4))}
  way.push(at(gap,1121),at(gap,1128.6))
  return u.bay={kind:'yard',name:'Operation center',x:u.home.x,z:u.home.z,y:u.home.y,h,w,way,door:k=>[at(X0+(k-1)*.8,1128.9),at(X0+(k-1)*.8,PLAZA.y1-.6)]}
 }
 nearFoot(a){const q=near(this.O.foot,a.x,a.z),e=this.O.foot.edges[q.e];return onPath(e,q.m)}
 seen(a){return this.focus?hypot(a.x-this.focus.x,a.z-this.focus.z)<70:false}
 /** The person of a mission: waits at the stop, gets in, rides, gets out; for a bot it loads or takes the goods. */
 guest(u,dt){
  const s=u.s,m=s.mission,b=u.body,taxi=u.kind==='taxi',sim=this.sim,st=s.state;let g=this.guests.get(s.id)
  // where the ride starts or ends: a stop of the town, or the charging bay in the yard for visitors of the operation center
  const stop=!taxi?null:m&&(s.stage==='trip'?m.to:m.from)===this.town.taxi.depot||!m&&u.at==='home'?this.bayStop(u):u.to?.stop
  const add=(x,z,y,h)=>{const n=max(1,taxi?m?.party??(u.aboard||1):1)
   // the whole group (a row, .75 m from one to the next) stands clear of robots; if no place is clear, the widest one
   if(st!=='leaving'&&!u.letout){let best=0,far=-1;for(const q of [0,1.4,-1.4,2.6,-2.6,3.8,-3.8]){let D=9;const Q=taxi&&stop;for(let k=0;k<min(3,n);k++){const X=x+sin(h)*(q+k*.75-.3),Z=z-cos(h)*(q+k*.75-.3);if(this.walls.gap(X,Z,h,.5,.5,y)<.08||Q&&this.walls.line(X,Z,Q.x+cos(h)*1.45,Q.z+sin(h)*1.45,y)<0)D=0}
    for(const o of this.units.values())if(o.kind!=='taxi'&&o.at!=='home')for(let k=0;k<min(3,n);k++)D=min(D,hypot(o.body.x-x-sin(h)*(q+k*.75-.3),o.body.z-z+cos(h)*(q+k*.75-.3)));if(D>far){far=D;best=q}if(D>1.3)break}x+=sin(h)*best;z-=cos(h)*best}
   g={list:[],m:m?.id,phase:'wait'};for(let k=0;k<min(3,n);k++){const a=this.person(ids.guest+(this.guestN=(this.guestN??0)+1)%900);if(taxi&&k===0||!taxi)while((byKey.get(a.avatar)?.age??30)<16){const q=this.person(ids.guest+(this.guestN=(this.guestN+1))%900);Object.assign(a,q)}
    // no twins in one group; the guests who get out are the ones who got in
    for(let i=0;i<9&&g.list.some(q=>q.avatar===a.avatar);i++)Object.assign(a,this.person(ids.guest+(this.guestN=(this.guestN+1))%900));const same=st==='leaving'||u.letout?u.riders?.[k]:null;if(same){const c=byKey.get(same);Object.assign(a,{avatar:c.key,style:c.style,height:c.height})}
    Object.assign(a,{pinned:true,scripted:true,opsTown:true,ghost:true,x:x+cos(h)*.0+sin(h)*(k*.75-.3),z:z-cos(h)*(k*.75-.3),h:wrap(h-PI/2),ground:y,guestOf:s.id});sim.people.push(a);g.list.push(a)}this.guests.set(s.id,g);return g}
  const drop=()=>{if(!g)return;for(const a of g.list){a.duckTo=0;const i=sim.people.indexOf(a);if(i>=0)sim.people.splice(i,1)}this.guests.delete(s.id);g=null}
  const walkers=()=>{if(!g)return
   // in the yard: along the bays to the door of the hall
   if(g.stop?.kind==='yard'){const V=u.visitors??=[],w=g.stop.way;g.list.forEach((a,k)=>{if(a.inside)return;a.way=[...a.way?.length===w.length?[]:w,...g.stop.door(k)];a.end=this.time+240;a.ghost=false;a.duckTo=0;a.guestOf=null;V.push(a)});this.guests.delete(s.id);g=null;return}
   for(const a of g.list){const i=sim.people.indexOf(a);if(i<0)continue;const q=near(this.w.net.foot,a.x,a.z),e=this.w.net.foot.edges[q.e];if(!e||e.cross){sim.people.splice(i,1);continue}const dir=draw(sim.site)<.5?1:-1;Object.assign(a,{edge:q.e,m:q.m,dir,off:q.d*dir,scripted:false,pinned:true,guestOf:null,opsTown:false,opsOut:true,ghost:false,goal:a.h,duckTo:0,leftAt:this.time})}this.guests.delete(s.id);g=null}
  // a shoulder needs room too: no turn into a robot that stands beside the person
  const turn=(a,h)=>{for(const o of this.units.values()){if(o.kind==='taxi'||o.at==='home'||abs(o.body.x-a.x)>1.2||abs(o.body.z-a.z)>1.2)continue;const c=o.body,g=boxGap(c.x,c.z,c.h,c.l,c.w,{...a,h});if(g<.02&&g<boxGap(c.x,c.z,c.h,c.l,c.w,a)-1e-6)return}a.h=h}
  const to=(a,x,z,y,v)=>{const dx=x-a.x,dz=z-a.z,D=hypot(dx,dz);if(D<.06){this.pose(a,a.x,a.z,y,0,dt);return true}turn(a,wrap((a.h??0)+clamp(wrap(atan2(dx,-dz)-(a.h??0)),-5*dt,5*dt)));for(const o of this.units.values()){if(o.kind==='taxi'||o.at==='home')continue;const X=o.body.x-a.x,Z=o.body.z-a.z,f=(X*dx+Z*dz)/D;if(X*X+Z*Z<1.7&&X*X+Z*Z>.3&&f>.05&&abs(X*dz-Z*dx)/D<.75&&f<D+.3){this.pose(a,a.x,a.z,y,0,dt);return false}}
   const q=min(D,v*dt),X=a.x+dx/D*q,Z=a.z+dz/D*q,wall=this.walls.gap(X,Z,a.h??0,.4,.35,y)
   if(wall<.01&&wall<this.walls.gap(a.x,a.z,a.h??0,.4,.35,y)-1e-6){this.pose(a,a.x,a.z,y,0,dt);return false}
   // no step into a robot, whatever side it comes from
   for(const o of this.units.values()){const r=o.body;if(o.kind==='taxi'||abs(r.x-X)>1.4||abs(r.z-Z)>1.4)continue;const g=boxGap(r.x,r.z,r.h,r.l??.4,r.w??.5,{...a,x:X,z:Z});if(g<.03&&g<boxGap(r.x,r.z,r.h,r.l??.4,r.w??.5,a)){this.pose(a,a.x,a.z,y,0,dt);return false}}
   // nor into a vehicle, except the own taxi
   for(const o of sim.cars){if(o===b||abs(o.x-X)>7||abs(o.z-Z)>7)continue;const g=boxGap(o.x,o.z,o.h??0,o.l??4.6,o.w??1.9,{...a,x:X,z:Z});if(g<.05&&g<boxGap(o.x,o.z,o.h??0,o.l??4.6,o.w??1.9,a)){this.pose(a,a.x,a.z,y,0,dt);return false}}
   this.pose(a,X,Z,y,v,dt);return false}
  if(taxi){
   b.seats=g?.phase==='out'?g.list.filter(a=>!a.stoodUp).length:g?.phase==='in'?g.list.filter(a=>a.inside).length:u.aboard||0
   if(u.letout&&this.time-u.letout>60){u.letout=null;u.aboard=0}
   const pick=m&&s.stage==='toStart'&&(st==='toStart'||st==='boarding'||st==='confirm')&&stop,yard=stop?.kind==='yard'
   if(u.letout&&!u.aboard&&b.door<.05)u.letout=null
   // visitors on their way from the taxi to the door of the hall
   for(const a of [...u.visitors??[]])if(!a.way.length||this.time>a.end||to(a,...a.way[0],a.ground,1.25)&&(a.way.shift(),!a.way.length)){u.visitors.splice(u.visitors.indexOf(a),1);const i=sim.people.indexOf(a);if(i>=0)sim.people.splice(i,1)}
   if(pick&&g?.phase==='wait'&&g.stop&&g.stop!==stop)drop()
   // one group for each mission: who sits inside does not stand at the stop again
   if(pick&&!g&&u.seated!==m.id&&yard){const p=u.at==='home'&&!u.path?stop.way[0]:stop.way.at(-1);g=add(p[0],p[1],stop.y,u.home.h);g.stop=stop;if(p!==stop.way[0])for(const a of g.list)a.way=stop.way.toReversed()}
   else if(pick&&!g&&u.seated!==m.id){const q=stop,p=this.w.net.along(this.w.net.lanes[q.lane],q.m-.2,q.d+(q.kind==='kerb'?2.25:2.55));add(p.x,p.z,q.y+.15,p.h).stop=q}
   if(g&&g.m!==m?.id&&g.phase==='wait'){walkers();return}
   if(!g){
    if((st==='leaving'&&m&&u.gone!==m.id||u.letout&&u.aboard)&&b.door>.9){const h=b.h;g=add(b.x+cos(h)*.7,b.z+sin(h)*.7,b.ground+.25,h);g.phase='out';g.fresh=true;g.since=this.time;g.at={x:b.x,z:b.z,h,y:b.ground};g.list.forEach((a,k)=>{a.x=b.x+cos(h)*.35;a.z=b.z+sin(h)*.35;a.h=wrap(h+PI/2);a.late=(g.list.length-1-k)*1.5;const i=sim.people.indexOf(a);if(i>=0)sim.people.splice(i,1)})}
    return}
   if(g.phase==='wait'&&st==='boarding'&&b.door>.85){g.phase='in';g.since=this.time;u.riders=b.riders=g.list.map(a=>a.avatar)}
   if(g.phase==='in'&&this.time-g.since>(yard?90:30)){u.seated=g.m;drop();return}
   if(g.phase==='in'){let all=true;g.list.forEach((a,k)=>{if(a.inside)return;all=false;a.late=(a.late??k*1.4)-dt;if(a.late>0)return;a.ghost=!a.way?.length;if(a.way?.length){if(to(a,...a.way[0],a.ground,1.3))a.way.shift();return}const h=b.h,near=hypot(a.x-b.x,a.z-b.z)<1.35;if(!a.gate){if(to(a,b.x+cos(h)*1.45,b.z+sin(h)*1.45,a.ground,1.15))a.gate=true}else if(to(a,b.x+cos(h)*.35,b.z+sin(h)*.35,near?b.ground+.3:a.ground,.8)){a.inside=true;a.duckTo=0;const i=sim.people.indexOf(a);if(i>=0)sim.people.splice(i,1)}});if(all){u.seated=g.m;drop()}}
   if(g?.phase==='wait')for(const a of g.list){const d=wrap(atan2(b.x-a.x,-(b.z-a.z))-a.h);if(hypot(b.x-a.x,b.z-a.z)<30)turn(a,wrap(a.h+clamp(d,-1.5*dt,1.5*dt)));a.v=0}
   // out for good: they walk on, in the yard to the door of the hall
   const done=()=>{u.aboard=0;u.gone=g.m;walkers()}
   if(g?.phase==='out'&&this.time-g.since>45&&!u.letout){done();return}
   // the places of the guests who got out belong to the street: the taxi may leave before everybody stands there
   if(g?.phase==='out'){let all=true;const G=g.at,h=G.h,q=g.stop??=stop??{},side=q.kind==='yard'?q.w:q.kind==='kerb'?2.2:2.6;if(u.shift==null||g.fresh){g.fresh=false;u.shift=0;for(const q of [0,1.3,-1.3,2.4,-2.4]){const X=G.x+cos(h)*side+sin(h)*q,Z=G.z+sin(h)*side-cos(h)*q;if(g.list.some((_,k)=>{const w=q+(k-.6)*.8,A=G.x+cos(h)*side+sin(h)*w,B=G.z+sin(h)*side-cos(h)*w;return this.walls.gap(A,B,h,.5,.5,G.y)<.08||this.walls.line(G.x+cos(h)*1.45,G.z+sin(h)*1.45,A,B,G.y)<0}))continue;if(![...this.units.values()].some(o=>o.kind!=='taxi'&&hypot(o.body.x-X,o.body.z-Z)<1.25)){u.shift=q;break}}}
    g.list.forEach((a,k)=>{if((a.late-=dt)>0){all=false;return}if(!a.stoodUp){a.stoodUp=true;sim.people.push(a)}const w=u.shift+(k-.6)*.8;if(!to(a,G.x+cos(h)*side+sin(h)*w,G.z+sin(h)*side-cos(h)*w,hypot(a.x-G.x,a.z-G.z)<1.4?G.y+.25:(q.y??G.y)+(q.kind==='yard'?0:.15),1.05))all=false});if(all)done()}
   if(g&&(s.locked||st==='workshop')&&g.phase!=='out')drop()
   // the door is lower than a person: duckTo is the free height above the feet, the picture lets the person duck
   if(g&&g.phase!=='wait'){const B=g.at??b;for(const a of g.list){const X=a.x-B.x,Z=a.z-B.z,w=abs(X*cos(B.h)+Z*sin(B.h)),l=abs(X*sin(B.h)-Z*cos(B.h)),k=clamp((1.95-w)/.5,0,1)*clamp((1.3-l)/.4,0,1),t=(a.height??1.75)+.04;a.duckTo=k?t+((g.at?B.y:b.ground)+DOOR-(a.ground??b.ground)-t)*k*k*(3-2*k):0}}
  }else{
   if((st==='loading'||st==='handover')&&!g&&m){
    // the guest stands beside the bot, where nobody else stands, and never on the road
    const h=b.h,road=(x,z)=>{const g=groundAt(this.w,x,z,b.ground).at;return !!g&&g.type!=='sidewalk'},free=(x,z,r)=>this.walls.gap(x,z,h,.5,.5,b.ground)>.08&&!sim.people.some(o=>o!==b&&!o.ghost&&hypot(o.x-x,o.z-z)<r)&&!sim.cars.some(o=>abs(o.x-x)<8&&abs(o.z-z)<8&&boxGap(o.x,o.z,o.h??0,o.l??4.6,o.w??1.9,{x,z,h:0,l:.6,w:.6})<.15);let x,z,way=null;for(const [sd,q] of [[-1,0],[1,0],[-1,.5],[1,.5],[-1,-.5],[1,-.5],[-1,1],[1,1]]){x=b.x+cos(h)*sd*.95+sin(h)*q;z=b.z+sin(h)*sd*.95-cos(h)*q;if(!road(x+cos(h)*sd*.2,z+sin(h)*sd*.2)&&free(x,z,.85)){way=sd;break}}
    if(way!=null){let k=2.4;while(k>0&&(road(x-sin(h)*k,z+cos(h)*k)||!free(x-sin(h)*k,z+cos(h)*k,.85)||this.walls.line(x-sin(h)*k,z+cos(h)*k,x,z,b.ground)<0))k-=.6;g=add(x-sin(h)*max(0,k),z+cos(h)*max(0,k),b.ground,h);if(!free(g.list[0].x,g.list[0].z,.6)){g.list[0].x=x;g.list[0].z=z}g.x=x;g.z=z}}
   if(g){if(st==='loading'||st==='handover'){for(const a of g.list)if(to(a,g.x,g.z,b.ground,1)){const d=wrap(atan2(b.x-a.x,-(b.z-a.z))-a.h);turn(a,wrap(a.h+clamp(d,-2*dt,2*dt)))}}else walkers()}
  }
 }
 // ------------------------------------------------------------ the town around the fleet
 inside(x,z,r=0){const X=x-this.origin.x,Y=this.origin.z-z;return X>-935-r&&X<-590+r&&Y>880-r&&Y<1250+r}
 fill(sim,first=false){
  const cfg=this.c.config,net=this.w.net;this.sim=sim
  this.samples??=net.samples.filter(p=>this.inside(p.x,p.z)&&!p.lane.road.quiet);this.walkEdges??=net.foot.edges.filter(e=>!e.cross&&e.length>8&&this.inside(e.pts[0][0],e.pts[0][1]))
  for(let i=sim.cars.length-1;i>=0;i--){const c=sim.cars[i];if(!c.opsTown||c.opsActor||c.parked)continue;c.stands=(c.v??0)<.15?(c.stands??0)+1:0;if(!this.inside(c.x,c.z,160)||c.stands>150&&!this.seen(c))sim.cars.splice(i,1)}
  // guests who got out stay a minute, and as long as somebody looks at them; then they are walkers like all others
  for(const p of sim.people)if(p.opsOut&&p.pinned&&this.time>p.leftAt+60&&!this.seen(p))p.pinned=false
  let n=sim.cars.filter(c=>c.opsTown&&!c.opsActor&&!c.parked).length
  for(let k=0;k<(first?cfg.traffic*6:3)&&n<cfg.traffic;k++){const p=this.samples[floor(draw(sim.site)*this.samples.length)];if(!first&&this.seen(p)||sim.cars.some(c=>!c.parked&&hypot(c.x-p.x,c.z-p.z)<14))continue;if(addCar(sim,p.lane,p.m,{pinned:true,opsTown:true})){
   // no buses and trucks: the town traffic does not know how far they swing out in the narrow corners
   if(['bus','truck'].includes(sim.cars.at(-1).kind))sim.cars.pop();else n++}}
  let q=sim.people.filter(p=>p.opsTown&&!p.guestOf&&!p.opsActor).length
  for(let k=0;k<(first?cfg.walkers*4:2)&&q<cfg.walkers;k++){const e=this.walkEdges[floor(draw(sim.site)*this.walkEdges.length)],m=draw(sim.site)*e.length,p=onPath(e,m);if(!first&&this.seen(p)||sim.people.some(a=>hypot(a.x-p.x,a.z-p.z)<(a.ops||a.guestOf!=null?1.9+e.w/2:1.2)))continue;addWalker(sim,e,m,draw(sim.site)<.5?1:-1,{pinned:true,opsTown:true,keen:draw(sim.site)<.3});q++}
 }
 /** All parked cars of the service area at once, for a page whose picture follows a system and not the own car. */
 parkTown(sim){for(const p of this.w.slots)if(p.car&&this.inside(p.x,p.z))sim.cars.push({...Object.assign(size({id:ids.parked+p.i,kind:p.car}),{x:p.x,z:p.z,h:p.h+(p.flip?PI:0),v:0,s:0,d:0,dir:1,track:0,still:true,parked:true,pinned:true,opsTown:true,brake:false,ground:p.y+.018,roll:[0,0,0,0,0]})})}
}
/** Somebody is beside a moving vehicle, not in front of it. */
const passing=(b,a)=>(a.x-b.x)*sin(b.h)-(a.z-b.z)*cos(b.h)<b.l/2+.15
const scratch={},scratch2={},zone_=(P,u)=>{const z=P.zones[u.zone];return z&&z.s0-u.S<2.4}
export function proj(e,x,z){let best={dist:1e9};for(let i=1;i<e.pts.length;i++){const a=e.pts[i-1],b=e.pts[i],dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz||1,u=clamp(((x-a[0])*dx+(z-a[1])*dz)/l,0,1),px=a[0]+dx*u,pz=a[1]+dz*u,d=hypot(x-px,z-pz);if(d<best.dist){const L=sqrt(l);best={dist:d,m:e.M[i-1]+u*L,x:px,z:pz,y:a[2]+(b[2]-a[2])*u,d:((x-px)*-dz+(z-pz)*dx)/L}}}return best}
export function near(F,x,z){let best=null;for(const e of F.edges){if(e.cross)continue;const p=e.pts[e.pts.length>>1];if(hypot(p[0]-x,p[1]-z)>e.length/2+40)continue;const q=proj(e,x,z);if(!best||q.dist<best.dist)best={...q,e:e.i}}return best??{e:F.edges.length-1,m:0,d:0}}
void DAY;void laneRoute;void point;void unit;void sign;void round;void ROAD
