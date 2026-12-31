// The operation center: missions, systems, operators, events, records and software versions. No picture, no clock of its own:
// advance(t) works through all events up to the time t. Same settings and seed, same result.
// The way of a system is either only a time (fast mode, FastMover) or a real drive in TaniWorld (ops-live.js gives another mover).
import {Rng,halton,quantile,hash} from './ops-random.js'
import {readConfig,tasks} from './ops-config.js'
import {events,proposals} from './ops-events.js'
import {cases,caseIds,play,point,unit,severity,firstRules} from './ops-cases.js'
import {taniTown,kindTown,geo} from './ops-town.js'
import {sha256} from './ops-sha.js'
import {reportable} from './ops-law.js'
import {release,versionName} from './ops-release.js'
const {max,min,exp,floor,round,ceil}=Math
export const HOUR=3600,DAY=86400,WEEK=604800
export const kinds={
 taxi:{name:'Robotaxi',code:'T',plural:'Robotaxis',model:'TanitTaxi',battery:75,km:.19,idle:.9,charge:95,check:14,demand:'taxiDemand',count:'taxis',vmax:50,reserve:.22},
 bot:{name:'Delivery bot',code:'B',plural:'Delivery bots',model:'TanitBot',battery:1.26,km:.030,idle:.035,charge:1.1,check:4,demand:'botDemand',count:'bots',vmax:6,reserve:.2},
 humanoid:{name:'Humanoid',code:'H',plural:'Humanoids',model:'Unitree G1 / H1',battery:.86,km:.085,idle:.06,charge:9,check:6,demand:'walkDemand',count:'humanoids',vmax:5,reserve:.2}
}
const people=['Amira','Jonas','Leila','Mateo','Ingrid','Kofi','Yuna','Emil','Nadia','Pavel','Sofia','Tarek','Hanna','Diego','Mei','Oskar','Zara','Luca','Freya','Idris','Clara','Ravi','Elif','Milan']
const guests=['A. Berg','M. Silva','K. Osei','L. Novak','S. Haddad','E. Lind','R. Moreau','T. Sato','N. Weber','J. Costa','F. Aydin','P. Nagy','C. Roth','D. Eze','H. Kim','B. Lopez','I. Petrov','O. Diallo']
const goods=['Medicine','Bakery bag','Groceries','Spare part','Library books','Warm meal','Flowers','Documents','Tools','Laundry']
// Demand over the day, mean 1 (assumption: two peaks, a quiet night)
const day={taxi:[.4,.3,.2,.2,.3,.6,1.1,1.6,1.5,1.1,1,1.1,1.2,1.1,1.1,1.2,1.5,1.7,1.6,1.4,1.2,1.1,.9,.6],bot:[.05,.05,.05,.05,.05,.2,.6,1,1.4,1.5,1.5,1.8,2,1.6,1.3,1.3,1.5,1.9,2,1.6,1.1,.7,.4,.2],humanoid:[.1,.1,.1,.1,.1,.4,1,1.4,1.6,1.6,1.6,1.5,1.4,1.5,1.6,1.6,1.5,1.4,1.2,.9,.7,.5,.3,.2]}
const weathers={clear:{temp:14,grip:[.82,1],next:{rain:.5,fog:.12,clear:.28,snow:.1},h:[4,14]},rain:{temp:9,grip:[.48,.78],next:{clear:.72,storm:.16,rain:.12},h:[1,5]},storm:{temp:8,grip:[.4,.6],next:{rain:.8,clear:.2},h:[.6,2]},fog:{temp:5,grip:[.7,.9],next:{clear:.85,rain:.15},h:[1,4]},snow:{temp:-2,grip:[.28,.45],next:{clear:.7,snow:.3},h:[2,7]}}
export class FastMover{
 constructor(c){this.c=c}
 // One leg of a way. Hazards on the way are drawn from the distance.
 go(s){
  const c=this.c,left=s.leg.dist-s.leg.done,v=s.leg.dist/s.leg.time
  const lam=c.hazard(s),far=lam>0?s.fate/lam*1000:Infinity
  if(far<left){s.leg.next=far;c.at(far/v,'hazard',s)}else c.at(left/v,'arrive',s)
 }
 stop(){} hold(){} resume(s){this.go(s)}
}
export class Center{
 constructor(config={},o={}){
  this.config=readConfig(config,o.big);const cfg=this.config
  this.town=o.town??taniTown();this.full=o.record!=='light';this.t=o.start??6*HOUR;this.from=this.t
  const S=cfg.seed*7919
  this.rng={demand:new Rng(S+1),event:new Rng(S+2),crew:new Rng(S+3),travel:new Rng(S+4),weather:new Rng(S+5),release:new Rng(S+6)}
  this.heap=[];this.n=0;this.tasks=new Map();this.taskN=0;this.missionN=0;this.caseN=0
  this.waiting=[];this.cases=[];this.library=[];this.feed=[];this.reports=[];this.scenarioIndex=Object.fromEntries(caseIds.map(k=>[k,o.scenarioStart??17]));this.burst=0
  this.versions=[{id:versionName(0),rules:{...firstRules,...(o.rules??{})},t:this.t,state:'full',share:1,notes:['First version'],defect:null,asks:1,pace:1,stats:stat(),check:hash(JSON.stringify(firstRules))}]
  this.live=0;this.grounded=new Set()
  this.k={first:{red:[],amber:[]},wait:[],orient:[],work:[],silent:[],wrong:0,wrongP:0,veto:0,released:0,done:{taxi:0,bot:0,humanoid:0},cancelled:{},pickup:[],contacts:0,near:0,critical:0,events:{},severity:{},km:0,hours:0,mrc:0,refused:0,alone:0,asked:0,late:0,talkFirst:[]}
  this.weather={kind:cfg.weather==='auto'?'clear':cfg.weather,plan:null}
  this.systems=[];for(const kind in kinds)for(let i=0;i<cfg[kinds[kind].count];i++)this.systems.push(this.system(kind,i))
  this.byId=new Map(this.systems.map(s=>[s.id,s]))
  // who is free, for each kind: big fleets would spend all their time looking for it
  this.order=new Map(this.systems.map((s,i)=>[s,i]));this.idle={};this.ofKind={};for(const kind in kinds){this.ofKind[kind]=this.systems.filter(s=>s.kind===kind);this.idle[kind]=new Set(this.ofKind[kind].filter(s=>s.state==='free'||s.state==='parking'))}
  this.crew=Array.from({length:cfg.operators},(_,i)=>this.operator(i))
  this.group()
  this.mover=o.mover?.(this)??new FastMover(this)
  for(const s of this.systems)this.begin(s,o.ready,o.rolling)
  for(const kind in kinds)if(cfg[kinds[kind].count])this.at(this.rng.demand.exp(this.lambda(kind)||1/600),'reserve',null,kind)
  if(cfg.weather==='auto')this.at(HOUR*(1+3*this.rng.weather.u()),'forecast',null)
  this.at(300,'plan',null);this.at(cfg.releaseDays*DAY,'release',null);this.at(cfg.breaks*60,'relief',null)
 }
 // ------------------------------------------------------------ small helpers
 at(dt,act,s,x=null){
  const e={t:this.t+max(0,dt),n:this.n++,act,s:s?.id??null,seq:s?.seq??0,x},h=this.heap;let i=h.length;h.push(e)
  while(i>0){const p=i-1>>1;if(h[p].t<e.t||(h[p].t===e.t&&h[p].n<e.n))break;h[i]=h[p];i=p}h[i]=e;return e
 }
 pop(){
  const h=this.heap,top=h[0],e=h.pop();if(h.length){let i=0;for(;;){let c=2*i+1;if(c>=h.length)break;if(c+1<h.length&&(h[c+1].t<h[c].t||(h[c+1].t===h[c].t&&h[c+1].n<h[c].n)))c++;if(e.t<h[c].t||(e.t===h[c].t&&e.n<h[c].n))break;h[i]=h[c];i=c}h[i]=e}return top
 }
 advance(t,budget=Infinity){
  let n=0
  while(this.heap.length&&this.heap[0].t<=t&&n<budget){
   const e=this.pop();this.t=e.t;n++
   const s=e.s?this.byId.get(e.s):null
   if(s&&e.seq!==s.seq&&!sticky.has(e.act))continue
   this['on_'+e.act](s,e.x)
  }
  if(n<budget)this.t=max(this.t,t)
  return n
 }
 get hour(){return this.t%DAY/HOUR}
 get light(){const h=this.hour;return h>6.5&&h<19.5}
 context(){const w=this.weather.kind;return {day:this.light,rain:w==='rain'||w==='storm',fog:w==='fog',snow:w==='snow',storm:w==='storm'}}
 lambda(kind){const n=this.systems.filter(s=>s.kind===kind&&s.service).length;return n*this.config[kinds[kind].demand]*day[kind][floor(this.hour)%24]/HOUR}
 say(level,text,s=null,x={}){this.feed.push({t:this.t,level,text,sys:s?.id??null,...x});if(this.feed.length>(this.full?1500:60))this.feed.splice(0,this.full?500:30)}
 stamp(s,code,x=null){
  if(!this.full)return
  const [lat,lon]=geo(s.x,s.z),e=[round(this.t),code,+lat.toFixed(5),+lon.toFixed(5),x];s.record.push(e);if(s.record.length>240)s.record.splice(0,60)
 }
 // ------------------------------------------------------------ systems
 system(kind,i){
  const q=kinds[kind],T=kindTown(this.town,kind),r=this.rng.travel,p=T.stops[T.depot]
  return {id:q.code+'-'+String(i+1).padStart(2,'0'),kind,index:i,state:'depot',seq:0,service:false,soc:.55+.45*r.u(),km:0,hours:0,total:floor(r.range(800,24000)),place:T.depot,x:p.x,z:p.z,version:0,operator:null,look:-1e9,mission:null,leg:null,fate:r.exp(1),
   checked:-1e9,inspected:this.t-r.range(0,80)*DAY,silent:null,degraded:null,link:true,locked:null,event:null,since:this.t,moving:0,record:[],vin:'TNT'+q.code+'0000'+hash(kind+i).toUpperCase(),use:0,actions:0,h1:kind==='humanoid'&&i%2===1}
 }
 set(s,state){
  const dt=this.t-s.since
  if(s.moving){s.moving=0}
  if(s.service){s.hours+=dt/HOUR;this.k.hours+=dt/HOUR;s.soc=max(.02,s.soc-dt/HOUR*kinds[s.kind].idle/kinds[s.kind].battery)}
  s.state=state;s.since=this.t;s.seq++;const idle=this.idle[s.kind];if(state==='free'||state==='parking')idle.add(s);else idle.delete(s)
 }
 /** Out of service. The time until now still counts. */
 out(s){if(s.service){this.set(s,s.state);s.service=false}}
 // In the morning the check team signs one system after the other. A big fleet has more teams, so that all are ready within an hour.
 // rolling: the center has been working for days, the daily checks are spread evenly over the day.
 begin(s,ready,rolling){s.seq++;const many=this.config[kinds[s.kind].count];if(ready){s.checked=this.t-(rolling?(s.index+.5)/many*21*HOUR:0);s.sign={t:this.t,by:'Check team',ok:true};this.enter(s)}else{this.set(s,'check');this.at((s.index*min(1.5,45/many)+kinds[s.kind].check)*60,'checked',s)}}
 on_checked(s){
  s.checked=this.t;s.use++
  const bad=this.rng.event.u()<.006||!!s.silent
  s.sign={t:this.t,by:'Check team '+(1+s.index%3),ok:!bad};this.stamp(s,bad?'daily check: defect':'daily check: passed')
  if(s.silent){this.found(s,'daily check')}
  if(bad){this.toWorkshop(s,2*HOUR,'Defect found in the daily check');return}
  this.enter(s)
 }
 // Into service only with a signed check, a free place in a group and a software that is allowed.
 enter(s){
  const v=this.versions[s.version]
  if(this.grounded.has(v.id)){this.set(s,'grounded');return}
  if(!s.operator){this.set(s,'spare');s.service=false;return}
  this.set(s,'free');s.service=true;s.home=true;this.next(s)
 }
 group(){
  // Each operator gets up to config.group systems, mixed evenly over the kinds; the others wait as spare.
  const cap=this.config.group,list=[...this.systems].sort((a,b)=>a.index-b.index||(a.kind<b.kind?-1:1));let i=0
  for(const o of this.crew)o.group=[]
  for(const s of this.systems)s.operator=null
  for(const s of list){for(let k=0;k<this.crew.length;k++){const o=this.crew[(i+k)%this.crew.length];if(o.group.length<cap){o.group.push(s.id);s.operator=o.id;i=(i+k+1)%this.crew.length;break}}}
  this.spare=list.filter(s=>!s.operator).length
 }
 // ------------------------------------------------------------ missions
 on_reserve(_,kind){
  this.at(this.rng.demand.exp(this.lambda(kind)||1/600),'reserve',null,kind)
  if(!this.ofKind[kind].some(s=>s.service))return
  this.reserve(kind)
 }
 reserve(kind,from=null,to=null,who=null){
  const r=this.rng.demand,T=kindTown(this.town,kind),n=T.stops.length
  from??=r.int(n);if(to==null)do to=r.int(n);while(to===from)
  if(from===to||!T.stops[from]||!T.stops[to])return {ok:false,why:'A and B must be two different places'}
  const m={id:kinds[kind].code+'M-'+String(++this.missionN).padStart(4,'0'),kind,from,to,t:this.t,state:'waiting',sys:null,guest:who??(kind==='bot'?r.pick(goods):r.pick(guests)),party:kind==='taxi'?1+floor(r.u()**2*3.4):0,times:{}}
  if(this.weather.kind==='storm'&&kind!=='humanoid'||this.weather.hold){m.state='refused';this.refuse(m,'weather');return {ok:false,why:'Weather outside the allowed range',mission:m}}
  this.waiting.push(m);this.at(25*60,'giveup',null,m);this.assign();return {ok:true,mission:m}
 }
 refuse(m,why){m.end=why;this.k.cancelled[why]=(this.k.cancelled[why]??0)+1}
 on_giveup(_,m){const i=this.waiting.indexOf(m);if(i<0)return;this.waiting.splice(i,1);m.state='refused';this.refuse(m,'no free system')}
 assign(){
  for(let i=0;i<this.waiting.length;i++){
   const m=this.waiting[i],T=kindTown(this.town,m.kind);let best=null,cost=1e9
   for(const s of this.idle[m.kind]){
    if(!s.service||s.mission||s.soc<kinds[s.kind].reserve+.08||s.locked)continue
    // equal distance: the one with the lower number
    const d=T.dist[s.place][m.from];if(d<cost||d===cost&&best&&this.order.get(s)<this.order.get(best)){cost=d;best=s}
   }
   if(!best)continue
   this.waiting.splice(i--,1);this.give(best,m)
  }
 }
 give(s,m){
  s.seq++;m.sys=s.id;m.state='assigned';m.times.assigned=this.t;s.mission=m;s.home=false;this.mover.stop?.(s);this.set(s,'confirm')
  if(this.config.confirm)this.raise(s,'confirm',{mission:m.id});else this.confirmed(s)
 }
 confirmed(s){
  const m=s.mission;if(!m)return
  m.times.confirmed=this.t;s.use++;this.stamp(s,'activated',m.id);this.stage(s,'toStart',m.from)
 }
 stage(s,stage,to){
  const T=kindTown(this.town,s.kind);s.stage=stage;this.set(s,stage)
  // in the world a system can be under way although no order moves it, for example to a parking space: then it first has to come back
  const dist=T.dist[s.place][to]||(this.mover.away?.(s,to)??0),v=this.versions[s.version]
  if(!dist){this.on_arrive(s,true);return}
  s.leg={from:s.place,to,dist,done:0,time:(T.time[s.place][to]||dist/(s.kind==='taxi'?5:1.2))*(T.pace?.[s.kind]??1)*this.slow(s)*this.rng.travel.lognormal(1,T.spread??.1),start:this.t};this.travel(s);void v
 }
 slow(s){const w=this.weather.kind,r=this.versions[s.version].rules;return (w==='rain'?1+(1-r.wet)*.8+.05:w==='snow'?1.45:w==='fog'?1.25:1)*(s.degraded?1.25:1)*this.versions[s.version].pace}
 travel(s){s.moving=1;s.moved=this.t;this.mover.go(s)}
 // distance driven since the last call, for kilometres and battery
 drove(s,m){const q=kinds[s.kind],km=m/1000;s.leg.done+=m;s.km+=km;this.k.km+=km;this.kkm??={taxi:0,bot:0,humanoid:0};this.kkm[s.kind]+=km;const st=this.versions[s.version].stats;st.km+=km;s.soc=max(.02,s.soc-km*q.km/q.battery);s.fate-=km*(s.lam??0)}
 on_arrive(s,here=false){
  if(!here){if(this.mover instanceof FastMover)this.drove(s,s.leg.dist-s.leg.done);s.place=s.leg.to;const T=kindTown(this.town,s.kind),p=T.stops[s.place];s.x=p.x;s.z=p.z;s.leg=null;s.moving=0;s.resume=null}
  const m=s.mission,r=this.rng.travel
  if(s.stage==='toStart'){
   m.times.there=this.t;if(s.kind==='taxi')this.k.pickup.push(this.t-m.t)
   this.set(s,s.kind==='taxi'?'boarding':s.kind==='bot'?'loading':'ready')
   const d=r.lognormal(s.kind==='taxi'?34:s.kind==='bot'?40:4,.3);s.until=this.t+d;this.at(d,'boarded',s)
  }else if(s.stage==='trip'){
   this.set(s,s.kind==='taxi'?'leaving':s.kind==='bot'?'handover':'arrived')
   const d=r.lognormal(s.kind==='taxi'?20:s.kind==='bot'?45:4,.3);s.until=this.t+d;this.at(d,'left',s)
  }else{this.stamp(s,'parked');this.set(s,'free');s.home=s.place===kindTown(this.town,s.kind).depot;this.next(s)}
 }
 on_boarded(s){
  const m=s.mission;m.times.board=this.t
  const e=this.tripEvent(s,['belt','door','absent'].filter(k=>k!=='absent'))
  if(e){this.happen(s,e,()=>0);s.resume='boarded2';return}
  this.on_boarded2(s)
 }
 on_boarded2(s){const m=s.mission;if(!m){this.next(s);return}this.stamp(s,'trip starts',m.id);s.fateTrip=this.tripEvent(s,['wish','medical']);this.stage(s,'trip',m.to)}
 tripEvent(s,list){for(const k of list){const e=events[k],p=(e.trip?.[s.kind]??0)*this.config.stress;if(p&&this.rng.event.u()<p)return k}return null}
 on_left(s){
  const e=this.tripEvent(s,['absent','lost']);if(e==='absent'){this.happen(s,e);s.resume='left2';return}
  if(e==='lost')this.happen(s,e);this.on_left2(s)
 }
 on_left2(s){
  const m=s.mission;if(m){m.times.end=this.t;m.state='done';this.k.done[s.kind]++;s.mission=null;s.actions++}
  this.set(s,'free');this.next(s)
 }
 // What does a free system do? Charger, daily check, workshop date, order of the plan, parking space.
 next(s){
  const T=kindTown(this.town,s.kind),q=kinds[s.kind]
  if(s.mission||s.locked)return
  const due=this.t-s.checked>22*HOUR||this.t-s.inspected>89*DAY,low=s.soc<.3||(s.soc<.55&&this.hour>1&&this.hour<5),update=s.update!=null&&s.update!==s.version,home=due||low||s.degraded||update||this.weather.hold
  if(home&&s.place!==T.depot){s.stage='home';this.stage(s,'home',T.depot);return}
  if(home){
   if(due)this.out(s)
   if(update){this.set(s,'update');this.at(6*60,'updated',s);return}
   if(this.t-s.inspected>89*DAY){this.toWorkshop(s,3*HOUR,'Full inspection after 90 days');s.inspected=this.t;return}
   if(s.degraded){this.set(s,'cleaning');this.at(8*60,'cleaned',s);return}
   if(due){this.set(s,'check');this.at(q.check*60,'checked',s);return}
   if(low){this.set(s,'charging');this.at((.95-s.soc)*q.battery/q.charge*HOUR+60,'charged',s);return}
  }
  this.assign();if(s.mission)return
  if(s.state!=='free')return
  // The nearest free parking space is close to every stop; after a while the system goes where the demand is.
  this.at(s.kind==='taxi'?this.rng.travel.range(500,1500):900,'rest',s)
 }
 on_rest(s){if(s.state==='free'&&!s.mission){if(this.rng.travel.u()<.4&&!s.home){s.stage='home';this.stage(s,'home',kindTown(this.town,s.kind).depot)}else this.next(s)}}
 on_charged(s){s.soc=.95;this.set(s,'free');this.next(s)}
 on_cleaned(s){s.degraded=null;this.stamp(s,'sensors cleaned');this.set(s,'free');this.next(s)}
 on_updated(s){s.version=s.update;s.update=null;this.stamp(s,'software '+this.versions[s.version].id);this.set(s,'free');this.enter(s)}
 toWorkshop(s,time,why){s.seq++;this.out(s);s.home=true;const T=kindTown(this.town,s.kind);s.place=T.depot;s.x=T.stops[T.depot].x;s.z=T.stops[T.depot].z;s.leg=null;if(s.mission){this.lose(s,why)}this.set(s,'workshop');s.why=why;this.say('info',why,s);this.at(time*this.rng.travel.range(.7,1.5),'repaired',s)}
 /** A system that cannot free itself after several answers of the operator: the service team brings it back. */
 fetch(s,why){this.k.teams=(this.k.teams??0)+1;this.k.fetched=(this.k.fetched??0)+1;this.toWorkshop(s,.4*HOUR,why)}
 on_repaired(s){s.silent=null;s.degraded=null;s.locked=null;s.why=null;this.stamp(s,'repair signed');this.set(s,'check');this.at(kinds[s.kind].check*60,'checked',s)}
 lose(s,why){const m=s.mission;if(!m)return;m.state='ended early';this.refuse(m,why);s.mission=null}
 // ------------------------------------------------------------ hazards
 hazard(s){
  const c=this.context();let sum=0;const w=[]
  for(const k in events){const e=events[k],r=e.km?.[s.kind];if(!r)continue;const q=r*(e.w?.(c)??1)*(e.burst?1+this.burst*exp(-(this.t-(this.burstT??0))/900):1)*(k==='critical'?(s.silent?5:1)*(s.degraded?1.5:1):1)*(k==='question'?this.versions[s.version].asks:1)*this.config.stress;sum+=q;w.push([k,q])}
  s.lam=sum;s.w=w;return sum
 }
 on_hazard(s){if(this.mover instanceof FastMover)this.drove(s,s.leg.next);this.meet(s)}
 meet(s){
  s.fate=this.rng.event.exp(1);let k
  if(s.fateTrip&&s.stage==='trip'){k=s.fateTrip;s.fateTrip=null}else k=this.rng.event.weighted(s.w??(this.hazard(s),s.w),q=>q[1])[0]
  s.moving=0;s.resume='travel'
  if(events[k].critical)this.critical(s);else this.happen(s,k)
  // One blocked road raises the risk only in its own part of town: a fleet above 26 systems drives in a larger town.
  if(events[k].burst){this.burst=min(6,this.burst*exp(-(this.t-(this.burstT??this.t))/900)+1.5*min(1,26/this.systems.length));this.burstT=this.t}
 }
 go(s){ // continue after an event
  s.event=null;const r=s.resume;s.resume=null
  if(r==='boarded2')this.on_boarded2(s);else if(r==='left2')this.on_left2(s)
  else if(r==='travel'&&s.leg){this.set(s,s.stage);this.travel(s)}
  else{this.set(s,'free');this.next(s)}
 }
 happen(s,k,x=null){
  const e=events[k],r=this.rng.event;this.k.events[k]=(this.k.events[k]??0)+1
  const ev=s.event={id:'E'+(++this.eventN||(this.eventN=1)),k,t:this.t,sys:s.id,state:'open',version:this.versions[s.version].id};void x
  this.versions[s.version].stats.events++
  if(e.stamp)this.stamp(s,e.stamp)
  if(!e.holds){ // goes on while somebody looks at it
   s.event=null
   if(k==='dirt'){s.degraded='dirty sensor';this.report('failure',s,ev)}
   this.raise(s,e.task,{ev});if(s.resume==='travel'&&s.leg){s.resume=null;this.travel(s)}return ev
  }
  s.seq++;this.set(s,e.mrc?'mrc':'asks')
  if(e.mrc){s.locked='cause';this.k.mrc++;this.stamp(s,'safe stop reached',e.name);this.mover.hold?.(s,'mrc')}else this.mover.hold?.(s,k)
  // Many questions are solved before a person answers (Waymo, Cruise).
  if(e.self&&r.u()<e.self[0]){ev.self=this.t+r.lognormal(e.self[1],.6);this.at(ev.self-this.t,'alone',s,ev)}
  if(e.task)this.raise(s,e.task,{ev})
  if(e.reserve)this.at(e.reserve,'late',s,ev)
  if(e.report)this.report(e.report,s,ev)
  this.say(e.mrc||e.red?'red':'amber',e.name,s,{ev:ev.id});return ev
 }
 on_alone(s,ev){
  if(ev.state!=='open'||ev.busy)return
  ev.state='alone';this.k.alone++;const t=ev.task&&this.tasks.get(ev.task);if(t)this.drop(t);this.go(s)
 }
 // No answer in time: the system chooses the safe stop by itself (§ 1e (2) no. 3 StVG).
 on_late(s,ev){if(ev.state!=='open'||ev.busy)return;this.k.late++;const t=ev.task&&this.tasks.get(ev.task);if(t)this.drop(t);ev.state='late';this.happen(s,'fault')}
 // ------------------------------------------------------------ critical moments
 pickCase(s){
  const c=this.context(),r=this.rng.event,cfg=this.config,list=caseIds.filter(k=>cases[k].who===s.kind),sum=cfg.mixRandom+cfg.mixSystematic+cfg.mixHunt||1,u=r.u()*sum
  const near=this.library.filter(q=>cases[q.scenario].who===s.kind)
  let id,p,from
  if(u<cfg.mixHunt&&near.length){const q=near[near.length-1-floor(r.u()**1.5*min(near.length,60))];id=q.scenario;p=point(id,unit(id,q.p).map(v=>max(0,min(1,v+.12*r.normal()))));from='hunt'}
  else{id=r.weighted(list,k=>cases[k].weight(c));const n=Object.keys(cases[id].p).length
   if(u<cfg.mixHunt+cfg.mixSystematic){const i=++this.scenarioIndex[id];p=point(id,Array.from({length:n},(_,j)=>halton(i,j)));from='systematic'}
   else{p=point(id,Array.from({length:n},()=>r.u()));from='random'}}
  if('grip' in p&&id!=='slip'&&from!=='systematic'){const [a,b]=weathers[this.weather.kind].grip;p.grip=+max(cases[id].p.grip.range[0],a+(b-a)*r.u()).toFixed(2)}
  if((s.silent||s.degraded)&&'view' in p&&id!=='turn'&&id!=='red')p.view=+max(cases[id].p.view.range[0],p.view*.55).toFixed(2)
  return {id,p,from}
 }
 critical(s,forced=null){
  if(!forced&&this.mover.stage?.(s))return null // in the world the moment is played on the road first
  const {id,p,from}=forced??this.pickCase(s),v=this.versions[s.version],q=play(id,p,v.rules,{series:false});this.k.critical++;v.stats.critical++
  const sev=severity(id,q),c={id:'C-'+String(++this.caseN).padStart(4,'0'),t:this.t,sys:s.id,kind:s.kind,scenario:id,p,from,version:v.id,rules:v.rules,hit:q.hit&&{t:q.hit.t,v:q.hit.v,side:q.hit.side,place:q.hit.place},kmh:+q.v.toFixed(1),gap:+q.gap.toFixed(2),ttc:q.ttc===Infinity?null:+q.ttc.toFixed(2),dec:+q.dec.toFixed(1),harm:q.harm,severity:sev,near:q.near,active:true,stage:s.stage??s.state,mission:s.mission?.id??null,passengers:s.kind==='taxi'&&['trip','leaving'].includes(s.stage)?s.mission?.party??0:0,weather:this.weather.kind,light:this.light,x:s.x,z:s.z,silent:s.silent?.what??null,degraded:s.degraded}
  this.stamp(s,'emergency manoeuvre',c.id);s.resume??='travel'
  if(q.hit||q.near){c.data=this.thirteen(s,c);this.library.push(c);if(this.library.length>(this.full?900:500))this.library.splice(max(0,this.library.findIndex(q=>!q.hit)),1)} // when it is full, the oldest case without contact goes first
  if(q.hit){
   this.k.contacts++;v.stats.contacts++;v.stats.harm+=q.harm;this.k.severity[sev]=(this.k.severity[sev]??0)+1
   this.cases.push(c);c.state='open';s.seq++;s.locked=c.id;this.set(s,'contact');this.mover.hold?.(s,'contact',c)
   this.stamp(s,'collision',c.id);this.stamp(s,'safe stop reached','collision')
   c.critical=sev==='serious'||sev==='injury'||(cases[id].victim==='car'&&q.harm>.02)
   this.say('red','Contact: '+cases[id].name,s,{case:c.id});this.report(c.critical?'critical':'emergency',s,{id:c.id,k:'critical',t:this.t,version:v.id},c)
   this.raise(s,'contact',{case:c})
   return c
  }
  if(q.near){this.k.near++;v.stats.near++;this.report('emergency',s,{id:c.id,k:'critical',t:this.t,version:v.id},c);this.say('amber','Near miss: '+cases[id].name,s,{case:c.id})}
  if(!forced||s.leg)this.go(s)
  return c
 }
 // The 13 kinds of data of § 1g (1) StVG at an event.
 thirteen(s,c){
  const [lat,lon]=geo(s.x,s.z),w=weathers[this.weather.kind],r=this.rng.crew
  return {id:s.vin,place:[+lat.toFixed(5),+lon.toFixed(5),312],use:{count:s.use,active:true},released:s.releases??0,health:{software:c.version,silent:!!s.silent,degraded:s.degraded??'none'},weather:{temp:w.temp,lux:this.light?18000:12,rain:this.context().rain},
   net:{delay:round(60+90*r.u()/max(.1,this.config.link)),bandwidth:+(38*this.config.link+4).toFixed(0)},safety:{brake:'emergency',trigger:'driving system',belts:s.kind==='taxi'?'closed':'none'},acc:[-c.dec,0],speed:+(c.kmh/3.6).toFixed(2),lights:{head:!this.light,hazard:!!c.hit},power:s.kind==='taxi'?+(13.1+.4*s.soc).toFixed(1):+(24.5+3*s.soc).toFixed(1),commands:(s.commands??[]).slice(-4)}
 }
 // ------------------------------------------------------------ service events per hour: silent fault, link, attack
 on_plan(){
  const r=this.rng.event,dt=300,st=this.config.stress
  this.at(dt,'plan',null)
  for(const s of this.systems){
   if(!s.service||s.locked)continue
   if(!s.silent&&r.u()<events.silent.h[s.kind]*st*dt/HOUR){const what=r.pick(['camera slightly out of place','wheel sensor drifts','lidar loses points','clock of a sensor late']);s.silent={t:this.t,what};this.k.events.silent=(this.k.events.silent??0)+1;this.at(r.exp(1/(this.config.selfcheck?35:2700)),'auto',null,s.id)}
   if(r.u()<events.link.h[s.kind]*st*dt/HOUR*(1+12*(1-this.config.link)))this.linkLost(s)
   if(r.u()<events.attack.h[s.kind]*st*dt/HOUR){this.k.events.attack=(this.k.events.attack??0)+1;this.command({kind:'goal',sys:s.id,by:'unknown sender',sign:null})}
   if(this.weather.kind==='storm'&&s.kind!=='humanoid'&&s.moving&&!s.event&&r.u()<.5){s.seq++;s.resume='travel';this.mover.stop?.(s);if(this.mover instanceof FastMover)this.part(s);this.happen(s,'odd')}
  }
  for(const o of this.crew)if(!o.task)this.work(o)
  this.review(false)
 }
 // How far has a system come on its leg when something from outside stops it?
 part(s){if(!s.leg)return;const left=s.leg.dist-s.leg.done,m=min(left,(this.t-s.moved)*s.leg.dist/s.leg.time);this.drove(s,m);s.moving=0}
 on_auto(_,id){const s=this.byId.get(id);if(s?.silent)this.found(s,'cross check of the sensors')}
 found(s,by){this.k.silent.push([this.t-s.silent.t,by]);const what=s.silent.what;s.silent=null;s.degraded=what;this.report('failure',s,{id:'E'+(this.eventN=(this.eventN??0)+1),k:'silent',t:this.t,version:this.versions[s.version].id});this.say('amber',`Hidden fault found (${by}): ${what}`,s)}
 linkLost(s){
  const time=this.rng.event.lognormal(7,.9);this.k.events.link=(this.k.events.link??0)+1;s.link=false;this.stamp(s,'link lost')
  this.at(time,'linkBack',null,s.id)
  if(time>10&&s.moving&&!s.event){this.at(10,'linkStop',s)}
 }
 on_linkBack(_,id){const s=this.byId.get(id);s.link=true}
 on_linkStop(s){if(s.link||s.event||!s.moving)return;if(this.mover instanceof FastMover)this.part(s);this.mover.stop?.(s);s.resume='travel';this.report('comms',s,{id:'E'+(this.eventN=(this.eventN??0)+1),k:'link',t:this.t,version:this.versions[s.version].id});this.happen(s,'fault');s.event.why='link lost'}
 // ------------------------------------------------------------ weather
 on_forecast(){
  const r=this.rng.weather,w=weathers[this.weather.kind],list=Object.entries(w.next),next=r.weighted(list,q=>q[1])[0]
  this.weather.plan={kind:next,t:this.t+30*60};if(next==='storm'){this.weather.hold=true;
   // also the missions that still wait: else half of a busy fleet is on the road when the storm comes, and all ask at once
   for(const m of this.waiting.splice(0)){m.state='refused';this.refuse(m,'weather')}this.say('amber','Storm in 30 minutes: no new missions, systems drive home')}
  this.at(30*60,'weather',null,next)
 }
 on_weather(_,kind){this.weather={kind,plan:null,hold:kind==='storm'};if(kind==='storm'||kind==='snow')this.burst=max(this.burst,3),this.burstT=this.t;this.say('info','Weather: '+kind);const [a,b]=weathers[kind].h;this.at(max(600,this.rng.weather.range(a,b)*HOUR-30*60),'forecast',null);if(kind!=='storm')for(const s of this.systems)if(s.state==='free')this.next(s)}
 // ------------------------------------------------------------ operators
 operator(i){return {id:'O-'+(i+1),index:i,name:people[i%people.length],group:[],queue:[],task:null,free:this.t,since:this.t,busy:0,rounds:0,tasks:0,wrong:0,human:false,seq:0,shift:this.t,rest:this.t,recent:0,recentT:this.t,record:{degree:i%3?'Technician with 3 years of practice':'Degree in engineering',training:'2026-'+String(3+i%9).padStart(2,'0'),exam:'passed',licence:'B',points:0,valid:true}}}
 owner(s){return this.crew.find(o=>o.id===s.operator)??this.crew[0]}
 raise(s,kind,x={}){
  const q=tasks[kind],t={id:'Q'+(++this.taskN),kind,sys:s.id,t0:this.t,rank:q.rank,red:!!q.red,limit:q.limit,...x};this.tasks.set(t.id,t);if(x.ev)x.ev.task=t.id
  if(q.rank<=4)this.k.asked++
  let o=this.owner(s)
  if(this.config.teamwork==='pool'){const free=this.crew.filter(c=>c.record.valid).sort((a,b)=>this.load(a,t)-this.load(b,t)||(a.id===s.operator?-1:b.id===s.operator?1:a.index-b.index));o=free[0]}
  t.op=o.id;t.key=t.rank*1e9+t.t0;let i=o.queue.length;while(i>0&&o.queue[i-1].key>t.key)i--;o.queue.splice(i,0,t)
  if(!o.human)this.work(o)
  return t
 }
 // How long is the line in front of this request? A task that it may interrupt does not count.
 load(o,t){return (o.task&&!gives(o.task,t)?1:0)+o.queue.filter(q=>q.rank<=t.rank).length}
 drop(t){this.tasks.delete(t.id);const o=this.crew.find(c=>c.id===t.op);if(o.task===t){this.account(o);o.task=null;o.seq++;this.work(o)}else{const i=o.queue.indexOf(t);if(i>=0)o.queue.splice(i,1)}}
 account(o){const d=this.t-o.since;if(o.task){o.busy+=d;o.recent+=d}}
 tired(o){
  if(!this.config.tired)return 1
  const h=(this.t-o.rest)/HOUR,sh=(this.t-o.shift)/HOUR,hour=this.hour
  return 1+.05*h+.012*sh+(hour<5||hour>23?.08:0)
 }
 pressure(o){ // share of work in the last ten minutes or so
  const d=this.t-o.recentT;if(d>600){o.rate=o.recent/d;o.recent=0;o.recentT=this.t}return min(1,o.rate??0)
 }
 work(o){
  if(o.human)return
  const top=o.queue[0]
  if(o.task){
   // An important request interrupts paper work and rounds, not another request.
   if(!top||!gives(o.task,top))return
   const t=o.task;this.account(o);o.task=null;o.seq++
   if(t.kind!=='round'){t.left=max(1,t.until-this.t);t.key=t.rank*1e9+t.t0;let i=o.queue.length;while(i>0&&o.queue[i-1].key>t.key)i--;o.queue.splice(i,0,t)}
  }
  o.since=this.t
  if(!o.queue.length){this.round(o);return}
  const t=o.queue.shift(),q=tasks[t.kind],s=this.byId.get(t.sys),r=this.rng.crew,f=this.tired(o)/this.config.skill
  o.task=t;o.tasks+=t.left?0:1
  let orient,time
  if(t.left){orient=0;time=t.left+2}
  else{
   // Situation awareness fades: after five minutes without a look the operator starts almost from zero.
   const age=min(1e5,this.t-s.look),fresh=1-exp(-age/200)
   orient=(t.rank>=5?.8:q.red?r.lognormal(2.3+.8*fresh,.28):r.lognormal(2.4+4.4*fresh,.32))*f
   if(this.config.link<1)orient+=2*(1-this.config.link)
   time=r.lognormal(q.median,q.sigma)*f
   t.first=this.t-t.t0+orient
   if(t.rank<=4){this.k.wait.push(this.t-t.t0);this.k.orient.push(orient);this.k.work.push(time)
    if(q.red)this.k.first.red.push(t.first);else if(q.limit===30)this.k.first.amber.push(t.first)}
  }
  if(t.ev)t.ev.busy=true
  t.until=this.t+orient+time;t.started=this.t;this.at(orient+time,'done',null,[o.index,o.seq])
 }
 round(o){
  const R=this.config.rounds;if(!R||!o.group.length)return
  let best=null,age=-1;for(const id of o.group){const s=this.byId.get(id);if(!s.service)continue;const a=this.t-max(s.look,s.seen??-1e9);if(a>age){age=a;best=s}}
  if(!best)return
  if(age<R){if(!(o.wake>this.t)){o.wake=this.t+R-age+.01;this.at(R-age+.01,'wake',null,o.index)}return}
  const t={id:'R',kind:'round',sys:best.id,rank:9,t0:this.t},time=this.rng.crew.lognormal(tasks.round.median,tasks.round.sigma)*this.tired(o)/this.config.skill
  o.task=t;t.until=this.t+time;this.at(time,'done',null,[o.index,o.seq])
 }
 on_wake(_,i){const o=this.crew[i];o.wake=0;if(!o.task)this.work(o)}
 on_done(_,[i,seq]){const o=this.crew[i];if(o.seq!==seq||!o.task)return;const t=o.task;this.account(o);o.task=null;o.seq++;this.finish(o,t);if(!o.task)this.work(o)}
 finish(o,t,choice=null){
  const s=this.byId.get(t.sys),r=this.rng.crew,p=this.pressure(o);this.tasks.delete(t.id);s.look=this.t
  // Whoever looks at a system may see a hidden fault. Tired people and people under pressure see less.
  if(s.silent&&r.u()<(t.kind==='round'?.88:.5)/(this.tired(o)**1.2)){this.found(s,'operator '+o.name)}
  if(t.kind==='round'){o.rounds++;return}
  const ev=t.ev,e=ev&&events[ev.k]
  if(t.rank<=4)this.k.talkFirst.push(t.first??0)
  if(t.kind==='confirm'){if(s.mission?.id===t.mission)this.confirmed(s);return}
  if(t.kind==='note')return
  if(t.kind==='contact'){t.case.state='people safe';t.case.first=t.first;this.raise(s,'cause',{case:t.case});return}
  if(t.kind==='cause'){this.raise(s,'note',{});this.explained(s,t);return}
  if(!ev||ev.state!=='open'){return}
  ev.state='done';ev.op=o.name;ev.first=t.first;s.commands=[...(s.commands??[]).slice(-6),{t:round(this.t),by:o.id,kind:t.kind,for:e.name}]
  if(t.kind==='release'){
   this.k.released++;s.releases=(s.releases??0)+1
   const list=proposals[s.kind],n=choice??(r.u()<.62?0:r.u()<.6?2:1),safe=r.u()<list[n][1]
   // A person overlooks an unsafe proposal more often when tired, under pressure or bored.
   const miss=.05*(1+2.5*max(0,p-.6)/.4)*(p<.12?1.3:1)*this.tired(o)**2/this.config.skill,wrong=!safe&&(choice!=null||r.u()<miss*2)
   // For studies: the exact probability of a wrong release here, over all choices, instead of the one that chance made.
   if(choice==null)this.k.wrongP+=(.62*(1-list[0][1])+.152*(1-list[1][1])+.228*(1-list[2][1]))*min(1,miss*2)
   ev.choice=list[n][0];this.stamp(s,'remote intervention',ev.choice)
   if(wrong){o.wrong++;this.k.wrong++;if(r.u()<.97){this.k.veto++;ev.veto=true;this.stamp(s,'veto');this.say('amber','The system refuses the release: '+ev.choice,s);ev.state='open';ev.busy=false;s.event=ev;this.raise(s,'release',{ev});return}s.event=null;s.resume='travel';this.critical(s);return}
  }
  if(e.team&&r.u()<e.team){this.k.teams=(this.k.teams??0)+1;this.set(s,'team');this.at(r.range(8,22)*60,'team',s,e.then);if(e.mrc)this.raise(s,'cause',{ev});return}
  if(e.mrc){this.raise(s,'cause',{ev});return}
  this.after(s,e.then)
 }
 after(s,then){
  if(then==='go'){this.go(s);return}
  if(!s.event&&then==='go'){return}
  if(then==='service'){if(s.state==='mrc'||s.state==='team')this.toWorkshop(s,1.6*HOUR,'Repair after a safe stop');else if(s.event===null)return;return}
  if(then==='end'){this.lose(s,'ended by the guest');s.event=null;s.locked=null;s.resume=null;this.set(s,'free');if(s.leg){s.place=s.leg.done>s.leg.dist/2?s.leg.to:s.leg.from;s.leg=null}this.next(s);return}
  if(then==='home'){s.event=null;s.locked=null;this.lose(s,'weather');s.resume=null;if(s.leg){s.place=s.leg.done>s.leg.dist/2?s.leg.to:s.leg.from;s.leg=null}this.set(s,'free');this.next(s)}
 }
 on_team(s,then){if(s.locked==='cause'||events[s.event?.k]?.mrc){s.teamDone=true;if(s.explained)this.explained(s,{});return}this.after(s,then)}
 // The cause is written down. Only now may the system move again (§ 14 (3) AFGBV).
 explained(s,t){
  if(t.case){const c=t.case;c.state='in the incident room';c.cause=this.t;s.locked=null;s.event=null;const long=c.severity==='serious'?30:c.severity==='injury'?14:c.severity==='damage'?6:3;this.lose(s,'contact');this.toWorkshop(s,long*HOUR,'Check after '+c.id);this.at((4+20*this.rng.event.u())*HOUR,'analysed',null,c);return}
  if(s.state==='team'&&!s.teamDone){s.explained=true;return}
  s.explained=s.teamDone=false;s.locked=null;this.stamp(s,'cause written',events[s.event?.k]?.name);const e=events[s.event?.k];this.after(s,e?.then==='go'?'go':e?.then??'service')
 }
 on_analysed(_,c){c.state='closed';const r=this.reports.find(q=>q.case===c.id);if(r&&r.short&&!r.sent)r.sent=this.t}
 on_relief(){
  // A rested colleague takes the desk for the break: work goes on, the picture in the head is lost.
  this.at(this.config.breaks*60,'relief',null)
  for(const o of this.crew){o.rest=this.t;if(this.t-o.shift>8*HOUR-1){o.shift=this.t;o.shifts=(o.shifts??0)+1}for(const id of o.group){const s=this.byId.get(id);s.look=min(s.look,this.t-400);s.seen=this.t-this.rng.crew.u()*(this.config.rounds||0)}}
 }
 // ------------------------------------------------------------ reports of UN R185
 report(kind,s,ev,c=null){
  this.k.reports??={};this.k.reports[kind]=(this.k.reports[kind]??0)+1;if(!this.full&&!reportable[kind].short)return
  if(reportable[kind].short||this.full){const q=reportable[kind],r={id:'R-'+(this.reports.length+1),kind,t:this.t,sys:s.id,ev:ev.id,what:c?cases[c.scenario].name:events[ev.k].name,case:c?.id??null,version:ev.version,first:q.first?this.t+120:null,due:q.short?this.t+30*DAY:null,short:!!q.short,sent:null};this.reports.push(r);if(this.reports.length>4000)this.reports.splice(0,1000)}
 }
 // ------------------------------------------------------------ commands from outside: user, agent, attacker
 command(c){
  const s=c.sys&&this.byId.get(c.sys),no=(why)=>{this.k.refused++;return {ok:false,why}}
  if(!c.sign){if(s){this.report('cyber',s,{id:'E'+(this.eventN=(this.eventN??0)+1),k:'attack',t:this.t,version:this.versions[s.version].id});this.stamp(s,'command refused',c.by);this.say('red','Command without a valid signature refused',s)}return no('The signature is missing. The command was refused and written down')}
  if(['steer','brake','accelerate'].includes(c.kind))return no('Operators give goals and releases. Steering from outside is remote driving, another activity (StVFernLV)')
  if(s)s.commands=[...(s.commands??[]).slice(-6),{t:round(this.t),by:c.by,kind:c.kind}]
  if(c.kind==='off'){if(!s)return no('Which system?');if(s.state==='off')return no('It is already off');this.halt(s,'switched off by '+c.by);return {ok:true}}
  if(c.kind==='on'){if(!s)return no('Which system?');if(s.locked&&s.locked!=='off')return no('Locked: '+(s.locked==='cause'?'the cause of the stop is not written yet':'contact '+s.locked));if(this.grounded.has(this.versions[s.version].id))return no('This software version is grounded');if(s.state!=='off')return no('It is not off');s.locked=null;this.stamp(s,'activated');this.set(s,'free');s.service=true;this.next(s);return {ok:true}}
  if(c.kind==='ground'){const v=c.version??this.versions[this.live].id;if(!this.versions.some(q=>q.id===v))return no('Unknown version '+v);this.grounded.add(v);let n=0;for(const q of this.systems)if(this.versions[q.version].id===v&&q.service&&!q.locked){this.halt(q,'version '+v+' grounded');n++}this.say('red',`Version ${v} grounded: ${n} systems stop safely`);return {ok:true,count:n}}
  if(c.kind==='unground'){const v=c.version;if(!this.grounded.delete(v))return no('This version is not grounded');for(const q of this.systems)if(q.state==='off'&&q.why==='version '+v+' grounded'){q.locked=null;q.why=null;this.set(q,'free');q.service=true;this.next(q)}else if(q.state==='grounded')this.enter(q);return {ok:true}}
  if(c.kind==='goal'){if(!s)return no('Which system?');const from=c.from??s.place,q=this.reserve(s.kind,from,c.to,c.guest);return q.ok?{ok:true,mission:q.mission.id}:no(q.why)}
  if(c.kind==='answer'){const o=this.crew.find(q=>q.human)??null,t=this.tasks.get(c.task);if(!t)return no('This request is closed');if(!o||t.op!==o.id)return no('Take the desk first');o.queue=o.queue.filter(q=>q!==t);t.first=this.t-t.t0;const q=tasks[t.kind];if(q.red)this.k.first.red.push(t.first);else if(q.limit===30)this.k.first.amber.push(t.first);this.finish(o,t,c.choice??null);return {ok:true}}
  // For tests and drills: an event or a critical moment at a chosen system. It is marked as injected and does not count as natural.
  if(c.kind==='inject'){
   if(!s)return no('Which system?');if(!s.service||s.locked||s.event)return no(s.id+' is not free for an event now')
   if(c.event){const e=events[c.event];if(!e||e.critical||!(e.who??[]).includes(s.kind))return no('No such event for this kind of system');if(!s.moving&&!s.leg)return no(s.id+' does not drive now');this.k.injected=(this.k.injected??0)+1
    if(c.event==='silent'){s.silent={t:this.t,what:'injected fault'};return {ok:true}}if(c.event==='link'){this.linkLost(s);return {ok:true}}if(c.event==='attack')return this.command({kind:'goal',sys:s.id,by:'unknown sender',sign:null})
    if(this.mover instanceof FastMover)this.part(s);s.resume=s.leg?'travel':s.resume;s.moving=0;this.happen(s,c.event);return {ok:true}}
   const id=c.scenario;if(!cases[id]||cases[id].who!==s.kind)return no('No such scenario for this kind of system');if(!s.leg&&!this.mover.stages?.has(id))return no(s.id+' does not drive now');const q={id,p:{...point(id,Object.keys(cases[id].p).map(()=>.5)),...(c.p??{})},from:'injected'};this.k.injected=(this.k.injected??0)+1
   if(this.mover.stage&&this.mover.stages?.has(id)){if(this.mover.stage(s,q))return {ok:true};s.armed={q,until:this.t+240};this.at(.5,'armed',s);return {ok:true,waits:true}}
   s.seq++;if(this.mover instanceof FastMover)this.part(s);const r=this.critical(s,q);return {ok:true,case:r?.id}
  }
  return no('Unknown command '+c.kind)
 }
 /** An injected moment waits for a free piece of road. */
 on_armed(s){const a=s.armed;if(!a)return;if(!s.service||s.locked||this.t>a.until){s.armed=null;this.say('info','The test event found no free place',s);return}if(s.leg&&s.moving&&!s.event&&this.mover.stage(s,a.q)){s.armed=null;return}this.at(.5,'armed',s)}
 halt(s,why){if(s.moving){if(this.mover instanceof FastMover)this.part(s);this.mover.stop?.(s)}s.seq++;if(s.event){s.event.state='closed';const t=this.tasks.get(s.event.task);if(t)this.drop(t);s.event=null}this.lose(s,'switched off');if(s.leg){s.place=s.leg.done>s.leg.dist/2?s.leg.to:s.leg.from;s.leg=null}this.set(s,'off');s.service=false;s.locked='off';s.why=why;this.k.mrc++;this.stamp(s,'remote termination',why);this.stamp(s,'safe stop reached',why)}
 desk(i,human){const o=this.crew[i];if(!o)return false;for(const q of this.crew){q.human=false}o.human=human;if(human){if(o.task){this.account(o);if(o.task.kind!=='round')o.queue.unshift(o.task);o.task=null;o.seq++}}for(const q of this.crew)if(!q.human)this.work(q);return true}
 // ------------------------------------------------------------ software
 on_release(){this.at(this.config.releaseDays*DAY,'release',null);if(this.config.learn)release(this)}
 on_rollout(_,x){
  const v=this.versions[x.v];if(v.state==='withdrawn')return
  v.share=x.share;v.state=x.share<1?'rollout':'full';const n=ceil(this.systems.length*x.share);if(x.share===1){this.versions[this.live].ended=this.t;this.live=x.v}
  this.systems.forEach((s,i)=>{if((i*7)%this.systems.length<n||x.share===1){s.update=x.v;if(s.state==='free')this.next(s)}})
  this.say('info',`Software ${v.id}: ${round(100*x.share)} % of the fleet`)
 }
 // Watch the new version against the old one; come back when it is worse.
 review(){
  const v=this.versions.at(-1);if(v.state!=='rollout')return
  const old=this.versions[this.live].stats,a=v.stats,rate=s=>s.km>30?s.events/s.km:null,x=rate(a),y=rate(old)
  if(x!=null&&y!=null&&a.events>12&&x>y*1.6+2*Math.sqrt(a.events)/a.km){v.state='withdrawn';v.why=`${(x/y).toFixed(1)} times as many requests as ${this.versions[this.live].id}`;for(const s of this.systems)if(s.version===this.versions.length-1||s.update===this.versions.length-1){s.update=this.live;if(s.state==='free')this.next(s)}this.say('red',`Software ${v.id} withdrawn: ${v.why}`)}
 }
 // ------------------------------------------------------------ numbers
 numbers(){
  const k=this.k,T=this.t-this.from,q=(l,p)=>l.length?+quantile(l,p).toFixed(1):null,ok=(l,s)=>l.length?l.filter(v=>v<=s).length/l.length:null
  const busy=this.crew.map(o=>(o.busy+(o.task?this.t-o.since:0))/T)
  return {time:T,services:this.systems.filter(s=>s.service).length,done:k.done,cancelled:k.cancelled,open:this.waiting.length,km:+k.km.toFixed(1),hours:+k.hours.toFixed(1),busy,red:{n:k.first.red.length,ok:ok(k.first.red,10),p95:q(k.first.red,.95)},amber:{n:k.first.amber.length,ok:ok(k.first.amber,30),p95:q(k.first.amber,.95)},
   wrong:k.released?k.wrong/k.released:0,released:k.released,veto:k.veto,silent:{n:k.silent.length,ok:ok(k.silent.map(q=>q[0]),120),p90:q(k.silent.map(q=>q[0]),.9)},pickup:q(k.pickup,.5),pickup90:q(k.pickup,.9),contacts:k.contacts,near:k.near,critical:k.critical,severity:k.severity,mrc:k.mrc,refused:k.refused,alone:k.alone,asked:k.asked,late:k.late,events:k.events,reports:k.reports??{},
   parts:{wait:mean(k.wait),orient:mean(k.orient),work:mean(k.work)}}
 }
 checksum(){return hash(JSON.stringify([this.t,this.n,this.missionN,this.k.km.toFixed(6),this.k.contacts,this.k.near,this.k.done,this.k.first.red.length,this.systems.map(s=>[s.state,s.km.toFixed(5),s.soc.toFixed(5),s.version]),this.crew.map(o=>o.busy.toFixed(3))]))}
}
const sticky=new Set(['team','armed'])
// Does the running task give way? Paper work and rounds do for every request, finding a cause and talking only for a red one.
const gives=(now,t)=>now.rank>=5&&t.rank<=4||!!t.red&&!now.red&&now.rank>=4
const mean=l=>l.length?+(l.reduce((a,b)=>a+b,0)/l.length).toFixed(2):null
export function stat(){return {km:0,events:0,critical:0,contacts:0,near:0,harm:0}}
/** Chain of check sums over the stamps of a system: a later change of one entry breaks every following sum. */
export function chain(record,start='TanitSim'){let h=sha256(start);return record.map(e=>h=sha256(h+JSON.stringify(e)))}
