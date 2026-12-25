// Runs a scenario model (osc.js) inside a simulation. Pure logic, deterministic,
// 60 Hz, no clock and no random numbers. Everything needed to continue a run is
// plain data in sim.story.data, so a copy of the simulation can be re-attached
// with attachStory(sim).
//
// Works on sites (sim.world.net) and on the first world (no sim.world: world
// positions and positions relative to other entities only).
// World here is the simulation world: X east, Z south, heading h clockwise from north.
// Scenario models use OpenDRIVE coordinates (x east, y north, h counter-clockwise from east).
import {crossSection,planPoint} from './net.js'
import {egoSize,wheelbase,rearOffset} from './catalog.js'
import {defaultDims,actionsOf} from './osc.js'
const {sin,cos,atan2,atan,sqrt,hypot,abs,min,max,floor,round,PI}=Math
const wrap=a=>atan2(sin(a),cos(a))
const clamp=(v,l,h)=>max(l,min(h,v))
export const FIRST_ID=60000
export const DT=1/60
const RULES={greater:(a,b)=>a>b,less:(a,b)=>a<b,equal:(a,b)=>abs(a-b)<1e-6,greaterOrEqual:(a,b)=>a>=b-1e-9,lessOrEqual:(a,b)=>a<=b+1e-9,notEqual:(a,b)=>abs(a-b)>=1e-6}
// ---------------------------------------------------------------- coordinates
const originOf=sim=>sim?.world?.net?.origin??sim?._origin??{x:0,z:0}
export const toSim=(o,p)=>({x:o.x+p.x,z:o.z-p.y,h:wrap(PI/2-(p.h??0))})
export const toOd=(o,p)=>({x:p.x-o.x,y:o.z-p.z,h:wrap(PI/2-p.h)})
const fwd=h=>[sin(h),-cos(h)]
const rgt=h=>[cos(h),sin(h)]
const netOf=sim=>sim?.world?.net??null
// ---------------------------------------------------------------- boxes
export const boxOf=a=>({x:a.x,z:a.z,h:a.h,w:a.w??1.8,l:a.l??4.5})
const corners=b=>{
 const [fx,fz]=fwd(b.h),[rx,rz]=rgt(b.h),hl=b.l/2,hw=b.w/2
 return [[b.x+fx*hl+rx*hw,b.z+fz*hl+rz*hw],[b.x+fx*hl-rx*hw,b.z+fz*hl-rz*hw],[b.x-fx*hl-rx*hw,b.z-fz*hl-rz*hw],[b.x-fx*hl+rx*hw,b.z-fz*hl+rz*hw]]
}
export function overlap(a,b){
 if(hypot(a.x-b.x,a.z-b.z)>(a.l+b.l+a.w+b.w)/2+1)return false
 const A=corners(a),B=corners(b)
 for(const h of [a.h,a.h+PI/2,b.h,b.h+PI/2]){
  const ax=sin(h),az=-cos(h)
  let a0=Infinity,a1=-Infinity,b0=Infinity,b1=-Infinity
  for(const [x,z] of A){const p=x*ax+z*az;a0=min(a0,p);a1=max(a1,p)}
  for(const [x,z] of B){const p=x*ax+z*az;b0=min(b0,p);b1=max(b1,p)}
  if(a1<b0||b1<a0)return false
 }
 return true
}
const segDist=(px,pz,ax,az,bx,bz)=>{const dx=bx-ax,dz=bz-az,l=dx*dx+dz*dz||1,u=clamp(((px-ax)*dx+(pz-az)*dz)/l,0,1);return hypot(px-ax-u*dx,pz-az-u*dz)}
// Distance between the outlines, 0 when they touch.
export function boxGap(a,b){
 if(overlap(a,b))return 0
 const A=corners(a),B=corners(b)
 let d=Infinity
 for(const [P,Q] of [[A,B],[B,A]])for(const [x,z] of P)for(let i=0;i<4;i++){const s=Q[i],e=Q[(i+1)%4];d=min(d,segDist(x,z,s[0],s[1],e[0],e[1]))}
 return d
}
const velOf=a=>{const [fx,fz]=fwd(a.h);return [fx*(a.v??0),fz*(a.v??0)]}
// Time to collision at constant velocity and heading. Infinity when none within the horizon.
export function ttcOf(a,b,horizon=8,step=.05,turn=0){
 const [ax,az]=velOf(a),[bx,bz]=velOf(b),A=boxOf(a),B=boxOf(b)
 if(overlap(A,B))return 0
 const rv=hypot(ax-bx,az-bz)
 if(hypot(a.x-b.x,a.z-b.z)>rv*horizon+(A.l+B.l+A.w+B.w)/2+1)return Infinity
 // On a bend the own way is an arc: the yaw rate is known from the car.
 if(turn){
  let x=a.x,z=a.z,h=a.h
  for(let t=step;t<=horizon;t+=step){h+=turn*step*.5;x+=sin(h)*a.v*step;z-=cos(h)*a.v*step;h+=turn*step*.5;if(overlap({...A,x,z,h},{...B,x:b.x+bx*t,z:b.z+bz*t}))return t}
  return Infinity
 }
 for(let t=step;t<=horizon;t+=step)if(overlap({...A,x:a.x+ax*t,z:a.z+az*t},{...B,x:b.x+bx*t,z:b.z+bz*t}))return t
 return Infinity
}
// The way of the ego along its lanes for the next seconds, as boxes.
function egoWay(sim,A,horizon,step){
 const d=sim.story.data,e=sim.ego,net=netOf(sim),k=e.site;if(!net||k?.lane==null||A.v<.6||d.ego.lat)return null
 let at=net.lanes[k.lane],m=net.onLane(at,e.x,e.z).m,first=at;const out=[],off=k.off??0,turn=wrap(e.h-net.along(at,m,0).h);if(abs(turn)>.5)return null
 for(let t=step;t<=horizon;t+=step){
  m+=A.v*step;while(m>at.length){const nx=nextStraight(at,d.model.ego.turn);if(!nx)return out.length?out:null;m-=at.length;at=nx}
  const p=net.along(at,m,at===first?off*max(0,1-t/2):0);out.push({...A,x:p.x,z:p.z,h:p.h,t})
 }
 return out
}
function wayTtc(way,o){
 const [vx,vz]=velOf(o),B=boxOf(o)
 for(const p of way)if(overlap(p,{...B,x:o.x+vx*p.t,z:o.z+vz*p.t}))return p.t
 return Infinity
}
// ---------------------------------------------------------------- positions
function lanePose(net,p){
 const road=net.byId.get(String(p.road))
 if(!road)throw Error('Road '+p.road+' does not exist on this map')
 const s=clamp(p.s,0,road.length),c=crossSection(road,clamp(s,1e-6,road.length-1e-6))
 const row=c.rows.find(r=>r.lane.id===+p.lane)
 if(!row)throw Error('Road '+p.road+' has no lane '+p.lane+' at s='+s.toFixed(1))
 const q=net.pose(road,s,(row.t0+row.t1)/2+(p.offset??0))
 return {x:q.x,z:q.z,h:+p.lane>0?wrap(q.h+PI):q.h,y:q.y,road,s,lane:+p.lane,section:c.index}
}
// pos → {x,z,h,y?}; refs gives the pose of other entities by name
export function resolvePos(sim,pos,refs=()=>null){
 if(!pos)throw Error('Missing position')
 const net=netOf(sim),o=originOf(sim)
 if(pos.world){const q=toSim(o,pos.world);return {...q,y:null}}
 if(pos.rel){
  const r=refs(pos.rel.to);if(!r)throw Error('Relative position refers to unknown entity '+pos.rel.to)
  const [fx,fz]=fwd(r.h),[rx,rz]=rgt(r.h),dx=pos.rel.dx??0,dy=pos.rel.dy??0
  // dy to the left of the reference
  return {x:r.x+fx*dx-rx*dy,z:r.z+fz*dx-rz*dy,h:wrap(r.h-(pos.rel.dh??0)),y:null}
 }
 if(!net)throw Error('Lane, road and lane-relative positions need a map')
 if(pos.lane)return lanePose(net,pos.lane)
 if(pos.road){const road=net.byId.get(String(pos.road.road));if(!road)throw Error('Road '+pos.road.road+' does not exist');const q=net.pose(road,clamp(pos.road.s,0,road.length),pos.road.t??0);return {x:q.x,z:q.z,h:q.h,y:q.y}}
 if(pos.relLane){
  const r=refs(pos.relLane.to);if(!r)throw Error('Relative lane position refers to unknown entity '+pos.relLane.to)
  const q=net.nearestLane(r.x,r.z,r.h,14)
  if(!q)throw Error('Entity '+pos.relLane.to+' is not on a lane')
  let lane=q.lane
  for(let i=0;i<abs(pos.relLane.dLane??0);i++){const n=idStep(lane,pos.relLane.dLane>0);if(n)lane=n}
  const p=net.along(lane,q.m+(pos.relLane.ds??0),pos.relLane.offset??0)
  return {x:p.x,z:p.z,h:p.h,y:p.y}
 }
 throw Error('Unknown position')
}
// OpenDRIVE: a higher lane id is toward the centre for right-hand lanes (id<0) and away from it for left-hand lanes.
export const nextStraight=(lane,turn='straight')=>lane.next.find(l=>l.turn===turn)??lane.next.find(l=>l.turn==='straight'||!l.turn)??lane.next[0]
const idStep=(lane,up)=>up?(lane.dir>0?lane.inner:lane.outer):(lane.dir>0?lane.outer:lane.inner)
// Start data for createSim: {x,z,h} of the ego and its speed.
export function egoStart(net,model){
 const o=net?.origin??{x:0,z:0}
 const p=model.ego.start
 if(p.rel)throw Error('The ego start must be a world or lane position')
 const r=resolvePos({world:{net}},p)
 return {x:r.x,z:r.z,h:r.h,speed:model.ego.speed??0}
}
// ---------------------------------------------------------------- actors
const KIND={car:'car',van:'car',target:'car',truck:'truck',bus:'bus',bicycle:'cyclist',motorcycle:'cyclist',pedestrian:'person',child:'person',robot:'robot',object:'object'}
function makeActor(id,e,pose,opts){
 const d={...defaultDims(e.category),...(e.dims??{})}
 const kind=KIND[e.category]??'car',base={id,kind:kind==='object'?'cone':kind,x:pose.x,z:pose.z,h:pose.h,v:e.speed??0,ground:pose.y??0,w:d.w,l:d.l,height:d.h,scripted:true,label:e.name,model:e.model??(e.category==='child'?'child':e.category==='motorcycle'?'motorcycle':e.category==='target'?'gvt':undefined),story:true,category:e.category}
 if(kind==='car'||kind==='truck'||kind==='bus'){Object.assign(base,{lane:null,m:0,off:0,path:[],dir:1,track:0,brake:false,indicator:0,s:0,d:0,wait:0,since:0,style:.5,still:false})}
 else if(kind==='cyclist')Object.assign(base,{lane:null,m:0,off:0,path:[],dir:1,track:0,brake:false,indicator:0,s:0,d:0,style:.5})
 else if(kind==='person'||kind==='robot')Object.assign(base,{edge:null,moving:false,walk:0,stride:0,s:0,d:0,crossing:false,wait:0,pace:1})
 if(e.category==='child')base.height=d.h
 if(opts?.avatar){const av=opts.avatar(e);if(av!=null)base.avatar=av}
 if(kind==='object'){base.mass=e.mass??30;base.r=undefined;base.kind='cone';base.object=true}
 return base
}
const listFor=(sim,a)=>a.kind==='person'||a.kind==='robot'?(sim.people??=[]):a.kind==='cone'?(sim.objects??=[]):(sim.cars??=[])
const findActor=(sim,id)=>{for(const k of ['cars','people','objects']){const a=sim[k]?.find(x=>x.id===id);if(a)return a}return null}
// ---------------------------------------------------------------- start
// Installs sim.story, creates the actors. Call once before the first step.
// opts: {avatar(entity), onEnvironment(env), egoBox}
export function startStory(sim,model,opts={}){
 const net=netOf(sim)
 if(opts.origin)sim._origin=opts.origin
 const data={schema:'tani.story/1',model:JSON.parse(JSON.stringify(model)),n:0,t:0,dt:DT,done:false,ev:{},act:{},rt:{},ids:{},log:[],coll:[],impacts:{},crit:{},signals:{},environment:model.environment??{},
  v0:sim.ego.v??model.ego.speed??0,egoPrev:null,prev:{},ego:{vTarget:model.ego.setSpeed??model.ego.speed??sim.ego.v??0,sp:null,lat:null,off:0},min:{ttc:Infinity,dist:Infinity,ttcWho:null},maxOff:0,egoTraveled:0,reached:{},warnings:[...(model.warnings??[])]}
 sim.story={data}
 attachStory(sim,opts)
 // remove earlier story actors of the same simulation
 for(const k of ['cars','people','objects'])if(sim[k])sim[k]=sim[k].filter(a=>!a.story)
 const ref=name=>name===model.ego.name?sim.ego:data.ids[name]!=null?findActor(sim,data.ids[name]):null
 let id=FIRST_ID
 const placed=new Map()
 // entities whose start refers to others are placed after them
 const pending=[...model.entities]
 let guard=pending.length*pending.length+4
 while(pending.length&&guard--){
  const e=pending.shift()
  const needs=e.start.rel?.to??e.start.relLane?.to
  if(needs&&needs!==model.ego.name&&!data.ids[needs]){pending.push(e);continue}
  const pose=resolvePos(sim,e.start,ref)
  const a=makeActor(id,e,pose,opts)
  if(a.ground==null||pose.y==null)a.ground=net?(net.locate(a.x,a.z)?.y??0)+(a.kind==='cone'?0:.018):0
  else a.ground+=.018
  listFor(sim,a).push(a)
  data.ids[e.name]=id++
  const rt={name:e.name,id:a.id,mode:'free',x:a.x,z:a.z,h:a.h,v:e.speed??0,acc:0,y:a.ground,speedSet:[],lane:null,m:0,off:0,path:[],sp:null,lat:null,traj:null,gap:null,loose:false,hidden:false,traveled:0,still:0,category:e.category,model:e.model,w:a.w,l:a.l}
  if(net&&(e.start.lane||e.start.road)&&['car','van','truck','bus','target','bicycle','motorcycle'].includes(e.category))attachLane(sim,rt)
  data.rt[e.name]=rt
 }
 if(pending.length)throw Error('Entity start positions refer to each other in a circle')
 // the ego takes part with its own runtime for speed and lane events
 data.rt[model.ego.name]={name:model.ego.name,id:-1,ego:true,mode:'free',x:sim.ego.x,z:sim.ego.z,h:sim.ego.h,v:sim.ego.v??0,acc:0,sp:null,lat:null,speedSet:[],category:'car',w:egoSize(sim.ego)[0],l:egoSize(sim.ego)[2],traveled:0,still:0}
 for(const a of model.acts??[]){data.act[a.name]={state:a.trigger?'wait':'run',t0:a.trigger?null:0,cs:[]};for(const ev of a.events??[])data.ev[ev.name]={state:'wait',act:a.name,t0:null,t1:null,cs:[],tTrue:null,items:[]}}
 const log=(t,type,rest)=>{if(data.log.length<600)data.log.push({t,type,...rest})}
 log(0,'start',{name:model.name})
 for(const w of data.warnings)log(0,'warning',{text:w})
 return sim.story
}
// Re-create the hook functions after the simulation was copied or restored from plain data.
export function attachStory(sim,opts={}){
 const s=sim.story;if(!s?.data)return null
 s.opts=opts
 s.before=(sim,dt)=>storyBefore(sim,dt??DT)
 s.after=(sim,dt)=>storyAfter(sim,dt??DT)
 return s
}
export function stopStory(sim){if(sim.story){for(const k of ['cars','people','objects'])if(sim[k])sim[k]=sim[k].filter(a=>!a.story);delete sim.story}}
// ---------------------------------------------------------------- lane attach and motion
function attachLane(sim,rt){
 const net=netOf(sim);if(!net)return false
 const q=net.nearestLane(rt.x,rt.z,rt.h,6)
 if(!q||abs(wrap(q.h-rt.h))>1.2)return false
 rt.mode='lane';rt.lane=q.lane.index;rt.m=q.m;rt.off=q.d;rt.path=[]
 return true
}
const speedAt=(sp,t,v)=>{
 if(!sp)return v
 const u=sp.dur>0?clamp((t-sp.t0)/sp.dur,0,1):1
 if(sp.shape==='sinusoidal')return sp.v0+(sp.v1-sp.v0)*(1-cos(PI*u))/2
 return sp.v0+(sp.v1-sp.v0)*u
}
const latAt=(l,t)=>{
 const u=l.dur>0?clamp((t-l.t0)/l.dur,0,1):1
 const f=l.shape==='step'?1:l.shape==='linear'?u:l.shape==='cubic'?u*u*(3-2*u):(1-cos(PI*u))/2
 return l.from+(l.to-l.from)*f
}
function pointOnPath(pts,s){
 if(s<=0)return {x:pts[0][0],z:pts[0][1],h:pts[0][2],i:0}
 let lo=0,hi=pts.length-1
 if(s>=pts[hi][3])return {x:pts[hi][0],z:pts[hi][1],h:pts[hi][2],i:hi,end:true}
 while(hi-lo>1){const m=(lo+hi)>>1;if(pts[m][3]<=s)lo=m;else hi=m}
 const a=pts[lo],b=pts[hi],u=(s-a[3])/(b[3]-a[3]||1)
 return {x:a[0]+(b[0]-a[0])*u,z:a[1]+(b[1]-a[1])*u,h:atan2(b[0]-a[0],-(b[1]-a[1])),i:lo}
}
const buildPath=pts=>{let s=0;return pts.map((p,i)=>{if(i)s+=hypot(p[0]-pts[i-1][0],p[1]-pts[i-1][1]);return [p[0],p[1],p[2],s,p[4]]})}
// One tick of motion with speed ds/dt. Returns nothing, changes rt.
function move(sim,data,rt,v,dt,t){
 const ds=v*dt
 if(rt.mode==='traj'&&rt.traj){
  const tj=rt.traj
  if(tj.timed){
   const tt=t+dt-tj.t0,P=tj.pts
   // pts[4] is time
   let i=0;while(i<P.length-2&&P[i+1][4]<=tt)i++
   const a=P[i],b=P[min(i+1,P.length-1)],u=b[4]>a[4]?clamp((tt-a[4])/(b[4]-a[4]),0,1):1
   const nx=a[0]+(b[0]-a[0])*u,nz=a[1]+(b[1]-a[1])*u
   const d=hypot(nx-rt.x,nz-rt.z)
   if(d>1e-6)rt.h=atan2(nx-rt.x,-(nz-rt.z))
   rt.v=d/dt;rt.x=nx;rt.z=nz
   if(tt>=P.at(-1)[4]){tj.done=true;rt.mode='free';rt.v=0}
  }else{
   tj.s+=ds
   const p=pointOnPath(tj.pts,tj.s)
   rt.x=p.x;rt.z=p.z;rt.h=p.end?rt.h:p.h
   if(p.end){tj.done=true;rt.mode='free'}
  }
  return
 }
 if(rt.mode==='lane'){
  const net=netOf(sim);let lane=net?.lanes[rt.lane]
  if(!lane){rt.mode='free'}
  else{
   const prevOff=rt.off
   rt.m+=ds
   while(rt.m>lane.length){
    const next=rt.path.length?net.lanes[rt.path.shift()]:nextStraight(lane)
    if(!next){
     // end of the road: carry on straight
     const p=net.along(lane,lane.length,rt.off);rt.x=p.x;rt.z=p.z;rt.h=p.h;rt.mode='free'
     const over=rt.m-lane.length;rt.x+=sin(rt.h)*over;rt.z-=cos(rt.h)*over;return
    }
    rt.m-=lane.length;lane=next;rt.lane=next.index
   }
   // lateral movement
   if(rt.lat){
    const l=rt.lat,off=latAt(l,t+dt)
    rt.off=off
    if(t+dt>=l.t0+l.dur-1e-9){l.done=true;if(l.kind==='change')rt.lat=null}
   }
   const p=net.along(lane,rt.m,rt.off),yaw=ds>1e-6?atan((rt.off-prevOff)/ds):0
   rt.x=p.x;rt.z=p.z;rt.y=p.y;rt.h=wrap(p.h-yaw)
   return
  }
 }
 const [fx,fz]=fwd(rt.h)
 rt.x+=fx*ds;rt.z+=fz*ds
}
// ---------------------------------------------------------------- helpers for triggers
function poseOf(sim,data,name){
 if(name===data.model.ego.name){const e=sim.ego,[w,,l]=egoSize(e);return {x:e.x,z:e.z,h:e.h,v:e.v??0,w,l,name}}
 const id=data.ids[name];if(id==null)return null
 const a=findActor(sim,id);if(!a)return null
 return {x:a.x,z:a.z,h:a.h,v:data.rt[name]?.v??a.v??0,w:a.w,l:a.l,name}
}
function relative(a,b){
 // b in the frame of a: u ahead, w to the right
 const [fx,fz]=fwd(a.h),[rx,rz]=rgt(a.h),dx=b.x-a.x,dz=b.z-a.z
 return {u:dx*fx+dz*fz,w:dx*rx+dz*rz}
}
function evalCond(sim,data,c,key,t){
 const who=c.entity??data.model.ego.name,A=poseOf(sim,data,who)
 const test=(v)=>RULES[c.rule??'greater'](v,c.value)
 let ok=false
 switch(c.type){
  case 'time':ok=RULES[c.rule??'greaterOrEqual'](t,c.value);break
  case 'afterEvent':{const e=data.ev[c.event];ok=!!e&&(c.state==='start'?e.state!=='wait':e.state==='done');break}
  case 'speed':ok=!!A&&test(A.v);break
  case 'acceleration':ok=!!A&&test(data.rt[who]?.acc??0);break
  case 'ttc':{const B=poseOf(sim,data,c.to??data.model.ego.name);ok=!!A&&!!B&&RULES[c.rule??'less'](ttcOf(A,B,12),c.value);break}
  case 'headway':{const B=poseOf(sim,data,c.to??data.model.ego.name);if(A&&B){const r=relative(A,B),gap=r.u-(A.l+B.l)/2;ok=A.v>.1&&r.u>0&&RULES[c.rule??'less'](max(0,gap)/A.v,c.value)}break}
  case 'relativeDistance':{
   const B=poseOf(sim,data,c.to??data.model.ego.name)
   if(A&&B){
    const r=relative(B,A)
    const d=c.dim==='lateral'?max(0,abs(r.w)-(A.w+B.w)/2):c.dim==='euclidean'?boxGap(boxOf(A),boxOf(B)):max(0,abs(r.u)-(A.l+B.l)/2)
    ok=RULES[c.rule??'less'](d,c.value)
   }
   break
  }
  case 'distance':{if(A){const p=resolvePos(sim,c.position,n=>poseOf(sim,data,n));ok=RULES[c.rule??'less'](hypot(A.x-p.x,A.z-p.z),c.value)}break}
  case 'reachPosition':{if(A){const p=resolvePos(sim,c.position,n=>poseOf(sim,data,n));ok=hypot(A.x-p.x,A.z-p.z)<=(c.tolerance??1)}break}
  case 'signal':ok=data.signals[c.id]===c.state;break
  case 'inLane':{const net=netOf(sim);if(net&&A){const q=net.nearestLane(A.x,A.z,A.h,6);ok=!!q&&String(q.lane.road.id)===String(c.road)&&(c.lane==null||q.lane.id===+c.lane)}break}
  case 'standStill':ok=(data.rt[who]?.still??0)>=(c.value??0);break
  case 'collision':ok=data.coll.some(k=>(c.entity==null||k.a===who||k.b===who)&&(c.to==null||k.a===c.to||k.b===c.to));break
  case 'traveled':ok=(data.rt[who]?.traveled??0)>=c.value;break
  default:ok=false
 }
 // a condition with a delay holds after it has been true for that long
 const s=data.ev[key.ev]?.cs??data.act[key.act]?.cs
 if(c.delay>0){
  if(ok){if(s[key.i]==null)s[key.i]=t;ok=t-s[key.i]>=c.delay-1e-9}else s[key.i]=null
 }
 return ok
}
function evalTrigger(sim,data,tr,key,t){
 let i=0
 const walk=n=>{
  const list=n.all??n.any??[]
  const res=list.map(c=>(c.all||c.any)?walk(c):evalCond(sim,data,c,{...key,i:i++},t))
  return n.any?res.some(Boolean):res.every(Boolean)
 }
 return walk(tr)
}
// ---------------------------------------------------------------- actions
const num=(v,d)=>Number.isFinite(v)?v:d
function startAction(sim,data,ev,a,t){
 const rt=data.rt[ev.entity??data.model.ego.name]
 if(!rt)throw Error('Event '+ev.name+' belongs to unknown entity '+ev.entity)
 const item={type:a.type,rt:rt.name,t0:t}
 const net=netOf(sim)
 switch(a.type){
  case 'speed':case 'stop':{
   let v1=a.type==='stop'?0:a.target
   if(a.ref){const o=data.rt[a.ref.entity];const rv=a.ref.entity===data.model.ego.name?sim.ego.v??0:o?.v??0;v1=a.ref.mode==='factor'?rv*a.target:rv+a.target;if(a.continuous)item.cont=a}
   const v0=rt.v,d=abs(v1-v0)
   let dur=0
   const profile=a.type==='stop'?'linear':a.profile??'step'
   const rate=a.type==='stop'?(a.decel??6):a.rate
   if(profile!=='step'){
    if(a.time!=null)dur=a.time
    else if(rate!=null)dur=d/max(.01,rate)
    else if(a.distance!=null)dur=2*a.distance/max(.1,v0+v1)
    else dur=d/2.5
   }
   rt.sp={t0:t,v0,v1,dur,shape:profile==='sinusoidal'?'sinusoidal':'linear',cont:a.continuous?a:null}
   item.dur=dur;item.goal=v1
   if(rt.gap)rt.gap=null
   if(rt.ego)data.ego.sp=rt.sp
   break
  }
  case 'wait':item.dur=num(a.duration,0);break
  case 'laneChange':case 'laneOffset':{
   if(!net){item.dur=0;data.warnings.push('Lane changes need a map');break}
   if(rt.ego){const k=sim.ego.site;if(k?.lane!=null)Object.assign(rt,{mode:'lane',lane:k.lane,m:k.m,off:k.off??0})}
   else if(rt.mode!=='lane'&&!attachLane(sim,rt)){item.dur=0;data.warnings.push('Entity '+rt.name+' is not on a lane, lane change ignored');break}
   const lane=net.lanes[rt.lane]
   let from=rt.off,to,toLane=null
   if(a.type==='laneOffset')to=-(a.value??0)
   else{
    let rel=a.target?.rel
    if(a.target?.lane!=null)rel=a.target.lane-lane.id
    let n=lane
    for(let i=0;i<abs(rel??0);i++){const nx=idStep(n,rel>0);if(!nx)break;n=nx}
    if(n===lane){item.dur=0;break}
    // The lane that is left is given up at once: the offset to the new centre line decays to zero.
    const p=rt.ego?{x:sim.ego.x,z:sim.ego.z}:net.along(lane,rt.m,rt.off),q=net.onLane(n,p.x,p.z)
    from=q.d;to=a.offset?-a.offset:0;toLane=n.index
    rt.lane=n.index;rt.m=q.m;rt.off=q.d
   }
   const dist=abs(to-from)
   const dur=a.time!=null?a.time:a.distance!=null?a.distance/max(1,abs(rt.v)):a.rate!=null?(a.type==='laneOffset'?2*sqrt(dist/max(.01,a.rate)):dist/max(.05,a.rate)):3
   rt.lat={kind:a.type==='laneChange'?'change':'offset',t0:t,dur,from,to,shape:a.profile==='step'?'step':a.profile==='linear'?'linear':a.profile==='cubic'?'cubic':'sinusoidal',lane:toLane}
   item.dur=dur
   if(rt.ego){data.ego.lat=rt.lat}
   break
  }
  case 'trajectory':{
   let P=[]
   if(a.shape==='clothoid'){
    const o=originOf(sim),g={x:a.start.x,y:a.start.y,hdg:a.start.h??0,length:a.length,kind:'spiral',k0:a.curvature,k1:a.curvature+a.curvatureDot*a.length}
    const n=max(2,Math.ceil(a.length/.5))
    for(let i=0;i<=n;i++){const p=planPoint(g,a.length*i/n);const q=toSim(o,{x:p.x,y:p.y,h:p.hdg});P.push([q.x,q.z,q.h,0,a.t0!=null?a.t0+a.length*i/n/max(.1,rt.v):undefined])}
   }else for(const p of a.points){
    const r=resolvePos(sim,p.pos??{world:{x:p.x,y:p.y,h:p.h??0}},n=>poseOf(sim,data,n))
    P.push([r.x,r.z,r.h,0,p.t])
   }
   if(P.length<2){item.dur=0;break}
   const timed=a.timing?.domain==='time'&&P.every(p=>p[4]!=null)
   const scale=a.timing?.scale??1,off=a.timing?.offset??0
   if(timed)for(const p of P)p[4]=p[4]*scale+off
   const pts=buildPath(P)
   if(timed){pts.forEach((p,i)=>p[4]=P[i][4]);item.dur=P.at(-1)[4]}
   // start on the first point if the entity is not close to it
   if(hypot(rt.x-P[0][0],rt.z-P[0][1])>.5){rt.x=P[0][0];rt.z=P[0][1];rt.h=P[0][2]}
   rt.traj={pts,s:0,timed,t0:t,done:false};rt.mode='traj';rt.lat=null
   item.dur=timed?item.dur:pts.at(-1)[3]/max(.5,rt.v)
   item.traj=true
   break
  }
  case 'follow':{
   if(!net){item.dur=0;break}
   try{
    const stops=a.route.map(p=>{const r=resolvePos(sim,p);const q=net.nearestLane(r.x,r.z,r.h,6);if(!q)throw Error('route point is not on a lane');return q})
    if(rt.mode!=='lane')attachLane(sim,rt)
    const cur=net.lanes[rt.lane];let path=[]
    let from=cur
    for(const q of stops){const r=net.route(from,q.lane);if(!r)throw Error('no route');path.push(...r.slice(1).map(l=>l.index));from=q.lane}
    rt.path=path
   }catch(e){data.warnings.push('Route of '+rt.name+' not followed: '+e.message)}
   item.dur=0
   break
  }
  case 'gap':rt.gap={to:a.to,dist:a.distance,time:a.time,cont:a.continuous!==false};rt.sp=null;item.dur=0;break
  case 'appear':rt.hidden=false;item.dur=0;break
  case 'disappear':rt.hidden=true;item.dur=0;break
  case 'teleport':{const p=resolvePos(sim,a.pos,n=>poseOf(sim,data,n));rt.x=p.x;rt.z=p.z;rt.h=p.h;if(rt.mode==='lane'&&!attachLane(sim,rt))rt.mode='free';item.dur=0;break}
  case 'light':{
   const l=rt.lights??={};l[a.light]=a.state??'on'
   item.dur=0;break
  }
  case 'signal':data.signals[a.id??a.name]=a.state;item.dur=0;break
  case 'environment':{data.environment={...data.environment,...a.environment,weather:{...data.environment?.weather,...a.environment?.weather}};sim.story.opts?.onEnvironment?.(data.environment);item.dur=0;break}
  default:item.dur=0
 }
 data.ev[ev.name].items.push(item)
}
function itemDone(data,it,t){
 const rt=data.rt[it.rt]
 if(it.type==='speed'||it.type==='stop')return t>=it.t0+it.dur-1e-9
 if(it.type==='wait'||it.dur!=null&&!it.traj&&it.type!=='laneChange'&&it.type!=='laneOffset')return t>=it.t0+(it.dur??0)-1e-9
 if(it.type==='laneChange'||it.type==='laneOffset')return t>=it.t0+it.dur-1e-9
 if(it.type==='trajectory')return !rt.traj||rt.traj.done||t>=it.t0+it.dur
 return true
}
// ---------------------------------------------------------------- criteria and collisions
function recordCollision(sim,data,rt,A0,E0,prevA,prevE,t){
 // speeds from before the contact: the physics of the site has already reacted in the tick
 const A={...A0,v:prevA.v??A0.v,a:prevA.a??A0.a},E={...E0,v:prevE.v??E0.v}
 // refine the moment of first contact between the previous and this tick
 let lo=0,hi=1
 const at=f=>[{...A,x:prevA.x+(A.x-prevA.x)*f,z:prevA.z+(A.z-prevA.z)*f,h:prevA.h+wrap(A.h-prevA.h)*f},{...E,x:prevE.x+(E.x-prevE.x)*f,z:prevE.z+(E.z-prevE.z)*f,h:prevE.h+wrap(E.h-prevE.h)*f}]
 if(!overlap(...at(0).map(boxOf)))for(let i=0;i<24;i++){const m=(lo+hi)/2;const [a,e]=at(m);if(overlap(boxOf(a),boxOf(e)))hi=m;else lo=m}
 else hi=0
 const [a1,e1]=at(hi)
 const tc=t-DT*(1-hi)
 const [fx,fz]=fwd(a1.h),[rx,rz]=rgt(a1.h)
 const dx=e1.x-a1.x,dz=e1.z-a1.z
 const xl=dx*fx+dz*fz,yl=dx*rx+dz*rz
 const va=[fx*(A.v??0),fz*(A.v??0)],[gx,gz]=fwd(E.h),ve=[gx*(E.v??0),gz*(E.v??0)]
 const rv=[ve[0]-va[0],ve[1]-va[1]]
 const relU=rv[0]*fx+rv[1]*fz,relW=rv[0]*rx+rv[1]*rz,closing=-relU
 // reference point of the target: front (+1), centre (0) or rear (-1) of its own length
 const refAlong=data.model.meta?.ncap?.ref?.[rt.name]??0
 const [ex,ez]=fwd(e1.h)
 const refx=e1.x+ex*refAlong*(E.l/2),refz=e1.z+ez*refAlong*(E.l/2)
 const rxl=(refx-a1.x)*fx+(refz-a1.z)*fz,ryl=(refx-a1.x)*rx+(refz-a1.z)*rz
 // lateral position of the reference point when it crosses the front or rear plane of the ego
 const side=abs(yl)>=(A.w+E.w)/2-.15?(yl>0?'right':'left'):xl>0?'front':'rear'
 let latFront=ryl
 const plane=side==='rear'?-A.l/2:A.l/2
 // the ego may still be accelerating: rxl + relU*t - a*t*t/2 = plane
 {
  // a centre reference lies half the target extent behind the contact face
  const dh=e1.h-a1.h,ext=refAlong===0?(abs(cos(dh))*E.l+abs(sin(dh))*E.w)/2:0
  const ae=A.a??0,c0=rxl-plane-(side==='rear'?-ext:ext)
  let dtc=null
  if(abs(ae)>1e-3){const D=relU*relU+2*ae*c0;if(D>=0){const q1=(relU+sqrt(D))/ae,q2=(relU-sqrt(D))/ae;const c=[q1,q2].filter(x=>x>=-.2&&x<1).sort((a,b)=>abs(a)-abs(b));dtc=c[0]??null}}
  else if(abs(relU)>.05){const q=-c0/relU;if(q>=-1e-6&&q<5)dtc=q}
  if(dtc!=null)latFront=ryl+relW*dtc
 }
 const wA=A.w
 data.coll.push({t:tc,a:data.model.ego.name,b:rt.name,side,egoSpeed:A.v??0,relSpeed:hypot(rv[0],rv[1]),closing,
  pctWidth:(.5-latFront/wA)*100,pctLength:((rxl+A.l/2)/A.l)*100,lateral:latFront,x:e1.x,z:e1.z,pos:{x:a1.x,z:a1.z,h:a1.h}})
 data.impacts[rt.name]=data.coll.at(-1)
 if(data.log.length<600)data.log.push({t:tc,type:'collision',with:rt.name,side,egoSpeed:A.v??0,relSpeed:hypot(rv[0],rv[1])})
}
function sense(sim,data,t){
 const e=sim.ego,[w,,l]=egoSize(e),A={x:e.x,z:e.z,h:e.h,v:e.v??0,w,l}
 A.a=data.egoPrev?((A.v-data.egoPrev.v)/DT):0
 const net=netOf(sim)
 // collisions with the ego
 for(const [name,rt] of Object.entries(data.rt)){
  if(rt.ego||rt.hidden||rt.model==='door')continue
  const a=findActor(sim,rt.id);if(!a)continue
  const E={x:a.x,z:a.z,h:a.h,v:rt.loose?a.v:rt.v,w:a.w??1.8,l:a.l??4.5}
  const prev=data.prev[name]??E,prevA=data.egoPrev??A
  if(!data.impacts[name]&&(overlap(boxOf(A),boxOf(E))||(a.loose||a.fall)&&hypot(a.x-A.x,a.z-A.z)<(A.l+E.l)/2+1.5))recordCollision(sim,data,rt,A,E,prevA,prev,t)
  data.prev[name]={x:E.x,z:E.z,h:E.h,v:E.v}
  const g=boxGap(boxOf(A),boxOf(E))
  if(g<data.min.dist)data.min.dist=g
  // TTC every third tick
  if(data.n%3===0&&g<80){const q=ttcOf(A,E,8,.1);if(q<data.min.ttc){data.min.ttc=q;data.min.ttcWho=name}}
  // loose cars and fallen people are no longer scripted
  if(!rt.loose&&(a.loose||a.fall)){rt.loose=true;if(data.log.length<600)data.log.push({t,type:'loose',name})}
 }

 for(const [an,bn] of data.model.meta?.pairs??[]){
  const key=an+'|'+bn;if(data.impacts[key])continue
  const ra=data.rt[an],rb=data.rt[bn];if(!ra||!rb||ra.hidden||rb.hidden)continue
  const x=findActor(sim,ra.id),y=findActor(sim,rb.id);if(!x||!y)continue
  if(overlap(boxOf(x),boxOf(y))){data.impacts[key]={t,a:an,b:bn};data.coll.push({t,a:an,b:bn,side:'pair',egoSpeed:0,relSpeed:hypot(ra.v-rb.v,0),pair:true});if(data.log.length<600)data.log.push({t,type:'collision',with:bn,between:an})}
 }
 data.egoPrev={...A}
 data.egoTraveled+=0
 // lane departure of the ego
 if(net&&e.site?.lane!=null){
  const lane=net.lanes[e.site.lane]
  if(lane&&!lane.junction){
   const q=net.onLane(lane,e.x,e.z),half=q.w/2,dep=data.dep??={right:-9,left:-9,rightAbs:-9,leftAbs:-9}
   data.maxOff=max(data.maxOff,abs(q.d)+w/2-half)
   dep.right=max(dep.right,q.d+w/2-half);dep.left=max(dep.left,-q.d+w/2-half);dep.rightAbs=max(dep.rightAbs,q.d+w/2);dep.leftAbs=max(dep.leftAbs,-q.d+w/2)
  }
 }
 for(const c of data.model.criteria??[])if(c.type==='reached'&&!data.reached[c.name??'p']){
  try{const p=resolvePos(sim,c.position,n=>poseOf(sim,data,n));if(hypot(e.x-p.x,e.z-p.z)<=(c.tolerance??2))data.reached[c.name??'p']=t}catch{}
 }
}
// Speed signs are objects with the model "speed-NN"; the ego passes them and the limit changes.
function signs(sim,data){
 for(const [name,rt] of Object.entries(data.rt)){
  if(rt.ego||!/^speed-\d+$/.test(rt.model??''))continue
  const e=sim.ego,r=relative({x:e.x,z:e.z,h:e.h},rt)
  if(r.u<0&&!rt.passed){rt.passed=true;data.ego.limit=+rt.model.slice(6)/3.6;data.ego.limitT=data.t;data.ego.vAtSign=e.v??0}
 }
}
export function evaluateCriteria(sim){
 const d=sim.story?.data;if(!d)return []
 const out=[]
 const km=v=>v*3.6
 const ego=d.model.ego.name
 for(const c of d.model.criteria??[]){
  const r={type:c.type,label:c.label??c.type,pass:true,value:null,limit:null}
  const coll=c.entity?d.coll.filter(k=>k.b===c.entity):d.coll
  switch(c.type){
   case 'collision':r.value=coll.length>0;r.pass=c.expect===true?coll.length>0:coll.length===0;r.limit=c.expect===true?'collision':'none';break
   case 'minTTC':r.value=d.min.ttc;r.limit=c.min??1.5;r.pass=d.min.ttc>=r.limit;break
   case 'impactSpeed':{const v=coll.length?km(coll[0].egoSpeed):0;r.value=v;r.limit=c.max??0;r.pass=v<=r.limit+1e-9;break}
   case 'speedReduction':{const v1=coll.length?coll[0].egoSpeed:(sim.ego.v??0);r.value=km(d.v0-v1);r.limit=km(c.min??0);r.pass=r.value>=r.limit-1e-9;break}
   case 'laneDeparture':{const dp=d.dep??{right:-9,left:-9,rightAbs:-9,leftAbs:-9};const side=c.side??'any';let v
    if(c.edge!=null)v=side==='left'?dp.leftAbs-c.edge:side==='right'?dp.rightAbs-c.edge:max(dp.leftAbs,dp.rightAbs)-c.edge
    else v=side==='left'?dp.left:side==='right'?dp.right:max(dp.left,dp.right)
    v=max(0,v);r.value=v;r.limit=c.max??0;r.pass=v<=r.limit+1e-6;break}
   case 'minDistance':r.value=d.min.dist;r.limit=c.min??0;r.pass=d.min.dist>=r.limit;break
   case 'speedLimit':{const lim=(c.limit??0)/3.6,t0=d.ego.limitT;r.limit=c.limit;r.value=t0==null?null:(sim.ego.v??0)*3.6;r.pass=t0!=null&&(sim.ego.v??0)<=lim+(c.tolerance??1)/3.6;break}
   case 'reached':{const k=d.reached[c.name??'p'];r.value=k??null;r.pass=k!=null;r.limit='reach';break}
   default:r.pass=false;r.label='unknown criterion '+c.type
  }
  out.push(r)
 }
 return out
}
// Exit warning: the door of the parked ego stays shut while a road user comes from behind.
function doorHeld(sim,d,ev){
 if(!has(d.model.ego.controller,'door')||d.model.entities.find(e=>e.name===ev.entity)?.model!=='door')return false
 const e=sim.ego,[fx,fz]=fwd(e.h),held=Object.values(d.rt).some(r=>{
  if(r.ego||r.loose||r.name===ev.entity)return false
  const q=findActor(sim,r.id);if(!q||(r.v??0)<.5)return false
  const u=(q.x-e.x)*fx+(q.z-e.z)*fz,vu=r.v*(sin(q.h)*fx-cos(q.h)*fz),s=abs(-(q.x-e.x)*fz+(q.z-e.z)*fx)
  return s<3&&(abs(u)<3||u*vu<0&&abs(u/vu)<5)
 })
 if(held&&!d.ego.doorHeld){d.ego.doorHeld=d.t;if(d.log.length<600)d.log.push({t:d.t,type:'door held'})}
 return held
}
// ---------------------------------------------------------------- the two hooks
function storyBefore(sim,dt){
 const data=sim.story?.data;if(!data)return
 const t=round(data.n*dt*1e6)/1e6
 data.t=t
 const net=netOf(sim)
 // the ego as seen by the runtime
 const er=data.rt[data.model.ego.name]
 if(er){er.x=sim.ego.x;er.z=sim.ego.z;er.h=sim.ego.h;er.v=sim.ego.v??0}
 sense(sim,data,t);elk(sim,data,t);signs(sim,data)
 if(!data.done){
  // acts
  for(const a of data.model.acts??[]){
   const st=data.act[a.name]
   if(st.state==='wait'&&evalTrigger(sim,data,a.trigger,{act:a.name},t)){st.state='run';st.t0=t;if(data.log.length<600)data.log.push({t,type:'act',name:a.name})}
  }
  for(const a of data.model.acts??[]){
   if(data.act[a.name].state!=='run')continue
   for(const ev of a.events??[]){
    const st=data.ev[ev.name]
    if(st.state==='wait'){
     const hit=evalTrigger(sim,data,ev.trigger,{ev:ev.name},t)&&!doorHeld(sim,data,ev)
     if(hit&&st.tTrue==null)st.tTrue=t
     if(!hit&&st.tTrue==null)continue
     if(t-st.tTrue>=(ev.delay??0)-1e-9){
      st.state='run';st.t0=t
      for(const ac of actionsOf(ev))startAction(sim,data,ev,ac,t)
      if(data.log.length<600)data.log.push({t,type:'event',name:ev.name,entity:ev.entity})
     }
    }
    if(st.state==='run'&&st.items.every(it=>itemDone(data,it,t))){st.state='done';st.t1=t;if(data.log.length<600)data.log.push({t,type:'end',name:ev.name})}
   }
  }
  const dur=data.model.duration
  if(dur!=null&&t>=dur)finish(sim,data,t)
  else if(dur==null){
   const evs=Object.values(data.ev),allDone=evs.length>0&&evs.every(e=>e.state==='done')
   if(allDone&&data.endAt==null)data.endAt=t+3
   if(data.endAt!=null&&t>=data.endAt)finish(sim,data,t)
   if(t>=(data.model.maxTime??60))finish(sim,data,t)
  }
 }
 // motion of the scripted entities and of the ego targets
 for(const rt of Object.values(data.rt)){
  if(rt.loose&&!rt.ego)continue
  // speed controllers
  let v=rt.v
  if(rt.gap){
   const A=poseOf(sim,data,rt.name),B=poseOf(sim,data,rt.gap.to)
   if(A&&B){const r=relative(A,B),gap=r.u-(A.l+B.l)/2,want=rt.gap.dist??(rt.gap.time??1)*A.v+2;const a=clamp(.5*(gap-want)+1.0*((B.v??0)-v),-6,3);v=max(0,v+a*dt)}
  }else if(rt.sp){
   if(rt.sp.cont){const c=rt.sp.cont,ro=c.ref.entity===data.model.ego.name?sim.ego.v??0:data.rt[c.ref.entity]?.v??0;rt.sp.v1=c.ref.mode==='factor'?ro*c.target:ro+c.target}
   v=speedAt(rt.sp,t+dt,v)
   if(!rt.ego&&rt.sp.dur>0&&t+dt>=rt.sp.t0+rt.sp.dur&&!rt.sp.cont)rt.sp=null
  }
  if(rt.ego){
   // the controller of the ego reads these
   data.ego.vTarget=rt.sp?speedAt(rt.sp,t+dt,rt.v):data.ego.vTarget
   continue
  }
  const vm=rt.sp&&!rt.gap?speedAt(rt.sp,t+dt/2,rt.v):(v+rt.v)/2
  rt.acc=(v-rt.v)/dt
  move(sim,data,rt,vm,dt,t)
  rt.v=v
  rt.traveled+=vm*dt
  rt.still=rt.v<.05?rt.still+dt:0
  // An actor that has not appeared yet is in no list: no picture, no label, no collision.
  let a=findActor(sim,rt.id)
  if(rt.hidden){if(a){(data.stash??={})[rt.id]=a;const l=listFor(sim,a);l.splice(l.indexOf(a),1)}continue}
  if(!a&&data.stash?.[rt.id]){a=data.stash[rt.id];delete data.stash[rt.id];listFor(sim,a).push(a)}
  if(a){
   a.x=rt.x;a.z=rt.z;a.h=rt.h;a.v=rt.v
   if(a.kind==='car'){const r=Math.round(rt.traveled*1e3)/1e3;a.roll=[r,r,r,r,0]}
   a.brake=rt.acc<-.8;a.vx=sin(rt.h)*rt.v;a.vz=-cos(rt.h)*rt.v
   if(net&&(rt.mode==='lane'?false:true)&&(data.n%2===0)){const q=net.locate(a.x,a.z);if(q&&q.type!=='none')a.ground=q.y+(a.kind==='cone'?0:.018)}
   else if(rt.mode==='lane'&&rt.y!=null)a.ground=rt.y+(a.kind==='cone'?0:.018)
   if(rt.lights){a.indicator=rt.lights.indicatorLeft&&rt.lights.indicatorLeft!=='off'?-1:rt.lights.indicatorRight&&rt.lights.indicatorRight!=='off'?1:0;if(rt.lights.warningLight==='on'||rt.lights.warningLight==='flashing')a.hazard=true;if(rt.lights.brakeLight==='on')a.brake=true}
   if(a.kind==='person'||a.kind==='robot'){a.moving=a.v>.05;a.walk=clamp(a.v/.8,0,1);a.stride=((a.stride??0)+2*PI*a.v*dt/1.4)%(2*PI*4)}
   if(a.kind==='robot')a.phase=((a.phase??0)+a.v*dt/1.2)%1
   a.still=false
  }
 }
 data.n++
}
function storyAfter(sim,dt){
 const data=sim.story?.data;if(!data)return
 // objects or cars that the physics moved are not scripted any more
 for(const rt of Object.values(data.rt)){
  if(rt.ego||rt.loose)continue
  const a=findActor(sim,rt.id);if(!a)continue
  if(a.loose||a.fall){rt.loose=true}
  else if(hypot(a.x-rt.x,a.z-rt.z)>.02){a.x=rt.x;a.z=rt.z}
 }
}
function finish(sim,data,t){
 if(data.done)return
 data.done=true;data.tEnd=t
 data.result={t,criteria:evaluateCriteria(sim),collisions:data.coll.slice(),minTTC:data.min.ttc,minDistance:data.min.dist,v0:data.v0,vEnd:sim.ego.v??0}
 if(data.log.length<600)data.log.push({t,type:'done'})
}
export function finishStory(sim){const d=sim.story?.data;if(d&&!d.done)finish(sim,d,d.t);return d?.result??null}
// ---------------------------------------------------------------- status for the UI
export function storyStatus(sim){
 const d=sim?.story?.data
 if(!d)return {active:false}
 const events=Object.entries(d.ev).map(([name,e])=>({name,state:e.state,t0:e.t0,t1:e.t1}))
 return {active:true,name:d.model.name,t:d.t,done:d.done,events,collisions:d.coll.slice(),minTTC:d.min.ttc,minDistance:d.min.dist,
  criteria:d.done?d.result.criteria:evaluateCriteria(sim),log:d.log.slice(-40),warnings:d.warnings.slice(0,20),environment:d.environment,signals:d.signals,
  entities:Object.values(d.rt).filter(r=>!r.ego).map(r=>({name:r.name,x:r.x,z:r.z,h:r.h,v:r.v,hidden:r.hidden,loose:r.loose,category:r.category})),
  egoSpeed:sim.ego.v??0}
}
// ---------------------------------------------------------------- ego control
// Pedals and steering for the cruise and aeb controllers. The 3D run applies
// this to the ego; a driver or the site pilot replace it. cmd {throttle,brake,steer}
const has=(c,n)=>String(c??'cruise').split('+').includes(n)
// Wanted acceleration of the ego. controller: cruise (keeps its speed and lane, never brakes),
// aeb, acc, elk, isa, driver; combine with "+": "aeb+elk".
export function egoAccel(sim){
 const d=sim.story?.data;if(!d)return 0
 const c=d.model.ego.controller??'cruise',e=sim.ego,v=e.v??0
 const [w,,l]=egoSize(e),A={x:e.x,z:e.z,h:e.h,v,w,l}
 let vt=d.ego.vTarget
 if(has(c,'isa')&&d.ego.limit!=null)vt=min(vt,d.ego.limit)
 let a=clamp(1.2*(vt-v),-3,3)
 const L=d.model.ego.launch
 if(L&&d.t>=(L.t0??0)&&((L.accel??2)>=0?v<(L.vmax??5.6)-.05:v>(L.vmax??-5.6)+.05))a=L.accel??2
 const threats=[]
 for(const rt of Object.values(d.rt)){
  if(rt.ego||rt.hidden||rt.loose)continue
  const q=findActor(sim,rt.id);if(q)threats.push({x:q.x,z:q.z,h:q.h,v:rt.v,w:q.w,l:q.l})
 }
 if(has(c,'acc')){
  // follow the nearest vehicle in the own lane
  const prm=d.model.ego.acc??{},tg=prm.gap??1.5
  let lead=null,gap=Infinity
  for(const o of threats){const r=relative(A,o);if(r.u>0&&abs(r.w)<(w+o.w)/2+.4){const g=r.u-(l+o.l)/2;if(g<gap){gap=g;lead=o}}}
  if(lead){const want=2+tg*v,aF=clamp(.45*(gap-want)+.9*(lead.v-v),-5,2.5);a=min(a,aF)}
 }
 if(has(c,'aeb')){
  const prm=d.model.ego.aeb??{},thr=prm.ttc??1.6,dec=prm.decel??9
  let worst=Infinity
  const last=d.ego.last,turn=last&&v>1?clamp(wrap(e.h-last)*60,-1.2,1.2):0;d.ego.last=e.h;d.ego.turn=(d.ego.turn??0)*.8+turn*.2
  const near=threats.filter(o=>hypot(o.x-e.x,o.z-e.z)<(abs(v)+abs(o.v))*(thr+.5)+9),way=near.length&&v>0?egoWay(sim,A,thr+.5,.05):null
  for(const o of near){const q=min(ttcOf(A,o,thr+.5,.05,abs(d.ego.turn)>.06?d.ego.turn:0),way?wayTtc(way,o):Infinity);if(q<worst)worst=q}
  if(worst<=thr)d.ego.braking=true
  if(d.ego.braking)a=v<-.05?dec:-dec
 }
 return a
}
// Emergency lane keeping: when the ego nears the road edge or a vehicle in the next lane, steer back.
function elk(sim,data,t){
 const lka=has(data.model.ego.controller,'lka')
 if(!(has(data.model.ego.controller,'elk')||lka)||data.ego.corrected||!sim.world?.net)return
 const e=sim.ego,k=e.site;if(k?.lane==null)return
 const net=sim.world.net,lane=net.lanes[k.lane],[w,,l]=egoSize(e),prm=data.model.ego.elk??{}
 const edge=data.model.meta?.ncap?.edge
 const off=k.off??0,lat=data.ego.lat
 let hit=false
 if(edge!=null&&abs(off)+w/2>edge-(prm.margin??.15))hit=true
 // lane keeping assist: steer back as soon as a side of the car touches the line
 if(lka&&lane){const q=sim.world.net.onLane(lane,e.x,e.z);if(abs(off)+w/2>q.w/2+(prm.line??.02))hit=true}
 if(!hit&&!lka&&lane&&abs(off)>.3){
  // drifting into something
  const A={x:e.x,z:e.z,h:e.h+(off>0?1:-1)*0,v:e.v,w,l}
  const [fx,fz]=fwd(e.h),[rx,rz]=rgt(e.h),dir=off>0?1:-1
  for(const rt of Object.values(data.rt)){
   if(rt.ego||rt.loose)continue
   const o=findActor(sim,rt.id);if(!o)continue
   const r=relative(A,o)
   const lateralGap=(dir*r.w)-(w+o.w)/2
   // the target must be on the side we drift to, and about to be alongside or ahead within 1.2 s
   const rel=(rt.v*cos(wrap(o.h-e.h))-(e.v??0))
   if(dir*r.w>0&&lateralGap<.9+(prm.margin??.15)&&abs(r.u)<(l+o.l)/2+max(2,1.2*abs(rel)+1.2*abs(e.v))&&lateralGap>-3)hit=true
  }
 }
 if(hit){data.ego.corrected=t;data.ego.lat={kind:'offset',t0:t,dur:prm.time??1.6,from:off,to:0,shape:'sinusoidal',lane:k.lane,applied:true};if(data.log.length<600)data.log.push({t,type:'elk'})}
}
export function egoCommand(sim){
 const d=sim.story?.data;if(!d)return {steer:0,throttle:0,brake:0}
 const e=sim.ego,net=netOf(sim),a=egoAccel(sim)
 const Ln=d.model.ego.launch,rev=d.ego.vTarget<0||(e.v??0)<-.05||!!Ln&&(Ln.accel??2)<0&&d.t>=(Ln.t0??0),am=rev?-a:a,va=abs(e.v??0)
 const need=am+.00115*va*va+(va>.05?.13:0)
 const pedals=need>=0?{throttle:clamp(need/4.3,0,1),brake:0}:{throttle:0,brake:clamp(-need/9.5,0,1)}
 let steer=0
 if(net&&e.site?.lane!=null){
  const lat=d.ego.lat,ref=lat?.lane!=null?net.lanes[lat.lane]:net.lanes[e.site.lane]
  const v=max(0,e.v??0),L=clamp(3.6+v*.62,4.2,26),b=rearOffset(e)
  const m0=lat?.lane!=null?net.onLane(ref,e.x,e.z).m:e.site.m,off=lat?latAt(lat,d.t):0
  let q=m0+L-b,at=ref
  while(q>at.length){const nx=nextStraight(at,d.model.ego.turn);if(!nx){q=at.length;break}q-=at.length;at=nx}
  const p=net.along(at,q,at===ref||!at.junction?off:0),rx=e.x-b*sin(e.h),rz=e.z+b*cos(e.h)
  const dx=p.x-rx,dz=p.z-rz,err=wrap(atan2(dx,-dz)-e.h),D=hypot(dx,dz)
  steer=clamp(atan(2*wheelbase(e)*sin(err)/max(3,D)*(1+.0019*v*v))/.57,-1,1)
 }
 return {...pedals,steer:rev?-steer:steer,reverse:rev}
}
// ---------------------------------------------------------------- light simulation
// A small simulation for the 2D preview and for tests: a kinematic ego that
// follows its lane at the speed of the scenario (or brakes when it is an AEB
// ego), same hooks as stepSite. net may be null for the first world.
export function lightSim(model,{net=null,dims=null}={}){
 const o=net?.origin??{x:0,z:0}
 const sim={tick:0,time:0,cfg:{},cars:[],people:[],objects:[],ego:{v:0,gear:1,steer:0},_light:true,_origin:o,site:{path:[]}}
 if(net)Object.defineProperty(sim,'world',{value:{net},enumerable:false,configurable:true})
 const p=resolvePos(sim,model.ego.start,()=>null)
 Object.assign(sim.ego,{x:p.x,z:p.z,h:p.h,v:model.ego.speed??0,model:'concept'})
 if(dims)sim._dims=dims
 if(net){const q=net.nearestLane(p.x,p.z,p.h,6);if(q){sim.ego.site={lane:q.lane.index,m:q.m,off:q.d};sim._egoRt={mode:'lane',lane:q.lane.index,m:q.m,off:q.d,path:[],lat:null,x:p.x,z:p.z,h:p.h}}}
 sim._egoRt??={mode:'free',x:p.x,z:p.z,h:p.h,path:[],lat:null}
 return sim
}
export function stepLight(sim,dt=DT){
 sim.time=++sim.tick*dt
 const e=sim.ego
 sim.story?.before?.(sim,dt)
 sim.story?.after?.(sim,dt)
 const d=sim.story?.data
 const a=d?egoAccel(sim):0
 // brake and throttle follow with a short lag
 e._a=d?.model.ego.launch?a:(e._a??0)+clamp(a-(e._a??0),-60*dt,30*dt)
 const v0=e.v??0;let v1=v0+clamp(e._a,-9.5,4.3)*dt;if(v0*v1<0)v1=0
 const vm=(v0+v1)/2
 e.v=v1
 const rt=sim._egoRt,net=sim.world?.net
 const t=d?d.t+dt:0
 if(rt.mode==='lane'&&net){
  let lane=net.lanes[rt.lane];rt.m+=vm*dt
  while(lane&&rt.m>lane.length){const nx=nextStraight(lane,sim.story?.data.model.ego.turn);if(!nx){rt.mode='free';break}rt.m-=lane.length;lane=nx;rt.lane=nx.index}
  if(rt.mode==='lane'){
   const lat=d?.ego.lat
   if(lat){
    if(!lat.applied){lat.applied=true;if(lat.lane!=null){const tg=net.lanes[lat.lane],pp=net.along(lane,rt.m,rt.off),q=net.onLane(tg,pp.x,pp.z);rt.lane=tg.index;rt.m=q.m;rt.off=q.d;lane=tg}}
    rt.off=latAt(lat,t)
    if(t>=lat.t0+lat.dur&&lat.kind==='change'){d.ego.lat=null;d.rt[d.model.ego.name].lat=null}
   }
   const prev=e.h,p=net.along(lane,rt.m,rt.off)
   e.x=p.x;e.z=p.z;e.h=p.h
   e.site={lane:lane.index,m:rt.m,off:rt.off,limit:lane.speed,road:lane.road.name}
  }
 }
 if(rt.mode!=='lane'){const [fx,fz]=fwd(e.h);e.x+=fx*vm*dt;e.z+=fz*vm*dt}
 if(d)d.egoTraveledTotal=(d.egoTraveledTotal??0)+vm*dt
 return sim
}
// Run the model to its end in a light simulation. Returns {sim,result}.
// What other OpenSCENARIO tools need to move the entities like our engine does (see writeOsc1 option hints): per entity the start pose in OpenDRIVE
// coordinates, whether it is attached to a lane or moves straight along its heading, and for a turning vehicle the lanes of its path through the junction.
export function exportHints(model,net){
 const sim=lightSim(model,{net}),o=net?.origin??{x:0,z:0},D=model.duration??20,poses={},entities={}
 for(const e of [model.ego,...model.entities]){
  const p=resolvePos(sim,e.start,n=>poses[n]??null);poses[e.name]=p
  const q=net?net.nearestLane(p.x,p.z,p.h,6):null
  const mode=q&&abs(wrap(q.h-p.h))<=1.2?'lane':'free'
  const h={mode,x:p.x-o.x,y:o.z-p.z,h:PI/2-p.h,v:(e===model.ego?model.ego.speed:e.speed)??0}
  const turn=e===model.ego?model.ego.turn:e.turn
  if(mode==='lane'&&turn&&turn!=='straight'){
   let lane=q.lane,covered=0;const route=[]
   for(let i=0;i<10&&covered<Math.max(h.v,5)*D+60;i++){
    const nx=nextStraight(lane,turn);if(!nx)break
    lane=nx;covered+=lane.length
    route.push({lane:{road:String(lane.road.id),s:(lane.S[0]+lane.S[lane.n-1])/2,lane:lane.id,offset:0}})
   }
   if(route.length)h.route=route
  }
  entities[e.name]=h
 }
 return {entities}
}
export function runLight(model,{net=null,maxTime=40,onStep=null,opts={}}={}){
 const sim=lightSim(model,{net})
 startStory(sim,model,opts)
 const n=round(maxTime/DT)
 for(let i=0;i<n&&!sim.story.data.done;i++){stepLight(sim);onStep?.(sim)}
 const result=finishStory(sim)
 return {sim,result}
}
