// TanitRL Gym. Core shared by the headless worker, Chromium and the run graph.
// No browser state, wall clock, planner commands or hidden corrective actions.
import {createSim,step,at,limit,wrap,delta,signal,crosses,DT,width} from './sim.js'
import {egoSize,dimensions,variant} from './catalog.js'
import {garageZone,tasks,H} from './garage.js'
const {abs,sin,cos,min,max,hypot,PI}=Math
const scenes={boulevard:[0,115],signal:[0,92],expressway:[3,320],valley:[4,200],narrow:[5,110],parking:[garageZone,0]}
export const scenarios=Object.keys(scenes)
export const columns=['speed','acceleration','steer','yaw_rate','gear','speed_limit','lateral','heading','bend_10','bend_30','remaining','line','lamp','lead_gap','closing','near_x','near_z','near_vx','near_vz','is_person','is_parking','goal_x','goal_z','goal_heading','goal_y','clearance','grade','settled','deadline','grip','target_speed']
export const terms=['progress','pace','alignment','comfort','proximity','time','contact','red','departure','success']
const zero=()=>Object.fromEntries(terms.map(k=>[k,0]))
function bounded(n,lo,hi,label,integer=false){
 if(!Number.isFinite(n)||n<lo||n>hi||(integer&&!Number.isSafeInteger(n)))throw Error('Invalid '+label)
 return n
}
export function settings(options={}){
 if(!options||typeof options!=='object'||Array.isArray(options))throw Error('Expected episode settings')
 const o={scenario:'boulevard',task:0,seed:42,repeat:6,horizon:420,traffic:0,walkers:0,grip:0,targetSpeed:0,weights:{}}
 for(const [k,v] of Object.entries(options)){
  if(k!=='rampPhysics'&&k!=='rampStart'&&!Object.hasOwn(o,k))throw Error('Unknown setting '+k)
  o[k]=v
 }
 if(!scenarios.includes(o.scenario))throw Error('Unknown scenario')
 for(const [k,lo,hi] of [['task',0,tasks.length-1],['seed',0,2147483647],['repeat',1,60],['horizon',1,18000],['traffic',0,75],['walkers',0,28]])bounded(o[k],lo,hi,k,true)
 if(o.rampPhysics!==undefined&&(typeof o.rampPhysics!=='boolean'||o.scenario!=='parking'))throw Error('Invalid rampPhysics')
 if(o.rampStart!==undefined){
  if(o.scenario!=='parking'||!tasks[o.task].ramp)throw Error('Invalid rampStart task')
  bounded(o.rampStart,0,34,'rampStart')
 }
 if(o.grip!==0)bounded(o.grip,.1,1.2,'grip')
 bounded(o.targetSpeed,0,45,'targetSpeed')
 if(!o.weights||typeof o.weights!=='object'||Array.isArray(o.weights))throw Error('Expected reward weights')
 o.weights={...o.weights}
 for(const [k,v] of Object.entries(o.weights)){
  if(!terms.includes(k))throw Error('Unknown reward '+k)
  bounded(v,0,100,k)
 }
 return o
}
function local(e,b){
 const dx=b.x-e.x,dz=b.z-e.z
 return [dx*cos(e.h)+dz*sin(e.h),dx*sin(e.h)-dz*cos(e.h)]
}
function surroundings(s){
 const e=s.ego,l=egoSize(e)[2]
 let gap=100,closing=0,near=100,actor=[100,100,0,0,0]
 for(const list of [s.cars,s.people,s.objects??[]])for(const a of list){
  if(e.parking&&a.level!==e.parking.level-1)continue
  const [x,z]=local(e,a),r=hypot(x,z)
  if(r>105)continue
  const h=a.h-e.h,v=a.v??0,vf=v*cos(h)
  const d=dimensions[a.appearance??variant(a.kind,a.id)]??[2,2,4.6]
  const w=a.w??d[0],len=a.l??d[2]
  const along=(l+len*abs(cos(h))+w*abs(sin(h)))/2
  if(z>0&&abs(x)<1.07+(w*abs(cos(h))+len*abs(sin(h)))/2&&z-along<gap){
   gap=max(0,z-along);closing=e.v-vf
  }
  if(r<near){near=r;actor=[x,z,v*sin(h),vf-e.v,+(a.kind==='person')]}
 }
 return {gap,closing,actor}
}
function roadFrame(s){
 const e=s.ego,p=e.parking
 if(p)return {lateral:p.offset,heading:p.angle*PI/180,cap:10/3.6,line:150,lamp:0}
 const h=at(e.s).h,heading=wrap(e.h-h),lateral=e.d-(s.zone===5?1.52:1.85)
 const [w,,l]=egoSize(e)
 const nose=.5*(l*abs(cos(heading))+w*abs(sin(heading)))
 let line=150,lamp=0
 for(const station of crosses){
  const gap=delta(station,e.s)-12.69-nose
  if(gap<line&&gap>=-8){line=gap;lamp={red:-1,amber:.5,green:1}[signal(station,s.time)]}
 }
 return {lateral,heading,cap:limit(e.s)/3.6,line,lamp}
}
function state(s,opt){
 const e=s.ego,p=e.parking,f=roadFrame(s)
 const pace=min(f.cap,opt.targetSpeed||f.cap)
 return {...f,...surroundings(s),pace,s:e.s,x:e.x,z:e.z,v:e.v,steer:e.steer,acc:e.acc,
  distance:p?.distance,clearance:p?.clearance,parked:p?.parked,contacts:s.contacts}
}
function vector(s,a,remaining,settle,deadline){
 const e=s.ego,p=e.parking,g=s.garage?.goal
 const ahead=m=>p?0:wrap(at(e.s+m).h-at(e.s).h)
 const obs=[a.v,a.acc,a.steer,e.yaw,e.gear,a.cap,a.lateral,a.heading,ahead(10),ahead(30),remaining,a.line,a.lamp,a.gap,a.closing,...a.actor,+!!p,
  ...(g?local(e,g):[0,0]),p?-a.heading:0,p?g.level*H-p.y:0,p?p.clearance:100,p?.grade??0,settle/30,deadline,s.cfg.friction??0,a.pace]
 if(obs.length!==columns.length||!obs.every(Number.isFinite))throw Error('Invalid state vector')
 return obs
}
function transition(s,b,a,weights){
 const t=zero(),park=!!s.garage,velocity=abs(a.v)
 // Signed potential differences prevent scoring by shuttling back and forth.
 t.progress=park?2.5*(b.distance-a.distance):delta(a.s,b.s)*.14
 t.pace=-DT*min(12,max(0,velocity-a.pace)**2)
 t.comfort=-.035*abs(a.steer-b.steer)-.004*min(abs(a.acc-b.acc),12)-.012*DT*min(abs(a.acc),10)**2
 t.alignment=park?.5*(abs(b.heading)-abs(a.heading)):
  -DT*(.55*min(4,a.lateral**2)+.55*(1-cos(a.heading)))
 const risk=park?max(0,.35-a.clearance)/.35:max(0,1-a.gap/max(1.5,1.25*a.v))
 t.proximity=-DT*2*risk**2
 t.time=a.lamp===-1&&a.line>=0&&a.line<6&&velocity<.15?0:-.045*DT
 let reason=''
 if(a.contacts>b.contacts){t.contact=-30;reason='collision'}
 else if(!park&&b.line>0&&a.line<=0&&a.lamp===-1){t.red=-22;reason='red_light'}
 else if(!park&&(abs(a.lateral)>2.35||abs(s.ego.d)>width(a.s)||abs(a.heading)>1.47)){
  t.departure=-18;reason='off_route'
 }
 for(const k in weights)t[k]*=weights[k]
 return {reward:t,reason}
}
// Passive dashboard channel. Reports the same dense terms for the live driver
// between adjacent physics ticks. Episode bonuses belong to the Env only.
export function rewardMonitor(){
 let last,prior,total=0
 return s=>{
  if(![0,3,4,5,garageZone].includes(s.zone)||s.ego.u!=null||s.ego.spur||s.ego.enter||s.ego.leaving){
   prior=null;total=0;return {status:'Choose Boulevard, Expressway, Valley, Stone Lane or Garage'}
  }
  const a=state(s,{}),t=prior&&last+1===s.tick?transition(s,prior,a,{}).reward:zero()
  if(!prior||last+1!==s.tick)total=0
  prior=a;last=s.tick
  const reward=Object.values(t).reduce((x,y)=>x+y,0)
  total+=reward
  return {total,reward,...t}
 }
}
export function episode(options){
 const config=settings(options),o=config
 const [zone,goal]=scenes[o.scenario]
 const s=createSim(zone,{egoModel:'q4',curbMode:'profile',seed:o.seed,parkingTask:o.task,friction:o.grip,...(o.rampPhysics?{rampPhysics:true}:{}),...(o.rampStart?{rampStart:o.rampStart}:{}),
  density:o.traffic,walkers:o.walkers,shopWalkers:0,promenade:0,transit:0,bike:0,sideTraffic:o.traffic?1:0,circleCars:0,overhead:0})
 // Start on a red approach by advancing the actual scene clock and actors.
 if(o.scenario==='signal')for(let j=0;j<990;j++)step(s,{steer:0,throttle:0,brake:1})
 const start=s.tick
 let a=state(s,o),progress=0,settle=0,n=0,total=0,ended=false
 function result(parts,reason='',ticks=0){
  const reward=Object.values(parts).reduce((x,y)=>x+y,0)
  const remaining=a.distance??(goal-progress)
  const terminated=!!reason,truncated=!terminated&&n>=o.horizon
  total+=reward;ended=terminated||truncated
  return {observation:vector(s,a,remaining,settle,(o.horizon-n)*o.repeat*DT),reward,terminated,truncated,
   info:{reason:reason||(truncated?'time_limit':'running'),success:reason==='success',tick:s.tick,start,ticks,steps:n,total,parts,contacts:s.contacts,
    pose:[s.ego.x,s.ego.z,s.ego.h],remaining,scene:zone,seed:o.seed}}
 }
 const initial=result(zero())
 return {sim:s,config,initial,advance(action,onTick){
  if(ended)throw Error('Reset after the episode ends')
  if(!Array.isArray(action)||action.length!==3||!action.every(v=>Number.isFinite(v)&&abs(v)<=1))throw Error('Expected three actions in [-1,1]')
  const [steer,pedal,gear]=action,cmd={steer,throttle:max(0,pedal),brake:max(0,-pedal),reverse:gear<0}
  const parts=zero()
  n++
  for(let i=1;i<=o.repeat;i++){
   const b=a
   step(s,cmd);a=state(s,o)
   progress+=delta(a.s,b.s)
   const change=transition(s,b,a,o.weights)
   for(const k of terms)parts[k]+=change.reward[k]
   settle=a.parked?settle+1:0
   let reason=change.reason
   if(!reason&&(s.garage?settle>=30:progress>=goal&&abs(a.lateral)<1.2&&abs(a.heading)<.4&&a.v>0)){
    reason='success';parts.success=20*(o.weights.success??1)
   }
   onTick?.(s,total+Object.values(parts).reduce((x,y)=>x+y,0),reason)
   if(reason||i===o.repeat)return result(parts,reason,i)
  }
 }}
}
// 0.111: the configurable task gym (lane keeping, parking, racing ...). Loaded on demand so the old paths stay light.
// const {makeEnv,makeVecEnv,taskNames}=await rl111()
export const rl111=()=>import('./rl-env.js')
