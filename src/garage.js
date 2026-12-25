import {dimensions,variant,egoSize,wheelbase,rearOffset} from './catalog.js'
import {movePhase} from './footfall.js'
import {restRoll} from './axles.js'
import {rampPedal} from './ramp-control.js'
import {trackGrade} from './grade.js'
import {selectRide,rideStep} from './ride.js'
const {abs,cos,sin,PI,hypot,min,max,atan,acos}=Math
export const garageZone=21,Z=4200,H=3.65
const half=PI/2
export const tasks=[
 {name:'Reverse into bay',level:0,side:1,reverse:true},
 {name:'Forward into bay',level:0,side:-1},
 {name:'EV charging bay',level:0,side:1,charge:true},
 {name:'Accessible bay',level:0,side:-1,reverse:true,wide:true},
 {name:'Pedestrian crossing',level:0,side:1,reverse:true,walker:true},
 {name:'Angled approach',level:1,side:1,angle:PI/3},
 {name:'Reverse at 60°',level:1,side:1,reverse:true,angle:PI/3},
 {name:'Tight between cars',level:1,side:-1,reverse:true,tight:true},
 {name:'Beside a pillar',level:1,side:-1,reverse:true,pillar:true},
 {name:'Parallel right',level:2,side:1,reverse:true,parallel:true},
 {name:'Parallel left',level:2,side:-1,reverse:true,parallel:true},
 {name:'Ramp up · P1 to P2',level:0,ramp:1},
 {name:'Ramp up · P2 to P3',level:1,ramp:1},
 {name:'Ramp down · P3 to P2',level:2,ramp:-1},
 {name:'Ramp down · P2 to P1',level:1,ramp:-1}
]
export function rampSurface(z){
 // A 28 m ramp with two 3 m quadratic transitions and a constant grade.
 const t=max(0,min(28,14-z)),rise=H/25
 return {y:rise*(t<3?t*t/6:t>25?25-(28-t)**2/6:t-1.5),slope:rise*min(1,t/3,(28-t)/3)}
}
const rectangle=(x,z,w,l,h=0,kind='wall')=>({x,z:z+Z,w,l,h,kind})
export function planGarage(index,lanes=1){
 const job=tasks[index]
 if(!job)throw Error('Unknown parking task')
 const bays=[],barriers=[],cars=[],people=[]
 let goal
 const add=(level,box)=>barriers.push({...box,level})
 for(let level=0;level<3;level++){
  for(const z of [-25.2,25.2])add(level,rectangle(-1,z,45,.4))
  for(const x of [-23.2,21.2])add(level,rectangle(x,0,.4,50))
  if(level!==1)add(level,rectangle(15.4,level===0?-14.94:14.94,9.62,.12,0,'ramp end'))
  for(const x of [10.5,20.3])add(level,rectangle(x,0,lanes?.64:.35,30,0,'ramp wall'))
  for(const side of [-1,1]){
   const parallel=level===2,angle=level===1&&side===1?PI/3:half
   const target=level===job.level&&side===job.side
   const width=parallel?2.65:target&&job.wide?3.7:target&&job.tight?2.48:2.72
   const count=parallel?1:angle===half?5:4
   for(let j=-count;j<=count;j++){
    const isGoal=target&&j===0
    const l=parallel?7.4:5.52
    const pitch=parallel?l:2.72/sin(angle)
    const z=j*pitch+(parallel||!j?0:Math.sign(j)*(width-2.72)/2/sin(angle))
    const b={...rectangle(side*(parallel?5.27:6.62),z,j===0?width:parallel?2.65:2.72,l,parallel?0:side*angle*(target&&job.reverse?-1:1),'bay'),level,id:'P'+(level+1)+'-'+(side===1?'B':'A')+(j+count+1),target:isGoal}
    if(isGoal){
     if(job.reverse&&!parallel)b.h=-side*angle
     goal=b
    }
    bays.push(b)
    // Keep the outside of a forward approach clear for the front overhang.
    if(isGoal||target&&!job.reverse&&j===-1||!target&&j===0||!(abs(j)===1||abs(j)===3||j===-count))continue
    const id=12000+bays.length
    const [w,height,length]=dimensions[variant('car',id)]
    cars.push({id,kind:'car',roll:restRoll(),h:b.h+(j%2&&angle===half&&!parallel?PI:0),x:b.x,z:b.z,v:0,ground:level*H+.018,level,s:0,d:0,dir:1,w,l:length,length,height,parked:true})
   }
   for(const z of [-12.24,-4.08,4.08,12.24]){
    add(level,rectangle(side*9.86,z,.55,.55,0,'column'))
    if(side<0)add(level,rectangle(-17.9,z,.56,.56,0,'column'))
   }
  }
  for(const z of [-13,-6.5,0,6.5,13])add(level,rectangle(-20.62,z,4.75,6.47,0,z===0?'lift':'services'))
  if(level===2)for(const x of [-8.35,8.35])add(level,rectangle(x,0,.31,28,0,'kerb'))
 }
 if(job.charge)add(job.level,rectangle(9.68,0,.39,.61,0,'charger'))
 if(job.pillar)add(job.level,rectangle(-4.38,1.58,.44,.44,0,'column'))
 if(job.walker)people.push({id:12500,kind:'person',level:0,h:-half,x:3.47,z:Z-3.2,v:0,w:.68,l:.68,s:0,d:0,ground:0,walk:0,stride:0,moving:false,crossing:true})
 if(job.ramp)goal={...rectangle(15.4+lanes*2.37*job.ramp,-20*job.ramp,4,7,job.ramp>0?0:PI,'landing'),id:'P'+(job.level+job.ramp+1)+' landing',level:job.level+job.ramp}
 return {index,job,bays,barriers,cars,people,goal,lanes}
}
export function pathFor(layout,e){
 const {job,goal}=layout,r=5.1,b=rearOffset(e),dir=job.reverse?-1:1,side=job.side
 const legs=[]
 const leg=(meters,steer)=>legs.push({meters,steer:Math.atan(wheelbase(e)/r)*steer/.57})
 const start={x:0,z:Z,h:0}
 if(job.ramp){
  start.x=goal.x;start.z=Z+20*job.ramp;start.h=goal.h
  leg(40,0)
 }else if(job.parallel){
  const shift=4.2,turn=acos(1-shift/(2*r))
  start.x=goal.x-side*shift;start.z=goal.z-2*r*sin(turn)
  leg(r*turn,side);leg(r*turn,-side)
 }else{
  const a=job.angle??half,straight=(abs(goal.x)-r*(1-cos(a)))/sin(a)-dir*b
  start.x=goal.x-side*(r*(1-cos(a))+(straight+dir*b)*sin(a))
  start.z=goal.z+dir*(r*sin(a)+(straight+dir*b)*cos(a))-b
  leg(r*a,side);leg(straight,0)
 }
 return {start,legs,reverse:!!job.reverse}
}
export function parkingPilot(s){
 const {plan,job}=s.garage,e=s.ego
 const cmd={steer:0,throttle:0,brake:1,reverse:plan.reverse}
 if(s.contacts)return cmd
 if(job.ramp&&s.cfg.rampPaceKmh){
  const gap=(e.z-s.garage.goal.z)*job.ramp
  const p=rampPedal(e.v,e.acc,e.parking.grade,gap,s.cfg.rampPaceKmh/3.6,s.cfg.rolling==='smooth')
  return {...cmd,throttle:max(0,p),brake:max(0,-p)}
 }
 if(e.parking.parked&&e.parking.distance<.05)return cmd
 let end=0
 for(const part of plan.legs){
  end+=part.meters
  const gap=job.ramp&&s.cfg.rampPhysics?(e.z-s.garage.goal.z)*job.ramp:end-s.meters
  if(gap<.012)continue
  cmd.steer=part.steer
  if(job.walker&&s.people[0].x> -3.4||abs(e.steer-part.steer*.57)>.001||e.gear!==(plan.reverse?-1:1))return cmd
  const speed=min(job.ramp?2.73:1.35,Math.sqrt(max(0,gap-.003)*2.1))
  if(job.ramp&&s.cfg.rampPhysics)return {...cmd,...trackGrade(e,speed,s.cfg)}
  const error=speed-abs(e.v)
  cmd.throttle=error>=0?min(.48,.045+.93*error):0
  cmd.brake=error<0?min(1,-2.8*error+.08):0
  if(gap<=.012){cmd.throttle=0;cmd.brake=.72}
  return cmd
 }
 return cmd
}
function frame(b,x,z){
 const dx=x-b.x,dz=z-b.z
 return [dx*cos(b.h)+dz*sin(b.h),dx*sin(b.h)-dz*cos(b.h)]
}
function separation(a,b){
 const [x,z]=frame(a,b.x,b.z),h=b.h-a.h,c=abs(cos(h)),s=abs(sin(h))
 return max(abs(x)-(a.w+b.w*c+b.l*s)/2,abs(z)-(a.l+b.l*c+b.w*s)/2)
}
function corners(a,b){
 let d=Infinity
 for(const i of [-1,1])for(const j of [-1,1]){
  const [x,z]=frame(b,a.x+(i*a.w*cos(a.h)+j*a.l*sin(a.h))/2,a.z+(i*a.w*sin(a.h)-j*a.l*cos(a.h))/2)
  d=min(d,hypot(max(0,abs(x)-b.w/2),max(0,abs(z)-b.l/2)))
 }
 return d
}
export function distance(a,b){
 if(max(separation(a,b),separation(b,a))<=0)return 0
 return min(corners(a,b),corners(b,a))
}
export function platform(p,prior){
 const z=p.z-Z,level=Math.round(prior.y/H)
 if(p.x>10.5&&p.x<20.3&&abs(z)<=15){
  const {y,slope}=rampSurface(z)
  const k=Math.round((prior.y-y)/H)
  if(k<0||k>1)return null
  return {y:k*H+y,grade:atan(slope*cos(p.h)),bank:atan(-slope*sin(p.h))}
 }
 return {y:level*H,grade:0,bank:0}
}
export function inspectGarage(sim,p){
 const {goal,index,barriers}=sim.garage,e=sim.ego,[w,,l]=egoSize(e)
 const surface=platform(p,e.parking)
 if(!surface)return {event:'Closed ramp'}
 const level=Math.round(surface.y/H)
 const body={...p,w,l}
 let clearance=100,hit=null
 for(const items of [barriers,sim.cars,sim.people])for(const b of items){
  if(b.level!==level||abs(p.x-b.x)>clearance+3+(b.w+b.l)/2||abs(p.z-b.z)>clearance+3+(b.w+b.l)/2)continue
  const d=distance(body,b)
  if(d<clearance){clearance=d;hit=b}
 }
 if(clearance===0)return {event:'Garage contact · '+hit.kind,actor:hit.id??null}
 const [offset,long]=frame(goal,p.x,p.z),a=p.h-goal.h
 const angle=Math.atan2(sin(a),cos(a))*180/PI
 const fits=abs(offset)+(w*abs(cos(a))+l*abs(sin(a)))/2<=goal.w/2&&abs(long)+(l*abs(cos(a))+w*abs(sin(a)))/2<=goal.l/2
 const parked=+(level===goal.level&&fits&&abs(angle)<4&&abs(e.v)<.01)
 return {parking:{index,...(sim.garage.lanes?{lanes:1}:{}),level:level+1,bay:goal.id,offset,long,angle,distance:hypot(offset,long,surface.y-goal.level*H),clearance,parked,...surface}}
}
export function rampOrigin(layout,start,metres=0){
 const {job,goal}=layout
 if(!Number.isFinite(metres)||metres<0||metres>34||(!job.ramp&&metres!==0))throw Error('Invalid ramp start')
 if(!metres)return {...start,parking:{y:job.level*H}}
 const z=start.z-metres*job.ramp
 return {...start,z,parking:{y:min(job.level,goal.level)*H+rampSurface(z-Z).y}}
}
export function validatePace(cfg,job){
 const v=cfg?.rampPaceKmh
 if(v!==undefined&&v!==0&&(!cfg.rampPhysics||!job?.ramp||![7,8,9,10].includes(v)))throw Error('Invalid ramp pace')
}
export function createGarage(cfg,ego){
 if(cfg.rampPhysics!==undefined&&typeof cfg.rampPhysics!=='boolean')throw Error('Invalid ramp physics')
 const layout=planGarage(cfg.parkingTask??0)
 validatePace(cfg,layout.job)
 const plan=pathFor(layout,ego)
 Object.assign(ego,rampOrigin(layout,plan.start,cfg.rampStart),{s:0,d:0})
 if(cfg.rampStart)plan.legs[0].meters-=cfg.rampStart
 const sim={zone:garageZone,streetEnds:true,railYards:true,courtyards:true,cfg,garage:{...layout,plan},ego,cars:layout.cars,people:layout.people,elevated:[],tick:0,time:0,meters:0,contacts:0,impacts:[],event:'',contact:false,lastHit:-600,emergencyClamps:0}
 const start=inspectGarage(sim,ego)
 if(!start.parking)throw Error('Blocked garage start · '+start.event)
 ego.parking=start.parking
 if(cfg.suspension!=null)selectRide(sim,cfg.suspension)
 return sim
}
export function stepGarage(sim,next,priorV,priorH,dt){
 const e=sim.ego
 if(sim.people.length){
  const a=sim.people[0]
  a.v=a.x> -3.58?1.31:0
  if(a.v&&distance({...e,w:egoSize(e)[0],l:egoSize(e)[2]},a)<.29)a.v=0
  const was=a.x
  a.x-=dt*a.v;a.moving=a.v>0;a.crossing=a.x> -3.58
  movePhase(a,a.h,dt*a.v,was,a.z)
 }
 const result=inspectGarage(sim,next)
 if(result.event){
  if(!sim.contact||result.event!==sim.event){
   sim.contacts++;sim.impacts.push({tick:sim.tick,event:result.event,actor:result.actor??null,v:priorV,x:next.x,z:next.z,h:next.h})
   if(sim.impacts.length>3)sim.impacts.shift()
  }
  sim.lastHit=sim.tick;sim.lastEvent=result.event;e.v=0;e.h=priorH;e.acc=-priorV/dt;e.yaw=0
  e.parking=inspectGarage(sim,e).parking??e.parking
 }else{
  Object.assign(e,next,result)
  sim.meters+=abs(e.v)*dt;e.wheelTravel+=e.v*dt
 }
 sim.contact=!!result.event;sim.event=result.event??''
 if(e.ride)rideStep(sim,dt)
 return sim
}
export function parkingNav(p){
 const job=tasks[p.index]
 return {next:p.bay,distance:p.distance,command:'straight',limit:10,text:p.parked?'Target reached':job.ramp?'Follow ramp to '+p.bay:(job.reverse?'Reverse to ':'Drive to ')+p.bay}
}
