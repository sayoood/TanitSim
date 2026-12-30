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
import {PLAZA,ROAD} from './ops-plan.js'
const {max,min,abs,hypot,sqrt,sin,cos,atan2,PI,floor,sign,round}=Math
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
 mover.place(sim);if(o.parked)mover.parkTown(sim);mover.fill(sim,true)
 return live
}
// Events with a longer wait: the taxi looks for a parking space first
const ASIDE=new Set(['wish','medical','mrc','officer','stuck','team'])
const box2=(o,t)=>{const s=abs(sin(o.h-t)),k=abs(cos(o.h-t)),w=(o.w??1.9)/2,l=(o.l??4.6)/2;return {w:s*l+k*w,l:k*l+s*w}}
/** Critical moments that can be played on the road or the pavement. The others exist only in the replay of the incident room. */
export const onRoad=new Set(['child','dark','cutin','brake','phone','scoot','step','slip'])
export class WorldMover{
 constructor(center,sim,town){
  this.c=center;this.w=sim.world;this.O=this.w.ops;this.town=town;this.units=new Map();this.rng=new Rng(center.config.seed*104729+7);this.time=0;this.spots=new Map();this.guests=new Map();this.actors=[];this.moments=[];this.cones=0;this.log=[];this.stages=onRoad
  this.stats={contacts:0,staged:0,skipped:0,stuck:0,trips:[]};this.origin=this.w.net.origin;this.yard=null
  for(const s of center.systems)this.unit(s)
 }
 unit(s){
  const i=s.index,O=this.O,taxi=s.kind==='taxi',home=taxi?O.bays[i%O.bays.length]:O.docks[s.kind][i%O.docks[s.kind].length],model=s.h1?'h1':'g1'
  const base={id:ids[s.kind]+i,name:s.id,ops:s.kind,x:home.x,z:home.z,h:home.h,v:0,ground:home.y+(taxi?.018:0),pinned:true,scripted:true,s:0,d:0}
  const body=taxi?{...base,kind:'car',...bodies.taxi,lane:null,m:0,off:0,path:[],dir:1,track:0,style:.6,wait:0,since:0,indicator:0,brake:false,hazard:false,roll:restRoll(),door:0,seats:0,pitch:0}
   :{...base,kind:'robot',model:s.kind==='bot'?'bot':model,...(s.kind==='bot'?bodies.bot:(([w,height,l])=>({w,height,l}))(robotSize(model))),phase:0,edge:null,dir:1,off:0,moving:false,crossing:false,wait:0,lid:0,pace:1}
  const u={s,kind:s.kind,i,body,home,at:'home',path:null,S:0,leg:null,hold:null,off:0,spot:null,cursor:{},scan:0,wait:0,odo:0};this.units.set(s.id,u);s.unit=undefined;return u
 }
 place(sim){for(const u of this.units.values())(u.kind==='taxi'?sim.cars:sim.people).push(u.body)}
 clear(sim){const mine=new Set([...this.units.values()].map(u=>u.body)),gone=a=>mine.has(a)||a.opsTown;sim.cars=sim.cars.filter(a=>!gone(a));sim.people=sim.people.filter(a=>!gone(a))}
 // ------------------------------------------------------------ orders of the operation center
 go(s){
  const u=this.units.get(s.id);if(!u)return;this.c.hazard(s)
  u.jam=false;if(u.pull){u.pull=null;u.own=false;u.path=null}
  if(u.leg===s.leg&&u.path){u.hold=null;u.hazard=false;return}
  u.leg=s.leg;u.hold=null;u.path=null;u.own=false;u.retry=0
 }
 stop(s){const u=this.units.get(s.id);if(u)u.hold='stop'}
 hold(s,why){const u=this.units.get(s.id);if(u){u.hazard=why==='mrc'||why==='contact';if(why==='blocked'&&u.jam){u.hold=null;u.since=u.S}else if(ASIDE.has(why)&&this.aside(u,why)){}else{u.hold=why;u.held=this.time}}}
 /** A taxi that must wait for long does not stay in the lane: it drives to the next free parking space, slowly and with hazard lights, and waits there (state of least risk, § 1d (4) StVG, R185 6.1.4). */
 aside(u,why){
  if(u.kind!=='taxi'||u.at!=='road'||u.pull||u.moment||u.part==null)return false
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
  for(const u of this.units.values()){this.state(u,dt);if(u.kind==='taxi')this.drive(u,dt);else this.walk(u,dt)}
  this.polite(dt);this.people(dt);if((this.beat=(this.beat??0)+1)%60===0)this.fill(sim)
 }
 /** People of the town and a robot in their way: they step aside early; when there is no room they stop for a moment and let it pass, then they turn back. */
 polite(dt){
  const F=this.w.net.foot.edges
  for(const u of this.units.values()){if(u.kind==='taxi'||u.at==='home')continue;const b=u.body
   for(const a of this.sim.people){if(!a.opsTown||a.scripted||a.fall||a.crossing||a.edge==null||abs(a.x-b.x)>3.2||abs(a.z-b.z)>3.2||F[a.edge].cross)continue
    const e=F[a.edge],h=a.h??0,fx=sin(h),fz=-cos(h),dx=b.x-a.x,dz=b.z-a.z,f=dx*fx+dz*fz,r=-dx*fz+dz*fx,W=(b.w+.5)/2+.16,L=b.l/2+.3
    if(f<-L||f>L+2||abs(r)>W){continue}
    const side=r>0?-1:1,room=e.w/2+.45;a.off=clamp(a.off+side*a.dir*.7*dt,-room,room);a.push=0
    if(f>0&&f<L+.9&&abs(r)<W-.1){a.v=max(0,a.v-3.4*dt);a.pause=max(a.pause??0,.1);a.letBy=(a.letBy??0)+dt;if(a.letBy>5){a.letBy=0;a.dir=-a.dir;a.pause=0;a.h=wrap(h+PI);a.goal=a.h;a.next=null}}else a.letBy=0}}
 }
 /** Differences between what the center knows and where the system stands. */
 state(u,dt){
  const s=u.s,b=u.body
  if(u.moment)return
  if(s.state==='workshop'&&u.at!=='home'){ // the service team brings it back
   u.tow=(u.tow??0)+dt;u.hazard=true;if(u.tow>25){u.tow=0;this.home(u)}return}
  u.tow=0
  if(!s.leg&&u.leg){u.leg=null;if(u.path&&!u.own){u.path=null}}
  if(!s.event&&s.state!=='mrc'&&s.state!=='team'&&u.pull&&!s.leg){u.pull=null;u.hazard=false}
  // no answer for 40 s or a team is on the way: make the lane free
  if(u.hold&&u.kind==='taxi'&&u.at==='road'&&u.hold!=='contact'&&u.hold!=='stop'&&this.time-(u.held??0)>40){const why=u.hold;u.held=this.time;if(this.aside(u,why))return}
  // The trip ended early and somebody sits inside: first a parking space, then the door
  if(u.kind==='taxi'){if(s.leg&&s.stage==='trip')u.aboard=s.mission?.party??1;else if(s.stage!=='trip'&&s.mission)u.aboard=0
   if(u.aboard&&!s.leg&&!s.mission&&u.at==='stop'&&!u.path&&!u.letout)u.letout=this.time;if(u.letout)return}
  if(s.leg&&!u.path&&!u.hold){u.retry-=dt;if(u.retry<=0){this.plan(u);if(!u.path)u.retry=3}}
  // A taxi without a mission does not stay in the lane: it looks for the next free parking space.
  // The same at a stop that lies in the lane. No free space: back to the hall.
  if(u.kind==='taxi'&&!s.leg&&!u.path&&(u.at==='road'||u.at==='stop'&&this.town.taxi.stops[u.spot]?.kind==='kerb'&&b.door<.02)&&(s.state==='free'||s.state==='parking')){u.retry=(u.retry??0)-dt;if(u.retry<=0){u.retry=3;const k=this.free(u,null);if(k!=null?this.path(u,{stop:this.town.taxi.stops[k]},k):this.path(u,{bay:u.home},null))u.own=true}}
 }
 home(u){const b=u.body;Object.assign(b,{x:u.home.x,z:u.home.z,h:u.home.h,ground:u.home.y+(u.kind==='taxi'?.018:0),v:0,lane:null,path:[],loose:false,hazard:false,pitch:0});this.leave(u);u.path=null;u.leg=null;u.at='home';u.hold=null;u.hazard=false;u.off=0;u.rebirth=true}
 leave(u){if(u.spot!=null){if(this.spots.get(u.kind+u.spot)===u)this.spots.delete(u.kind+u.spot);u.spot=null}}
 /** The place of a taxi: the wanted stop, or the nearest free one. */
 free(u,want){
  const S=this.town.taxi.stops,ok=k=>k>0&&(want!=null||S[k].kind==='bay')&&(!this.spots.has('taxi'+k)||this.spots.get('taxi'+k)===u);if(want!=null&&ok(want))return want
  const p=want!=null?S[want]:u.body;let best=null,d=1e9;for(let k=1;k<S.length;k++){if(!ok(k))continue;const q=hypot(S[k].x-p.x,S[k].z-p.z);if(q<d){d=q;best=k}}return best
 }
 plan(u){
  const to=u.s.leg.to
  if(u.kind==='taxi'){
   if(to===this.town.taxi.depot){this.path(u,{bay:u.home},null);return}
   const k=this.free(u,to);if(k!=null)this.path(u,{stop:this.town.taxi.stops[k]},k)
  }else this.footway(u,to)
 }
 path(u,to,k){
  const b=u.body,net=this.w.net;let from
  if(u.at==='home')from={bay:u.home}
  else if(u.at==='stop'){const q=this.town.taxi.stops[u.spot];from={lane:q.lane,m:q.m,d:q.d}}
  else{const l=u.part??b.lane;if(l==null)return false;const q=net.onLane(net.lanes[l],b.x,b.z);from={lane:l,m:q.m,d:q.d}}
  const P=taxiPath(this.w,from,to);if(!P)return false
  this.leave(u);if(k!=null){u.spot=k;this.spots.set('taxi'+k,u)}
  u.path=P;u.S=0;u.cursor={};u.start=u.at;u.at='road';u.to=to;u.wait=0;u.began=this.time;u.next=0;return true
 }
 footway(u,to){
  const F=this.O.foot,T=this.town.foot,b=u.body,stop=T.stops[to],own=F.edges.at(-1);let before=null,from
  const y0=PLAZA.y0,o=this.origin,yard=home=>{const X=home.x,z=o.z-(y0+4.6),q=proj(own,X,z);return {m:q.m,line:[[home.x,home.z,home.y],[X,z,home.y],[q.x,q.z,q.y]]}}
  if(u.at==='home'){const y=yard(u.home);before=y.line;from={e:own.i,m:y.m}}else from=u.foot??near(F,b.x,b.z)
  let after=null,goal={e:stop.edge,m:stop.m};if(to===T.depot){const y=yard(u.home);after=y.line.reverse();goal={e:own.i,m:y.m}}
  const r=footRoute(F,from.e,from.m,goal.e,goal.m);if(!r)return false
  // several systems at one stop stand behind each other
  let k=0;if(to!==T.depot){while(this.spots.has(u.kind[0]+'f'+to+'/'+k)&&k<8)k++}
  const P=footPath(F,r,{before,after});if(!P)return false
  if(u.fspot)this.spots.delete(u.fspot);u.fspot=null;if(to!==T.depot){u.fspot=u.kind[0]+'f'+to+'/'+k;this.spots.set(u.fspot,u)}
  u.path=P;u.S=0;u.cursor={};u.at='road';u.end=max(1,P.length-(to===T.depot?0:k*1.25));u.goalTo=to;u.goal=goal;u.wait=0;u.began=this.time;u.off=u.at==='home'?0:u.off??0;u.zone=0;return true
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
   const hit=nearestThreat(net,b,others,reach,.26,this.xs,this.zs,line);u.hit=hit
   a=idm(v,max(.12,v0),hit.gap,v-hit.speed,1.25,A,B,hit.who?.kind==='person'||hit.who?.kind==='robot'?1.6:1.5)
   if(v>c.v+.05)a=min(a,-min(2.6,(v-c.v)*2.2))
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
  u.wait=b.v<.2&&!u.hold?u.wait+dt:0;b.wait=b.v<.25?b.wait+dt:0;const who=u.hit?.gap<5?u.hit.who:null,queue=who&&(who.ops==='taxi'||who.lane!=null&&!who.parked)
  if(u.jam&&u.S-u.since>2.5)this.freed(u)
  if(u.wait>(queue?150:45)&&b.reason!=='signal'&&!s.event&&s.leg&&!u.own){u.wait=-60;this.stats.stuck++;(this.stats.where??=[]).push([s.id,b.x|0,(-9000-b.z)|0,b.reason??(who?who.name??who.kind:'?')]);s.resume='travel';u.jam=true;this.c.happen(s,'blocked')}
  const p=at(P,u.S,u.cursor);b.x=p.x;b.z=p.z;b.h=wrap(p.h);b.ground=p.y+.018;b.pitch=p.rev?0:-0+p.pitch;b.steer=clamp(p.k*2.9,-.6,.6);b.dir=p.rev?-1:1;this.roll(b,step*(p.rev?-1:1))
  const l=p.lane>=0?net.lanes[p.lane]:null;u.part=p.lane>=0?p.lane:null;if(l){b.lane=l.alias??l.index;b.m=(l.from??0)+p.m;b.s=b.m;this.ahead(u,P,p)}else{b.lane=null;b.path=[]}
  b.speeding=0
  if(s.leg&&!u.own&&step>0){this.c.drove(s,step);s.x=b.x;s.z=b.z;if(s.fate<=0&&!s.event&&!u.hold&&p.lane>=0&&!p.rev&&P.length-u.S>12&&net.lanes[p.lane].junction==null&&!(P.gates[u.next]&&P.S[P.gates[u.next].i]-u.S<(b.v*b.v/3+9))){s.fate=.02;this.c.meet(s)}}
  if(u.path===P&&P.length-u.S<.22&&b.v<.35){
   b.v=0;b.indicator=0;u.path=null;u.at=u.to.bay?'home':'stop';b.lane=null;b.path=[];if(this.yard===u)this.yard=null
   if(u.own){u.own=false;if(u.pull){u.hold=u.pull;u.held=this.time+1e9;u.pull=null}return}
   if(s.leg){this.stats.trips.push([s.leg.dist,this.time-u.began,'taxi']);this.arrived(u)}
  }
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
 lane(u){const b=u.body,fx=sin(b.h),fz=-cos(b.h);for(const o of this.list){if(o===b||o.kind==='person'||(o.v??0)<.5)continue;const dx=o.x-b.x,dz=o.z-b.z,f=dx*fx+dz*fz,r=dx*cos(b.h)+dz*sin(b.h);if(r>-4.4&&r<-.6&&f<4.5&&f>-(7+o.v*4.2)&&cos(o.h-b.h)>.3)return false}return true}
 yardFree(u){
  if(this.yard===u)return true;if(this.yard)return false
  const net=this.w.net,L=this.O.loop,z=net.onLane(L,u.home.x,u.home.z).m
  for(const o of this.units.values()){if(o===u||o.kind!=='taxi'||o.at==='home')continue;const q=o.part===L.index?o.body.m:null;if(q!=null&&q>z-17&&q<z+7)return false;if(o.part==null&&o.at==='road'){const k=net.onLane(L,o.body.x,o.body.z);if(abs(k.m-z)<13)return false}}
  this.yard=u;u.zone=z;return true
 }
 doors(u,dt){
  const s=u.s,b=u.body,st=s.state,left=(s.until??0)-this.c.t,since=this.c.t-s.since;let want=0
  if(u.at==='stop'&&b.v===0){if(st==='boarding'||st==='leaving')want=since>1.2&&left>4?1:0;if(st==='asks'&&s.event&&['belt','door'].includes(s.event.k))want=s.event.k==='door'?.6:0;if(u.letout)want=u.aboard?1:0}
  if(st==='contact'||st==='team')want=0
  // Exit warning: the door waits for a bicycle or scooter (R185 6.2, rule "door")
  if(want>b.door&&b.door<.05&&!this.lane(u)&&u.kind==='taxi')want=b.door
  b.door+=clamp(want-b.door,-dt/2.2,dt/2.2)
 }
 // ------------------------------------------------------------ bots and humanoids
 walk(u,dt){
  const b=u.body,s=u.s,P=u.path,bot=u.kind==='bot',rules=this.c.versions[s.version].rules
  if(bot){const open=(s.state==='loading'||s.state==='handover')&&this.c.t-s.since>2&&(s.until??0)-this.c.t>3?1:0;b.lid+=clamp(open-b.lid,-dt/1.6,dt/1.6)}
  const fallen=s.state==='asks'&&s.event?.k==='fall'||s.state==='team'&&s.event?.k==='fall'
  if(fallen&&!b.fall)b.fall={t:0,vx:0,vz:0,h:b.h+PI/2};if(!fallen&&b.fall&&!u.moment)b.fall=null;if(b.fall)b.fall.t+=dt
  if(u.moment){this.moment(u,dt);return}
  b.hazard=!!u.hazard
  if(!P){b.v=0;b.moving=false;b.crossing=false;return}
  const c=at(P,u.S,u.cursor),limit=(bot?min(rules.near+.0,5.7):min(rules.stride,4.4))/3.6*(this.c.context().rain||this.c.context().snow?.85:1)
  let v0=min(c.v,limit)*(bot?1:1);const W0=P.W[c.i],hx=sin(c.t),hz=-cos(c.t),rx=cos(c.t),rz=sin(c.t),zone=P.zones[u.zone],on=zone&&u.S>=zone.s0
  while(P.zones[u.zone]&&u.S>P.zones[u.zone].s1)u.zone++
  // near the end stand at the edge, so that people can pass
  const rest=u.end-u.S,W=max(.1,W0+(u.wait>5?.35:0)+(rest<4&&u.goalTo!==this.town.foot.depot?.32:0)),stand=rest<4&&u.goalTo!==this.town.foot.depot,pref=stand?(W0+.32)*this.houseSide(u,P,W0):min(W0,.34)
  if((u.scan-=dt)<=0){
   u.scan=.1;const near=[],v=max(.5,b.v)
   for(let i=0;i<this.list.length;i++){const dx=this.xs[i]-b.x,dz=this.zs[i]-b.z;if(abs(dx)>6||abs(dz)>6)continue;const o=this.list[i];if(o===b||o.ghost&&(o.guestOf==null||o.guestOf===s.id))continue
    const car=o.kind==='car'||o.kind==='truck'||o.kind==='bus'||o.kind==='ego';if(car&&!on&&!(o.parked||o.ops==='taxi'))continue
    const f=dx*hx+dz*hz,r=dx*rx+dz*rz,vv=o.v??0,h=o.h??0,wx=vv*sin(h),wz=-vv*cos(h),vf=wx*hx+wz*hz;if(f<-.7&&!(vf>b.v+.25&&f>-3.5))continue
    const mate=!!o.ops;near.push({f,r,x:o.x,z:o.z,wx,wz,...(car?box2(o,c.t):{w:(o.w??.5)/2,l:(o.l??.4)/2}),soft:!car&&!mate,gap:mate?.05:.16})}
   let best={k:pref,t1:9},cost=1e9
   if(near.length){
    // own way of the next three seconds, also round a bend
    const way=[];for(let t=0;t<3;t+=.25){const q=at(P,min(P.length,u.S+v*t),scratch2);way.push([q.x,q.z,sin(q.t),-cos(q.t)])}
    for(let k=-W;k<=W+.001;k+=max(.12,W/4)){
     let t1=9;for(const q of near)for(let n=0;n<way.length;n++){const t=n*.25;if(t>=t1)break;const [wx,wz,fx,fz]=way[n],lat=u.off+clamp(k-u.off,-.45*t-.05,.45*t+.05),X=q.x+q.wx*t-wx,Z=q.z+q.wz*t-wz,f=X*fx+Z*fz,r=-X*fz+Z*fx-lat;if(abs(f)<q.l+b.l/2+.18&&abs(r)<q.w+b.w/2+q.gap){t1=t;break}}
     const x=(t1<9?5/(t1+.35):0)+.7*abs(k-pref)+.45*abs(k-(u.want??pref));if(x<cost){cost=x;best={k,t1}}}
   }
   u.want=best.k;u.block=best.t1
   let close=9;for(const q of near)if(q.soft&&q.f>-.2&&abs(q.r)<1.1)close=min(close,hypot(q.f,q.r)-q.l-b.l/2);u.close=close
  }
  // slow beside people, stop when no side is free
  if(u.close<1.6)v0=min(v0,max(.45,limit*.45+.4*u.close))
  if(u.block<1.3)v0=min(v0,max(0,(u.block-.45)*1.1))
  if(rest<3)v0=min(v0,sqrt(2*.6*max(0,rest-.02)))
  // crossings
  if(zone&&!on&&zone.s0-u.S<2.4){const d=zone.s0-u.S-b.l/2-.05;if(!u.go){v0=min(v0,sqrt(2*.8*max(0,d)));if(d<.5){u.kerb=(u.kerb??0)+dt;if(this.crossFree(this.O.foot.edges[zone.e],(zone.s1-zone.s0)/limit,rules.zebra,u.kerb))u.go=true}}}
  if(!zone||on&&u.S>zone.s1-.5){u.go=false;u.kerb=0}
  if(u.hold)v0=0
  const turn=abs(wrap(c.t-b.h));if(turn>.5)v0=min(v0,.35)
  const v=b.v,a=clamp((v0-v)*3,-2.6,bot?1:.9);b.v=max(0,v+a*dt);if(b.v<.02&&v0<.02)b.v=0
  const step=b.v*dt;u.S+=step;u.odo+=step;u.off+=clamp((u.want??pref)-u.off,-.45*dt*min(1,b.v*2),.45*dt*min(1,b.v*2))
  const p=at(P,u.S,u.cursor);b.x=p.x+cos(p.t)*u.off;b.z=p.z+sin(p.t)*u.off;b.ground=p.y;b.h=wrap(b.h+clamp(wrap(p.t-b.h),-2.4*dt,2.4*dt));b.goal=b.h;b.crossing=!!on;b.moving=b.v>.05;b.pitch=0
  if(bot)b.rolled=(b.rolled??0)+step;else b.phase=((b.phase??0)+step/max(.08,cycleLength(b.model,max(.2,b.v),0)))%1
  u.wait=b.v<.08&&!u.hold&&!(zone&&!on)?u.wait+dt:0
  if(u.jam&&u.S-u.since>1.2)this.freed(u)
  if(u.wait>40&&!s.event&&s.leg){u.wait=-60;this.stats.stuck++;(this.stats.where??=[]).push([s.id,b.x|0,(-9000-b.z)|0,'way']);s.resume='travel';u.jam=true;this.c.happen(s,'blocked')}
  const e=P.L[p.i];if(e>=0)u.foot={e,m:null}
  if(s.leg&&step>0){this.c.drove(s,step);s.x=b.x;s.z=b.z;if(s.fate<=0&&!s.event&&!u.hold&&!on&&rest>4){s.fate=.004;this.c.meet(s)}}
  if(rest<.06&&u.path===P){b.v=0;b.moving=false;u.path=null;u.at=u.goalTo===this.town.foot.depot?'home':'stop';u.foot=u.at==='stop'?{e:u.goal.e,m:u.goal.m}:null;if(u.at==='home')b.h=u.home.h;if(s.leg){this.stats.trips.push([s.leg.dist,this.time-u.began,u.kind]);this.arrived(u)}}
  else if(u.foot){const q=proj(this.O.foot.edges[u.foot.e],b.x,b.z);u.foot.m=q.m}
 }
 /** The side of the pavement away from the road at the end of a way: there a robot stands in nobody's way. */
 houseSide(u,P,W0){
  if(u.sideOf===P)return u.side;u.sideOf=P;const p=at(P,u.end,{}),road=k=>{const d=(W0+1.1)*k,g=groundAt(this.w,p.x+cos(p.t)*d,p.z+sin(p.t)*d,p.y);return g.at&&g.at.type!=='sidewalk'},r=road(1),l=road(-1)
  return u.side=r&&!l?-1:l&&!r?1:r&&l?0:1
 }
 crossFree(e,need,zebra,waited){
  const net=this.w.net,p=onPath(e,e.length/2),j=e.junction!=null?net.junctionById.get(String(e.junction)):null,cars=this.list.filter(o=>['car','truck','bus','ego','cyclist'].includes(o.kind)&&!o.parked&&abs(o.x-p.x)<70&&abs(o.z-p.z)<70)
  if(waited<14)for(const c of cars){if(abs(c.v)>1.5)continue;const s=sin(p.h),k=cos(p.h),dx=c.x-p.x,dz=c.z-p.z,q=c.h-p.h,w=(c.w??2)/2,l=(c.l??4.6)/2;if(abs(dx*s-dz*k)<e.length/2+abs(cos(q))*l+abs(sin(q))*w-1.2&&abs(dx*k+dz*s)<.7+abs(cos(q))*w+abs(sin(q))*l)return false}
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
   const a=clamp((M.v-b.v)*2,-2,1.6);b.v=max(0,b.v+a*dt);const d=b.v*dt;u.S+=d;this.c.drove(u.s,d);if(taxi)this.roll(b,d);put();M.t+=dt
   if(M.place!=null?u.S>=M.place-b.l/2-M.q.p.d:M.t>6||abs(b.v-M.v)<.12){M.phase='run';M.t=0;M.s0=u.S;M.y0=u.off;this.cast(u,M)}
   return
  }
  M.t+=dt;const L=M.w.series,k=min(L.length-1.001,M.t/(L[1].t-L[0].t)),i=floor(k),f=k-i,A=L[i],B=L[min(L.length-1,i+1)],s=A.s+(B.s-A.s)*f
  const d=max(0,M.s0+s-u.S);u.S+=d;b.v=A.v+(B.v-A.v)*f;b.acc=A.a;b.brake=A.a<-.4;if(taxi)this.roll(b,d);else if(u.kind==='humanoid')b.phase=((b.phase??0)+d/max(.08,cycleLength(b.model,max(.2,b.v),0)))%1;else b.rolled=(b.rolled??0)+d
  this.c.drove(u.s,d);put()
  if(M.w.falls&&A.fall>.02&&!b.fall)b.fall={t:0,vx:0,vz:0,h:b.h};if(b.fall)b.fall.t+=dt
  const front=(taxi?b.l:b.l)/2
  M.actors.forEach((a,n)=>{const q=A.at[n],r=B.at[n];if(!q||a.fall)return;const S=M.s0+front+q[0]+(r[0]-q[0])*f,Y=q[1]+(r[1]-q[1])*f,p=at(P,S,{}),off=(taxi?0:u.off)-Y,x=p.x+cos(p.t)*off,z=p.z+sin(p.t)*off,vf=q[2],vl=q[3],sp=hypot(vf,vl)
   if(sp>.1)a.h=wrap(a.kind==='car'&&abs(vf)>.3||a.kind!=='car'?p.t-atan2(vl,vf):a.h??p.t);else if(a.h==null)a.h=wrap(p.t+PI/2)
   this.pose(a,x,z,p.y,sp,dt)})
  const hit=M.w.hit
  if(hit&&!M.struck&&M.t>=hit.t){M.struck=true;const a=M.actors[hit.i??0];if(a&&(a.kind==='person'||a.kind==='cyclist')&&hit.v>1.2&&taxi){const p=at(P,u.S,{});knock(a,sin(p.t)*hit.v*.7+cos(p.t)*-(hit.side??0)*.3,-cos(p.t)*hit.v*.7);a.scripted=false;a.edge=null}}
  if(k>=L.length-1.01){
   b.v=0;const q=M.q;u.moment=null;u.last=M
   for(const a of M.actors){a.until=this.time+(hit?90:24);a.walkOff=!a.fall;a.path_=null}
   const c=this.c.critical(u.s,{id:q.id,p:q.p,from:q.from});if(c?.hit)this.stats.contacts++
   if(c)for(const a of M.actors)a.case=c.id;if(b.fall&&!hit)b.fall=null
  }
 }
 cast(u,M){
  const c=cases[M.id],sim=this.sim,n=M.w.series[0].at.length
  for(let i=0;i<n;i++){
   const id=ids.actor+(this.actorN=(this.actorN??0)+1)%900,who=M.id==='brake'||M.id==='cutin'?'car':c.victim==='child'?'child':c.victim==='cyclist'?'cyclist':'adult';let a
   if(who==='car')a={...Object.assign(size({id,kind:'car'}),{x:0,z:0,h:null,v:0,s:0,d:0,dir:1,track:0,off:0,path:[],lane:null,style:.5,ground:0,brake:true,indicator:M.id==='cutin'?-1:0,roll:restRoll()})}
   else if(who==='cyclist')a={id,kind:'cyclist',vehicle:'bicycle',x:0,z:0,h:null,v:0,s:0,d:0,w:.6,l:1.75,height:1.75,ground:0}
   else a=this.person(id,who==='child'?'male-child-01':null)
   Object.assign(a,{pinned:true,scripted:true,opsTown:true,opsActor:true,role_:M.id});(a.kind==='person'?sim.people:sim.cars).push(a);M.actors.push(a);this.actors.push(a)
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
 nearFoot(a){const q=near(this.O.foot,a.x,a.z),e=this.O.foot.edges[q.e];return onPath(e,q.m)}
 seen(a){return this.focus?hypot(a.x-this.focus.x,a.z-this.focus.z)<70:false}
 /** The person of a mission: waits at the stop, gets in, rides, gets out; for a bot it loads or takes the goods. */
 guest(u,dt){
  const s=u.s,m=s.mission,b=u.body,taxi=u.kind==='taxi',sim=this.sim,st=s.state;let g=this.guests.get(s.id)
  const add=(x,z,y,h)=>{if(st!=='leaving'&&!u.letout)for(const q of [0,1.4,-1.4,2.6,-2.6]){const X=x+sin(h)*q,Z=z-cos(h)*q;if(![...this.units.values()].some(o=>o.kind!=='taxi'&&hypot(o.body.x-X,o.body.z-Z)<1.3)){x=X;z=Z;break}}
   const n=max(1,taxi?m?.party??(u.aboard||1):1);g={list:[],m:m?.id,phase:'wait'};for(let k=0;k<min(3,n);k++){const a=this.person(ids.guest+(this.guestN=(this.guestN??0)+1)%900);if(taxi&&k===0||!taxi)while((byKey.get(a.avatar)?.age??30)<16){const q=this.person(ids.guest+(this.guestN=(this.guestN+1))%900);Object.assign(a,q)}
    // no twins in one group; the guests who get out are the ones who got in
    for(let i=0;i<9&&g.list.some(q=>q.avatar===a.avatar);i++)Object.assign(a,this.person(ids.guest+(this.guestN=(this.guestN+1))%900));const same=st==='leaving'||u.letout?u.riders?.[k]:null;if(same){const c=byKey.get(same);Object.assign(a,{avatar:c.key,style:c.style,height:c.height})}
    Object.assign(a,{pinned:true,scripted:true,opsTown:true,ghost:true,x:x+cos(h)*.0+sin(h)*(k*.75-.3),z:z-cos(h)*(k*.75-.3),h:wrap(h-PI/2),ground:y,guestOf:s.id});sim.people.push(a);g.list.push(a)}this.guests.set(s.id,g);return g}
  const drop=()=>{if(!g)return;for(const a of g.list){const i=sim.people.indexOf(a);if(i>=0)sim.people.splice(i,1)}this.guests.delete(s.id);g=null}
  const walkers=()=>{if(!g)return;for(const a of g.list){const i=sim.people.indexOf(a);if(i<0)continue;const q=near(this.w.net.foot,a.x,a.z),e=this.w.net.foot.edges[q.e];if(!e||e.cross){sim.people.splice(i,1);continue}Object.assign(a,{edge:q.e,m:q.m,dir:draw(sim.site)<.5?1:-1,off:clamp(q.d,-e.w/2,e.w/2),scripted:false,pinned:false,guestOf:null,opsTown:false,ghost:false,goal:a.h})}this.guests.delete(s.id);g=null}
  const to=(a,x,z,y,v)=>{const dx=x-a.x,dz=z-a.z,D=hypot(dx,dz);if(D<.06){this.pose(a,a.x,a.z,y,0,dt);return true}a.h=wrap((a.h??0)+clamp(wrap(atan2(dx,-dz)-(a.h??0)),-5*dt,5*dt));for(const o of this.units.values()){if(o.kind==='taxi'||o.at==='home')continue;const X=o.body.x-a.x,Z=o.body.z-a.z,f=(X*dx+Z*dz)/D;if(X*X+Z*Z<1.7&&X*X+Z*Z>.3&&f>.05&&abs(X*dz-Z*dx)/D<.75&&f<D+.3){this.pose(a,a.x,a.z,y,0,dt);return false}}
   const q=min(D,v*dt);this.pose(a,a.x+dx/D*q,a.z+dz/D*q,y,v,dt);return false}
  if(taxi){
   b.seats=g?.phase==='out'?0:u.aboard||0
   if(u.letout&&this.time-u.letout>60){u.letout=null;u.aboard=0}
   const pick=m&&s.stage==='toStart'&&(st==='toStart'||st==='boarding'||st==='confirm')&&u.to?.stop
   if(pick&&!g){const q=u.to.stop,p=this.w.net.along(this.w.net.lanes[q.lane],q.m-.2,q.d+(q.kind==='kerb'?2.25:2.55));add(p.x,p.z,q.y+.15,p.h)}
   if(g&&g.m!==m?.id&&g.phase==='wait'){walkers();return}
   if(!g){
    if((st==='leaving'&&m||u.letout&&u.aboard)&&b.door>.9){const h=b.h;g=add(b.x+cos(h)*.7,b.z+sin(h)*.7,b.ground+.25,h);g.phase='out';g.fresh=true;g.list.forEach((a,k)=>{a.x=b.x+cos(h)*.6;a.z=b.z+sin(h)*.6;a.h=wrap(h+PI/2);a.late=k*1.3})}
    return}
   if(g.phase==='wait'&&st==='boarding'&&b.door>.85)g.phase='in'
   if(g.phase==='in'){let all=true;g.list.forEach((a,k)=>{if(a.inside)return;all=false;a.late=(a.late??k*1.4)-dt;if(a.late>0)return;const h=b.h,near=hypot(a.x-b.x,a.z-b.z)<1.35;if(!a.gate){if(to(a,b.x+cos(h)*1.45,b.z+sin(h)*1.45,a.ground,1.15))a.gate=true}else if(to(a,b.x+cos(h)*.35,b.z+sin(h)*.35,near?b.ground+.3:a.ground,.8)){a.inside=true;const i=sim.people.indexOf(a);if(i>=0)sim.people.splice(i,1)}});if(all){u.riders=b.riders=g.list.map(a=>a.avatar);drop()}}
   if(g?.phase==='wait')for(const a of g.list){const d=wrap(atan2(b.x-a.x,-(b.z-a.z))-a.h);if(hypot(b.x-a.x,b.z-a.z)<30)a.h=wrap(a.h+clamp(d,-1.5*dt,1.5*dt));a.v=0}
   if(g?.phase==='out'){let all=true;const h=b.h,q=u.to?.stop,side=q?.kind==='kerb'?2.2:2.6;if(u.shift==null||g.fresh){g.fresh=false;u.shift=0;for(const q of [0,1.3,-1.3,2.4,-2.4]){const X=b.x+cos(h)*side+sin(h)*q,Z=b.z+sin(h)*side-cos(h)*q;if(![...this.units.values()].some(o=>o.kind!=='taxi'&&hypot(o.body.x-X,o.body.z-Z)<1.25)){u.shift=q;break}}}
    g.list.forEach((a,k)=>{if((a.late-=dt)>0){all=false;return}const q=u.shift+(k-.6)*.8;if(!to(a,b.x+cos(h)*side+sin(h)*q,b.z+sin(h)*side-cos(h)*q,hypot(a.x-b.x,a.z-b.z)<1.4?b.ground+.25:(q?.y??b.ground)+.15,1.05))all=false});if(all&&u.letout){if(u.aboard)u.aboard=0;else if(b.door<.05){u.letout=null;walkers()}}else if(all&&b.door<.1||st!=='leaving'&&all)walkers()}
   if(g&&(s.locked||st==='workshop')&&g.phase!=='out')drop()
  }else{
   if((st==='loading'||st==='handover')&&!g&&m){const h=b.h,sd=-1,x=b.x+cos(h)*sd*.95,z=b.z+sin(h)*sd*.95;g=add(x-sin(h)*2.4,z+cos(h)*2.4,b.ground,h);g.x=x;g.z=z}
   if(g){if(st==='loading'||st==='handover'){for(const a of g.list)if(to(a,g.x,g.z,b.ground,1)){const d=wrap(atan2(b.x-a.x,-(b.z-a.z))-a.h);a.h=wrap(a.h+clamp(d,-2*dt,2*dt))}}else walkers()}
  }
 }
 // ------------------------------------------------------------ the town around the fleet
 inside(x,z,r=0){const X=x-this.origin.x,Y=this.origin.z-z;return X>-935-r&&X<-590+r&&Y>880-r&&Y<1250+r}
 fill(sim,first=false){
  const cfg=this.c.config,net=this.w.net;this.sim=sim
  this.samples??=net.samples.filter(p=>this.inside(p.x,p.z)&&!p.lane.road.quiet);this.walkEdges??=net.foot.edges.filter(e=>!e.cross&&e.length>8&&this.inside(e.pts[0][0],e.pts[0][1]))
  for(let i=sim.cars.length-1;i>=0;i--){const c=sim.cars[i];if(!c.opsTown||c.opsActor||c.parked)continue;c.stands=(c.v??0)<.15?(c.stands??0)+1:0;if(!this.inside(c.x,c.z,160)||c.stands>150&&!this.seen(c))sim.cars.splice(i,1)}
  let n=sim.cars.filter(c=>c.opsTown&&!c.opsActor&&!c.parked).length
  for(let k=0;k<(first?cfg.traffic*6:3)&&n<cfg.traffic;k++){const p=this.samples[floor(draw(sim.site)*this.samples.length)];if(!first&&this.seen(p)||sim.cars.some(c=>!c.parked&&hypot(c.x-p.x,c.z-p.z)<14))continue;if(addCar(sim,p.lane,p.m,{pinned:true,opsTown:true}))n++}
  let q=sim.people.filter(p=>p.opsTown&&!p.guestOf&&!p.opsActor).length
  for(let k=0;k<(first?cfg.walkers*4:2)&&q<cfg.walkers;k++){const e=this.walkEdges[floor(draw(sim.site)*this.walkEdges.length)],m=draw(sim.site)*e.length,p=onPath(e,m);if(!first&&this.seen(p)||sim.people.some(a=>hypot(a.x-p.x,a.z-p.z)<1.2))continue;addWalker(sim,e,m,draw(sim.site)<.5?1:-1,{pinned:true,opsTown:true,keen:draw(sim.site)<.3});q++}
 }
 /** All parked cars of the service area at once, for a page whose picture follows a system and not the own car. */
 parkTown(sim){for(const p of this.w.slots)if(p.car&&this.inside(p.x,p.z))sim.cars.push({...Object.assign(size({id:ids.parked+p.i,kind:p.car}),{x:p.x,z:p.z,h:p.h+(p.flip?PI:0),v:0,s:0,d:0,dir:1,track:0,still:true,parked:true,pinned:true,opsTown:true,brake:false,ground:p.y+.018,roll:[0,0,0,0,0]})})}
}
const scratch={},scratch2={}
export function proj(e,x,z){let best={dist:1e9};for(let i=1;i<e.pts.length;i++){const a=e.pts[i-1],b=e.pts[i],dx=b[0]-a[0],dz=b[1]-a[1],l=dx*dx+dz*dz||1,u=clamp(((x-a[0])*dx+(z-a[1])*dz)/l,0,1),px=a[0]+dx*u,pz=a[1]+dz*u,d=hypot(x-px,z-pz);if(d<best.dist){const L=sqrt(l);best={dist:d,m:e.M[i-1]+u*L,x:px,z:pz,y:a[2]+(b[2]-a[2])*u,d:((x-px)*-dz+(z-pz)*dx)/L}}}return best}
export function near(F,x,z){let best=null;for(const e of F.edges){if(e.cross)continue;const p=e.pts[e.pts.length>>1];if(hypot(p[0]-x,p[1]-z)>e.length/2+40)continue;const q=proj(e,x,z);if(!best||q.dist<best.dist)best={...q,e:e.i}}return best??{e:F.edges.length-1,m:0,d:0}}
void DAY;void laneRoute;void point;void unit;void sign;void round;void ROAD
