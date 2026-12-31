// Sites on an OpenDRIVE network: the TaniWorld ring and maps from the editor.
// Own ground, traffic and pilots. Shares the clock and the ego with sim.js.
import {beyond} from './ingo.js'
import {makeRig,straight} from './heavies.js'
import {mixedAt,groundOf,MID as BED} from './mixed.js'
import {news,stepSigns,dress,legal,legalAhead,openFor,shut,advised} from './matrix.js'
import {compile,crossSection,drivable} from './net.js'
import {ring,trailRoads} from './ring.js'
import {terrain,carve} from './land.js'
import {decorate} from './decor.js'
import {opsWorld} from './ops-site.js'
import {signage} from './signage.js'
import {clearSight} from './signal-plan.js'
import {undergrowth,streetPlaces} from './nature-places.js'
import {startBody,stepBody,read,touch,strike,dent,slide,spec,G} from './body.js'
import {egoSize,wheelbase,rearOffset} from './catalog.js'
import {giveWay,slim,onPath,beside,inLine,prepare,populate,moveCars,moveWalkers,extend,nearestThreat,gate,bend,massOf,knock,size,draw} from './traffic.js'
import {racingLine,racePilot,driftPilot} from './race.js'
import {trailPilot} from './offroad.js'
import {parkPilot,approach} from './kerb-park.js'
import {tripSpeed,trackTrip} from './route-track.js'
import {isReal,realWorld,realZones,realGround,startReal,realTraffic,replayEgo,takeOver,steerAround,filmedWay,redLines,oncoming,kerbRoom} from './real-world.js'
const {sin,cos,abs,min,max,hypot,sqrt,atan2,atan,tan,PI,floor,sign}=Math
const clamp=(v,l,h)=>max(l,min(h,v)),wrap=a=>atan2(sin(a),cos(a))
export const siteZones=[
 {name:'Little Germany',site:'ring',from:['Hauptstraße',1,40],tag:'Town square · Half-timbered houses',scenario:true,region:'de'},
 {name:'Little America',site:'ring',from:['Main St',-1,60,-2],tag:'Grid · Four-way stops, brick blocks',scenario:true,region:'us'},
 {name:'Little China',site:'ring',from:['中山大道',-1,60,-3],tag:'Boulevard · Neon, bike lanes',scenario:true,region:'cn'},
 {name:'Ring Motorway',site:'ring',from:['Ring outer 1',1,30,-2],tag:'Three lanes · Merges and exits',scenario:true,region:'ring',speed:25},
 {name:'Service Area',site:'ring',from:['Service exit',1,20],tag:'Petrol station · Parking bays',scenario:true,region:'service',speed:12},
 {name:'NCAP City',site:'ring',from:['Test gate',-1,110],tag:'Proving ground · All safety scenarios',scenario:true,region:'ncap',quiet:true},
 {name:'Tanit Ring',site:'ring',from:['Tanit Ring',1,2520],tag:'Race track · Racing and drifting',scenario:true,region:'race',quiet:true},
 {name:'Off-road Park',site:'ring',from:['Forest trail',1,24],tag:'Hills, mud and rock · Trail driving',scenario:true,region:'offroad',quiet:true},
 {name:'My Map',site:'map',tag:'OpenDRIVE map from the scenario editor',scenario:true,region:'map'},
 {name:'TanitRLGym',site:'ring',from:['Gym access',1,6],tag:'Robot hall · 320 learning drivers',scenario:true,region:'gym',speed:5},
 ...realZones,
 // The large map of build 0.120. It contains the old one; the starts above keep the old one, so that recordings stay valid.
 {name:'Motorway A 90',site:'land',from:['A 90 east 2',1,120,-1],tag:'New motorway · Junction, exits, service areas',scenario:true,region:'ring',speed:33},
 {name:'Service Area East',site:'land',from:['Service exit Süd',1,20],tag:'Two sides · Fuel, lorries, coaches',scenario:true,region:'service',speed:12},
 {name:'Altenau Old Town',site:'land',from:['Altenauer Straße',1,60,-1],tag:'Narrow one-way lanes · Square with five arms',scenario:true,region:'de',speed:8},
 {name:'Single-Track Lanes',site:'land',from:['Rebweg',1,60,-1],tag:'3.2 m wide · Passing places · Oncoming traffic',scenario:true,region:'ring',speed:8},
 {name:'Business Park',site:'land',from:['Gewerbestraße',1,40,-1],tag:'Large signal junction · Turning lanes · Lorries',scenario:true,region:'ring',speed:10},
 {name:'Mixed Off-road Course',site:'land',from:['Geländestrecke',1,18],tag:'Asphalt, gravel, rock, mud, ford · 46 m climb',scenario:true,region:'offroad',speed:8},
 {name:'Road to Ingo City',site:'land',from:['Ingo-City-Allee',1,12],tag:'Through the tunnel into the filmed city',scenario:true,region:'ring',speed:10},
 {name:'Motorway Cross',site:'land',from:['A 90 east 8',1,60,-2],tag:'Cloverleaf of A 90 and A 91 · Eight ramps',scenario:true,region:'ring',speed:30},
 {name:'Southern Motorway',site:'land',from:['A 91 north 2',1,400,-1],tag:'A 91 · Long bends, two exits, service area',scenario:true,region:'ring',speed:33},
 {name:'Country Roads',site:'land',from:['Seestraße',1,60],tag:'Hills between the exits · Roundabouts',scenario:true,region:'ring',speed:20},
 {name:'Operation Center',site:'ring',from:['Waldweg',-1,12],tag:'Robotaxis, delivery bots and humanoid robots in town',scenario:true,region:'de',fleet:{taxis:12,bots:10,humanoids:4,taxiDemand:5,botDemand:4,walkDemand:6}}
]
const worlds=new Map()
// Compiled worlds are immutable and shared by all simulations of a process.
export function siteWorld(key,source=null){
 if(source)key='map:'+fingerprint(source)
 if(worlds.has(key))return worlds.get(key)
 if(isReal(key)){const w=realWorld(key,index);worlds.set(key,w);return w}
 const wide=key==='land',base=source?{net:source}:ring({wide}),bounds=source?extent(source):base.bounds
 let net=compile(base.net)
 const plots=source?[]:base.pads
 const land=terrain(net,{pads:plots,bounds,wide})
 if(!source&&base.trail){
  // The trail follows the hills. Its bed is cut into the finished ground.
  trailRoads(base,net,land);net=compile(base.net);carve(net,land,net.byId.get(base.trail.id))
 }
 for(const r of net.roads){r.closed=/^(Tanit Ring|Pit lane|Forest trail)$/.test(r.name)||r.district==='gym';r.quiet=r.district==='ncap'||r.closed}
 net.wide=wide
 prepare(net)
 const w={key,net,land,source:base.net,pads:base.pads??[],wide}
 Object.assign(w,decorate(w,base))
 if(!source){signage(net);clearSight(w)}
 w.grid=index(w.solids)
 // Rocks, stumps and street furniture stand on whatever is still free.
 w.under=undergrowth(w);w.street=streetPlaces(w)
 for(const p of [...w.under,...w.street])if(p.solid)w.solids.push(p.solid)
 w.grid=index(w.solids)
 if(!source){w.line=racingLine(net,net.roads.find(r=>r.name==='Tanit Ring'));w.trail=net.byId.get(base.trail.id)}
 // The operation center is added behind the finished old world: no old lane, tree or random number changes. Not on the large map yet.
 if(key==='ring'&&opsWorld(w))w.grid=index(w.solids)
 worlds.set(key,w)
 if(worlds.size>4)worlds.delete(worlds.keys().next().value)
 return w
}
const fingerprint=o=>{const s=JSON.stringify(o);let h=5381;for(let i=0;i<s.length;i++)h=h*33^s.charCodeAt(i);return (h>>>0).toString(36)+s.length.toString(36)}
function extent(net){
 let a=1e9,b=1e9,c=-1e9,d=-1e9
 for(const r of net.roads)for(const g of r.plan){a=min(a,g.x);b=min(b,g.y);c=max(c,g.x);d=max(d,g.y)}
 return [a-320,b-320,c+320,d+320]
}
const CELL=12
function index(list){
 const m=new Map()
 list.forEach((b,i)=>{
  const r=b.r??hypot(b.w,b.l)/2
  for(let x=floor((b.x-r)/CELL);x<=floor((b.x+r)/CELL);x++)for(let z=floor((b.z-r)/CELL);z<=floor((b.z+r)/CELL);z++){const k=x*65536+z;let l=m.get(k);if(!l)m.set(k,l=[]);l.push(i)}
 })
 return m
}
export function solidsNear(w,x,z,reach=4){
 const out=new Set()
 for(let i=floor((x-reach)/CELL);i<=floor((x+reach)/CELL);i++)for(let j=floor((z-reach)/CELL);j<=floor((z+reach)/CELL);j++)for(const k of w.grid.get(i*65536+j)??[])out.add(k)
 return [...out].map(i=>w.solids[i])
}
// ------------------------------------------------------------------ ground
const soil={ring:'grass',de:'grass',us:'concrete',cn:'paving',race:'grass',offroad:'dirt',ncap:'grass',service:'grass',map:'grass'}
export function groundAt(w,x,z,y=null,hint=null){
 if(w.real)return realGround(w,x,z)
 const q=w.net.locate(x,z,y)
 if(q&&q.type!=='none'){
  const road=q.road,lane=q.lane,up=lane?.height??(q.type==='sidewalk'?.15:0)
  let type=lane?.material??road?.material??(q.type==='sidewalk'?'paving':'asphalt')
  // Rubber tyres climb a kerb over their contact length.
  let rise=up
  if(up>0&&q.row){const inner=abs(q.row.t0)<abs(q.row.t1)?q.row.t0:q.row.t1;rise=up*clamp(abs(q.t-inner)/.22,0,1)}
  if(road){
   const s=sin(q.h),c=cos(q.h);let g=q.grade,b=tan(q.bank)
   if(road.mixed){
    // Holes, ruts, rock and water of the mixed course: the same shapes that are drawn.
    const u=q.t-BED,at=(ds,du)=>mixedAt(q.s+ds,u+du).dy,o=mixedAt(q.s,u);rise+=o.dy;type=groundOf(o)
    g+=(at(.14,0)-at(-.14,0))/.28;b+=(at(0,.1)-at(0,-.1))/.2
   }
   // Height gradient along the heading and to the left.
   const gx=g*s-b*c,gz=-g*c-b*s,l=hypot(gx,1,gz)
   return {y:q.y+rise,n:[-gx/l,1/l,-gz/l],type,at:q}
  }
  return {y:q.y,n:[0,1,0],type:q.junction.material??'asphalt',at:q}
 }
 for(const p of w.floors??[])if(x>p.x0&&x<p.x1&&z>p.z0&&z<p.z1)return {y:p.y,n:[0,1,0],type:p.type,at:null}
 const h=w.land.height(x,z),n=w.land.normal(x,z),clear=w.land.clear(x,z)
 let type=w.soil?.(x,z)??'grass'
 // The open blocks of these two towns are paved, as they are drawn.
 if(type==='grass'&&w.pads){const X=x-w.net.origin.x,Y=w.net.origin.z-z;if(w.pads.some(p=>(p.name==='us'||p.name==='cn')&&X>p.x0&&X<p.x1&&Y>p.y0&&Y<p.y1))type='paving'}
 return {y:h,n,type,at:null,clear}
}
// One plane per wheel and tick keeps the cost of the substeps low.
function sampler(w,y0){
 const memo=[]
 return (x,z,y)=>{
  for(const m of memo)if(abs(m.x-x)<.24&&abs(m.z-z)<.24){const g=m.g,[a,b,c]=g.n;return {...g,y:g.y-(a*(x-m.x)+c*(z-m.z))/b}}
  const g=groundAt(w,x,z,y??y0);memo.push({x,z,g});return g
 }
}
// ------------------------------------------------------------------ create
export function laneFrom(net,name,dir=1,m=0,id=null){
 const road=net.roads.find(r=>r.name===name&&r.junction==='-1'&&r.length>m)??net.roads.find(r=>r.name===name)
 if(!road)return null
 const list=net.lanesOfRoad[road.index].filter(l=>l.dir===dir&&l.type==='driving'||road.district==='race').filter(l=>id==null||abs(l.id)===abs(id))
 const lane=list[0]??net.lanesOfRoad[road.index][0]
 return lane&&{lane,m:clamp(m,2,lane.length-2)}
}
export function createSite(zone,def,cfg,ego){
 const source=def.site==='map'?cfg.map??starterMap():null,w=siteWorld(def.site,source),net=w.net
 let at=null
 if(cfg.start?.x!=null&&(cfg.start.zone??zone)===zone)at=cfg.start
 else if(def.from)at=laneFrom(net,...def.from)
 else{const lane=net.lanes.filter(l=>!l.junction&&l.type==='driving').sort((a,b)=>b.length-a.length)[0];if(!lane)throw Error('This map has no lane for cars');at={lane,m:min(25,lane.length/3)}}
 const p=at.lane?net.along(at.lane,at.m):at
 Object.assign(ego,{x:p.x,z:p.z,h:wrap(p.h),v:0,s:at.m??0,d:0,vl:0})
 const sim={zone,cfg,ego,cars:[],people:[],objects:[],elevated:[],streetEnds:true,railYards:true,courtyards:true,orchardFronts:true,orchardDetails:true,millDetails:true,tick:0,time:0,meters:0,contacts:0,impacts:[],event:'',contact:false,lastHit:-600,emergencyClamps:0,
  site:{kind:def.site,name:def.name,region:def.region,rng:(cfg.seed??42)*2654435761|0,serial:0,path:[],quiet:!!def.quiet&&!cfg.busy,left:0,laps:[],lapStart:null}}
 Object.defineProperty(sim,'world',{value:w,enumerable:false,configurable:true})
 if(w.real)return openReal(sim)
 startBody(ego,(x,z,y)=>groundAt(w,x,z,y))
 locateEgo(sim)
 parkCars(sim,true);populate(sim,true)
 if(at===cfg.start&&at?.v!=null){ego.v=at.v;startBody(ego,(x,z,y)=>groundAt(w,x,z,y))}
 else if(cfg.speed??def.speed){const v=min(cfg.speed??def.speed,cfg.startSpeed??99);ego.v=v;startBody(ego,(x,z,y)=>groundAt(w,x,z,y))}
 return sim
}
// A filmed street: the car starts where the recording starts and is moved by it until somebody takes the wheel.
function openReal(sim){
 const w=sim.world,e=sim.ego,ground=(x,z,y)=>groundAt(w,x,z,y),p=startReal(sim),own=sim.cfg.start?.x!=null&&(sim.cfg.start.zone??sim.zone)===sim.zone
 if(own)sim.site.real.replay=false;else Object.assign(e,p)
 if(own&&sim.cfg.start.v)e.v=sim.cfg.start.v
 startBody(e,ground);sim.site.quiet=true;if(!sim.site.real.replay&&!own)e.v=p.v
 locateEgo(sim);realTraffic(sim,0);if(sim.site.real.replay)replayEgo(sim,0);return sim
}
/** Take the wheel of a filmed drive. True when the recording had it until now. */
export const takeWheel=sim=>!!sim.site?.real&&takeOver(sim,(x,z,y)=>groundAt(sim.world,x,z,y))
// Give a deserialised simulation its compiled world back.
export function attachWorld(sim,def){
 if(sim.world)return sim
 Object.defineProperty(sim,'world',{value:siteWorld(def.site,def.site==='map'?sim.cfg.map??starterMap():null),enumerable:false,configurable:true});return sim
}
export function starterMap(){
 const lane=(id,type,w,mark)=>({id,type,width:[{sOffset:0,a:w,b:0,c:0,d:0}],marks:mark?[{sOffset:0,type:mark,color:'standard',weight:'standard',width:.12}]:[],link:{predecessor:id,successor:id}})
 return {name:'New map',origin:{x:0,z:-16000},junctions:[],roads:[{id:'1',name:'Road 1',length:400,junction:'-1',link:{},type:[{s:0,type:'town',speed:13.9}],plan:[{s:0,x:-200,y:0,hdg:0,length:400,kind:'line'}],elevation:[{s:0,a:0,b:0,c:0,d:0}],superelevation:[],laneOffset:[],
  sections:[{s:0,lanes:[lane(2,'sidewalk',2.5),lane(1,'driving',3.5,'solid'),{id:0,type:'none',width:[],marks:[{sOffset:0,type:'broken',color:'standard',weight:'standard',width:.12}],link:{}},lane(-1,'driving',3.5,'solid'),lane(-2,'sidewalk',2.5)]}],objects:[],signals:[]}]}
}
// Parked cars live in the simulation while the ego is near. They have mass.
function parkCars(sim,first=false){
 const {world:w,ego,site}=sim
 if(!first&&sim.tick%30)return
 const have=new Map(sim.cars.filter(c=>c.slot!=null).map(c=>[c.slot,c]))
 for(const [slot,c] of have)if(hypot(c.x-ego.x,c.z-ego.z)>210&&!c.moved)sim.cars.splice(sim.cars.indexOf(c),1)
 for(const p of w.slots){
  if(!p.car||abs(p.x-ego.x)>180||abs(p.z-ego.z)>180||have.has(p.i)||site.cleared?.includes(p.i))continue
  const c={...Object.assign(size({id:45000+p.i,kind:p.car}),{slot:p.i,x:p.x,z:p.z,h:p.h+(p.flip?PI:0),v:0,s:0,d:0,dir:1,track:0,still:true,parked:true,brake:false,ground:p.y+.018,...(p.car==='car'?{roll:[0,0,0,0,0]}:{})})} // copy: fast properties
  if(hypot(c.x-ego.x,c.z-ego.z)<6.5&&first)continue
  if(w.wide&&p.car==='truck'&&p.l>16)straight(makeRig(c),p.y+.018)
  sim.cars.push(c)
 }
}
export function locateEgo(sim){
 const e=sim.ego,net=sim.world.net,q=net.nearestLane(e.x,e.z,e.h,9,e.body?.y??null),old=e.site
 let row=q
 // Prefer the lanes of the planned way inside a junction.
 if(sim.site.path.length)for(const i of sim.site.path.slice(0,2)){const l=net.lanes[i],p=net.onLane(l,e.x,e.z);if(l.junction&&p.dist<1.8&&(!q||q.lane.junction)){row={lane:l,...p};break}}
 e.site=row?{lane:row.lane.index,m:row.m,off:row.d,limit:sim.site.signs?legal(sim,row.lane,row.m):row.lane.speed,road:row.lane.road.name,district:row.lane.road.district??null,key:row.lane.key,w:row.w}:{lane:null,m:old?.m??0,off:0,limit:old?.limit??13.9,road:old?.road??'',district:old?.district??null,key:null,w:3.5}
 e.s=e.site.m;e.d=e.site.off
 return e.site
}
// -------------------------------------------------------------------- step
export function stepSite(sim,cmd,dt){
 const e=sim.ego,w=sim.world,site=sim.site,{net}=w
 if(w.wide){stepSigns(sim);dress(sim)}
 if(site.real)realTraffic(sim,dt);else{populate(sim);parkCars(sim)}
 sim.story?.before?.(sim,dt)
 moveWalkers(sim,dt);moveCars(sim,dt);loose(sim,dt)
 sim.story?.after?.(sim,dt)
 sim.ops?.step(sim,dt)
 if(site.real?.replay){replayEgo(sim,dt);locateEgo(sim);sim.contact=false;sim.event='';site.off=false;site.left=0;site.surface='asphalt';return sim}
 const priorV=e.v,priorH=e.h
 const shift=cmd.reverse===undefined?e.gear:cmd.reverse?-1:1
 if(shift!==e.gear&&abs(e.v)<.15)e.gear=shift
 const changing=shift!==e.gear,throttle=changing?0:clamp(cmd.throttle,0,1),brake=changing?1:clamp(cmd.brake,0,1)
 const lock=cmd.lock??.57,rate=cmd.lock?4.2:1.55
 e.steer+=clamp(lock*clamp(cmd.steer,-1,1)-e.steer,-rate*dt,rate*dt)
 e.throttle=throttle;e.braking=brake
 const ground=sampler(w,e.body.y)
 stepBody(e,{throttle,brake,handbrake:!!cmd.handbrake},ground,dt,{weather:sim.cfg.roadGrip===false?{}:site.weather,esc:cmd.esc??sim.cfg.esc!==false,abs:sim.cfg.abs!==false,drive:cmd.drive??sim.cfg.drive??(e.model==='q4'?'rwd':'awd'),boost:cmd.boost??1,grip:sim.cfg.friction?sim.cfg.friction/1.02:1})
 const touched=collide(sim,dt)
 e.acc=clamp((e.v-priorV)/dt,-400,400);e.yaw=wrap(e.h-priorH)/dt
 sim.meters+=hypot(e.body.v[0],e.body.v[2])*dt;e.wheelTravel+=e.v*dt
 wheels(e,ground,sim)
 locateEgo(sim)
 // Off the paved surface is an event for the score, never a wall.
 const here=ground(e.x,e.z,e.body.y),under=here.at
 const paved=under?under.type!=='sidewalk':here.type==='asphalt'||here.type==='concrete'||here.type==='racing'
 site.surface=e.body.ground;site.off=!paved
 site.left=paved||site.region==='offroad'?0:site.left+dt
 if(site.left>.1&&site.left-dt<=.1)note(sim,'Left the road',null,priorV,false)
 sim.contact=touched;sim.event=touched?sim.lastEvent:site.left>.1?'Off road':''
 route(sim);lap(sim)
 if(sim.trip)trackTrip(sim)
 return sim
}
export function note(sim,event,actor,v,contact=true){
 if(contact&&(sim.tick-sim.lastHit>18||event!==sim.lastEvent||actor!==sim.lastActor)){
  sim.contacts++
  sim.impacts.push({tick:sim.tick,event,actor,v,x:sim.ego.x,z:sim.ego.z,h:sim.ego.h});if(sim.impacts.length>3)sim.impacts.shift()
 }
 if(contact)sim.lastHit=sim.tick
 sim.lastEvent=event;sim.lastActor=actor
}
// Suspension travel of each wheel for the renderer.
function wheels(e,ground,sim){
 const B=e.body,p=spec(e),s=sin(e.h),c=cos(e.h)
 for(let i=0;i<4;i++){
  const x=(i%2?1:-1)*p.track/2,z=i<2?-p.a:p.b,X=e.x+x*c-z*s,Z=e.z+x*s+z*c
  const g=ground(X,Z,B.y),body=B.y+x*sin(B.roll)-z*sin(B.pitch)
  B.wheel[i]=clamp(g.y-body,-.11,.09)
 }
}
export function collide(sim,dt){
 const e=sim.ego,w=sim.world,[wide,,long]=egoSize(e),y=e.body.y
 let any=false
 const body=()=>({x:e.x,z:e.z,h:e.h,w:wide,l:long})
 const push=(c,part)=>{e.x+=c.nx*c.depth*part;e.z+=c.nz*c.depth*part}
 for(const b of w?solidsNear(w,e.x,e.z,long/2+1):sim.solids??[]){
  if(b.gone||b.y!=null&&(y>b.y+b.height-.12||y+1.4<b.y))continue
  const c=touch(body(),b);if(!c)continue
  const v=strike(e,null,c,{mu:b.mu??.35,height:min(.55,max(.25,b.height*.6)),bounce:b.bounce??null})
  push(c,.9);any=true
  if(v>.35){dent(e,c,v);if(b.dent)b.hits=(b.hits??0)+1;note(sim,b.event??'Barrier contact',null,v)}
 }
 for(const o of sim.objects??[]){
  if(!o.mass||abs(o.x-e.x)>6||abs(o.z-e.z)>6)continue
  const c=touch(body(),o.r?{x:o.x,z:o.z,r:o.r}:o);if(!c)continue
  bodyOf(o);const v=strike(e,o,c,{height:.3});if(v>.1){o.loose=true;any=true;note(sim,(o.label??'Object')+' contact',o.id,v)}
  o.x-=c.nx*c.depth;o.z-=c.nz*c.depth
 }
 for(const a of sim.cars){
  if(abs(a.x-e.x)>(a.l??5)/2+4||abs(a.z-e.z)>(a.l??5)/2+4||abs((a.ground??y)-y)>2.4)continue
  if(a.w==null)size(a)
  const c=touch(body(),a);if(!c)continue
  bodyOf(a);const v=strike(e,a,c,{height:.5})
  if(a.loose||v>.6){a.loose=true;a.still=false;a.moved=true}else{a.vx=0;a.vz=0}
  const share=1/(1+spec(e).m/a.mass);push(c,.95*(1-share*.5));a.x-=c.nx*c.depth*share*.5;a.z-=c.nz*c.depth*share*.5
  any=true
  if(v>.25){dent(e,c,v);dent(a,{...c,nx:-c.nx,nz:-c.nz},v);note(sim,a.kind==='cyclist'?'Cyclist contact':'Vehicle contact',a.trackId??a.id,v)}
 }
 for(const a of sim.people){
  if(a.fall||abs(a.x-e.x)>4||abs(a.z-e.z)>4)continue
  const c=touch(body(),{x:a.x,z:a.z,r:.27});if(!c)continue
  const v=[e.body.v[0],e.body.v[2]],s=hypot(...v)
  any=true;note(sim,a.kind==='robot'?'Robot contact':'Pedestrian contact',a.trackId??a.id,s)
  if(s>1.1){knock(a,v[0],v[1]);e.body.v[0]*=1-70/spec(e).m;e.body.v[2]*=1-70/spec(e).m}else{a.x-=c.nx*c.depth;a.z-=c.nz*c.depth;a.v=0}
 }
 if(any)read(e)
 return any
}
export function bodyOf(a){
 if(a.inertia!=null&&a.loose)return a
 a.mass??=massOf(a);a.inertia=a.mass*((a.w??.5)**2+(a.l??.5)**2)/12
 a.vx=(a.v??0)*sin(a.h??0);a.vz=-(a.v??0)*cos(a.h??0);a.spin=0
 return a
}
// Vehicles out of control: slide, hit others, come to rest with flashers on.
function loose(sim,dt){
 const w=sim.world
 for(const a of sim.cars){
  if(!a.loose)continue
  const x=a.x,z=a.z,h=a.h,g=groundAt(w,a.x,a.z,a.ground??null)
  const mu=(g.type==='grass'?.5:.68)*(.55+.45*min(1,abs(sin(atan2(a.vx,-a.vz)-a.h))+.35))
  const alive=slide(a,mu,dt)
  a.ground=g.y+.018;a.brake=true;a.hazard=!alive||a.hazard;a.stuck=alive?0:(a.stuck??0)+dt
  if(alive)for(const b of sim.cars){
   if(b===a||abs(b.x-a.x)>8||abs(b.z-a.z)>8)continue
   if(b.w==null)size(b)
   const c=touch(a,b);if(!c)continue
   bodyOf(b);const v=strike(a,b,c);b.loose=b.loose||v>.6;if(b.loose){b.still=false;b.moved=true}
   a.x+=c.nx*c.depth*.5;a.z+=c.nz*c.depth*.5;b.x-=c.nx*c.depth*.5;b.z-=c.nz*c.depth*.5
   if(v>.4){dent(a,c,v);dent(b,{...c,nx:-c.nx,nz:-c.nz},v)}
  }
  if(alive)for(const b of solidsNear(w,a.x,a.z,a.l/2+1)){
   const c=touch(a,b);if(!c)continue
   const v=strike(a,null,c);a.x+=c.nx*c.depth;a.z+=c.nz*c.depth;if(v>.4)dent(a,c,v)
  }
 }
}
// ------------------------------------------------------------------- pilot
// Put the car on the skid pad next to the race track.
export function toSkidPad(sim){
 const w=sim.world,p=w.pads.find(q=>q.name==='drift'),e=sim.ego;if(!p)return false
 Object.assign(e,{x:w.net.origin.x+(p.x0+p.x1)/2-24,z:w.net.origin.z-(p.y0+p.y1)/2,h:0,v:0,vl:0});delete sim.site.drift
 startBody(e,(x,z,y)=>groundAt(w,x,z,y));locateEgo(sim);return true
}
export function route(sim){
 const e=sim.ego,site=sim.site,net=sim.world.net,p=e.site
 if(p.lane==null)return
 const c=site.ghost??={lane:p.lane,m:p.m,path:site.path}
 if(c.lane!==p.lane){
  const i=site.path.indexOf(p.lane)
  if(i>=0)site.path.splice(0,i+1);else site.path.length=0
 }
 c.lane=p.lane;c.m=p.m;c.path=site.path
 if(site.turn&&site.film){site.film=null;if(!net.lanes[p.lane].junction)site.path.length=0} // the visitor wants another way than the film
 const goal=site.goal!=null?net.lanes[site.goal]:null
 if(!goal)site.side=null
 if(goal&&!site.path.length){const r=net.route(net.lanes[p.lane],goal),here=net.lanes[p.lane];site.side=r&&r[1]?{lane:p.lane,dir:r[1]===here.inner?-1:r[1]===here.outer?1:0}:null;if(r)site.path=c.path=r.slice(1).map(l=>l.index).filter((v,i,a)=>net.lanes[i?a[i-1]:p.lane].next.some(n=>n.index===v)||i<0)}
 extend(site,net,c,130,(list,last)=>{
  const turn=site.turn;if(turn){const t=list.find(l=>l.turn===turn);if(t){site.turn=null;return t}}
  // With open gates never into a street that ends without a passage.
  if(site.gates&&list.length>1){const on=list.filter(l=>{let q=l;for(let i=0;i<12;i++){if(!q.next.length)return !!beyond(sim.world.key,q);q=q.next[0];if(q.junction&&i>1)return true}return true});if(on.length&&on.length<list.length)return on[floor(draw(site)*on.length)]}
  // Stay inside the district the visitor chose.
  const home=list.filter(l=>{const n=l.next[0]?.road.district??l.road.district;return n===site.region||site.region==='ring'&&(n==='ring'||n==null)})
  if(home.length&&home.length<list.length)return home[floor(draw(site)*home.length)]
  return null
 })
}
// Points along the planned lanes, in metres from the car.
export function siteAim(sim){
 const site=sim.site,net=sim.world.net,p=sim.ego.site
 if(site.pilot||p.lane==null)return null
 return d=>{let at=net.lanes[p.lane],m=p.m+d,i=0;while(m>at.length&&i<site.path.length){m-=at.length;at=net.lanes[site.path[i++]]}const q=net.along(at,m);return {x:q.x,z:q.z,h:q.h}}
}
export function sitePilot(sim){
 const e=sim.ego,site=sim.site,w=sim.world,net=w.net
 if(site.pilot==='race'||site.pilot==null&&e.site.road==='Tanit Ring')return racePilot(sim)
 if(site.pilot==='drift')return driftPilot(sim)
 if(site.pilot==='trail'||site.pilot==null&&e.site.road==='Forest trail')return trailPilot(sim)
 if(site.pilot==='park'&&!(site.park?.pending&&approach(sim)))return parkPilot(sim)
 if(e.site.lane==null)return {steer:0,throttle:0,brake:1,reverse:false}
 if(!site.path.length)route(sim)
 const me=site.me??={kind:'ego',id:-1,wait:0,style:.6}
 const [ww,,l]=egoSize(e),lane=net.lanes[e.site.lane]
 Object.assign(me,{lane:e.site.lane,m:e.site.m,off:0,path:site.path,x:e.x,z:e.z,h:e.h,v:max(0,e.v),w:ww,l,ground:e.body.y})
 const v=me.v,reach=clamp(v*2.4+v*v/5.4+10,16,150)
 delete me.points
 // a filmed street: around something that stands in the lane, when nobody comes
 const film=site.film?filmedWay(sim):null;if(film)me.path=site.path
 const way=site.real&&!lane.junction?steerAround(sim,me,film??(d=>{let q=e.site.m+d,at=lane,i=0;while(q>at.length&&i<site.path.length){q-=at.length;at=net.lanes[site.path[i++]]}return net.along(at,q)})):null
 if(way?.line)me.points=way.line
 else if(film){me.points=[];for(let d=0;d<=reach;d+=2.2){const q=film(d);me.points.push([q.x,q.z,q.h,d])}}
 // In a narrow old street people walk close to the kerb. Pass them slowly, wait only for those who step onto the road.
 const near=slim(lane),out=near?sim.people.filter(p=>!onPath(sim,p)):sim.people
 const hit=nearestThreat(net,me,[...sim.cars,...out,...(sim.objects??[]),...(site.real?redLines(sim).filter(s=>cos(s.h-e.h)>.5):[])],reach,.36)
 // A person who steps out behind a moving car ahead counts as well, not only the nearest hazard.
 const walker=hit.who?.kind==='person'?hit:nearestThreat(net,me,out,reach,.36)
 let v0=min(lane.speed*(lane.speed>30?.97:.96),bend(net,me,lane,e.site.m,2.1)),ahead=lane.length-e.site.m,reason=null
 if(site.signs){const here=legal(sim,lane,e.site.m)*.98,next=legalAhead(sim,lane,e.site.m,reach+60),n=next?next.v*.98:Infinity;v0=max(min(v0,here,n<v?sqrt(n*n+2*1.2*next.d):Infinity,advised(sim)),min(v0,v/1.2))}
 for(const i of site.path){const q=net.lanes[i];if(ahead>reach+20)break;const lim=min((site.signs?legal(sim,q,0):q.speed)*.96,bend(net,me,q,0,2.1));if(lim<v)v0=min(v0,sqrt(lim*lim+2*1.7*max(0,ahead-5)));ahead+=q.length}
 // A planned drive ends with a stop; afterwards the car stays where it is until the trip is left.
 if(sim.trip?.status==='driving'&&sim.trip.driver==='pilot')v0=tripSpeed(sim,v0)
 else if(sim.trip&&sim.trip.status!=='driving')return {steer:0,throttle:0,brake:1,reverse:false}
 if(way?.slow)v0=min(v0,way.slow)
 if(near&&beside(sim,e.x,e.z,e.h,v))v0=min(v0,5.6)
 let a=follow(v,v0,hit.gap,v-hit.speed)
 // A car that cuts in makes the gap short at once. The rule for following would then brake as in an emergency (up to 8 m/s²) where two are enough:
 // until the gap has recovered the braking is what the difference in speed needs, and what the car ahead brakes itself, plus a reserve.
 if(w.wide){
  const c=site.cut??={id:null,gap:0,on:false,v:0,acc:0},id=hit.who?.id??null
  if(id!==c.id){c.on=id!=null&&hit.speed>3&&sim.cars.includes(hit.who)&&(c.id==null||hit.gap<c.gap-3);c.acc=0;c.v=hit.speed}
  c.acc+=(clamp((hit.speed-c.v)*60,-9,3)-c.acc)*.2;c.id=id;c.gap=hit.gap===Infinity?0:hit.gap;c.v=hit.speed
  if(a>-1.2||hit.speed<1.5)c.on=false // Beacons and standing cars: the full rule.
  const calm=(gap,speed)=>{const dv=max(0,v-speed);return -1.3*dv*dv/(2*max(.6,gap-2.5))-1.2}
  if(c.on&&a<-2)a=max(a,calm(hit.gap,hit.speed)+min(0,c.acc))
  // While changing lanes the last vehicle on the new lane counts as well, not only when the change is over.
  const to=site.shift&&net.lanes[site.shift.to];if(to&&to!==lane){let gap=Infinity,speed=0;for(const o of sim.cars){if(abs(o.x-e.x)>90||abs(o.z-e.z)>90||!inLine(net,to,o))continue;const g=(o.x-e.x)*sin(e.h)-(o.z-e.z)*cos(e.h)-(l+(o.l??4.6))/2;if(g>-1&&g<gap){gap=g;speed=o.v}}if(gap<Infinity)a=min(a,max(follow(v,v0,max(.15,gap),v-speed),calm(gap,speed)))}
 }
 // Something that stands counts as well when another car drives between it and us (nearestThreat ranks the moving one first).
 if(site.real){const s=nearestThreat(net,me,[...sim.cars.filter(c=>(c.v??0)<.3),...(sim.objects??[])],reach,.36);if(s.who)a=min(a,follow(v,v0,max(.15,s.gap-(way?.wait??0)),v))}
 const come=site.real?oncoming(sim,me,film??(d=>{let q=e.site.m+d,at=lane,i=0;while(q>at.length&&i<site.path.length){q-=at.length;at=net.lanes[site.path[i++]]}return net.along(at,q)})):null;if(come?.who)a=min(a,follow(v,v0,come.gap,v,.7,.6))
 // and a fast car far ahead must not hide the slow one before it
 if(site.real&&hit.who){const s=nearestThreat(net,me,sim.cars.filter(c=>c!==hit.who),reach,.36);if(s.who)a=min(a,follow(v,v0,s.gap,v-s.speed))}
 if(walker.who&&walker!==hit)a=min(a,follow(v,v0,walker.gap,v-walker.speed))
 if(site.meet?.size){const stop=giveWay(sim,me,lane,e.site.m,v,site.meet);if(stop!=null){reason='meeting';me.wait=v<.25?me.wait+1/60:0;a=min(a,stop<.25?-4:follow(v,v0,max(.05,stop),v,.7,.6))}}
 if(sim.trip?.status==='driving'&&sim.trip.driver==='pilot'&&sim.trip.distance-sim.trip.station<.6)a=min(a,v>.05?-2.2:-1)
 let ind=site.shiftDir??0
 if(!lane.junction&&site.path.length){
  const via=net.lanes[site.path[0]],line=lane.length-e.site.m-(lane.stopBack??1)-l/2
  if(via.junction&&line<max(34,reach)&&line>-1.6){
   me.wait=v<.25?me.wait+1/60:0
   reason=gate(sim,me,via,line+(lane.stopBack??1),site.use??new Map())
   if(reason)a=min(a,line<.15?-4:follow(v,v0,max(.05,line+.25),v,.7,.6));else me.halted=null
  }
  if(lane.length-e.site.m<52)ind=via.turn==='left'?-1:via.turn==='right'?1:ind
 }else if(!lane.junction&&!lane.next.length&&!(site.gates&&beyond(w.key,lane)))a=min(a,follow(v,v0,max(.1,lane.length-e.site.m-6),v))
 // Lane change plan of the ego: merge, overtake, return.
 const plan=way?.aim||film?{off:0,dir:0}:laneChoice(sim,me,lane,hit,v0)
 const off=plan.off
 // Pure pursuit on the planned way, rear axle as reference.
 const L=clamp(3.6+v*.62,4.2,26),b=rearOffset(e)
 let q=e.site.m+L-b,at=lane,i=0
 while(q>at.length&&i<site.path.length){q-=at.length;at=net.lanes[site.path[i++]]}
 const lanePoint=net.along(at,q,at===lane||!at.junction?off:0),p=way?.aim?.(L-b)??film?.(L-b)??lanePoint,line=site.real&&!way?.aim?film??(d=>{let q=e.site.m+d,at=lane,i=0;while(q>at.length&&i<site.path.length){q-=at.length;at=net.lanes[site.path[i++]]}return net.along(at,q)}):null,aside=line?kerbRoom(w.land,line,L-b,!!lane.junction):0,rx=e.x-b*sin(e.h),rz=e.z+b*cos(e.h)
 const dx=p.x+aside*cos(p.h)-rx,dz=p.z+aside*sin(p.h)-rz,err=wrap(atan2(dx,-dz)-e.h),D=hypot(dx,dz)
 const steer=atan(2*wheelbase(e)*sin(err)/max(3,D)*(1+.0019*v*v))/.57
 const cmd=pedals(e,a)
 return {...cmd,reverse:false,steer:clamp(steer,-1,1),indicator:way?.dir||plan.dir||ind,yieldTo:hit.gap<9?hit.who?.id??null:null,reason}
}
const follow=(v,v0,gap,dv,T=1.35,s0=2.4)=>{
 const A=1.9,B=2.7,want=s0+max(0,v*T+v*dv/(2*sqrt(A*B)))
 return clamp(A*(1-(v/max(.1,v0))**4-(gap<Infinity?(want/max(.15,gap))**2:0)),-8.5,A)
}
export function pedals(e,a){
 // Compensate air drag, rolling resistance and the grade.
 const need=a+.00115*e.v*abs(e.v)+(e.v>.05?.13:0)+G*sin(e.body?.pitch??0)
 return need>=0?{throttle:clamp(need/4.3,0,1),brake:0}:{throttle:0,brake:clamp(-need/9.5+(e.v<.3&&a<0?.12:0),0,1)}
}
function laneChoice(sim,me,lane,hit,v0){
 const site=sim.site,net=sim.world.net,e=sim.ego,none={off:0,dir:0}
 const s=site.shift
 if(s){
  // The target lane becomes the reference as soon as the ego is on it.
  if(e.site.lane===s.to&&abs(e.site.off)<.25||sim.time-s.t>14){site.shift=null;return none}
  if(e.site.lane===s.to)return {off:0,dir:s.dir}
  const to=net.lanes[s.to];if(!to||lane.inner!==to&&lane.outer!==to){site.shift=null;return none}
  const q=net.onLane(to,e.x,e.z),centre=e.site.off-q.d
  const u=clamp((sim.time-s.t)/s.T,0,1);return {off:centre*u*u*(3-2*u),dir:s.dir}
 }
 if(lane.junction||sim.time-(site.lastShift??-9)<4)return none
 const shuts=site.signs?openFor(sim,lane,e.site.m):Infinity,rest=min(lane.length-e.site.m,shuts),ends=!lane.next.length||shuts<Infinity,left=lane.inner,right=lane.outer
 const free=to=>{
  let ok=!(site.signs&&shuts===Infinity&&shut(sim,to,net.onLane(to,e.x,e.z).m))
  for(const o of sim.cars){if(abs(o.x-e.x)>130||abs(o.z-e.z)>130||!inLine(net,to,o))continue;const d=(o.x-e.x)*sin(e.h)-(o.z-e.z)*cos(e.h),g=abs(d)-(me.l+(o.l??4.6))/2;if(d>0?g<2+max(0,e.v-o.v)*2.4+e.v*.35:g<2.5+max(0,o.v-e.v)*2.8+o.v*.6)ok=false}
  return ok
 }
 const go=(to,dir)=>{site.shift={to:to.index,dir,t:sim.time,T:lane.speed>24?4.4:3.1};site.lastShift=sim.time;site.path.length=0;return {off:0,dir}}
 const want=site.wish;site.wish=null
 if(want&&(want<0?left:right)&&free(want<0?left:right))return go(want<0?left:right,want)
 // The way to the goal needs the lane beside this one.
 const side=site.goal!=null&&site.side?.lane===lane.index?site.side.dir:0,beside=side<0?left:side>0?right:null
 if(beside&&e.v>1.5&&free(beside))return go(beside,side)
 if(ends&&rest<(shuts<Infinity?1100:240)&&(left||right)&&free(left??right))return go(left??right,left?-1:1)
 if(rest<120||e.v<4&&!hit.who?.loose)return none
 if(left&&lane.road.turnLanes?.includes(left.id))return none
 if(left?.type==='driving'&&hit.who&&hit.who.kind!=='person'&&hit.gap<max(16,e.v*3)&&hit.speed<v0*.86&&free(left))return go(left,-1)
 if(right?.type==='driving'&&lane.speed>24&&sim.time-(site.lastShift??-9)>8&&hit.gap>e.v*3&&free(right)){
  const clear=!sim.cars.some(o=>{const q=net.onLane(right,o.x,o.z),d=(o.x-e.x)*sin(e.h)-(o.z-e.z)*cos(e.h);return q.dist<1.9&&d>0&&d<e.v*6&&o.v<v0*.93})
  if(clear)return go(right,1)
 }
 return none
}
// ---------------------------------------------------------------- guidance
export function siteNav(e,sim){
 const p=e.site,r=e.route
 if(r&&r.status==='driving'){
  const turn=r.turn&&r.toTurn<250?r.turn:null
  return {next:turn?'Gym road':r.name,distance:turn?r.toTurn:r.remaining,destination:r.name,remaining:r.remaining,status:r.status,command:turn&&r.toTurn<120?turn:'straight',limit:Math.round(p.limit*3.6),text:turn&&r.toTurn<120?'Turn '+turn:'Continue to '+r.name}
 }
 const q=sim?.site?.signs?news(sim):null;if(q)return {next:q.lane||q.title,distance:0,command:'straight',limit:Math.round(p.limit*3.6),text:q.title+(q.lane?' · '+q.lane:''),news:q}
 return {next:p.road||'Open ground',distance:0,command:'straight',limit:Math.round(p.limit*3.6),text:p.lane==null?'Off the road':'Follow '+(p.road||'the road')}
}
function lap(sim){
 const s=sim.site,w=sim.world,e=sim.ego
 if(!w.line||e.site.road!=='Tanit Ring')return
 const u=e.site.m,L=w.line.length,last=s.lapAt??u
 if(last>L*.8&&u<L*.2){if(s.lapStart!=null){s.laps.push(+(sim.time-s.lapStart).toFixed(3));if(s.laps.length>12)s.laps.shift()}s.lapStart=sim.time}
 s.lapAt=u
}
