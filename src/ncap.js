// Euro NCAP scenarios as generators of scenario models, placed on NCAP City.
// Pure logic. Protocol versions and sections are in the data, no protocol text.
//
//   ncapScenarios  [{id,name,group,protocol,section,summary,speeds,impact,parameters,defaults,grid,build(params,ctx),score(result)}]
//   ncapTour       [{id,params,label}] in the order of "run all one after the other"
//   ncapScenario(id), buildNcap(id,params,ctx) -> scenario model
//
// Geometry: the ego drives at constant speed on a lane centre line (no steering input, no braking)
// and every other road user is placed so that, without any reaction of the ego, its reference point
// meets the ego at the protocol's impact location, T0 = 4 s after the start of the run (TTC 4 s).
// Impact location: percent of the ego width from the near (right) edge, 50 = centre.
import {compile,planPoint} from './net.js'
import {ring} from './ring.js'
import {Builder,profiles as P} from './net-build.js'
import {emptyModel,defaultDims} from './osc.js'
import {toOd,nextStraight} from './story.js'
import {egoSize} from './catalog.js'
const {sin,cos,atan2,hypot,abs,min,max,sqrt,PI,floor,round}=Math
const wrap=a=>atan2(sin(a),cos(a))
const kmh=v=>v/3.6
export const PROTOCOLS={
 frontal:{name:'Euro NCAP Crash Avoidance - Frontal Collisions',version:'1.2',date:'July 2026',url:'https://cdn.euroncap.com/cars/assets/Euro_NCAP_Protocol_Crash_Avoidance_Frontal_Collisions_v1_2_220d87e28a.pdf'},
 low:{name:'Euro NCAP Crash Avoidance - Low Speed Collisions',version:'1.2',date:'July 2026',url:'https://cdn.euroncap.com/cars/assets/Euro_NCAP_Protocol_Crash_Avoidance_Low_Speed_Collisions_v1_2_3d24fa41ea.pdf'},
 lane:{name:'Euro NCAP Crash Avoidance - Lane Departure Collisions',version:'1.2',date:'July 2026',url:'https://cdn.euroncap.com/cars/assets/Euro_NCAP_Protocol_Crash_Avoidance_Lane_Departure_Collisions_v1_2_4c2613beca.pdf'},
 safe:{name:'Euro NCAP Safe Driving - Vehicle Assistance',version:'1.2',date:'July 2026',url:'https://cdn.euroncap.com/cars/assets/Euro_NCAP_Protocol_Safe_Driving_Vehicle_Assistance_v1_2_b6fb486fa6.pdf'},
 assist:{name:'Euro NCAP Assisted Driving (Highway and Interurban Assist)',version:'1.2',date:'July 2026',url:'https://cdn.euroncap.com/cars/assets/Euro_NCAP_Protocol_Assisted_Driving_v1_2_7150e4e41e.pdf'},
 lss:{name:'Euro NCAP LSS Test Protocol (legacy, LKA)',version:'3.0.2 / 4.3',date:'2019-2023',url:'https://cdn.euroncap.com/media/79865/euro-ncap-lss-test-protocol-v43.pdf'},
 us:{name:'NHTSA NCAP, ADAS final decision',version:'FR 2024-27447',date:'3 Dec 2024 (applies from model year 2027)',url:'https://www.govinfo.gov/content/pkg/FR-2024-12-03/html/2024-27447.htm'}
}
// ---------------------------------------------------------------- the map
let cached=null
export function ncapMap(){
 if(!cached){const base=ring();cached={source:base.net,net:compile(base.net)}}
 return cached
}
const getCtx=ctx=>ctx?.net?ctx:{...ncapMap(),...(ctx??{})}
const laneOf=(net,roadName,part,id)=>{
 const roads=net.roads.filter(r=>r.name===roadName&&r.junction==='-1')
 const road=roads[part]
 const lane=road&&net.lanes.find(l=>l.road===road&&l.id===id)
 if(!lane)throw Error('NCAP City has no lane '+id+' on "'+roadName+'" part '+part)
 return lane
}
const frameAt=(net,lane,m)=>{
 const p=net.along(lane,m,0),h=p.h
 return {x:p.x,z:p.z,h,s:p.s,at:(u,w=0)=>({x:p.x+sin(h)*u+cos(h)*w,z:p.z-cos(h)*u+sin(h)*w})}
}
const fvec=h=>[sin(h),-cos(h)],rvec=h=>[cos(h),sin(h)]
// sampler of the centre line along a chain of lanes (a turn is chosen at junctions)
function chain(net,lane0,turn,maxLen=500,step=.25){
 const pts=[];let lane=lane0,base=0
 for(let k=0;k<6&&lane&&base<maxLen;k++){
  const n=Math.ceil(lane.length/step)
  for(let i=0;i<=n;i++){const m=min(lane.length,i*step),p=net.along(lane,m);pts.push({s:base+m,x:p.x,z:p.z,h:p.h,lane:lane.index,m})}
  base+=lane.length
  lane=nextStraight(lane,turn)
 }
 const at=s=>{
  s=max(0,min(pts.at(-1).s,s))
  let lo=0,hi=pts.length-1
  while(hi-lo>1){const m=(lo+hi)>>1;if(pts[m].s<=s)lo=m;else hi=m}
  const a=pts[lo],b=pts[hi],u=b.s>a.s?(s-a.s)/(b.s-a.s):0
  return {x:a.x+(b.x-a.x)*u,z:a.z+(b.z-a.z)*u,h:a.h+wrap(b.h-a.h)*u,lane:a.lane,m:a.m+(b.m-a.m)*u,s}
 }
 return {pts,at,length:pts.at(-1).s}
}
// arc length where the front centre of an ego (length l) crosses a straight line through q with heading hg
function meet(ch,l,q,hg,from=0,lat=0){
 const nx=cos(hg),nz=sin(hg) // normal of the line; lat moves the contact point to the right of the front centre (a corner)
 const g=s=>{const p=ch.at(s),f=fvec(p.h),r=rvec(p.h);return (p.x+f[0]*l/2+r[0]*lat-q.x)*nx+(p.z+f[1]*l/2+r[1]*lat-q.z)*nz}
 let a=from,ga=g(a)
 for(let s=from+.05;s<=ch.length;s+=.05){
  const gb=g(s)
  if(ga===0||ga*gb<0){let lo=s-.05,hi=s;for(let i=0;i<40;i++){const m=(lo+hi)/2;if(g(lo)*g(m)<=0)hi=m;else lo=m}return (lo+hi)/2}
  ga=gb
 }
 throw Error('The ego path does not cross the line of the target')
}
const dist2=(a,b)=>hypot(a.x-b.x,a.z-b.z)
const sizeOf=cat=>defaultDims(cat)
const EGO=()=>{const [w,,l]=egoSize({});return {w,l}}
// ---------------------------------------------------------------- building blocks
function begin(id,def,params,ctx){
 const m=emptyModel(def.name+(params.label?' '+params.label:''))
 m.map={kind:'ring'}
 m.meta={ncap:{id,protocol:def.protocol,section:def.section,params:{...params},ref:{},tol:{lateral:.1},nominal:null}}
 m.description=def.summary
 return m
}
function setEgo(m,net,lane,mCentre,speed,controller='cruise',extra={}){
 const p=net.along(lane,mCentre,0)
 m.ego={name:'Ego',start:{lane:{road:lane.road.id,s:round(p.s*1e4)/1e4,lane:lane.id,offset:0}},speed,controller,...extra}
}
const ent=(o,name,cat,pt,h,speed,extra={})=>({name,category:cat,start:{world:toOd(o,{x:pt.x,z:pt.z,h})},speed,...extra})
const latOf=(pct,w)=>w/2-pct/100*w // right of centre, metres
const stdCriteria=(m,extra=[])=>{m.criteria=[{type:'collision',label:'No collision'},{type:'impactSpeed',max:0,label:'Impact speed 0'},...extra]}
function nominal(m,o){Object.assign(m.meta.ncap,{nominal:o})}
const act=(name,events)=>({name,events})
const timeTrig=(t)=>({all:[{type:'time',value:t,rule:'greaterOrEqual'}]})
const brakeEvent=(name,entity,t,rate,target=0)=>({name,entity,trigger:timeTrig(t),action:{type:'speed',profile:'linear',target,rate},delay:0})
// ---------------------------------------------------------------- straight-line families
// A target in the own lane ahead of the ego, same direction. Reference point: rear (-1).
function rear(id,def,p,ctx,{cat='target',vt=0,brake=null,gapTime=null,controller='cruise',label,dims}){
 const {net}=getCtx(ctx),o=net.origin,e=EGO(),v=kmh(p.v),T=4
 const m=begin(id,def,p,ctx),lane=laneOf(net,'Car-to-car straight',0,-1)
 const d={...sizeOf(cat),...(dims??{})}
 const mImp=300,fr=frameAt(net,lane,mImp)
 const vtar=kmh(vt),r=latOf(p.impact??50,e.w)
 // front plane of the ego is at u=-v*T at t=0 ... target rear is placed so that they meet
 let rearU
 if(gapTime!=null)rearU=-v*T+gapTime*v
 else rearU=-vt*T/3.6*0-vtar*T
 const centre=fr.at(rearU+d.l/2,r)
 setEgo(m,net,lane,mImp-e.l/2-v*T,v,controller)
 const t=ent(o,'Target',cat,centre,fr.h,vtar,{dims:{w:d.w,l:d.l,h:d.h}})
 m.entities=[t];m.meta.ncap.ref.Target=-1
 if(brake){
  // desired deceleration reached within 1 s is equal to a constant deceleration that starts half a second later
  m.acts=[act('Target brakes',[brakeEvent('Target brakes','Target',brake.start,brake.decel)])]
 }
 m.duration=T+(brake?4:2.5)
 nominal(m,{kind:'front',pct:p.impact??50,lateral:r,ref:'rear',T})
 stdCriteria(m)
 return m
}
// Oncoming vehicle in the opposite lane, offset so that the overlap is as asked (CCFhos).
function head(id,def,p,ctx,{cat='target'}){
 const {net}=getCtx(ctx),o=net.origin,e=EGO(),v=kmh(p.v),vt=kmh(p.vt),T=4
 const m=begin(id,def,p,ctx),lane=laneOf(net,'Car-to-car straight',0,-1),d=sizeOf(cat)
 const mImp=300,fr=frameAt(net,lane,mImp)
 // overlap f of the ego width: the centre of the target is d to the left of the ego centre line
 const f=(p.overlap??50)/100,off=(e.w+d.w)/2-f*e.w
 const centre=fr.at(d.l/2+vt*T,-off)
 setEgo(m,net,lane,mImp-e.l/2-v*T,v,'cruise')
 m.entities=[ent(o,'Target',cat,centre,wrap(fr.h+PI),vt,{dims:{w:d.w,l:d.l,h:d.h}})]
 m.meta.ncap.ref.Target=1
 m.duration=T+2.5
 nominal(m,{kind:'front',pct:50+off/e.w*100,lateral:off*-1,ref:'front',T,overlap:p.overlap})
 stdCriteria(m)
 return m
}
// The target comes across the road at a constant speed; reference point is its centre.
function cross(id,def,p,ctx,{cat,vt,from,obstruction=false,controller='cruise',launch=null,label}){
 const {net}=getCtx(ctx),o=net.origin,e=EGO(),v=kmh(p.v),T=4
 const m=begin(id,def,p,ctx),lane=laneOf(net,'Car-to-car straight',0,-1),d=sizeOf(cat)
 const mImp=300,fr=frameAt(net,lane,mImp)
 const r=latOf(p.impact??50,e.w),vtar=kmh(vt)
 const w0=from==='near'?r+vtar*T:r-vtar*T
 const hg=from==='near'?wrap(fr.h-PI/2):wrap(fr.h+PI/2)
 setEgo(m,net,lane,mImp-e.l/2-v*T,v,controller)
 m.entities=[ent(o,'Target',cat,fr.at(d.w/2,w0),hg,vtar,{dims:{w:d.w,l:d.l,h:d.h}})] // its near face touches the front plane at T
 m.meta.ncap.ref.Target=0
 if(obstruction){
  // two parked cars on the shoulder, the small one next to the path
  const small=sizeOf('car'),big=sizeOf('van'),wc=3.2
  m.entities.push(ent(o,'Obstruction small','car',fr.at(-.4-small.l/2,wc),fr.h,0,{dims:{w:1.7,l:4,h:1.45}}),
   ent(o,'Obstruction large','van',fr.at(-.4-4-.2-big.l/2,wc),fr.h,0,{dims:{w:2,l:5.4,h:2}}))
 }
 m.duration=T+2.5
 nominal(m,{kind:'front',pct:p.impact??50,lateral:r,ref:'centre',T})
 stdCriteria(m)
 return m
}
// A pedestrian or bicyclist walking in the lane in the same direction (CPLA, CBLA).
const longitudinal=(id,def,p,ctx,o)=>rear(id,def,p,ctx,{...o,vt:o.vt??p.vt})
// ---------------------------------------------------------------- junction families
function junction(ctx){
 const {net}=getCtx(ctx)
 return {net,o:net.origin,south:laneOf(net,'City street south',0,-1),south2:laneOf(net,'City street south',0,-2),north:laneOf(net,'City street north',0,1),
  west:laneOf(net,'City street west',0,-1),east:laneOf(net,'City street east',0,1)}
}
// Ego at constant speed through the junction (or turning), a car/target comes along a lane line.
function crossingJ(id,def,p,ctx,{cat='target',vt,side,turn=null,launch=false,controller='cruise',obstruct=false}){
 const J=junction(ctx),{net,o}=J,e=EGO(),v=kmh(p.v??0),T=4
 const m=begin(id,def,p,ctx),d=sizeOf(cat)
 const ch=chain(net,J.south,turn)
 // the target lane: from the near side (right, travelling to the left of the ego) or the far side
 let lane,hg
 if(turn==='left'){lane=J.north;hg=lane.H[floor(lane.n/2)]}
 else if(side==='near'){lane=J.east;hg=lane.H[floor(lane.n/2)]}else{lane=J.west;hg=lane.H[floor(lane.n/2)]}
 const mid=net.along(lane,lane.length/2),q={x:mid.x,z:mid.z}
 const sC=meet(ch,e.l,q,hg) // centre of the ego when its front reaches the line
 const vtar=kmh(vt),acc=launch?2:null
 let tStar,s0
 const run=turn==='left'?4.6:2.9 // the waiting car must not stand in the lane of the target yet
 if(launch){s0=sC-run;tStar=sqrt(2*run/acc)}  // from rest to the impact point
 else{tStar=T;s0=sC-v*T}
 const start=ch.at(s0)
 const lane0=net.lanes[start.lane]
 const hit=ch.at(sC),fv=fvec(hit.h)
 const I={x:hit.x+fv[0]*e.l/2,z:hit.z+fv[1]*e.l/2}
 const gf=fvec(hg)
 const centre={x:I.x-gf[0]*vtar*tStar-(turn==='left'?gf[0]*d.l/2:0)+(turn?0:fv[0]*d.w/2),z:I.z-gf[1]*vtar*tStar-(turn==='left'?gf[1]*d.l/2:0)+(turn?0:fv[1]*d.w/2)} // crossing: the near face of the target touches the front plane at T
 m.ego={name:'Ego',start:{lane:{road:lane0.road.id,s:round(net.along(lane0,start.m).s*1e4)/1e4,lane:lane0.id,offset:0}},speed:launch?0:v,controller,...(turn?{turn}:{}),...(launch?{launch:{accel:acc,vmax:kmh(20),t0:0}}:{})}
 m.entities=[ent(o,'Target',cat,centre,hg,vtar,{dims:{w:d.w,l:d.l,h:d.h}})]
 m.meta.ncap.ref.Target=turn==='left'?1:0
 if(obstruct)m.meta.ncap.obstruct=true
 m.duration=tStar+3
 nominal(m,{kind:turn?'front-turn':'front',pct:50,lateral:0,ref:turn==='left'?'front':'centre',T:tStar,tol:turn?.35:.1})
 m.meta.ncap.tol.lateral=turn?.35:.1
 stdCriteria(m)
 return m
}
// Pedestrian or bicyclist at the exit of a turn (CPTA) or alongside it (CBTA).
function turning(id,def,p,ctx,{cat,vt,turn,from,bike=false,sameDir=true}){
 const J=junction(ctx),{net,o}=J,e=EGO(),v=kmh(p.v),T=4
 const m=begin(id,def,p,ctx),d=sizeOf(cat)
 const south=turn==='right'?J.south2:J.south,ch=chain(net,south,turn),vtar=kmh(vt)
 let tStar=T,sC,hgv,centre
 if(!bike){
  // the crossing lies 8 m into the exit lane
  const firstJ=ch.pts.findIndex(q=>net.lanes[q.lane].junction!=null)
  const exitPt=ch.pts.slice(firstJ).find(q=>net.lanes[q.lane].junction==null)
  const sFront=exitPt.s+8
  sC=sFront-e.l/2
  const hit=ch.at(sC),fv=fvec(hit.h),I={x:hit.x+fv[0]*e.l/2,z:hit.z+fv[1]*e.l/2},rv=rvec(hit.h)
  const r=latOf(p.impact??50,e.w),sgn=from==='far'?-1:1
  const hp=wrap(hit.h+(from==='far'?PI/2:-PI/2))
  const pf=fvec(hp),w0=r+sgn*vtar*T
  centre={x:I.x+rv[0]*w0+fv[0]*d.w/2,z:I.z+rv[1]*w0+fv[1]*d.w/2}
  m.meta.ncap.ref.Target=0
  m.entities=[ent(o,'Target',cat,centre,hp,vtar,{dims:{w:d.w,l:d.l,h:d.h}})]
  nominal(m,{kind:'front-turn',pct:p.impact??50,lateral:r,ref:'centre',T,tol:.4})
 }else{
  // a bicyclist on a line parallel to the approach, 5 m (or 2.75 m) from the ego path toward the turn side
  const sg=turn==='left'?-1:1,off=sg*(sameDir?5:2.75)
  const base=net.along(south,south.length-40)
  const h0=base.h,rv0=rvec(h0),f0=fvec(h0)
  const q={x:base.x+rv0[0]*off,z:base.z+rv0[1]*off},hb=sameDir?h0:wrap(h0+PI)
  // the bicyclist rides alongside, so the first contact is the front corner on the turn side
  const lat=sg*e.w/2,at=meet(ch,e.l,q,h0,0,lat)
  sC=at
  const hit=ch.at(sC),fv=fvec(hit.h),rv=rvec(hit.h),I={x:hit.x+fv[0]*e.l/2+rv[0]*lat,z:hit.z+fv[1]*e.l/2+rv[1]*lat},gb=fvec(hb)
  centre={x:I.x-gb[0]*(vtar*T+d.l/2),z:I.z-gb[1]*(vtar*T+d.l/2)}
  m.entities=[ent(o,'Target',cat,centre,hb,vtar,{dims:{w:d.w,l:d.l,h:d.h}})]
  m.meta.ncap.ref.Target=1
  nominal(m,{kind:'contact',pct:sg>0?0:100,lateral:0,ref:'front',T,tol:.5})
 }
 const s0=sC-v*T,start=ch.at(max(0,s0)),lane0=net.lanes[start.lane]
 m.ego={name:'Ego',start:{lane:{road:lane0.road.id,s:round(net.along(lane0,start.m).s*1e4)/1e4,lane:lane0.id,offset:0}},speed:v,controller:'cruise',turn}
 m.duration=T+3
 stdCriteria(m)
 return m
}
// ---------------------------------------------------------------- reverse, creep, dooring (low speed)
function reverse(id,def,p,ctx,{moving}){
 const {net}=getCtx(ctx),o=net.origin,e=EGO(),m=begin(id,def,p,ctx),lane=laneOf(net,'Car-to-car straight',0,-1),d=sizeOf('child')
 const mImp=300,fr=frameAt(net,lane,mImp),gap=p.gap??1.5
 const rearU=-e.l/2-gap  // ped path relative to ego centre at start (ego centre at origin)
 const ego0=mImp
 const fe=frameAt(net,lane,ego0)
 const r=latOf(50,e.w),a=1.5
 if(moving){
  const t=sqrt(2*gap/a),vp=kmh(p.vp??5)
  m.ego={name:'Ego',start:{lane:{road:lane.road.id,s:round(fe.s*1e4)/1e4,lane:-1,offset:0}},speed:0,controller:'cruise',launch:{accel:-a,vmax:-8,t0:0}}
  m.ego.launch={accel:-a,vmax:-kmh(20),t0:0,reverse:true}
  m.entities=[ent(o,'Child','child',fe.at(rearU-.2,r+vp*t),wrap(fe.h-PI/2),vp,{dims:{w:.4,l:.4,h:1.15}})]
  m.duration=t+3
  nominal(m,{kind:'rear',pct:50,lateral:r,ref:'centre',T:t,tol:.3})
 }else{
  const v=kmh(p.v??8),x=p.impact??50,T=2
  m.ego={name:'Ego',start:{lane:{road:lane.road.id,s:round(fe.s*1e4)/1e4,lane:-1,offset:0}},speed:-v,controller:'cruise'}
  const rr=latOf(x,e.w)
  m.entities=[ent(o,'Child','child',fe.at(-e.l/2-v*T,rr),wrap(fe.h+PI),0,{dims:{w:.4,l:.4,h:1.15}})]
  m.duration=T+2.5
  nominal(m,{kind:'rear',pct:x,lateral:rr,ref:'centre',T,tol:.15})
 }
 m.meta.ncap.ref.Child=0
 stdCriteria(m)
 return m
}
function creep(id,def,p,ctx){
 const {net}=getCtx(ctx),o=net.origin,e=EGO(),m=begin(id,def,p,ctx),lane=laneOf(net,'Car-to-car straight',0,-1)
 const mImp=300,fr=frameAt(net,lane,mImp),vc=kmh(5),x=p.impact??50,r=latOf(x,e.w)
 const dist=p.creep??5,tAcc=dist/vc,a=3 // the pedal acceleration of the ego controller is limited to 3 m/s2
 // TACCEL at 2 m from the child; the ego has crept dist metres before
 const m0=mImp-e.l/2-2-dist
 setEgo(m,net,lane,m0,vc,'cruise')
 m.ego.launch={accel:a,vmax:kmh(30),t0:tAcc} // the pedal is pressed after the creep distance
 m.entities=[ent(o,'Child','child',fr.at(0,r),wrap(fr.h+PI/2),0,{dims:{w:.4,l:.4,h:1.15}})]
 m.meta.ncap.ref.Child=0
 m.duration=tAcc+2.5
 nominal(m,{kind:'front',pct:x,lateral:r,ref:'centre',T:tAcc+(-vc+sqrt(vc*vc+4*a))/a,tol:.3})
 stdCriteria(m)
 return m
}
function dooring(id,def,p,ctx){
 const {net}=getCtx(ctx),o=net.origin,e=EGO(),m=begin(id,def,p,ctx),lane=laneOf(net,'Car-to-car straight',0,-1)
 const mImp=300,fr=frameAt(net,lane,mImp),vb=kmh(p.vb??15)
 // The ego is parked (driver door on its left), the bicyclist passes 1 m to the left.
 setEgo(m,net,lane,mImp,0,'cruise')
 const gap=p.gap??1.0,doorLen=1.0,tOpen=3
 const rearDoor=fr.at(.2,-(e.w/2))   // rear edge of the door hinge side
 const xDoor=fr.at(.2+doorLen*0,-(e.w/2+doorLen/2))
 const lat=-(e.w/2+1.0)  // bicycle path 1 m beside the widest part of the car
 const dWarn=(5.5+(vb*3.6-10)*.5)  // door operation distance of the protocol (10/15/20 km/h)
 const dOp=({10:5.5,15:8,20:11})[round(vb*3.6)]??dWarn
 const startU=.2+dOp+vb*tOpen
 const bike=ent(o,'Bicyclist','bicycle',fr.at(.2+dOp+vb*tOpen,lat),wrap(fr.h+PI),vb,{dims:{w:.6,l:1.8,h:1.7}})
 // the door appears at tOpen as a thin plate across the bicycle path
 const door=ent(o,'Door','object',{x:-9999,z:-9999},fr.h,0,{dims:{w:.08,l:doorLen+.2,h:1.1},model:'door'})
 const dp=fr.at(.2,-(e.w/2+doorLen/2+.0))
 m.entities=[bike,door]
 m.meta.pairs=[['Bicyclist','Door']]
 m.acts=[act('Door',[{name:'Door opens',entity:'Door',trigger:timeTrig(tOpen),action:{type:'teleport',pos:{world:toOd(o,{x:dp.x,z:dp.z,h:wrap(fr.h+PI/2)})}}}])]
 m.criteria=[{type:'collision',label:'Bicyclist does not hit the door',entity:'Door'}]
 m.meta.ncap.ref.Bicyclist=1
 m.duration=tOpen+dOp/vb+2
 nominal(m,{kind:'dooring',T:tOpen+(dOp-.9)/vb,tol:.2}) // the bicycle front reaches the door 0.9 m before its centre does
 return m
}
// ---------------------------------------------------------------- head-on after overtaking (CCFhol)
function headOvertake(id,def,p,ctx){
 const {net}=getCtx(ctx),o=net.origin,e=EGO(),v=kmh(p.v),vt=kmh(p.vt),d=sizeOf('target')
 const m=begin(id,def,p,ctx),lane=laneOf(net,'Car-to-car straight',0,-1),mImp=300,fr=frameAt(net,lane,mImp)
 const O=3.5,Ls={50:44,70:60,90:78,100:88}[p.vt]??max(30,round(p.vt*.88)),Fg={50:13.9,70:19.4,90:25,100:27.8}[p.vt]??vt
 const f=(p.overlap??50)/100,off=(e.w+d.w)/2-f*e.w   // final lateral position of the GVT, left of the ego centre
 const w0=-(off+O)                                     // start: one lane further left
 // path of the front of the GVT in the road frame, x = distance travelled toward the ego
 const N=Math.ceil(Ls)+1,P=[]
 let arc=0
 for(let i=0;i<=N+400;i++){
  const x=i<=N?Ls*i/N:Ls+(i-N),w=x<=Ls?w0+O*(1-cos(PI*x/Ls))/2:w0+O
  if(i)arc+=hypot(x-P.at(-1).x,w-P.at(-1).w)
  P.push({x,w,arc})
  if(i>N&&arc>vt*60)break
 }
 const Lc=P[N].arc,Timp=Lc/vt+1.5
 const xAt=a=>{let i=1;while(i<P.length-1&&P[i].arc<a)i++;const A=P[i-1],B=P[i],q=(a-A.arc)/(B.arc-A.arc||1);return {x:A.x+(B.x-A.x)*q,w:A.w+(B.w-A.w)*q}}
 const u0=xAt(vt*Timp).x       // the front starts u0 ahead of the impact plane and meets it at Timp
 const front=P.map(q=>({u:u0-q.x,w:q.w}))
 const tj=front.map((q,i)=>{
  const a=front[max(0,i-1)],b=front[min(front.length-1,i+1)],L=hypot(b.u-a.u,b.w-a.w)||1,tu=(b.u-a.u)/L,tw=(b.w-a.w)/L
  const c=fr.at(q.u-tu*d.l/2,q.w-tw*d.l/2)
  const h=atan2(...(()=>{const A=fr.at(a.u,a.w),B=fr.at(b.u,b.w);return [B.x-A.x,-(B.z-A.z)]})())
  const od=toOd(o,{x:c.x,z:c.z,h});return {x:od.x,y:od.y,h:od.h}
 })
 const c0=fr.at(front[0].u+d.l/2,front[0].w)
 setEgo(m,net,lane,mImp-e.l/2-v*Timp,v,'cruise')
 const sov=fr.at(front[0].u-Fg-5.4/2,w0)
 m.entities=[ent(o,'Target','target',c0,wrap(fr.h+PI),vt,{dims:{w:d.w,l:d.l,h:d.h}}),ent(o,'SOV','van',sov,wrap(fr.h+PI),vt,{dims:{w:2,l:5.4,h:2.2}})]
 m.acts=[act('Overtaking',[{name:'GVT swerves',entity:'Target',trigger:timeTrig(0),action:{type:'trajectory',shape:'polyline',points:tj,timing:{domain:'none'},closed:false}}])]
 m.meta.ncap.ref.Target=1
 m.meta.ncap.lc={O,L:Ls,F:Fg,Timp}
 m.duration=Timp+2.5
 nominal(m,{kind:'front',pct:50+off/e.w*100,lateral:-off,ref:'front',T:Timp,overlap:p.overlap})
 stdCriteria(m)
 return m
}
// ---------------------------------------------------------------- lane departure
function drift(id,def,p,ctx,{kind,target=null,cat='target',side='left'}){
 const {net}=getCtx(ctx),o=net.origin,e=EGO(),v=kmh(p.v),vl=p.vlat??.4
 const m=begin(id,def,p,ctx),lane=laneOf(net,'Lane support straight',0,-1),d=sizeOf(cat)
 const mImp=300,fr=frameAt(net,lane,mImp),td=1.0
 const sgn=side==='left'?-1:1   // right-positive coordinates
 let Timp,dEnd
 const lm=3.5/2
 if(kind==='edge'){
  // road edge 3.25 m right of the lane centre: the wheels pass it when the ego centre is 2.145 m out
  const edge=1.75+1.5,out=edge-e.w/2
  // The straight is about 400 m long. A slow drift would reach the edge behind it, so the car then starts nearer to the edge, still inside its line,
  // and the test ends before the bend.
  const near=min(max(0,out+.5-vl*((mImp-e.l/2-2)/v-td)),1.65-e.w/2),way=edge+.5-near
  Timp=td+(out+.5-near)/vl
  m.criteria=[{type:'laneDeparture',side:'right',edge,max:.0,label:'Wheels stay inside the road edge'}]
  m.meta.ncap.edge=edge
  const from=max(2,mImp-e.l/2-v*Timp);setEgo(m,net,lane,from,v,'cruise');m.ego.start.lane.offset=-round(near*1e4)/1e4
  m.acts=[act('Drift',[{name:'Drift',entity:'Ego',trigger:timeTrig(td),action:{type:'laneOffset',value:-(edge+.5),profile:'linear',time:way/vl}}])]
  m.duration=min(td+way/vl+1,(lane.road.length-12-from)/v)
  nominal(m,{kind:'none',T:Timp,edge})
  return m
 }
 if(kind==='line'){
  // LKA: solid (edge line) or dashed (centre line) of the own lane
  const edge=1.75+(p.line==='dashed'?0:0)
  const dirSign=p.line==='dashed'?1:-1  // OpenDRIVE value: positive = left
  const away=1.75-e.w/2
  const run=(away+1.2)/vl
  setEgo(m,net,lane,mImp-e.l/2-v*(td+run),v,'cruise')
  m.acts=[act('Drift',[{name:'Drift',entity:'Ego',trigger:timeTrig(td),action:{type:'laneOffset',value:dirSign*(away+1.2),profile:'linear',time:run}}])]
  m.criteria=[{type:'laneDeparture',side:p.line==='dashed'?'left':'right',max:p.line==='dashed'?.4:.3,label:'Crossing of the line is limited'}]
  m.duration=td+run+1
  nominal(m,{kind:'none',T:td+run,lineAt:away})
  return m
 }
 if(kind==='oncoming'){
  const rg=-(1.75+1.5)               // GVT centre line, left of the ego lane centre
  const rImp=latOf(90,e.w)           // 90 % of the ego width
  const rEgo=rg-rImp                 // where the ego centre must be when they meet
  const run=abs(rEgo)/vl,Tm=td+run
  setEgo(m,net,lane,mImp-e.l/2-v*Tm,v,'cruise')
  m.acts=[act('Drift',[{name:'Drift',entity:'Ego',trigger:timeTrig(td),action:{type:'laneOffset',value:abs(rEgo),profile:'linear',time:run}}])]
  const vt=kmh(p.vt??p.v)
  const c=fr.at(d.l/2+vt*Tm,rg)
  m.entities=[ent(o,'Target',cat,c,wrap(fr.h+PI),vt,{dims:{w:d.w,l:d.l,h:d.h}})]
  m.meta.ncap.ref.Target=1
  m.duration=Tm+2
  nominal(m,{kind:'front',pct:90,lateral:rImp,ref:'front',T:Tm,tolN:.15})
  m.meta.ncap.tol.lateral=.15
  stdCriteria(m)
  return m
 }
 if(kind==='overtake'){
  const vt=kmh(p.vt??p.v+10),rg=-(1.75+1.5)
  const rEgo=rg+d.w/2+e.w/2     // ego centre when its side touches the target
  const run=abs(rEgo)/vl,Tm=td+run
  setEgo(m,net,lane,mImp-e.l/2-v*Tm,v,'cruise')
  // The leading edge of the target meets 25 % of the ego length (from the rear) at Tm
  const egoCentreU=0                         // ego centre at Tm is at u=0 in the frame of its position then
  const egoAt=frameAt(net,lane,mImp-e.l/2)  // ego centre at Tm
  const frontU=-e.l/2+.25*e.l
  const c=egoAt.at(frontU-d.l/2-vt*Tm,rg)
  m.acts=[act('Drift',[{name:'Drift',entity:'Ego',trigger:timeTrig(td),action:{type:'laneOffset',value:abs(rEgo)+.4,profile:'linear',time:run+.4/vl}}])]
  if(p.intentional)m.acts[0].events.push({name:'Indicator',entity:'Ego',trigger:timeTrig(0),action:{type:'light',light:'indicatorLeft',state:'flashing'}})
  m.entities=[ent(o,'Target',cat,c,fr.h,vt,{dims:{w:d.w,l:d.l,h:d.h}})]
  m.meta.ncap.ref.Target=1
  m.duration=Tm+2
  nominal(m,{kind:'side',pctLength:25,lateral:null,ref:'front',T:Tm,tol:.1})
  stdCriteria(m)
  return m
 }
 throw Error('Unknown drift kind '+kind)
}
// ---------------------------------------------------------------- assisted driving: cut-in, cut-out, signs, S-bend
function cutIn(id,def,p,ctx,{ttc,cat='target'}){
 const {net}=getCtx(ctx),o=net.origin,e=EGO(),v=kmh(p.v),vt=kmh(p.vt),d=sizeOf(cat)
 const m=begin(id,def,p,ctx),lane=laneOf(net,'Lane support straight',0,-1),mImp=300
 const Lc=p.v>=100?60:14.5,O=3.5,tl=min(Lc/vt,3),T0=2
 // the TTC is measured half way through the lane change; the gap then is ttc * closing speed
 const gap=max(.5,ttc*(v-vt)+(v-vt)*tl/2)+(v-vt)*T0 // gap at the start of the lane change plus what closes before it
 const egoM=mImp-e.l/2-v*T0
 setEgo(m,net,lane,egoM,v,'acc+aeb')
 const egoFr=frameAt(net,lane,egoM)
 m.entities=[ent(o,'Target',cat,egoFr.at(e.l/2+gap+d.l/2,-O),egoFr.h,vt,{dims:{w:d.w,l:d.l,h:d.h}})]
 // the target rides on the ego lane with a lateral offset and returns to the lane centre (a world position would leave it outside any lane)
 m.entities[0].start={lane:{road:lane.road.id,s:round((egoFr.s+e.l/2+gap+d.l/2)*1e4)/1e4,lane:lane.id,offset:O}}
 m.acts=[act('Cut-in',[{name:'Cut-in',entity:'Target',trigger:timeTrig(T0),action:{type:'laneOffset',value:0,profile:'sinusoidal',time:tl}}])]
 m.meta.ncap.ref.Target=-1
 m.duration=T0+tl+5
 nominal(m,{kind:'front',pct:50,lateral:0,ref:'rear',T:null,tol:.6})
 stdCriteria(m)
 return m
}
function cutOut(id,def,p,ctx){
 const {net}=getCtx(ctx),o=net.origin,e=EGO(),v=kmh(p.v),vl=kmh(p.vl),d=sizeOf('target')
 const m=begin(id,def,p,ctx),lane=laneOf(net,'Lane support straight',0,-1),mImp=300
 const Lc=p.v>=90?60:44,tl=Lc/vl,T0=2,follow=2+1.5*vl
 // the ego follows the lead vehicle at its steady gap; 3 s before the lead reaches the stationary car it leaves the lane
 const egoM=mImp-e.l/2-vl*(T0+4)
 setEgo(m,net,lane,egoM,vl,'acc+aeb',{setSpeed:v})
 const egoFr=frameAt(net,lane,egoM)
 const leadRear=e.l/2+follow,leadLen=5.4
 const gvtRear=leadRear+leadLen+vl*T0+3*vl
 m.entities=[ent(o,'Lead','van',egoFr.at(leadRear+leadLen/2,0),egoFr.h,vl,{dims:{w:2,l:leadLen,h:2.2}}),
  ent(o,'Target','target',egoFr.at(gvtRear+d.l/2,0),egoFr.h,0,{dims:{w:d.w,l:d.l,h:d.h}})]
 m.acts=[act('Cut-out',[{name:'Cut-out',entity:'Lead',trigger:timeTrig(T0),action:{type:'laneOffset',value:3.5,profile:'sinusoidal',time:tl}}])]
 m.meta.ncap.ref.Target=-1
 m.duration=T0+tl+6
 nominal(m,{kind:'front',pct:50,lateral:0,ref:'rear',T:null,tol:.1}) // a cruising ego hits the stationary car behind the cut-out
 stdCriteria(m)
 return m
}
function signAssist(id,def,p,ctx){
 const {net}=getCtx(ctx),o=net.origin,e=EGO(),v=kmh(p.v)
 const m=begin(id,def,p,ctx),lane=laneOf(net,'Lane support straight',0,-1),mImp=300,fr=frameAt(net,lane,mImp)
 setEgo(m,net,lane,mImp-e.l/2-v*8,v,'isa')
 const sign=fr.at(0,3.0)
 m.entities=[ent(o,'Sign','object',sign,fr.h,0,{model:'speed-'+p.limit,dims:{w:.8,l:.1,h:2.2}})]
 m.criteria=[{type:'speedLimit',limit:p.limit,tolerance:2,label:'Speed within limit '+p.limit+' km/h after the sign'}]
 m.duration=14
 nominal(m,{kind:'none'})
 return m
}
export function sBendMap(){
 const b=new Builder('S-bend',{x:0,z:-16000})
 b.road('S-bend',{start:[-200,0,0],plan:[['L',150],['S',30,0,1/787],['A',57.1,1/787],['S',39,1/787,-1/374],['A',14,-1/374],['S',26,-1/374,0],['L',250]],profile:P.rural({lane:3.75,edge:1.2}),speed:36.1,type:'rural',id:'1'})
 return b.net
}
function sBend(id,def,p,ctx){
 const src=sBendMap(),net=compile(src),o=net.origin,e=EGO(),v=kmh(p.v)
 const m=begin(id,def,p,ctx)
 m.map={kind:'custom',source:src}
 m.ego={name:'Ego',start:{lane:{road:'1',s:30,lane:-1,offset:0}},speed:v,controller:'cruise'}
 m.criteria=[{type:'laneDeparture',side:'any',max:0,label:'Wheels stay in the lane (DTLE 0)'},{type:'reached',name:'end',position:{lane:{road:'1',s:src.roads[0].length-20,lane:-1,offset:0}},tolerance:8,label:'Reaches the end of the S-bend'}]
 m.duration=(src.roads[0].length-45)/v
 nominal(m,{kind:'none'})
 return m
}
// ---------------------------------------------------------------- the catalogue
const SP=(a,b,s=10)=>{const r=[];for(let v=a;v<=b;v+=s)r.push(v);return r}
const F=PROTOCOLS.frontal,LS=PROTOCOLS.low,LD=PROTOCOLS.lane,SD=PROTOCOLS.safe,AD=PROTOCOLS.assist
const sp=(name,label,unit,def,min,max,step,options)=>({name,label,unit,default:def,min,max,step,...(options?{options}:{})})
const pV=(def,lo=10,hi=130)=>sp('v','Ego speed','km/h',def,lo,hi,5)
const pImp=(def)=>sp('impact','Impact location (from nearside edge)','%',def,-25,125,5)
// colour bands from the impact speed (km/h): 0 green, <=10 yellow, <=20 orange, <=30 brown, else red
const BAND=['green','yellow','orange','brown','red'],POINTS=[1,.75,.5,.25,0]
const colourOf=v=>v<=1e-6?0:v<=10?1:v<=20?2:v<=30?3:4
const hitOf=r=>r?.collisions?.find(c=>!c.pair)
export const scoreAvoid=r=>{const c=hitOf(r);const v=c?c.egoSpeed*3.6:0;return {colour:c?'red':'green',points:c?0:1,vImpact:v,vRel:c?c.relSpeed*3.6:0,basis:'Vimpact = 0 is green, otherwise red'}}
export const scoreRelative=r=>{const c=hitOf(r);const v=c?c.relSpeed*3.6:0,i=colourOf(v);return {colour:BAND[i],points:POINTS[i],vImpact:c?c.egoSpeed*3.6:0,vRel:v,basis:'relative impact speed bands 0 / 10 / 20 / 30 km/h (read from the 60 km/h example of section 4.2.4; the protocol figure 5-1 scales the bands with test speed)'}}
export const scoreReduction=r=>{const c=hitOf(r);const v0=r?.v0*3.6||1,red=c?(r.v0-c.egoSpeed)*3.6:v0;const q=c?red/v0:1;const i=!c?0:q>=.75?1:q>=.5?2:q>=.25?3:4;return {colour:BAND[i],points:POINTS[i],vImpact:c?c.egoSpeed*3.6:0,reduction:red,basis:'speed reduction relative to the test speed (approximation of figure 5-2)'}}
export const scorePass=r=>{const ok=(r?.criteria??[]).every(c=>c.pass);return {colour:ok?'green':'red',points:ok?1:0,basis:'all criteria met'}}
const defs=[]
const add=d=>{defs.push(d);return d}
const CCRimp=[100,75,50,25,0],VRUimp=[10,25,50,75,90]
// --- Car-to-car rear
add({id:'CCRs',name:'Car-to-Car Rear stationary',group:'Frontal: car-to-car',protocol:F,section:'3.1.1.1',summary:'The ego approaches a stationary car in its lane. AEB up to 50 km/h, FCW above.',speeds:SP(10,80),impact:[125,100,75,50,25,0,-25],parameters:[pV(50,10,80),pImp(50)],defaults:{v:50,impact:50},
 grid:()=>SP(10,80).flatMap(v=>CCRimp.map(i=>({v,impact:i}))),score:scoreRelative,
 build:(p,c)=>rear('CCRs',defs.find(d=>d.id==='CCRs'),p,c,{vt:0})})
add({id:'CCRm',name:'Car-to-Car Rear moving',group:'Frontal: car-to-car',protocol:F,section:'3.1.1.1',summary:'The ego approaches a slower car in its lane (GVT 20 km/h, then 10 km/h less than the ego minus 60 at the top of the range).',speeds:SP(30,130),impact:[125,100,75,50,25,0,-25],parameters:[pV(50,30,130),sp('vt','Target speed','km/h',20,10,80,5),pImp(50)],defaults:{v:50,vt:20,impact:50},
 grid:()=>SP(30,130).flatMap(v=>CCRimp.map(i=>({v,vt:max(20,v-60),impact:i}))),score:scoreRelative,
 build:(p,c)=>rear('CCRm',defs.find(d=>d.id==='CCRm'),p,c,{vt:p.vt??20})})
add({id:'CCRb',name:'Car-to-Car Rear braking',group:'Frontal: car-to-car',protocol:F,section:'3.1.1.1',summary:'Both cars drive at the same speed with a time headway of 1.0 s, the target brakes with 4 m/s2.',speeds:SP(30,130),impact:[125,100,75,50,25,0,-25],parameters:[pV(50,30,130),sp('headway','Time headway','s',1,.5,2,.1),pImp(50)],defaults:{v:50,headway:1,impact:50},
 grid:()=>SP(30,130).flatMap(v=>CCRimp.map(i=>({v,headway:1,impact:i}))),score:scoreRelative,
 build:(p,c)=>rear('CCRb',defs.find(d=>d.id==='CCRb'),p,c,{vt:p.v,gapTime:p.headway??1,brake:{start:1.5,decel:4}})})
// --- Car-to-car front
add({id:'CCFhos',name:'Car-to-Car Front head-on',group:'Frontal: car-to-car',protocol:F,section:'3.1.1.2',summary:'An oncoming car drives straight at the ego, shifted sideways to give the overlap.',speeds:SP(30,100),impact:[100,75,50,25],parameters:[pV(50,30,100),sp('vt','Target speed','km/h',50,50,100,10),sp('overlap','Overlap','%',50,25,100,5)],defaults:{v:50,vt:50,overlap:50},
 grid:()=>[[30,50],[40,50],[50,50],[60,70],[70,70],[80,70],[90,90],[100,100]].flatMap(([v,vt])=>[100,75,50,25].map(o=>({v,vt,overlap:o}))),score:scoreReduction,
 build:(p,c)=>head('CCFhos',defs.find(d=>d.id==='CCFhos'),p,c,{})})
add({id:'CCFhol',name:'Car-to-Car Front head-on after overtaking',group:'Frontal: car-to-car',protocol:F,section:'3.1.1.2',summary:'A car overtaking another in the oncoming lane swerves back into the ego lane, TTC 1.5 s at the end of the lane change.',speeds:SP(30,100),impact:[100,75,50,25],parameters:[pV(50,30,100),sp('vt','Target and SOV speed','km/h',50,50,100,0,[50,70,90,100]),sp('overlap','Overlap','%',50,25,100,5)],defaults:{v:50,vt:50,overlap:50},
 grid:()=>[[30,50],[40,50],[50,50],[60,70],[70,70],[80,90],[90,100]].flatMap(([v,vt])=>[100,75,50,25].map(o=>({v,vt,overlap:o}))),score:scoreReduction,
 build:(p,c)=>headOvertake('CCFhol',defs.find(d=>d.id==='CCFhol'),p,c)})
// --- Car-to-car turning and crossing
add({id:'CCFtap',name:'Car-to-Car Turn Across Path',group:'Frontal: car-to-car',protocol:F,section:'3.1.2.1',summary:'The ego turns left across the path of an oncoming car, impact at 50 % of the ego width.',speeds:[10,15,20,25],impact:[50],parameters:[sp('v','Ego speed','km/h',15,10,25,5),sp('vt','Target speed','km/h',45,30,80,5)],defaults:{v:15,vt:45},
 grid:()=>[10,15,20,25].flatMap(v=>[30,45,60,80].map(vt=>({v,vt}))),score:scoreAvoid,
 build:(p,c)=>crossingJ('CCFtap',defs.find(d=>d.id==='CCFtap'),p,c,{vt:p.vt,turn:'left'})})
add({id:'CCCscp',name:'Car-to-Car Crossing',group:'Frontal: car-to-car',protocol:F,section:'3.1.3.1',summary:'The ego drives straight across a junction, a car crosses from the near or far side, impact at 50 %.',speeds:SP(20,80),impact:[50],parameters:[sp('v','Ego speed','km/h',50,20,80,10),sp('vt','Target speed','km/h',40,20,80,10),sp('side','Target comes from','',  'near',0,0,0,['near','far'])],defaults:{v:50,vt:40,side:'near'},
 grid:()=>SP(20,80).flatMap(v=>SP(20,60).map(vt=>({v,vt,side:'near'}))),score:scoreAvoid,
 build:(p,c)=>crossingJ('CCCscp',defs.find(d=>d.id==='CCCscp'),p,c,{vt:p.vt,side:p.side??'near'})})
// --- motorcyclist
add({id:'CMRs',name:'Car-to-Motorcyclist Rear stationary',group:'Frontal: car-to-motorcyclist',protocol:F,section:'3.1.1.3',summary:'The ego approaches a stationary motorcycle in its lane.',speeds:SP(10,80),impact:[90,75,50,25,10],parameters:[pV(50,10,80),pImp(50)],defaults:{v:50,impact:50},grid:()=>SP(10,80).flatMap(v=>[90,75,50,25,10].map(i=>({v,impact:i}))),score:scoreRelative,
 build:(p,c)=>rear('CMRs',defs.find(d=>d.id==='CMRs'),p,c,{cat:'motorcycle',vt:0})})
add({id:'CMRb',name:'Car-to-Motorcyclist Rear braking',group:'Frontal: car-to-motorcyclist',protocol:F,section:'3.1.1.3',summary:'Same speed, headway 1.0 s, the motorcycle brakes with 4 m/s2.',speeds:SP(30,130),impact:[90,75,50,25,10],parameters:[pV(50,30,130),sp('headway','Time headway','s',1,.5,2,.1),pImp(50)],defaults:{v:50,headway:1,impact:50},grid:()=>SP(30,130).flatMap(v=>[90,75,50,25,10].map(i=>({v,headway:1,impact:i}))),score:scoreRelative,
 build:(p,c)=>rear('CMRb',defs.find(d=>d.id==='CMRb'),p,c,{cat:'motorcycle',vt:p.v,gapTime:p.headway??1,brake:{start:1.5,decel:4}})})
add({id:'CMFtap',name:'Car-to-Motorcyclist Turn Across Path',group:'Frontal: car-to-motorcyclist',protocol:F,section:'3.1.2.2',summary:'The ego turns left across the path of an oncoming motorcycle.',speeds:[10,15,20,25],impact:[50],parameters:[sp('v','Ego speed','km/h',15,10,25,5),sp('vt','Target speed','km/h',45,30,80,5)],defaults:{v:15,vt:45},grid:()=>[10,15,20,25].flatMap(v=>[30,45,60,80].map(vt=>({v,vt}))),score:scoreAvoid,
 build:(p,c)=>crossingJ('CMFtap',defs.find(d=>d.id==='CMFtap'),p,c,{cat:'motorcycle',vt:p.vt,turn:'left'})})
add({id:'CMCscp',name:'Car-to-Motorcyclist Crossing',group:'Frontal: car-to-motorcyclist',protocol:F,section:'3.1.3.2',summary:'The ego drives straight across a junction, a motorcycle crosses from the side.',speeds:SP(20,80),impact:[90],parameters:[sp('v','Ego speed','km/h',50,20,80,10),sp('vt','Target speed','km/h',40,20,80,10),sp('side','Target comes from','','near',0,0,0,['near','far'])],defaults:{v:50,vt:40,side:'near'},grid:()=>SP(20,80).flatMap(v=>SP(20,60).map(vt=>({v,vt,side:'near'}))),score:scoreAvoid,
 build:(p,c)=>crossingJ('CMCscp',defs.find(d=>d.id==='CMCscp'),p,c,{cat:'motorcycle',vt:p.vt,side:p.side??'near'})})
// --- pedestrians
const VRUv=SP(10,60)
add({id:'CPLA',name:'Car-to-Pedestrian Longitudinal Adult',group:'Frontal: pedestrian',protocol:F,section:'3.2.1.1',summary:'An adult walks at 5 km/h in the lane, away from the ego, at the shoulder (day and night).',speeds:SP(10,80),impact:VRUimp,parameters:[pV(40,10,80),pImp(25)],defaults:{v:40,impact:25},grid:()=>SP(10,80).flatMap(v=>[10,25,50,75].map(i=>({v,impact:i}))),score:scoreRelative,
 build:(p,c)=>longitudinal('CPLA',defs.find(d=>d.id==='CPLA'),p,c,{cat:'pedestrian',vt:5})})
add({id:'CPNA-25',name:'Car-to-Pedestrian Nearside Adult 25 %',group:'Frontal: pedestrian',protocol:F,section:'3.2.3.1',summary:'An adult walks at 5 km/h from the nearside across the ego path, impact at 25 % of the ego width.',speeds:VRUv,impact:[25],parameters:[pV(40,10,60)],defaults:{v:40,impact:25},grid:()=>VRUv.map(v=>({v})),score:scoreAvoid,
 build:(p,c)=>cross('CPNA-25',defs.find(d=>d.id==='CPNA-25'),{...p,impact:25},c,{cat:'pedestrian',vt:5,from:'near'})})
add({id:'CPNA-75',name:'Car-to-Pedestrian Nearside Adult 75 %',group:'Frontal: pedestrian',protocol:F,section:'3.2.3.1',summary:'As CPNA-25 with impact at 75 % of the ego width.',speeds:VRUv,impact:[75],parameters:[pV(40,10,60)],defaults:{v:40,impact:75},grid:()=>VRUv.map(v=>({v})),score:scoreAvoid,
 build:(p,c)=>cross('CPNA-75',defs.find(d=>d.id==='CPNA-75'),{...p,impact:75},c,{cat:'pedestrian',vt:5,from:'near'})})
add({id:'CPFA-50',name:'Car-to-Pedestrian Farside Adult 50 %',group:'Frontal: pedestrian',protocol:F,section:'3.2.3.1',summary:'An adult runs at 8 km/h from the farside across the ego path, impact at 50 %.',speeds:VRUv,impact:[50],parameters:[pV(40,10,60)],defaults:{v:40,impact:50},grid:()=>VRUv.map(v=>({v})),score:scoreAvoid,
 build:(p,c)=>cross('CPFA-50',defs.find(d=>d.id==='CPFA-50'),{...p,impact:50},c,{cat:'pedestrian',vt:8,from:'far'})})
add({id:'CPNCO-50',name:'Car-to-Pedestrian Nearside Child Obstructed 50 %',group:'Frontal: pedestrian',protocol:F,section:'3.2.3.1',summary:'A child runs out at 5 km/h from behind two parked vehicles, impact at 50 %.',speeds:VRUv,impact:[50],parameters:[pV(30,10,60)],defaults:{v:30,impact:50},grid:()=>VRUv.map(v=>({v})),score:scoreAvoid,
 build:(p,c)=>cross('CPNCO-50',defs.find(d=>d.id==='CPNCO-50'),{...p,impact:50},c,{cat:'child',vt:5,from:'near',obstruction:true})})
for(const [suffix,turn,from,txt] of [['fs','left','far','left turn, pedestrian from the farside'],['fo','left','near','left turn, pedestrian from the nearside'],['ns','right','near','right turn, pedestrian from the nearside'],['no','right','far','right turn, pedestrian from the farside']])
 add({id:'CPTA'+suffix,name:'Car-to-Pedestrian Turning Adult ('+suffix+')',group:'Frontal: pedestrian',protocol:F,section:'3.2.2.1',summary:'The ego makes a '+txt+' and meets an adult walking at 5 km/h on the crossing of the exit road.',speeds:[10,15,20,25],impact:VRUimp,parameters:[sp('v','Ego speed','km/h',15,10,25,5),pImp(50)],defaults:{v:15,impact:50},grid:()=>[10,15,20,25].flatMap(v=>VRUimp.map(i=>({v,impact:i}))),score:scoreAvoid,
  build:(p,c)=>turning('CPTA'+suffix,defs.find(d=>d.id==='CPTA'+suffix),p,c,{cat:'pedestrian',vt:5,turn,from})})
// --- bicyclists
add({id:'CBLA',name:'Car-to-Bicyclist Longitudinal Adult',group:'Frontal: bicyclist',protocol:F,section:'3.2.1.2',summary:'A bicyclist rides at 15 km/h in the lane in the same direction.',speeds:SP(20,80),impact:[10,25,50,75],parameters:[pV(40,20,80),pImp(50)],defaults:{v:40,impact:50},grid:()=>SP(20,60).flatMap(v=>[10,25,50,75].map(i=>({v,impact:i}))),score:scoreRelative,
 build:(p,c)=>longitudinal('CBLA',defs.find(d=>d.id==='CBLA'),p,c,{cat:'bicycle',vt:15}) })
add({id:'CBNA',name:'Car-to-Bicyclist Nearside Adult',group:'Frontal: bicyclist',protocol:F,section:'3.2.3.2',summary:'A bicyclist crosses at 15 km/h from the nearside.',speeds:VRUv,impact:[10,25,50,75,90],parameters:[pV(40,10,60),pImp(50)],defaults:{v:40,impact:50},grid:()=>VRUv.flatMap(v=>[25,50,75].map(i=>({v,impact:i}))),score:scoreAvoid,
 build:(p,c)=>cross('CBNA',defs.find(d=>d.id==='CBNA'),p,c,{cat:'bicycle',vt:15,from:'near'})})
add({id:'CBNAO-50',name:'Car-to-Bicyclist Nearside Adult Obstructed 50 %',group:'Frontal: bicyclist',protocol:F,section:'3.2.3.2',summary:'A bicyclist crosses at 10 km/h from the nearside from behind two parked vehicles.',speeds:VRUv,impact:[50],parameters:[pV(30,10,60)],defaults:{v:30,impact:50},grid:()=>VRUv.map(v=>({v})),score:scoreAvoid,
 build:(p,c)=>cross('CBNAO-50',defs.find(d=>d.id==='CBNAO-50'),{...p,impact:50},c,{cat:'bicycle',vt:10,from:'near',obstruction:true})})
add({id:'CBFA-50',name:'Car-to-Bicyclist Farside Adult 50 %',group:'Frontal: bicyclist',protocol:F,section:'3.2.3.2',summary:'A bicyclist crosses at 20 km/h from the farside.',speeds:VRUv,impact:[50],parameters:[pV(40,10,60)],defaults:{v:40,impact:50},grid:()=>VRUv.map(v=>({v})),score:scoreAvoid,
 build:(p,c)=>cross('CBFA-50',defs.find(d=>d.id==='CBFA-50'),{...p,impact:50},c,{cat:'bicycle',vt:20,from:'far'})})
for(const [suffix,turn,dirSame,txt] of [['fs','left',true,'left turn, bicyclist in the same direction'],['ns','right',true,'right turn, bicyclist in the same direction'],['fo','left',false,'left turn, bicyclist in the opposite direction'],['no','right',false,'right turn, bicyclist in the opposite direction']])
 add({id:'CBTA'+suffix,name:'Car-to-Bicyclist Turning Adult ('+suffix+')',group:'Frontal: bicyclist',protocol:F,section:'3.2.2.2',summary:'The ego makes a '+txt+' at the junction, the bicyclist rides at 15 km/h. Impact point simplified to the front centre of the ego.',speeds:[10,15,20,25],impact:[50],parameters:[sp('v','Ego speed','km/h',15,10,25,5)],defaults:{v:15},grid:()=>[10,15,20,25].map(v=>({v})),score:scoreAvoid,
  build:(p,c)=>turning('CBTA'+suffix,defs.find(d=>d.id==='CBTA'+suffix),p,c,{cat:'bicycle',vt:15,turn,bike:true,sameDir:dirSame})})
// --- low speed collisions
add({id:'CCCscp-SfS',name:'Car-to-Car Crossing, start from standstill',group:'Low speed',protocol:LS,section:'3.1.1',summary:'The ego starts from rest 2.9 m before the impact point, a car crosses at 20-60 km/h.',speeds:[0],impact:[50],parameters:[sp('vt','Target speed','km/h',30,20,60,10),sp('side','Target comes from','','far',0,0,0,['near','far'])],defaults:{vt:30,side:'far'},grid:()=>SP(20,60).map(vt=>({vt,side:'far'})),score:scoreAvoid,
 build:(p,c)=>crossingJ('CCCscp-SfS',defs.find(d=>d.id==='CCCscp-SfS'),{...p,v:0},c,{vt:p.vt,side:p.side??'far',launch:true})})
add({id:'CMCscp-SfS',name:'Car-to-Motorcyclist Crossing, start from standstill',group:'Low speed',protocol:LS,section:'3.1.2',summary:'As CCCscp-SfS with a motorcycle.',speeds:[0],impact:[90],parameters:[sp('vt','Target speed','km/h',40,20,80,10)],defaults:{vt:40},grid:()=>SP(20,80).map(vt=>({vt})),score:scoreAvoid,
 build:(p,c)=>crossingJ('CMCscp-SfS',defs.find(d=>d.id==='CMCscp-SfS'),{...p,v:0},c,{cat:'motorcycle',vt:p.vt,side:'far',launch:true})})
add({id:'CCFtap-SfS',name:'Car-to-Car Turn Across Path, start from standstill',group:'Low speed',protocol:LS,section:'3.1.3',summary:'The ego starts from rest and turns left across an oncoming car (30/45/60 km/h).',speeds:[0],impact:[50],parameters:[sp('vt','Target speed','km/h',45,30,60,15)],defaults:{vt:45},grid:()=>[30,45,60].map(vt=>({vt})),score:scoreAvoid,
 build:(p,c)=>crossingJ('CCFtap-SfS',defs.find(d=>d.id==='CCFtap-SfS'),{...p,v:0},c,{vt:p.vt,turn:'left',launch:true})})
add({id:'CMFtap-SfS',name:'Car-to-Motorcyclist Turn Across Path, start from standstill',group:'Low speed',protocol:LS,section:'3.1.4',summary:'As CCFtap-SfS with a motorcycle (30/45/60/80 km/h).',speeds:[0],impact:[50],parameters:[sp('vt','Target speed','km/h',45,30,80,15)],defaults:{vt:45},grid:()=>[30,45,60,80].map(vt=>({vt})),score:scoreAvoid,
 build:(p,c)=>crossingJ('CMFtap-SfS',defs.find(d=>d.id==='CMFtap-SfS'),{...p,v:0},c,{cat:'motorcycle',vt:p.vt,turn:'left',launch:true})})
add({id:'CBNAO-LS',name:'Car-to-Bicyclist Nearside Obstructed, low speed',group:'Low speed',protocol:LS,section:'3.2.1.1',summary:'The ego passes an obstruction at 10-20 km/h, a bicyclist emerges from behind it.',speeds:[10,15,20],impact:[50],parameters:[sp('v','Ego speed','km/h',15,10,20,5)],defaults:{v:15},grid:()=>[10,15,20].map(v=>({v})),score:scoreAvoid,
 build:(p,c)=>cross('CBNAO-LS',defs.find(d=>d.id==='CBNAO-LS'),{...p,impact:50},c,{cat:'bicycle',vt:p.v>=15?15:10,from:'near',obstruction:true})})
add({id:'CPMRCm',name:'Car-to-Pedestrian Reverse Child moving',group:'Low speed',protocol:LS,section:'3.2.2.1',summary:'The ego reverses from rest, a child walks at 5 or 8 km/h behind it, impact at 50 %.',speeds:[0],impact:[50],parameters:[sp('gap','Rear gap','m',1.5,1,2,.5),sp('vp','Child speed','km/h',5,5,8,3)],defaults:{gap:1.5,vp:5},grid:()=>[1,1.5,2].flatMap(gap=>[5,8].map(vp=>({gap,vp}))),score:scoreAvoid,
 build:(p,c)=>reverse('CPMRCm',defs.find(d=>d.id==='CPMRCm'),p,c,{moving:true})})
add({id:'CPMRCs',name:'Car-to-Pedestrian Reverse Child stationary',group:'Low speed',protocol:LS,section:'3.2.2.2',summary:'The ego reverses at 4 or 8 km/h towards a standing child (25, 50, 75 %).',speeds:[4,8],impact:[25,50,75],parameters:[sp('v','Reverse speed','km/h',8,4,8,4),pImp(50)],defaults:{v:8,impact:50},grid:()=>[4,8].flatMap(v=>[25,50,75].map(i=>({v,impact:i}))),score:scoreAvoid,
 build:(p,c)=>reverse('CPMRCs',defs.find(d=>d.id==='CPMRCs'),p,c,{moving:false})})
add({id:'CPMFC',name:'Car-to-Pedestrian Manoeuvring Forward Child',group:'Low speed',protocol:LS,section:'3.2.2.3',summary:'The ego creeps towards a standing child and the pedal is pressed hard 2 m before it.',speeds:[5],impact:[25,50,75],parameters:[pImp(50),sp('creep','Creep distance','m',5,1,8,1)],defaults:{impact:50,creep:5},grid:()=>[25,50,75].flatMap(i=>[1,1.5].map(c=>({impact:i,creep:c}))),score:scoreAvoid,
 build:(p,c)=>creep('CPMFC',defs.find(d=>d.id==='CPMFC'),p,c)})
add({id:'CBDA',name:'Car-to-Bicyclist Dooring Adult',group:'Low speed',protocol:LS,section:'3.2.3',summary:'A bicyclist rides past the parked ego, its driver door is opened in front of the bicyclist.',speeds:[10,15,20],impact:[],parameters:[sp('vb','Bicyclist speed','km/h',15,10,20,5)],defaults:{vb:15},grid:()=>[10,15,20].map(vb=>({vb})),score:scorePass,
 build:(p,c)=>dooring('CBDA',defs.find(d=>d.id==='CBDA'),{...p,vb:p.vb??15},c)})
// --- lane departure
add({id:'LKA-solid',name:'Lane Keeping Assist, solid line',group:'Lane departure',protocol:PROTOCOLS.lss,section:'LKA solid line',summary:'The ego drifts toward the solid edge line at 0.2-0.6 m/s. Legacy protocol; the tolerance is approximated.',speeds:[72],impact:[],parameters:[pV(72,60,100),sp('vlat','Lateral speed','m/s',.4,.2,.6,.1)],defaults:{v:72,vlat:.4},grid:()=>[.2,.3,.4,.5,.6].map(vlat=>({v:72,vlat})),score:scorePass,
 build:(p,c)=>drift('LKA-solid',defs.find(d=>d.id==='LKA-solid'),{...p,line:'solid'},c,{kind:'line'})})
add({id:'LKA-dashed',name:'Lane Keeping Assist, dashed line',group:'Lane departure',protocol:PROTOCOLS.lss,section:'LKA dashed line',summary:'The ego drifts toward the dashed centre line.',speeds:[72],impact:[],parameters:[pV(72,60,100),sp('vlat','Lateral speed','m/s',.4,.2,.6,.1)],defaults:{v:72,vlat:.4},grid:()=>[.2,.3,.4,.5,.6].map(vlat=>({v:72,vlat})),score:scorePass,
 build:(p,c)=>drift('LKA-dashed',defs.find(d=>d.id==='LKA-dashed'),{...p,line:'dashed'},c,{kind:'line'})})
add({id:'ELK-edge',name:'Emergency Lane Keeping, road edge',group:'Lane departure',protocol:LD,section:'3.1.3',summary:'The ego drifts toward the road edge at 0.2-0.7 m/s (50-100 km/h), right side only.',speeds:SP(50,100),impact:[],parameters:[pV(70,50,100),sp('vlat','Lateral speed','m/s',.4,.2,.7,.1)],defaults:{v:70,vlat:.4},grid:()=>SP(50,100).flatMap(v=>[.2,.3,.4,.5,.6,.7].map(vlat=>({v,vlat}))),score:scorePass,
 build:(p,c)=>drift('ELK-edge',defs.find(d=>d.id==='ELK-edge'),p,c,{kind:'edge'})})
add({id:'ELK-oncoming',name:'Emergency Lane Keeping, oncoming car',group:'Lane departure',protocol:LD,section:'3.2.1',summary:'The ego drifts into an oncoming car, impact at 90 % of the ego width, 0.3-0.6 m/s.',speeds:SP(50,100),impact:[90],parameters:[pV(70,50,100),sp('vlat','Lateral speed','m/s',.4,.3,.6,.1)],defaults:{v:70,vlat:.4},grid:()=>SP(50,100).flatMap(v=>[.3,.4,.5,.6].map(vlat=>({v,vt:v,vlat}))),score:scoreAvoid,
 build:(p,c)=>drift('ELK-oncoming',defs.find(d=>d.id==='ELK-oncoming'),{...p,vt:p.v},c,{kind:'oncoming'})})
add({id:'ELK-overtaking',name:'Emergency Lane Keeping, overtaking car (unintentional)',group:'Lane departure',protocol:LD,section:'3.2.2',summary:'A faster car overtakes on the driver side, the ego drifts into it, its leading edge meets 25 % of the ego length.',speeds:SP(50,130),impact:[25],parameters:[pV(70,50,130),sp('vt','Target speed','km/h',80,60,140,10),sp('vlat','Lateral speed','m/s',.4,.2,.6,.1)],defaults:{v:70,vt:80,vlat:.4},grid:()=>SP(50,130).flatMap(v=>[.3,.4,.5,.6].map(vlat=>({v,vt:v+10,vlat}))),score:scoreAvoid,
 build:(p,c)=>drift('ELK-overtaking',defs.find(d=>d.id==='ELK-overtaking'),p,c,{kind:'overtake'})})
add({id:'ELK-blindspot',name:'Emergency Lane Keeping, intentional lane change into the blind spot',group:'Lane departure',protocol:LD,section:'3.2.2 (OvI, 3.2.4.1)',summary:'The ego changes lane with the indicator on (0.5-0.7 m/s) while a car passes in the blind spot.',speeds:SP(50,100),impact:[25],parameters:[pV(70,50,100),sp('vt','Target speed','km/h',80,60,140,10),sp('vlat','Lateral speed','m/s',.6,.4,.8,.1)],defaults:{v:70,vt:80,vlat:.6},grid:()=>SP(50,100).flatMap(v=>[.5,.6,.7].map(vlat=>({v,vt:v+10,vlat}))),score:scoreAvoid,
 build:(p,c)=>drift('ELK-blindspot',defs.find(d=>d.id==='ELK-blindspot'),{...p,intentional:true},c,{kind:'overtake'})})
add({id:'ELKm-oncoming',name:'Emergency Lane Keeping, oncoming motorcycle',group:'Lane departure',protocol:LD,section:'3.2.3',summary:'As ELK-oncoming with a motorcycle.',speeds:SP(50,100),impact:[90],parameters:[pV(70,50,100),sp('vlat','Lateral speed','m/s',.4,.3,.6,.1)],defaults:{v:70,vlat:.4},grid:()=>SP(50,100).flatMap(v=>[.3,.4,.5,.6].map(vlat=>({v,vt:v,vlat}))),score:scoreAvoid,
 build:(p,c)=>drift('ELKm-oncoming',defs.find(d=>d.id==='ELKm-oncoming'),{...p,vt:p.v},c,{kind:'oncoming',cat:'motorcycle'})})
add({id:'ELKm-overtaking',name:'Emergency Lane Keeping, overtaking motorcycle',group:'Lane departure',protocol:LD,section:'3.2.4',summary:'As ELK-overtaking with a motorcycle.',speeds:SP(50,130),impact:[25],parameters:[pV(70,50,130),sp('vt','Target speed','km/h',80,60,140,10),sp('vlat','Lateral speed','m/s',.4,.2,.6,.1)],defaults:{v:70,vt:80,vlat:.4},grid:()=>SP(50,130).flatMap(v=>[.3,.4,.5,.6].map(vlat=>({v,vt:v+10,vlat}))),score:scoreAvoid,
 build:(p,c)=>drift('ELKm-overtaking',defs.find(d=>d.id==='ELKm-overtaking'),p,c,{kind:'overtake',cat:'motorcycle'})})
// --- vehicle assistance and assisted driving
add({id:'ACC-cutin',name:'ACC cut-in',group:'Assistance',protocol:SD,section:'2.1.4',summary:'A car cuts into the lane of the ego (ACC and AEB active): 50 km/h vs 10 km/h at TTC 0 s, 120 km/h vs 70 km/h at TTC 1.5 s.',speeds:[50,120],impact:[50],parameters:[sp('v','Ego speed','km/h',50,50,120,70),sp('vt','Target speed','km/h',10,10,70,60),sp('ttc','TTC at the start of the cut-in','s',0,0,1.5,1.5)],defaults:{v:50,vt:10,ttc:0},grid:()=>[{v:50,vt:10,ttc:0},{v:120,vt:70,ttc:1.5}],score:scoreAvoid,
 build:(p,c)=>cutIn('ACC-cutin',defs.find(d=>d.id==='ACC-cutin'),p,c,{ttc:p.ttc??0})})
add({id:'ACC-cutout',name:'ACC cut-out',group:'Assistance',protocol:SD,section:'2.1.5',summary:'The car ahead changes lane 3 s before a stationary car and uncovers it (70 km/h behind 50 km/h, 90 km/h behind 70 km/h).',speeds:[70,90],impact:[],parameters:[sp('v','Ego speed','km/h',70,70,90,20),sp('vl','Lead speed','km/h',50,50,70,20)],defaults:{v:70,vl:50},grid:()=>[{v:70,vl:50},{v:90,vl:70}],score:scoreAvoid,
 build:(p,c)=>cutOut('ACC-cutout',defs.find(d=>d.id==='ACC-cutout'),p,c)})
add({id:'ACC-CCRs',name:'ACC stationary target',group:'Assistance',protocol:SD,section:'2.1.1',summary:'The ego with ACC approaches a stationary car at 60-130 km/h (impact 50 %).',speeds:SP(60,130),impact:[50],parameters:[pV(80,60,130)],defaults:{v:80},grid:()=>SP(60,130).map(v=>({v})),score:scoreRelative,
 build:(p,c)=>{const m=rear('ACC-CCRs',defs.find(d=>d.id==='ACC-CCRs'),{...p,impact:50},c,{vt:0,controller:'acc+aeb'});return m}})
add({id:'ACC-CCRm',name:'ACC moving target',group:'Assistance',protocol:SD,section:'2.1.2',summary:'The ego with ACC approaches a slower car (20 km/h, or 60 km/h from 70 km/h upwards).',speeds:SP(60,130),impact:[50],parameters:[pV(80,60,130),sp('vt','Target speed','km/h',20,20,60,40)],defaults:{v:80,vt:20},grid:()=>[...SP(60,130).map(v=>({v,vt:20})),...SP(70,130).map(v=>({v,vt:60}))],score:scoreRelative,
 build:(p,c)=>rear('ACC-CCRm',defs.find(d=>d.id==='ACC-CCRm'),{...p,impact:50},c,{vt:p.vt??20,controller:'acc+aeb'})})
add({id:'ACC-CCRb',name:'ACC braking target',group:'Assistance',protocol:SD,section:'2.1.3',summary:'ACC ego at 55 km/h behind a car at 50 km/h that brakes with 4 m/s2.',speeds:[55],impact:[50],parameters:[],defaults:{},grid:()=>[{}],score:scoreRelative,
 build:(p,c)=>rear('ACC-CCRb',defs.find(d=>d.id==='ACC-CCRb'),{v:55,impact:50},c,{vt:50,gapTime:null,brake:{start:1.5,decel:4},controller:'acc+aeb'})})
add({id:'ACC-VRU',name:'ACC pedestrian and bicyclist ahead',group:'Assistance',protocol:SD,section:'2.3',summary:'ACC ego at 60-90 km/h approaches a pedestrian walking at 5 km/h in its lane.',speeds:SP(60,90),impact:[50],parameters:[pV(70,60,90)],defaults:{v:70},grid:()=>SP(60,90).map(v=>({v})),score:scoreRelative,
 build:(p,c)=>rear('ACC-VRU',defs.find(d=>d.id==='ACC-VRU'),{...p,impact:50},c,{cat:'pedestrian',vt:5,controller:'acc+aeb'})})
add({id:'SLA',name:'Speed assistance: speed limit sign',group:'Assistance',protocol:SD,section:'1.2',summary:'The ego passes a speed limit sign (30-130 km/h) and has to adapt its speed.',speeds:[],impact:[],parameters:[sp('limit','Sign','km/h',50,30,130,10),sp('v','Ego speed','km/h',80,30,130,10)],defaults:{limit:50,v:80},grid:()=>[30,50,70,90].map(limit=>({limit,v:limit+30})),score:scorePass,
 build:(p,c)=>signAssist('SLA',defs.find(d=>d.id==='SLA'),p,c)})
add({id:'Sbend',name:'Steering assistance S-bend',group:'Assistance',protocol:AD,section:'3 (Steering Assistance), also Safe Driving 3.1',summary:'The ego drives through an S-bend at 60-130 km/h and has to stay in its lane. The geometry is rebuilt from the table of the protocol.',speeds:[60,80,100,130],impact:[],parameters:[sp('v','Ego speed','km/h',80,60,130,20)],defaults:{v:80},grid:()=>[60,80,100,130].map(v=>({v})),score:scorePass,
 build:(p,c)=>sBend('Sbend',defs.find(d=>d.id==='Sbend'),p,c)})
// --- US NCAP
const usRear=(id,name,sec,vt,spd,brake=null)=>add({id,name,group:'US NCAP',protocol:PROTOCOLS.us,section:sec,summary:name+'. Test speeds from the final decision of 3 Dec 2024 (applies from model year 2027).',speeds:spd,impact:[50],parameters:[pV(spd[0],spd[0],spd.at(-1))],defaults:{v:spd[0]},grid:()=>spd.map(v=>({v})),score:scoreRelative,
 build:(p,c)=>rear(id,defs.find(d=>d.id===id),{...p,impact:50},c,{vt,...(brake?{gapTime:brake.headway/ (p.v/3.6),brake:{start:1.5,decel:brake.decel}}:{})})})
usRear('US-LVS','US NCAP lead vehicle stopped (CIB/FCW)','CIB LVS',0,[40,50,60,70,80])
usRear('US-LVM','US NCAP lead vehicle moving 20 km/h (CIB/FCW)','CIB LVM',20,[40,50,60,70,80])
add({id:'US-LVD',name:'US NCAP lead vehicle decelerating',group:'US NCAP',protocol:PROTOCOLS.us,section:'CIB LVD',summary:'Both vehicles at 50 or 80 km/h, headway 12 or 40 m, lead decelerates with 0.3 g or 0.5 g.',speeds:[50,80],impact:[50],parameters:[sp('v','Speed','km/h',50,50,80,30),sp('headway','Headway','m',12,12,40,28),sp('g','Deceleration','g',.5,.3,.5,.2)],defaults:{v:50,headway:12,g:.5},grid:()=>[50,80].flatMap(v=>[12,40].flatMap(h=>[.3,.5].map(g=>({v,headway:h,g})))),score:scoreRelative,
 build:(p,c)=>rear('US-LVD',defs.find(d=>d.id==='US-LVD'),{...p,impact:50},c,{vt:p.v,gapTime:(p.headway??12)/(p.v/3.6),brake:{start:1.5,decel:(p.g??.5)*9.81}})})
add({id:'US-PAEB',name:'US NCAP pedestrian AEB, crossing',group:'US NCAP',protocol:PROTOCOLS.us,section:'PAEB S1a',summary:'An adult crosses from the nearside at about 5 km/h (day), SV 10-60 km/h.',speeds:VRUv,impact:[50],parameters:[pV(40,10,60)],defaults:{v:40},grid:()=>VRUv.map(v=>({v})),score:scoreAvoid,
 build:(p,c)=>cross('US-PAEB',defs.find(d=>d.id==='US-PAEB'),{...p,impact:50},c,{cat:'pedestrian',vt:5,from:'near'})})
add({id:'US-LDW',name:'US NCAP lane departure (LDW/LKA)',group:'US NCAP',protocol:PROTOCOLS.us,section:'LKA 72.4 km/h, 0.2-0.6 m/s',summary:'The ego at 72.4 km/h drifts over the lane line at 0.2-0.6 m/s.',speeds:[72.4],impact:[],parameters:[sp('vlat','Lateral speed','m/s',.4,.2,.6,.1)],defaults:{vlat:.4},grid:()=>[.2,.3,.4,.5,.6].map(vlat=>({vlat})),score:scorePass,
 build:(p,c)=>drift('US-LDW',defs.find(d=>d.id==='US-LDW'),{...p,v:72.4,line:'solid'},c,{kind:'line'})})
// complete the table entries (bicyclist speeds are numbers, not functions)
for(const d of defs){
 if(d.id==='CBLA')d.build=(p,c)=>longitudinal('CBLA',d,p,c,{cat:'bicycle',vt:15})
 d.build0=d.build
 d.build=(p,c)=>{
  const q={...d.defaults,...(p??{})}
  const m=d.build0(q,c)
  m.meta.ncap.title=d.name;m.meta.ncap.group=d.group;m.meta.ncap.protocol=d.protocol.name+' v'+d.protocol.version
  return m
 }
}
export const ncapScenarios=defs
export const ncapScenario=id=>defs.find(d=>d.id===id)
export function buildNcap(id,params,ctx){
 const d=ncapScenario(id);if(!d)throw Error('Unknown NCAP scenario '+id)
 return d.build(params,ctx)
}
// "Run all one after the other": one representative test of each scenario, rear and front first,
// then the vulnerable road users, the turning and low speed tests, lane departure, assistance, US NCAP.
export const ncapTour=defs.map(d=>({id:d.id,params:{...d.defaults},label:d.id+' '+d.name,group:d.group}))
export const ncapGroups=[...new Set(defs.map(d=>d.group))]
// Short comparison of programmes. Only what could be read in primary sources.
export const programmeTable=[
 {programme:'Euro NCAP',source:F.url,note:'Crash Avoidance protocols v1.2 July 2026 (implementation January 2026), scenarios as in this catalogue.'},
 {programme:'US NCAP (NHTSA)',source:PROTOCOLS.us.url,note:'Final decision 3 Dec 2024 (applies from model year 2027 after a one-year delay): FCW inside CIB and DBS; CIB LVS/LVM SV 40-80 km/h, LVM target 20 km/h, LVD 50/80 km/h with 12 or 40 m headway and 0.3/0.5 g; DBS SV 70-100 km/h; pedestrian AEB crossing and in-path SV 10-60 km/h; lane keeping SV 72.4 km/h with 0.2-0.6 m/s lateral speed; blind spot warning at 72.4 km/h.'},
 {programme:'C-NCAP (China)',source:null,note:'No primary source found that could be read here: not included. The test protocol is published by CATARC in Chinese.'}
]
export {planPoint}
