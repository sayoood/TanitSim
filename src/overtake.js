// Two-lane stretches only. Longitudinal clock and distance are SI.
// Positive travel uses tracks 0 and 1, reverse uses −2 and −1.
// Lane zero in the local travel frame is the passing lane.
import {dimensions,variant} from './catalog.js'
const {abs,min,max,sqrt}=Math
const clearance=a=>dimensions[variant(a.kind??'ego',a.id)][2]*.5
const laneNumber=track=>track<0?track+2:track
const laneTrack=(lane,dir)=>dir>0?lane:lane-2
const laneCentre=(lane,dir)=>dir*(1.85+lane*3.7)
const signTime=66,moveTime=206
const driverSpeed=(a,cfg)=>a.kind==='truck'?cfg.truckSpeed/3.6:a.cruise??(110/3.6*cfg.pace*(.81+.05*(a.id%5)))
export const activeA6=(zone,cfg)=>cfg.passing===2||cfg.passing===1&&zone===13
export const gapBetween=(a,b)=>abs(a.s-b.s)-clearance(a)-clearance(b)
export function acceleration(a,leader,cfg){
 const v=max(0,a.v),truck=a.kind==='truck'
 const A=truck?1.31:2.08,T=cfg.gap*(truck?1.14:.96),B=2.78
 const target=a.id==null?110/3.6:driverSpeed(a,cfg)
 const free=1-(v/max(2,target))**4
 if(!leader)return A*free
 const s=gapBetween(a,leader)
 const desired=2.37+max(0,T*v+v*(v-max(0,leader.v))/(2*sqrt(A*B)))
 return A*(free-(desired/max(.37,s))**2)
}
function occupies(a,lane,dir){
 if(a.id==null)return abs(a.d-laneCentre(lane,dir))<3.12
 if(a.dir!==dir)return false
 if(a.pass?.phase==='cross')return true
 return laneNumber(a.track)===lane
}
function neighbors(actors,c,lane){
 let front=null,back=null,closestF=186,closestB=178
 for(const a of actors){
  if(a===c||!occupies(a,lane,c.dir))continue
  const dx=(a.s-c.s)*c.dir
  if(dx>=0&&dx<closestF){front=a;closestF=dx}
  if(dx<0&&-dx<closestB){back=a;closestB=-dx}
 }
 return {front,back}
}
// Initial conditions can put a fast follower behind a stationary car.
// Propagate available braking distance back through each lane before starting.
export function initializePassing(cars,ego,end){
 const actors=[ego,...cars.filter(c=>c.track!=null&&!c.cross&&c.orbit==null&&c.s>526&&c.s<end+130)]
 for(const dir of [-1,1]){
  const ordered=actors.filter(a=>a.dir===dir&&a.s>686&&a.s<end-125).sort((a,b)=>dir*(b.s-a.s))
  for(const a of ordered){
   const b=neighbors(actors,a,laneNumber(a.track)).front
   if(b)a.v=min(a.v,sqrt(max(0,b.v*b.v+6.8*(gapBetween(a,b)-2.94))))
  }
 }
}
function blockedBySource(a,b){
 if(!b)return false
 const dv=max(0,a.v-b.v)
 const margin=gapBetween(a,b)-max(4,a.v*.55)
 return margin<max(2.48*dv,dv*dv/7.6)||b.v<4&&gapBetween(a,b)<a.v*3.7+6
}
// A conservative second check on relative motion prevents a late dive into a closing gap.
function reserve(a,b,t){
 const now=gapBetween(a,b)
 return now-max(0,a.v-b.v)*t>=max(6,a.v*.54)&&now>=a.v*.82+2.35
}
export function incentive(actors,c,cfg,to){
 const from=1-to,{front:old}=neighbors(actors,c,from)
 const {front,back}=neighbors(actors,c,to)
 const own=acceleration(c,front,cfg),prior=acceleration(c,old,cfg)
 const rearAfter=back?acceleration(back,c,cfg):0
 const cost=back?max(0,acceleration(back,front,cfg)-rearAfter):0
 const gain=own-prior-cfg.courtesy*cost+(to? .31:-.29)
 let veto=''
 if(blockedBySource(c,old))veto='source'
 else if(front&&(!reserve(c,front,2.4)||own< -2.95))veto='leader'
 else if(back&&(!reserve(back,c,2.8)||rearAfter< -cfg.rearLimit))veto='follower'
 else if(actors.some(a=>a!==c&&a.dir===c.dir&&a.pass&&abs(a.s-c.s)<86))veto='reserved'
 if(!to&&(!old||old.v>driverSpeed(c,cfg)-.91||gapBetween(c,old)>112))veto||='no pass'
 if(to&&front&&(front.v<c.v-1.6&&gapBetween(c,front)<100||gapBetween(c,front)<c.v*1.52))veto||='return gap'
 return {gain,veto,lead:old?.id??(old?-1:null),targetLead:front?.id??(front?-1:null),follower:back?.id??(back?-1:null),rearAfter,
  rearGap:back?gapBetween(back,c):null,frontGap:front?gapBetween(c,front):null}
}
function record(sim,c,type,decision){
 const p=c.pass
 const event={tick:sim.tick,actor:c.id,type,from:p.from,to:p.to,s:c.s,d:c.d,v:c.v,...decision}
 c.lastPass=event
 const log=sim.passingEvents??=[]
 log.push(event)
 if(log.length>64)log.shift()
}
function canStart(c,end){
 const room=c.dir===1?end-135-c.s:c.s-696
 return room>max(178,c.v*5.25+21)&&c.v>10&&c.s>712&&c.s<end-145
}
function prepare(sim,c,actors,end){
 const p=c.pass
 if(p?.phase==='cross'){
  // Turn back only before the vehicle reaches the stripe. The car
  // continues braking for both occupied lanes while retreating.
  if(p.u<.265&&!p.retreat){
   const b=neighbors(actors,c,p.from).front
   const target=neighbors(actors,c,p.to)
   const sourceHazard=b&&b.v<4&&gapBetween(c,b)<max(10,c.v*2.35)
   const targetHazard=target.front&&gapBetween(c,target.front)<max(6,(c.v-target.front.v)*1.75)
    ||target.back&&gapBetween(c,target.back)<max(5,(target.back.v-c.v)*1.85)
   if(sourceHazard||targetHazard){
    record(sim,c,'cancel',{veto:sourceHazard?'source':'closing'})
    p.retreat=true;c.indicator=0
   }
  }
  return
 }
 if(!p){
  if(c.kind==='truck'&&laneNumber(c.track)===1||(sim.tick+c.id*11)%12||sim.tick<(c.recheck??0)||!canStart(c,end))return
  const from=laneNumber(c.track),to=1-from
  if(abs(c.d-laneCentre(from,c.dir))>.16)return
  const decision=incentive(actors,c,sim.cfg,to)
  if(decision.gain<.18||decision.veto)return
  c.pass={from,to,phase:'signal',announced:sim.tick}
  c.indicator=to?1:-1
  record(sim,c,'signal',decision)
  return
 }
 const decision=incentive(actors,c,sim.cfg,p.to)
 if(decision.veto||decision.gain<.065||c.v<8){
  record(sim,c,'cancel',decision)
  c.indicator=0;c.recheck=sim.tick+110;delete c.pass
  return
 }
 if(sim.tick-p.announced>=signTime){
  p.phase='cross';p.begin=sim.tick;p.u=0
  record(sim,c,'commit',decision)
 }
}
// Build all choices and car-following responses from the same pre-motion poses.
// A car with a live turn indicator reserves a neighborhood against conflicting swaps.
export function planPassing(sim,end){
 const actors=[sim.ego,...sim.cars.filter(c=>c.track!=null&&!c.cross&&c.orbit==null&&c.s>526&&c.s<end+130)]
 const region=actors.filter(c=>c!==sim.ego&&(c.pass||c.s>700&&c.s<end-128))
 for(const c of region)prepare(sim,c,actors,end)
 const controls=new Map()
 for(const c of region){
  const lane=laneNumber(c.track)
  const p=c.pass
  let a=acceleration(c,neighbors(actors,c,lane).front,sim.cfg)
  if(p?.phase==='cross'){
   const other=acceleration(c,neighbors(actors,c,p.to).front,sim.cfg)
   // Continue to respect both leaders until the vehicle clears the old lane.
   a=p.u<.62?min(a,other):other
  }
  controls.set(c,max(-7.2,min(2.1,a)))
 }
 return controls
}
export function passPose(c,dt){
 const p=c.pass
 if(p?.phase!=='cross')return null
 const rate=p.retreat?max(-1,(p.rate??1)-dt*2.35):1
 const step=dt*60/moveTime*min(1,c.v/8)
 const u=max(0,min(1,p.u+rate*step))
 const d=laneCentre(p.from,c.dir)+(p.to-p.from)*3.7*c.dir*(u*u*u*(10-15*u+6*u*u))
 return {u,d,rate,angle:Math.atan2((d-c.d)*c.dir,max(.01,c.v*dt))}
}
export function acceptPass(sim,c,pose){
 if(!pose)return
 const p=c.pass
 p.u=pose.u;p.rate=pose.rate
 if(p.retreat){
  if(p.u<=1e-8){delete c.pass;c.recheck=sim.tick+159}
  return
 }
 if(p.u<1-1e-8)return
 c.track=laneTrack(p.to,c.dir)
 record(sim,c,'complete',{})
 c.indicator=0;c.recheck=sim.tick+159
 delete c.pass
}


// Uniform cubic B-spline through samples of the road centre. Its derivative
// supplies the local normal instead of differencing adjacent polygon segments.
export function motorwayPath(center,end){
 const spacing=4,begin=680
 const knots=Array.from({length:Math.ceil((end-begin)/spacing)+5},(_,i)=>center(begin+(i-1)*spacing))
 function point(s,d){
  const u=(s-begin)/spacing,j=Math.floor(u),t=u-j,b=1-t
  const p=knots[j],q=knots[j+1],r=knots[j+2],z=knots[j+3]
  const B0=b*b*b/6,B1=(4-6*t*t+3*t*t*t)/6,B2=(4-6*b*b+3*b*b*b)/6,B3=t*t*t/6
  const D0=-b*b*.5,D1=1.5*t*t-2*t,D2=2*b-1.5*b*b,D3=t*t*.5
  const X=D0*p.x+D1*q.x+D2*r.x+D3*z.x,Z=D0*p.z+D1*q.z+D2*r.z+D3*z.z
  const inv=d/Math.hypot(X,Z)
  return {x:B0*p.x+B1*q.x+B2*r.x+B3*z.x-inv*Z,z:B0*p.z+B1*q.z+B2*r.z+B3*z.z+inv*X,h:Math.atan2(X,-Z)}
 }
 function offset(s,track){
  const side=track<0?-1:1
  if(track===-2||track===0)return side*1.85
  const t=min(1,max(0,(end-22-s)/141))
  return side*(1.85+3.7*(t*t*t*(10-15*t+6*t*t)))
 }
 function initial(c){
  if(c.s<=688||c.s>=end-9)return
  c.d=offset(c.s,c.track)
  Object.assign(c,point(c.s,c.d))
  if(c.dir<0)c.h+=Math.PI
 }
 function move(c,pass,dt){
  const dist=c.v*dt,dir=c.dir
  const base=(c.h-(dir<0?Math.PI:0))
  if(dist<1e-8)return {s:c.s,d:c.d,x:c.x,z:c.z,h:base}
  let s=c.s+dir*dist,d,pose
  // Correct station travel to preserve Cartesian speed through bends
  // and lateral motion. Two chord-length corrections suffice at 60 Hz.
  for(let k=0;k<3;k++){
   d=pass?.d??offset(s,c.track)
   pose=point(s,d)
   if(k===2)break
   const chord=Math.hypot(pose.x-c.x,pose.z-c.z)
   if(chord<1e-11)break
   s=c.s+(s-c.s)*dist/chord
  }
  pose.h=Math.atan2(dir*(pose.x-c.x),dir*(c.z-pose.z))
  return {...pose,s,d}
 }
 return {initial,offset,move}
}
