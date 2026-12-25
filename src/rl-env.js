// TaniWorld RL environments: Gymnasium-like tasks on the real vehicle dynamics of the site worlds (sim.js).
// makeEnv(task,{obs,action,reward,random,horizon,seed}) -> {reset,step,spaces,...}. Deterministic: only the seed decides.
import {createSim,step as simStep,zones,DT} from './sim.js'
import {sitePilot,solidsNear,siteWorld,laneFrom,groundAt,locateEgo} from './site.js'
import {freeBays,startParking,track,parked as parkedPose} from './kerb-park.js'
import {speedProfile} from './race.js'
import {grip,G,startBody} from './body.js'
import {signal as lightOf,size as fitSize} from './traffic.js'
import {egoSize,rearOffset} from './catalog.js'
import {rng,create,makePolicy} from './rl-core.js'
const {sin,cos,abs,min,max,hypot,sqrt,atan2,exp,PI,floor,ceil,round}=Math
const clamp=(v,l,h)=>v<l?l:v>h?h:v,wrap=a=>atan2(sin(a),cos(a))
const fin=(v,d=0)=>Number.isFinite(v)?v:d
export const zoneIndex=name=>{const i=zones.findIndex(z=>z.name===name);if(i<0)throw Error('Unknown zone '+name);return i}
// ---------------------------------------------------------------- geometry helpers
const local=(e,x,z)=>{const dx=x-e.x,dz=z-e.z;return [dx*sin(e.h)-dz*cos(e.h),dx*cos(e.h)+dz*sin(e.h)]} // forward, right
const velOf=a=>a.loose&&a.vx!=null?[a.vx,a.vz]:[(a.v??0)*sin(a.h??0),-(a.v??0)*cos(a.h??0)]
function extent(a){
 if(a.kind==='person'||a.kind==='robot')return [.6,.6]
 if(a.r)return [2*a.r,2*a.r]
 if(a.w==null&&a.kind&&a.id!=null){try{fitSize(a)}catch{}}
 return [a.w??1.9,a.l??4.6]
}
// ray against an oriented box. Returns distance or Infinity.
function rayBox(ox,oz,dx,dz,b){
 const [w,l]=b.ext,h=b.h??0,s=sin(h),c=cos(h),px=ox-b.x,pz=oz-b.z
 // box axes: right (c,s), forward (s,-c)
 const o1=px*c+pz*s,o2=px*s-pz*c,d1=dx*c+dz*s,d2=dx*s-dz*c
 let t0=0,t1=1e9
 for(const [o,d,hh] of [[o1,d1,w/2],[o2,d2,l/2]]){
  if(abs(d)<1e-9){if(abs(o)>hh)return Infinity;continue}
  let a=(-hh-o)/d,b2=(hh-o)/d;if(a>b2)[a,b2]=[b2,a];t0=max(t0,a);t1=min(t1,b2);if(t0>t1)return Infinity
 }
 return t0
}
function rayCircle(ox,oz,dx,dz,x,z,r){
 const px=x-ox,pz=z-oz,t=px*dx+pz*dz;if(t<0)return Infinity
 const d2=px*px+pz*pz-t*t;if(d2>r*r)return Infinity
 return t-sqrt(r*r-d2)
}
// ---------------------------------------------------------------- reward terms
const TERMS=new Map()
// A term is fn(env) -> number per control step, before weighting. cost:true marks safety costs for constrained RL.
export function registerTerm(name,fn,{cost=false,doc=''}={}){TERMS.set(name,{fn,cost,doc})}
export const termNames=()=>[...TERMS.keys()]
const sq=x=>x*x
registerTerm('progress',E=>E.acc.dist/(20*E.dtc),{doc:'metres driven along the heading, in units of 20 m/s'})
registerTerm('speed',E=>exp(-2*sq((E.c.v-E.target)/max(3,E.target))),{doc:'1 at the target speed, falls with the squared relative error'})
const moving=E=>clamp(E.c.v/3,0,1)
registerTerm('lane',E=>moving(E)*exp(-2*sq(E.c.off/max(1,E.c.w/2))),{doc:'1 on the lane centre, falls with the squared offset in half lanes'})
registerTerm('heading',E=>moving(E)*exp(-sq(E.c.hd/.3)),{doc:'1 along the lane, falls with the squared angle'})
registerTerm('jerk',E=>-min(4,sq(E.c.jerk/4)),{doc:'squared longitudinal jerk'})
registerTerm('steer_rate',E=>-min(4,abs(E.c.steer-E.p.steer)/.15),{doc:'steering wheel change per control step'})
registerTerm('lat_acc',E=>-min(4,sq(E.c.ay/3)),{doc:'squared lateral acceleration'})
registerTerm('headway',E=>E.c.gap<1e3?-sq(max(0,1-E.c.gap/max(4,1.5*E.c.v))):0,{doc:'time headway below 1.5 s'})
registerTerm('collision',E=>-E.acc.hits,{cost:true,doc:'new contacts'})
registerTerm('offroad',E=>-(E.c.offroad?1:0),{cost:true,doc:'off the paved surface or out of lane by more than half a lane'})
registerTerm('overspeed',E=>-max(0,(E.c.v-E.c.limit*1.05)/max(5,E.c.limit)),{cost:true,doc:'speed above the limit'})
registerTerm('red_light',E=>-(E.acc.red?1:0),{cost:true,doc:'entering a junction on red'})
registerTerm('time',()=>-1,{doc:'one per control step'})
registerTerm('energy',E=>-E.act.throttle*max(0,E.c.v)/30,{doc:'throttle times speed'})
registerTerm('fail',E=>E.result.fail?-1:0,{cost:false,doc:'episode ended by leaving the road, stalling or getting lost'})
registerTerm('success',E=>E.result.success?1:0,{doc:'episode goal reached'})
registerTerm('pass',E=>E.acc.passed,{doc:'vehicles overtaken'})
// ---------------------------------------------------------------- presets
// Weights per preset. A task adds its own terms through task.presets.
const BASE={
 safe:{progress:.3,speed:1,fail:10,lane:.8,heading:.4,jerk:.2,steer_rate:.1,lat_acc:.2,headway:1,collision:20,offroad:5,overspeed:2,red_light:10,success:5},
 comfort:{progress:.2,fail:10,speed:.8,lane:.6,heading:.3,jerk:1.2,steer_rate:.8,lat_acc:1,headway:.8,collision:20,offroad:5,overspeed:2,red_light:10,success:5},
 sport:{progress:1.2,fail:6,speed:.5,lane:.3,heading:.2,jerk:.02,headway:.3,collision:20,offroad:5,overspeed:.2,red_light:10,time:.05,success:5},
 eco:{progress:.3,fail:10,speed:.8,lane:.6,heading:.3,jerk:.6,steer_rate:.2,energy:1,headway:.5,collision:20,offroad:5,overspeed:2,red_light:10,success:5}
}
export const presets=['safe','comfort','sport','parking','drift','eco']
function weightsFor(task,cfg){
 let name=cfg.preset??task.preset??'safe'
 if(!presets.includes(name))throw Error('Unknown reward preset '+name)
 const own=task.presets??{}
 let w=own[name]??(BASE[name]&&!task.exclusive?BASE[name]:own[task.preset]??own.safe??BASE.safe)
 w={fail:6,...w,...(cfg.weights??{})}
 for(const [k,v] of Object.entries(w)){if(!TERMS.has(k)&&!task.terms?.[k])throw Error('Unknown reward term '+k);if(!Number.isFinite(v))throw Error('Weight of '+k+' is not finite')}
 return w
}
// ---------------------------------------------------------------- action sets
const STEER_BINS=[-.6,-.2,0,.2,.6],PEDALS=[-1,0,.6]
function actionSet(spec,task){
 const o=typeof spec==='string'?{set:spec}:{...spec},set=o.set??task.action??'continuous',gear=o.gear??task.gear??false
 const ext=task.extras??{},sc=o.authority??task.steerScale??1
 const mk=(dim,toCmd,extra={})=>({set,dim,gear,box:true,toCmd,sc,...extra})
 if(set==='continuous')return mk(2+(gear?1:0),a=>({steer:a[0]*sc,throttle:max(0,a[1]),brake:max(0,-a[1]),...(gear?{reverse:a[2]<-.5}:{}),...ext}),{neutral:new Array(2+(gear?1:0)).fill(0)})
 if(set==='pedals')return mk(4+(gear?1:0),a=>({steer:a[0]*sc,throttle:max(0,a[1]),brake:max(0,a[2]),handbrake:a[3]>.5,...(gear?{reverse:a[4]<-.5}:{}),...ext}),{neutral:new Array(4+(gear?1:0)).fill(0)})
 if(set==='discrete'){
  const sb=o.steer??STEER_BINS,pb=gear?[...(o.pedal??PEDALS),'rev']:(o.pedal??PEDALS),n=sb.length*pb.length
  return {set,dim:n,gear,sc,box:false,neutral:floor(sb.length/2)*pb.length+(o.pedal??PEDALS).indexOf(0),
   toCmd(a){const si=floor(a/pb.length),pi=a%pb.length,p=pb[pi]
    if(p==='rev')return {steer:sb[si]*sc,throttle:.5,brake:0,reverse:true,...ext}
    return {steer:sb[si]*sc,throttle:max(0,p),brake:max(0,-p),...(gear?{reverse:false}:{}),...ext}},
   describe:{steer:sb,pedal:pb}}
 }
 if(set==='lane'){
  // High level decisions on top of the built-in lane follower: 0 keep, 1 change left, 2 change right, 3 faster, 4 slower, 5 stop gently.
  return {set,dim:6,gear:false,box:false,neutral:0,perTick:true,toCmd:null,names:['keep','left','right','faster','slower','stop']}
 }
 throw Error('Unknown action set '+set)
}
// ---------------------------------------------------------------- observation sets
const OBS={}
const OBS_DOC={}
function defObs(name,doc,dim,fn){OBS[name]={dim,fn};OBS_DOC[name]=doc}
const PREVIEW=[4,8,14,22,32,45]
defObs('state','ego motion, lane offset, lead vehicle, signal',16,(E,o)=>{
 const c=E.c;let k=0
 for(const v of [c.v/20,c.vl/5,c.yaw,c.steer/.57,c.ax/5,E.act.throttle,E.act.brake,c.off/2,c.hd/.5,c.w/4,c.limit/30,min(c.gap,100)/50,c.closing/10,c.light,min(c.lineDist,100)/50,c.slip/2])o[k++]=fin(v)
})
defObs('lane','lane centre ahead in the ego frame: right offset and heading difference at 6 distances',2*PREVIEW.length,(E,o)=>{
 const e=E.sim.ego;PREVIEW.forEach((d,i)=>{const p=E.task.path(E,d*(E.task.previewScale??1));const [f,r]=local(e,p.x,p.z);o[2*i]=clamp(r/(4+d/6),-3,3);o[2*i+1]=clamp(wrap(p.h-e.h)/.5,-3,3)})
})
defObs('goal','task specific goal features',0,(E,o)=>{const g=E.task.goal(E);for(let k=0;k<g.length;k++)o[k]=fin(g[k])})
const lidarDefault={n:16,range:40}
function neighbours(E,K,o){
 const near=E.near
 for(let i=0;i<K;i++){
  const b=near[i],j=i*8
  if(!b){o.fill(0,j,j+8);continue}
  o[j]=b.f/30;o[j+1]=b.r/10;o[j+2]=b.vf/10;o[j+3]=b.vr/5;o[j+4]=b.w/2;o[j+5]=b.l/5;o[j+6]=b.person?1:0;o[j+7]=1
 }
}
function lidar(E,N,R,o){
 const e=E.sim.ego,x=e.x,z=e.z,list=E.near.map(b=>b.box),solids=solidsNear(E.sim.world,x,z,R)
 const sol=[];for(const s of solids){if(s.gone||(s.y!=null&&abs(s.y-(e.body?.y??0))>3))continue;sol.push(s)}
 for(let i=0;i<N;i++){
  const a=e.h+2*PI*i/N,dx=sin(a),dz=-cos(a);let d=R
  for(const b of list){if(b.circle){const t=rayCircle(x,z,dx,dz,b.x,b.z,b.r);if(t<d)d=t}else{const t=rayBox(x,z,dx,dz,b);if(t<d)d=t}}
  for(const s of sol){
   if(abs(s.x-x)>R+10||abs(s.z-z)>R+10)continue
   const t=s.r?rayCircle(x,z,dx,dz,s.x,s.z,s.r):rayBox(x,z,dx,dz,{x:s.x,z:s.z,h:s.h??0,ext:[s.w??1,s.l??1]});if(t<d)d=t
  }
  o[i]=1-d/R
 }
}
function raster(E,G_,R,o){
 const e=E.sim.ego,net=E.sim.world.net,cell=2*R/G_,y=e.body?.y??null
 o.fill(0,0,2*G_*G_)
 for(let i=0;i<G_;i++)for(let j=0;j<G_;j++){
  // row i is forward (top), column j is right
  const f=R-(i+.5)*cell,r=-R+(j+.5)*cell,x=e.x+f*sin(e.h)+r*cos(e.h),z=e.z-f*cos(e.h)+r*sin(e.h)
  const q=net.locate(x,z,y);o[(i*G_+j)*2+1]=q&&q.type!=='none'&&q.type!=='sidewalk'?1:0
 }
 for(const b of E.near){
  const bx=b.f,br=b.r,hw=max(b.w,b.l)/2
  const i0=clamp(floor((R-bx-hw)/cell),0,G_-1),i1=clamp(floor((R-bx+hw)/cell),0,G_-1),j0=clamp(floor((br+R-hw)/cell),0,G_-1),j1=clamp(floor((br+R+hw)/cell),0,G_-1)
  for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++)o[(i*G_+j)*2]=1
 }
}
// parse "name:arg" or {name,...}
function planObs(spec,task){
 const list=(spec??task.obs??['state','lane']).map(s=>typeof s==='string'?{name:s.split(':')[0],arg:s.includes(':')?+s.split(':')[1]:null}:{name:s.name,arg:s.arg??null,...s})
 let dim=0;const parts=[]
 for(const p of list){
  let d,fn
  if(p.name==='neighbors'){const K=p.arg??6;d=8*K;fn=(E,o)=>neighbours(E,K,o)}
  else if(p.name==='lidar'){const N=p.arg??lidarDefault.n,R=p.range??lidarDefault.range;d=N;fn=(E,o)=>lidar(E,N,R,o)}
  else if(p.name==='raster'){const Gs=p.arg??12,R=p.range??30;d=2*Gs*Gs;fn=(E,o)=>raster(E,Gs,R,o)}
  else if(OBS[p.name]){d=p.name==='goal'?task.goalDim:OBS[p.name].dim;fn=OBS[p.name].fn}
  else throw Error('Unknown observation set '+p.name)
  if(d>0)parts.push({name:p.name,off:dim,dim:d,fn});dim+=d
 }
 return {parts,dim,names:parts.map(p=>p.name+'['+p.dim+']')}
}
export const observationSets=()=>({...OBS_DOC,neighbors:'K nearest road users: forward, right, relative speeds, size, person flag (8 each), neighbors:K',lidar:'N rays over 360 degrees, 1 - distance/range, lidar:N',raster:'G x G top view, channels occupancy and drivable, raster:G'})
// ---------------------------------------------------------------- tasks
const TASKS=new Map()
export function registerTask(name,factory){if(typeof factory!=='function')throw Error('registerTask needs a factory (options)=>definition');TASKS.set(name,factory)}
export const taskNames=()=>[...TASKS.keys()]
// ---------------------------------------------------------------- domain randomisation
const RANDOM_DEFAULT={friction:[.65,1],mass:[.9,1.15],delay:[0,2],noise:[0,.03],traffic:[.3,1],rain:[0,.5]}
function randomSpec(r){
 if(!r)return null
 const o=r===true?{...RANDOM_DEFAULT}:{...r}
 for(const k of Object.keys(o))if(!(k in RANDOM_DEFAULT))throw Error('Unknown randomisation '+k)
 return o
}
const pick=(r,range)=>range==null?null:Array.isArray(range)?range[0]+(range[1]-range[0])*r.next():range
// ---------------------------------------------------------------- curriculum
// level in [0,1]; tasks scale their difficulty with env.difficulty. Moves up when the recent success rate is high.
export class Curriculum{
 constructor({steps=5,window=20,up=.7,down=.25,start=0}={}){Object.assign(this,{steps,window,up,down,k:start,hist:[]})}
 get level(){return this.steps<=1?1:this.k/(this.steps-1)}
 report(success){
  this.hist.push(success?1:0);if(this.hist.length<this.window)return
  const m=this.hist.reduce((a,b)=>a+b,0)/this.hist.length
  if(m>=this.up&&this.k<this.steps-1){this.k++;this.hist=[]}else if(m<=this.down&&this.k>0){this.k--;this.hist=[]}else this.hist.shift()
 }
}
// Lagrange multiplier shared by all environments of a vector env.
export class Lagrange{constructor({limit=.5,lr=.05,init=0,max:mx=50}={}){Object.assign(this,{limit,lr,lambda:init,mx,mean:null})}
 update(cost){this.mean=this.mean==null?cost:.9*this.mean+.1*cost;this.lambda=clamp(this.lambda+this.lr*(this.mean-this.limit),0,this.mx)}}
// ---------------------------------------------------------------- the environment
export function makeEnv(taskName,opts={}){
 const factory=TASKS.get(taskName);if(!factory)throw Error('Unknown task '+taskName+'. Known: '+taskNames().join(', '))
 const task=factory(opts.task??{})
 const O={seed:42,repeat:task.repeat??6,horizon:task.horizon??400,random:false,...opts}
 if(!(O.repeat>=1&&O.repeat<=60&&Number.isInteger(O.repeat)))throw Error('Invalid repeat')
 if(!(O.horizon>=1&&O.horizon<=20000))throw Error('Invalid horizon')
 const acts=actionSet(O.action,task),obsPlanned=planObs(O.obs,task),rcfg=O.reward??{},weights=weightsFor(task,rcfg),dom=randomSpec(O.random)
 const costWeights=rcfg.costs??Object.fromEntries([...TERMS].filter(([k,v])=>v.cost&&weights[k]).map(([k])=>[k,1]))
 const lag=rcfg.lagrangian?(rcfg.lagrangian instanceof Lagrange?rcfg.lagrangian:new Lagrange(rcfg.lagrangian)):null
 const shaping=rcfg.shaping?{gamma:.99,weight:1,potential:'goal',...rcfg.shaping}:null
 const customTerms=rcfg.terms??{}
 for(const k of Object.keys(weights))if(!TERMS.has(k)&&!customTerms[k]&&!(task.terms&&task.terms[k]))throw Error('Unknown reward term '+k)
 const dtc=O.repeat*DT
 const spaces={
  observation:{shape:[obsPlanned.dim],low:-10,high:10,names:obsPlanned.names,sets:obsPlanned.parts.map(p=>({name:p.name,offset:p.off,dim:p.dim}))},
  action:acts.box?{type:'box',shape:[acts.dim],low:-1,high:1}:{type:'discrete',n:acts.dim,...(acts.names?{names:acts.names}:{}),...(acts.describe?{describe:acts.describe}:{})}
 }
 const E={deps:{siteWorld,laneFrom,size:fitSize},task,opts:O,spaces,dtc,sim:null,rng:rng(O.seed),seedBase:O.seed,episode:0,difficulty:O.difficulty??1,weights,costWeights,lag,shaping,t:0,done:true,rewardPreset:rcfg.preset??task.preset??'safe'}
 const obsBuf=new Float64Array(obsPlanned.dim)
 const emptyCtx=()=>({v:0,vl:0,yaw:0,steer:0,ax:0,jerk:0,ay:0,off:0,hd:0,w:3.5,limit:15,gap:1e3,closing:0,light:0,lineDist:1e3,slip:0,offroad:false,contacts:0,lead:null,x:0,z:0,h:0})
 function measure(){
  const sim=E.sim,e=sim.ego,net=sim.world.net,site=e.site,lane=site.lane!=null?net.lanes[site.lane]:null,v=e.v,prev=E.c
  const c=emptyCtx();Object.assign(c,{v,vl:e.vl??0,yaw:e.yaw??0,steer:e.steer,off:site.off,w:site.w,limit:site.limit,contacts:sim.contacts,x:e.x,z:e.z,h:e.h,slip:e.body?.slip??0})
  c.hd=lane?wrap(e.h-net.along(lane,site.m).h):0
  c.ax=(v-prev.v)/dtc;c.jerk=(c.ax-prev.ax)/dtc;c.ay=v*c.yaw
  c.offroad=!!sim.site.off||(task.laneOffroad!==false&&lane&&!lane.junction&&abs(site.off)>site.w/2+.4)||false
  // road users
  const near=[],[ew,,el]=egoSize(e),vx=e.body.v[0],vz=e.body.v[2]
  for(const list of [sim.cars,sim.people,sim.objects??[]])for(const a of list){
   if(a.gone)continue
   if(abs(a.x-e.x)>70||abs(a.z-e.z)>70)continue
   const [f,r]=local(e,a.x,a.z),d=hypot(f,r);if(d>70)continue
   const [w,l]=extent(a),[ux,uz]=velOf(a),dvx=ux-vx,dvz=uz-vz,person=a.kind==='person'||a.kind==='robot'
   near.push({a,f,r,d,w,l,vf:dvx*sin(e.h)-dvz*cos(e.h),vr:dvx*cos(e.h)+dvz*sin(e.h),person,box:{x:a.x,z:a.z,h:a.h??0,ext:[w,l],circle:!!(person||a.r),r:a.r??.3}})
  }
  near.sort((a,b)=>a.d-b.d);E.near=near
  let gap=1e3,closing=0,lead=null
  for(const b of near){
   const along=(el+b.l*abs(cos(b.a.h-e.h)||0)+b.w*abs(sin(b.a.h-e.h)))/2
   if(b.f>0&&abs(b.r)<(ew+(b.w*abs(cos(b.a.h-e.h))+b.l*abs(sin(b.a.h-e.h))))/2+.6&&b.f-along<gap){gap=max(0,b.f-along);closing=-b.vf;lead=b}
  }
  c.gap=gap;c.closing=closing;c.lead=lead
  // next signal on the planned way
  if(lane&&!lane.junction&&lane.gate&&sim.site.path.length){
   const via=net.lanes[sim.site.path[0]],light=via?.junction!=null?lightOf(lane.gate,via.arm,sim.time):null
   if(light){c.light={green:1,amber:.5,'red-amber':-.5,red:-1}[light];c.lineDist=lane.length-site.m-(lane.stopBack??1)-el/2;c.lightName=light}
  }
  return c
 }
 // Observation with sensor noise, written into a fresh array.
 function observe(){
  obsBuf.fill(0)
  for(const p of obsPlanned.parts)p.fn(E,obsBuf.subarray(p.off,p.off+p.dim))
  const out=new Float32Array(obsBuf.length),nz=E.noise
  for(let i=0;i<out.length;i++){let v=obsBuf[i];if(nz)v+=nz*E.rng.normal();out[i]=clamp(fin(v),-10,10)}
  return out
 }
 function reset(o={}){
  const seed=o.seed!=null?o.seed:O.seed+E.episode*7919
  E.episode++;E.seedNow=seed;E.rng=rng(seed*2654435761|0);const r=E.rng
  if(O.curriculum)E.difficulty=O.curriculum.level;if(o.difficulty!=null)E.difficulty=o.difficulty
  const d={friction:pick(r,dom?.friction),mass:pick(r,dom?.mass),delay:dom?Math.round(pick(r,dom.delay)):0,noise:pick(r,dom?.noise)??0,traffic:pick(r,dom?.traffic),rain:pick(r,dom?.rain)}
  E.dom=d;E.noise=d.noise;E.delay=d.delay
  E.pre={};const cfg={seed:seed&0x7fffffff,density:0,...(task.cfg?task.cfg(E,r):{})}
  if(d.traffic!=null&&cfg.density)cfg.density=round(cfg.density*d.traffic)
  if(d.friction!=null)cfg.friction=1.02*d.friction
  E.sim=createSim(zoneIndex(task.zone),cfg)
  if(d.rain)E.sim.site.weather={rain:d.rain}
  if(d.mass!=null)E.sim.ego.massScale=d.mass
  E.g={};task.setup(E,r)
  E.queue=Array.from({length:E.delay},()=>acts.neutral)
  E.sSteer=0;E.act={throttle:0,brake:0,steer:0};E.acc=newAcc();E.c={...emptyCtx(),v:E.sim.ego.v}
  E.c=measure();E.p=E.c
  E.t=0;E.done=false;E.ret=0;E.cost=0;E.stats=newStats();E.last=null;E.result={success:false}
  E.target=task.target?task.target(E):E.c.limit
  E.phi=shaping?potential():0
  const info={terms:{},raw:{},cost:0,success:false,episode:E.episode,seed,tick:E.sim.tick,task:taskName,difficulty:E.difficulty,domain:d,reason:'reset',...(task.info?.(E)??{})}
  return {observation:observe(),info}
 }
 const newAcc=()=>({dist:0,hits:0,red:false,passed:0})
 const newStats=()=>({terms:{},n:0,vSum:0,jerk2:0,ay2:0,minGap:1e3,maxOff:0,offSum:0,steerRate:0,hits:0,minTtc:1e3,energy:0})
 function potential(){
  const p=shaping.potential
  if(typeof p==='function')return p(E)
  return task.potential?task.potential(E):E.sim.meters
 }
 function toCmd(a){
  if(acts.set==='lane')return null
  const c=acts.toCmd(a),k=O.smooth??task.smooth??1
  if(k<1){E.sSteer+=k*(c.steer-E.sSteer);c.steer=E.sSteer}
  return c
 }
 function validate(a){
  if(acts.box){
   if(!(a&&a.length===acts.dim)||!Array.from(a).every(v=>Number.isFinite(v)&&abs(v)<=1+1e-9))throw Error('Expected '+acts.dim+' finite actions within [-1, 1]')
  }else if(!Number.isInteger(a)||a<0||a>=acts.dim)throw Error('Expected an action index in [0, '+(acts.dim-1)+']')
 }
 function laneCmd(a){
  const sim=E.sim,e=sim.ego,site=sim.site,g=E.g
  g.vt??=min(E.c.limit,E.target)
  if(a===1)site.wish=-1;else if(a===2)site.wish=1
  if(a===3)g.vt=min(E.c.limit,g.vt+.5);if(a===4)g.vt=max(0,g.vt-.5);if(a===5)g.vt=max(0,g.vt-1.5)
  const p=sitePilot(sim),want=clamp(1.2*(g.vt-e.v),-6,2),need=want+.00115*e.v*abs(e.v)+(e.v>.05?.13:0)
  const mine=need>=0?clamp(need/4.3,0,1):-clamp(-need/9.5,0,1),theirs=p.throttle-p.brake
  const u=min(mine,theirs)
  return {...p,throttle:max(0,u),brake:max(0,-u),reverse:false}
 }
 function step(action){
  if(E.done)throw Error('Reset after the episode ends')
  if(O.control!=='pilot')validate(action);else action=acts.neutral
  const a=Array.isArray(action)||ArrayBuffer.isView(action)?Array.from(action):action
  let use=a
  if(E.delay){E.queue.push(a);use=E.queue.shift()}
  E.lastAction=use
  const sim=E.sim,e=sim.ego,c0=E.c,acc=E.acc=newAcc()
  let cmd=acts.perTick||O.control==='pilot'?null:toCmd(use)
  if(cmd&&E.g.kick&&E.t<E.g.kick.steps)cmd={...cmd,steer:clamp(cmd.steer+E.g.kick.steer,-1,1)}
  if(cmd&&task.adapt)cmd=task.adapt(E,cmd)
  if(cmd)E.act={throttle:cmd.throttle,brake:cmd.brake,steer:cmd.steer}
  const hits0=sim.contacts
  let ticks=0
  for(let i=0;i<O.repeat;i++){
   if(O.control==='pilot'){cmd=task.pilot(sim,E);if(i===0)E.expert=cmdToAction(acts,cmd);E.act={throttle:cmd.throttle??0,brake:cmd.brake??0,steer:cmd.steer}}
   else if(acts.perTick){cmd=laneCmd(use);E.act={throttle:cmd.throttle,brake:cmd.brake,steer:cmd.steer}}
   simStep(sim,cmd);ticks++
   acc.dist+=e.v*DT
   if(task.tick)task.tick(E)
   if(sim.contacts>hits0&&task.stopOnContact!==false)break
  }
  acc.hits=sim.contacts-hits0
  E.p=E.c;const c=E.c=measure();E.t++
  // red light: the lane changed from the approach lane into the junction while it was red
  const lane=e.site.lane!=null?sim.world.net.lanes[e.site.lane]:null
  if(c0.lightName==='red'&&lane?.junction&&c0.lineDist<c0.v*dtc+1)acc.red=true
  acc.passed=task.passed?task.passed(E):0
  // outcome
  let reason='',terminated=false,success=false
  const res=task.end(E)
  if(res){terminated=!!res.terminated;success=!!res.success;reason=res.reason}
  if(!terminated&&acc.hits>0&&task.contactEnds!==false){terminated=true;reason='collision'}
  E.result={success,fail:terminated&&!success&&reason!=='collision'&&reason!=='goal'}
  const truncated=!terminated&&E.t>=O.horizon
  if(truncated){reason='time_limit';if(task.successAtHorizon?.(E)){success=true;E.result={success}}}
  // reward
  const terms={},raw={},cw=E.weights
  for(const k in cw){
   const t=TERMS.get(k),fn=customTerms[k]??task.terms?.[k]??t.fn,x=fin(fn(E));raw[k]=x
   if(cw[k]!==0)terms[k]=cw[k]*x
  }
  if(shaping){const phi=potential();terms.shaping=shaping.weight*(shaping.gamma*(terminated?0:phi)-E.phi);raw.shaping=phi;E.phi=phi}
  let cost=0
  for(const k in E.costWeights){const t=TERMS.get(k);if(!t)continue;const x=k in raw?raw[k]:fin(t.fn(E));cost+=-E.costWeights[k]*min(0,x)}
  if(lag)terms.lagrangian=-lag.lambda*cost
  let reward=0;for(const k in terms)reward+=terms[k]
  if(rcfg.scale)for(const k in terms){terms[k]*=rcfg.scale};if(rcfg.scale)reward*=rcfg.scale
  if(rcfg.clip){const s=clamp(reward,-rcfg.clip,rcfg.clip);if(s!==reward){const f=s/reward;for(const k in terms)terms[k]*=f;reward=s}}
  E.ret+=reward;E.cost+=cost
  const S=E.stats;for(const k in terms)S.terms[k]=(S.terms[k]??0)+terms[k];S.n++;S.vSum+=c.v;S.jerk2+=sq(c.jerk);S.ay2+=sq(c.ay);S.minGap=min(S.minGap,c.gap);S.maxOff=max(S.maxOff,abs(c.off));S.hits+=acc.hits;S.steerRate+=abs(c.steer-E.p.steer);S.energy+=E.act.throttle*max(0,c.v)*dtc
  if(c.gap<1e3&&c.closing>.1)S.minTtc=min(S.minTtc,c.gap/c.closing)
  E.done=terminated||truncated
  const info={terms,raw,cost,success,reason:reason||'running',tick:sim.tick,t:E.t,total:E.ret,task:taskName,seed:E.seedNow,speed:c.v,offset:c.off,gap:c.gap,jerk:c.jerk,contacts:sim.contacts,
   ...(lag?{lambda:lag.lambda}:{}),...(task.info?.(E)??{})}
  if(E.done){
   const n=max(1,S.n)
   info.episode={return:E.ret,cost:E.cost,length:E.t,success,reason:info.reason,mean_speed:S.vSum/n,rms_jerk:sqrt(S.jerk2/n),rms_lat_acc:sqrt(S.ay2/n),min_gap:S.minGap,max_offset:S.maxOff,contacts:S.hits,min_ttc:S.minTtc,
    terms:S.terms,steer_rate:S.steerRate/n,distance:sim.meters,energy:S.energy,...(task.summary?.(E)??{})}
   if(lag)lag.update(E.cost)
   O.curriculum?.report(success)
  }
  return {observation:observe(),reward,terminated,truncated,info}
 }
 function attach(sim,seed=1){
  if(!sim.site||!sim.world)throw Error('RL drivers need a site world (Little Germany ... My Map), not the original town')
  E.sim=sim;E.rng=rng(seed);if(task.attachable===false&&task.place)task.place(E,E.rng)
  E.sSteer=0;E.g={};E.delay=0;E.noise=0;E.near=[];E.act={throttle:0,brake:0,steer:0};E.acc=newAcc();E.c={...emptyCtx(),v:sim.ego.v};E.c=measure();E.p=E.c;E.t=0;E.done=false;E.result={success:false};E.stats=newStats()
  if(task.attachable===false&&!task.place)throw Error('Task '+taskName+' needs its own reset and cannot drive an existing simulation')
  task.setup(E,E.rng);E.target=task.target?task.target(E):E.c.limit
 }
 // (sim)=>cmd for the app. The policy sees the same observations at the control rate, the command is held in between.
 function drive(policy){
  let hold=0,cmd=null,a=null
  return sim=>{
   // The task follows its line in every tick, as it does in training.
   if(E.sim!==sim){attach(sim);hold=0}else if(task.tick)task.tick(E)
   if(E.g.parked||task.goalState&&E.g.tol&&(s=>abs(s.off)<E.g.tol.off*.6&&abs(s.long)<E.g.tol.long*.5&&abs(s.ang)<E.g.tol.ang*.8&&abs(sim.ego.v)<.12&&(E.g.p?E.g.p.leg===E.g.p.legs.length-1&&E.g.p.rest<.25:true))(task.goalState(E))){E.g.parked=true;return {steer:0,throttle:0,brake:.8,reverse:false}}
   if(hold--<=0){E.p=E.c;E.c=measure();E.t++;a=policy(observe());hold=O.repeat-1;if(!acts.perTick){cmd=toCmd(a);if(task.adapt)cmd=task.adapt(E,cmd)}}
   if(acts.perTick)cmd=laneCmd(a)
   E.act={throttle:cmd.throttle,brake:cmd.brake,steer:cmd.steer}
   return cmd
  }
 }
 Object.assign(E,{attach,drive,reset,step,presetWeights:weights,pilotAction:()=>cmdToAction(acts,(E.task.pilot??sitePilot)(E.sim,E)),actionSet:acts,
  get unwrapped(){return E},close(){E.sim=null},setDifficulty(v){E.difficulty=clamp(v,0,1)}})
 return E
}
// ---------------------------------------------------------------- expert actions and behaviour cloning
function cmdToAction(acts,cmd){
 const th=cmd.throttle??0,br=cmd.brake??0,rev=!!cmd.reverse
 const ext=acts.gear?[rev?-1:1]:[]
 const st=cmd.steer/acts.sc
 if(acts.set==='continuous')return [clamp(st,-1,1),clamp(th-br,-1,1),...ext]
 if(acts.set==='pedals')return [clamp(st,-1,1),th,br,cmd.handbrake?1:0,...ext]
 if(acts.set==='lane')return 0
 const sb=acts.describe.steer,pb=acts.describe.pedal;let bs=0,bp=0
 sb.forEach((s,i)=>{if(abs(s-st)<abs(sb[bs]-st))bs=i})
 const pedal=rev&&pb.includes('rev')?'rev':th-br
 pb.forEach((p,i)=>{if(p==='rev'){if(pedal==='rev')bp=i}else if(pedal!=='rev'&&abs(p-pedal)<abs((pb[bp]==='rev'?9:pb[bp])-pedal))bp=i})
 return bs*pb.length+bp
}
// Run the built-in pilot and record (observation, action) pairs. Use agent.pretrain(obs,act) for a warm start.
export function expertDataset(taskName,opts={},{episodes=5,seed=1,maxSteps=4000}={}){
 const X=[],Y=[],stats=[]
 for(let k=0;k<episodes;k++){
  const env=makeEnv(taskName,{...opts,control:'pilot',seed:seed+k*131});let r=env.reset({seed:seed+k}),done=false,n=0
  while(!done&&n++<maxSteps){
   X.push(Array.from(r.observation))
   r=env.step();Y.push(env.expert);done=r.terminated||r.truncated
   if(done)stats.push(r.info.episode)
  }
 }
 return {obs:X,act:Y,episodes:stats}
}
// DAgger: the learner drives, the teacher of the task (or its pilot) names the
// right action in every state it reaches, and the learner is fitted again.
export function dagger(taskName,opts,agent,{rounds=8,episodes=12,seed=1,epochs=12,maxSteps=4000,keep=60000,onRound=()=>{}}={}){
 const X=[],Y=[],draw=rng(seed*7919+3),env=makeEnv(taskName,{...opts,seed}),teach=()=>env.task.teacher?env.task.teacher(env):env.pilotAction()
 for(let n=0;n<rounds;n++){
  const share=n?.35**n:1;let wins=0
  for(let k=0;k<episodes;k++){
   let r=env.reset({seed:seed*1000+n*episodes+k}),done=false,i=0;const lead=draw.next()<share
   while(!done&&i++<maxSteps){
    const right=teach().map(v=>clamp(v,-1,1));X.push(Array.from(r.observation));Y.push(right)
    r=env.step(lead?right:agent.act(r.observation,false).map?.(v=>clamp(v,-1,1))??right);done=r.terminated||r.truncated
   }
   if(r.info.episode?.success)wins++
  }
  if(X.length>keep){X.splice(0,X.length-keep);Y.splice(0,Y.length-keep)}
  const loss=agent.pretrain(X,Y,{epochs});onRound({round:n,samples:X.length,loss,success:wins/episodes,lead:share})
 }
 return {samples:X.length}
}
// ---------------------------------------------------------------- vector env
export function makeVecEnv(taskName,opts,n,{autoReset=true}={}){
 const lag=opts.reward?.lagrangian?new Lagrange(opts.reward.lagrangian):null
 const cur=opts.curriculum
 const envs=Array.from({length:n},(_,i)=>makeEnv(taskName,{...opts,seed:(opts.seed??42)+i*100003,...(lag?{reward:{...opts.reward,lagrangian:lag}}:{})}))
 return {n,envs,spaces:envs[0].spaces,lagrange:lag,curriculum:cur,
  reset(seeds){return envs.map((e,i)=>e.reset(seeds?{seed:seeds[i]}:{}))},
  step(actions){
   return envs.map((e,i)=>{
    const r=e.step(actions[i])
    if(autoReset&&(r.terminated||r.truncated)){const fin=r.observation;const nx=e.reset();r.info.final_observation=fin;r.info.reset_info=nx.info;r.next=nx.observation}
    return r
   })
  },close(){for(const e of envs)e.close()}}
}
// ---------------------------------------------------------------- training and evaluation loops
// Trainer owns the stepping state, so a worker can call run(n) in slices and stay responsive.
export class Trainer{
 constructor(agent,venv,{onEpisode,onUpdate}={}){
  this.agent=agent;this.v=venv;this.onEpisode=onEpisode;this.onUpdate=onUpdate;this.steps=0
  this.obs=venv.reset().map(r=>r.observation);this.rets=venv.envs.map(()=>0)
 }
 run(n){
  const {agent,v}=this;let done=0
  while(done<n){
   const acts=this.obs.map((o,i)=>agent.act(o,true,i))
   const res=v.step(acts)
   for(let i=0;i<res.length;i++){
    const r=res[i],o=this.obs[i]
    agent.observe({obs:o,action:acts[i],reward:r.reward,next:r.info.final_observation??r.observation,terminated:r.terminated,truncated:r.truncated,env:i,cost:r.info.cost})
    this.obs[i]=r.next??r.observation;this.steps++;done++
    if(r.terminated||r.truncated)this.onEpisode?.({step:this.steps,env:i,...r.info.episode,lambda:r.info.lambda})
   }
   const st=agent.update();if(st)this.onUpdate?.({step:this.steps,...st})
  }
  return this.steps
 }
}
// Greedy evaluation. policy is (obs)=>action or an agent. Seeds are fixed so runs are comparable.
export function evaluate(taskName,opts,policy,{episodes=10,seed=10000}={}){
 const f=typeof policy==='function'?policy:o=>policy.act(o,false),out=[]
 for(let k=0;k<episodes;k++){
  const env=makeEnv(taskName,{...opts,seed:seed+k});let r=env.reset({seed:seed+k}),done=false
  if(policy?.reset)policy.reset()
  while(!done){r=env.step(f(r.observation,env));done=r.terminated||r.truncated}
  out.push(r.info.episode)
 }
 return summarize(out)
}
export function summarize(eps){
 const n=eps.length,m=k=>eps.reduce((a,e)=>a+(+e[k]||0),0)/n
 const keys=['return','length','mean_speed','rms_jerk','rms_lat_acc','min_gap','max_offset','contacts','distance','cost','energy','steer_rate']
 const o={episodes:n,success:eps.filter(e=>e.success).length/n,reasons:{}}
 for(const k of keys)o[k]=m(k)
 for(const e of eps)o.reasons[e.reason]=(o.reasons[e.reason]??0)+1
 o.extra={};for(const k of new Set(eps.flatMap(e=>Object.keys(e))))if(!keys.includes(k)&&!['success','reason','terms','min_ttc'].includes(k)&&eps.every(e=>typeof e[k]==='number'))o.extra[k]=m(k)
 o.min_gap=Math.min(...eps.map(e=>e.min_gap));return o
}
export const randomPolicy=(spaces,seed=7)=>{const r=rng(seed);return ()=>spaces.action.type==='discrete'?r.int(spaces.action.n):Array.from({length:spaces.action.shape[0]},()=>r.next()*2-1)}
// The built-in pilot as a policy over an env: evaluate(task,opts,pilotPolicy)
export const pilotPolicy=(o,env)=>env.pilotAction()
// A driver for the app: wraps a standalone policy spec as (sim)=>cmd using the same observation and action plan.
export function driverFromPolicy(spec,taskName,opts={}){return makeEnv(taskName,opts).drive(makePolicy(spec))}

// ---------------------------------------------------------------- built-in tasks
// Lane centre ahead of the ego along the planned way of the site, as {x,z,h}.
export function laneAhead(E,d){
 const sim=E.sim,e=sim.ego,net=sim.world.net,site=e.site
 let L=site.lane!=null?net.lanes[site.lane]:null
 if(!L)return {x:e.x+d*sin(e.h),z:e.z-d*cos(e.h),h:e.h}
 let m=site.m+d,i=0;const path=sim.site.path
 while(m>L.length&&i<path.length){m-=L.length;L=net.lanes[path[i++]]}
 const p=net.along(L,clamp(m,0,L.length),0);return {x:p.x,z:p.z,h:p.h}
}
const startOn=(E,name,dir,m)=>{const {siteWorld,laneFrom}=E.deps;const at=laneFrom(siteWorld('ring').net,name,dir,m);return at?{x:0,...at}:null}
const roadPreset=(extra={})=>({safe:{...BASE.safe,...extra.safe},comfort:{...BASE.comfort,...extra.comfort},sport:{...BASE.sport,...extra.sport},eco:{...BASE.eco,...extra.eco}})
function roadTask(o,d){
 const t={zone:'Ring Motorway',horizon:400,distance:400,steerScale:.3,smooth:.4,speed:15,density:0,obs:['state','lane'],action:'continuous',presets:roadPreset(),
  path:laneAhead,goalDim:0,goal:()=>[],target:E=>min(E.c.limit,E.task.speed),
  setup(E,r){
   const e=E.sim.ego;E.g.d0=E.sim.meters;E.g.stall=0
   // a steering kick at the start so that recovery is learned
   E.g.kick={steps:round(6*E.difficulty),steer:(r.next()*2-1)*.5*E.difficulty}
  },
  cfg(E,r){return {speed:4+r.next()*(this.speed-4),density:this.density,busy:!!this.density}},
  end(E){
   const c=E.c,g=E.g,lane=E.sim.ego.site.lane
   if(E.sim.meters-g.d0>=E.task.distance)return {terminated:true,success:true,reason:'goal'}
   if(lane==null||E.sim.site.left>1.5)return {terminated:true,reason:'off_road'}
   if(abs(c.off)>c.w/2+1.2&&!E.sim.world.net.lanes[lane].junction)return {terminated:true,reason:'off_lane'}
   g.stall=c.v<.3&&E.t>15?g.stall+1:0;if(g.stall>25)return {terminated:true,reason:'stalled'}
   return null
  },
  pilot:sitePilot,...d}
 return Object.assign(t,o)
}
registerTask('lane_keep',o=>roadTask(o,{}))
registerTask('follow',o=>roadTask(o,{zone:'Little Germany',density:20,distance:350,speed:12,horizon:600,obs:['state','lane','neighbors:4'],cfg(E,r){return {speed:3+r.next()*6,density:round(20*(.5+.5*E.difficulty)),busy:true}},
 end(E){
  const g=E.g;if(E.acc.red)return {terminated:true,reason:'red_light'}
  if(E.sim.meters-g.d0>=this.distance)return {terminated:true,success:true,reason:'goal'}
  if(E.sim.site.left>1.5)return {terminated:true,reason:'off_road'}
  return null
 }}))
registerTask('highway',o=>roadTask(o,{steerScale:.2,zone:'Ring Motorway',density:22,distance:900,speed:28,horizon:500,obs:['state','lane','neighbors:6'],action:o.action??'continuous',
 cfg(E,r){return {speed:18+r.next()*8,density:round(22*(.5+.5*E.difficulty)),busy:true}},
 setup(E,r){E.g.d0=E.sim.meters;E.g.rel=new Map();E.g.stall=0;E.g.passes=0},
 passed(E){
  let n=0;const g=E.g
  for(const b of E.near){const id=b.a.id;if(id==null||b.person)continue;const was=g.rel.get(id);const s=b.f>0?1:-1;if(was===1&&s===-1&&abs(b.r)<8&&E.c.v>b.a.v)n++;g.rel.set(id,s)}
  g.passes+=n;return n
 },
 presets:roadPreset({safe:{pass:.5},comfort:{pass:.2},sport:{pass:1.2,progress:2}}),summary:E=>({passes:E.g.passes})}))
// ---- parking
function parkTask(parallel){return o=>({attachable:false,zone:'Service Area',horizon:o.horizon??500,repeat:6,parallel,obs:['state','goal','neighbors:4','lidar:12'],action:'continuous',gear:true,goalDim:12,preset:'parking',
 presets:{parking:{goal_dist:1.2,goal_head:.3,park_speed:.3,time:.02,collision:20,offroad:0,success:15,jerk:.02},
  safe:{goal_dist:1.2,goal_head:.3,park_speed:.3,time:.02,collision:30,success:15,jerk:.1},comfort:{goal_dist:1,goal_head:.3,park_speed:.3,time:.01,collision:30,success:15,jerk:.6,steer_rate:.3},
  sport:{goal_dist:1.6,goal_head:.2,park_speed:.1,time:.1,collision:15,success:15,fail:6}},exclusive:true,
 cfg(E,r){
  const net=siteWorld('ring').net,w=siteWorld('ring'),pool=w.slots.filter(s=>!!s.parallel===this.parallel&&!s.car&&s.lane!=null&&net.lanes[s.lane]&&net.lanes[s.lane].length>25&&(this.parallel?s.l>=6:true))
  const slot=pool[r.int(pool.length)],lane=net.lanes[slot.lane],D=this.parallel?10+8*r.next():12+10*r.next()
  const m0=clamp(slot.m-D,2,lane.length-2),q=net.along(lane,m0,(r.next()-.5)*1.2*E.difficulty)
  E.pre={slot,start:{x:q.x,z:q.z,h:q.h+(r.next()-.5)*.2*E.difficulty,m:m0}}
  return {density:0,speed:1.5,start:E.pre.start}
 },
 path:laneAhead,
 // In a running simulation the car is put in front of a free bay close by,
 // one with an empty neighbour if there is a choice.
 place(E){
  const sim=E.sim,net=sim.world.net,e=sim.ego,tight=s=>sim.world.slots.reduce((n,q)=>n+(q!==s&&q.car&&hypot(q.x-s.x,q.z-s.z)<(this.parallel?8:3.4)?1:0),0),slot=freeBays(sim,900,true).filter(s=>!!s.parallel===this.parallel&&!s.car&&net.lanes[s.lane]?.length>25&&s.m>16&&(!this.parallel||s.l>=6)).slice(0,14).map((s,i)=>[s,tight(s),i]).sort((a,b)=>a[1]-b[1]||a[2]-b[2])[0]?.[0]
  if(!slot)throw Error('No free bay near the car')
  const q=net.along(net.lanes[slot.lane],slot.m-13);E.pre={slot}
  Object.assign(e,{x:q.x,z:q.z,h:q.h,v:0,steer:0});startBody(e,(x,z,y)=>groundAt(sim.world,x,z,y));locateEgo(sim);sim.site.path=[];sim.site.pilot=null;sim.site.park=null
 },
 setup(E,r){
  const sim=E.sim,w=sim.world,net=w.net,e=sim.ego,slot=E.pre.slot,lane=net.lanes[slot.lane]
  // goal pose: the bay centre; heading along the bay axis, either direction counts for bays
  const lq=net.along(lane,slot.m,0)
  E.g.slot=slot;E.g.goal={x:slot.x,z:slot.z,h:this.parallel?lq.h:slot.h}
  E.g.tol=this.parallel?{off:.55,long:.9,ang:.14}:{off:.4,long:.6,ang:.1}
  E.g.settle=0;E.g.d0=hypot(e.x-slot.x,e.z-slot.z);E.g.prevD=E.g.d0;E.g.stall=0
 },
 goalState(E){
  const e=E.sim.ego,g=E.g.goal,p=parkedPose(e,g),dh=wrap(p.angle*PI/180),flip=abs(dh)>PI/2
  const ang=flip?wrap(dh+PI):dh
  return {off:p.offset,long:p.long,ang,flip,dist:hypot(p.offset,p.long)}
 },
 goal(E){
  const e=E.sim.ego,g=E.g,s=this.goalState(E),[f,r]=local(e,g.goal.x,g.goal.z)
  return [f/20,r/20,s.off/5,s.long/10,sin(s.ang),cos(s.ang),s.flip?1:0,min(s.dist,30)/15,clamp(g.tol.off-abs(s.off),-2,2),clamp(g.tol.long-abs(s.long),-2,2),clamp(g.tol.ang-abs(s.ang),-1,1)*3,E.c.v/3]
 },
 potential(E){return -this.goalState(E).dist},
 terms:{
  goal_dist(E){const s=E.task.goalState(E),p=E.g.prevD;E.g.prevD=s.dist;return clamp(p-s.dist,-3,3)},
  goal_head(E){const s=E.task.goalState(E);return -min(1,abs(s.ang)/.5)*(s.dist<6?1:.2)*E.dtc},
  park_speed(E){const s=E.task.goalState(E);return -min(4,sq(E.c.v/2))*(s.dist<4?1:0)*E.dtc}
 },
 end(E){
  const s=this.goalState(E),g=E.g
  const ok=abs(s.off)<g.tol.off&&abs(s.long)<g.tol.long&&abs(s.ang)<g.tol.ang&&abs(E.c.v)<.15
  g.settle=ok?g.settle+1:0
  if(g.settle>=8)return {terminated:true,success:true,reason:'parked'}
  g.stall=abs(E.c.v)<.05?g.stall+1:0;if(g.stall>150&&E.t>60)return {terminated:true,reason:'stalled'}
  if(s.dist>60)return {terminated:true,reason:'lost'}
  return null
 },
 pilot(sim,E){
  const s=sim.site
  if(!s.park){if(!startParking(sim,E.g.slot,true)&&!startParking(sim,E.g.slot,false)){s.park={done:true,legs:[]}}}
  s.pilot='park';return sitePilot(sim)
 },
 summary(E){const s=this.goalState(E);return {final_dist:s.dist,final_angle:s.ang,final_offset:s.off,final_long:s.long}}})}
registerTask('park_parallel',parkTask(true))
registerTask('park_bay',parkTask(false))
// Parallel parking with a planned path as teacher. The planner of the parking
// pilot supplies the legs; the policy learns the wheel and the pedals. The
// gear follows the current leg, so the exploration is not lost in shifting.
registerTask('park_guided',o=>{
 const base=parkTask(true)(o),near=(E,p)=>{
  const e=E.sim.ego,L=p.legs[p.leg],rx=e.x-rearOffset(e)*sin(e.h),rz=e.z+rearOffset(e)*cos(e.h),n=L.pts.length;let best=1e18,at=p.i
  for(let i=max(0,p.i-6);i<min(n,p.i+36);i++){const q=(L.pts[i][0]-rx)**2+(L.pts[i][1]-rz)**2;if(q<best){best=q;at=i}}
  p.i=at;const g=L.pts[at],end=L.pts[n-1],along=((end[0]-rx)*sin(end[2])-(end[1]-rz)*cos(end[2]))*L.dir
  return {L,n,g,ey:(rx-g[0])*cos(g[2])+(rz-g[1])*sin(g[2]),th:wrap(e.h-g[2]),over:at>n-8&&along<0?-along:0,rest:at>n-8?abs(along):max(along,(n-1-at)*.12)}
 }
 const left=p=>{let s=p.rest;for(let k=p.leg+1;k<p.legs.length;k++)s+=p.legs[k].pts.length*.12;return s}
 return {...base,gear:false,goalDim:14,horizon:o.horizon??450,obs:['state','goal'],
  presets:{parking:{guide:1.2,track:1,pace:.6,time:.06,collision:20,success:20,jerk:.01},safe:{guide:1.2,track:2,pace:1,time:.02,collision:30,success:20,jerk:.05},sport:{guide:2,track:.8,time:.08,collision:15,success:20}},
  setup(E,r){
   base.setup.call(this,E,r)
   const site=E.sim.site;if(!startParking(E.sim,E.g.slot,true))startParking(E.sim,E.g.slot,false)
   const p=site.park;site.park=null;E.g.p=p?.legs?.length?{legs:p.legs,leg:0,i:0,rest:0}:null
   if(E.g.p){E.g.p.rest=near(E,E.g.p).rest;E.g.was=left(E.g.p)}
  },
  // The driver of the planned path, asked in any state.
  teacher(E){const p=E.g.p,e=E.sim.ego;if(!p)return [0,-1];const c=track(e,p.legs[p.leg],{i:p.i},1.25);return [c.steer/E.actionSet.sc,c.throttle>0?c.throttle/.42:-c.brake/.55]},
  adapt(E,c){const p=E.g.p;return {...c,throttle:.42*c.throttle,brake:.55*c.brake,reverse:p?p.legs[p.leg].dir<0:false}},
  tick(E){const p=E.g.p;if(!p)return;const q=near(E,p);p.rest=q.rest;p.ey=q.ey;p.th=q.th;p.over=q.over;if(p.leg<p.legs.length-1&&(p.legs[p.leg+1].dir===q.L.dir?p.i>=q.n-4:q.rest<.2&&abs(E.sim.ego.v)<.3)){p.leg++;p.bonus=1.5;p.i=0;p.rest=near(E,p).rest}},
  goal(E){
   const p=E.g.p,s=this.goalState(E);if(!p)return new Array(14).fill(0)
   const q=near(E,p),k=d=>(q.L.pts[min(q.n-1,p.i+d)][3]??0)*5
   return [q.ey*2,q.th*4,min(q.rest,12)/6,min(q.rest,1.5),q.L.dir,k(0),k(5),k(12),k(24),(p.legs.length-p.leg)/3,s.off,s.long/2,s.ang*4,E.sim.ego.v]
  },
  terms:{...base.terms,
   guide(E){const p=E.g.p;if(!p)return 0;const s=left(p),d=E.g.was-s,extra=p.bonus??0;p.bonus=0;E.g.was=s;return clamp(d,-1,1)+extra},
   pace(E){return -min(4,sq(max(0,abs(E.c.v)-1.6)))*E.dtc},
   track(E){const p=E.g.p;return p?-min(1.5,sq((p.ey??0)/.25)+sq((p.th??0)/.18))*E.dtc:0}},
  end(E){
   if(!E.g.p)return {terminated:true,reason:'no_plan'}
   if(abs(E.g.p.ey??0)>1.2||E.g.p.over>1)return {terminated:true,reason:'lost'}
   return base.end.call(this,E)
  }}
})
// ---- racing lap and sectors
function lineIndex(E,line){
 const e=E.sim.ego,g=E.g,n=line.n;let best=1e18,at=g.i??0
 const from=g.i==null?0:g.i-8,to=g.i==null?n:g.i+40
 for(let k=from;k<to;k++){const i=(k%n+n)%n,q=(line.X[i]-e.x)**2+(line.Z[i]-e.z)**2;if(q<best){best=q;at=i}}
 return {i:at,dev:sqrt(best)}
}
registerTask('race',o=>({laneOffroad:false,steerScale:.35,zone:'Tanit Ring',horizon:o.horizon??700,distance:o.distance??700,obs:['state','lane','goal'],action:'continuous',goalDim:8,preset:'sport',previewScale:3,
 presets:{sport:{progress:1,line_dev:.4,vprof:.8,slip:.2,collision:20,offroad:5,time:.02,success:10,jerk:.01},safe:{progress:.6,line_dev:.8,vprof:.8,slip:.5,jerk:.2,collision:20,offroad:8,success:10,fail:6},
  comfort:{progress:.5,line_dev:.6,vprof:.5,slip:.6,jerk:1,steer_rate:.6,lat_acc:.8,collision:20,offroad:8,success:10,fail:6}},exclusive:true,
 extras:{esc:true,boost:1.25},
 share:o.share??.8,
 // Starts anywhere on the ring, so that the policy learns every corner.
 cfg(E,r){const at=o.fixed?null:startOn(E,'Tanit Ring',1,40+r.next()*2530);return {speed:r.next()*(at?22:12),...(at?{start:at,egoModel:r.next()<.6?'q4':'avant'}:{})}},
 setup(E,r){
  const line=E.sim.world.line,mu=grip('racing',E.sim.site.weather??{}),sh=E.rewardPreset==='sport'?.8:E.rewardPreset==='safe'?.62:.5
  E.g.V=speedProfile(line,mu,o.share??sh);E.g.line=line;E.g.s=0;E.g.prev=null;E.g.stall=0;E.g.off=0
  const k=lineIndex(E,line);E.g.i=k.i;E.g.start=k.i
  E.g.cum=0
 },
 path(E,d){const l=E.g.line,i=E.g.i??0;let s=0,k=i;while(s<d){s+=l.S[k+1]-l.S[k];k=(k+1)%l.n}
  return {x:l.X[k],z:l.Z[k],h:atan2(l.X[(k+1)%l.n]-l.X[k],l.Z[k]-l.Z[(k+1)%l.n])}},
 tick(E){const k=lineIndex(E,E.g.line);const l=E.g.line;let ds=l.S[k.i]-l.S[E.g.i];if(ds<-l.length/2)ds+=l.length;if(ds>l.length/2)ds-=l.length;E.g.cum+=ds;E.g.i=k.i;E.g.dev=k.dev},
 goal(E){const g=E.g,l=g.line,n=l.n,i=g.i,V=g.V;return [V[i]/50,V[(i+8)%n]/50,V[(i+20)%n]/50,V[(i+40)%n]/50,(g.dev??0)/3,l.K[i]*20,l.K[(i+8)%n]*20,E.c.v/V[i]]},
 target(E){return E.g.V[E.g.i]},
 terms:{
  line_dev:E=>-min(4,sq((E.g.dev??0)/3)),
  vprof:E=>{const v0=E.g.V[E.g.i];E.target=v0;return -min(2,abs(E.c.v-v0)/max(8,v0))},
  slip:E=>-min(1,sq(abs(atan2(E.c.vl,max(3,E.c.v)))/.25))
 },
 end(E){
  const g=E.g
  if(g.cum>=E.task.distance)return {terminated:true,success:true,reason:'goal'}
  if(E.sim.site.left>1)return {terminated:true,reason:'off_track'}
  g.stall=E.c.v<1&&E.t>40?g.stall+1:0;if(g.stall>40)return {terminated:true,reason:'stalled'}
  return null
 },
 pilot(sim){sim.site.pilot='race';return sitePilot(sim)},
 summary(E){return {line_dev:E.g.dev,progress:E.g.cum}}}))
// ---- drift hold
registerTask('drift',o=>({laneOffroad:false,zone:'Tanit Ring',horizon:o.horizon??900,obs:['state','goal'],action:'pedals',goalDim:8,preset:'drift',repeat:2,
 presets:{drift:{drift_angle:1,drift_radius:.9,drift_speed:.35,collision:20,time:0,success:20,fail:10,jerk:0},sport:{drift_angle:1,drift_radius:.5,drift_speed:.5,collision:20,success:10,fail:6},safe:{drift_angle:.3,drift_radius:1,drift_speed:.3,collision:20,success:10,fail:6}},exclusive:true,
 extras:{esc:false,drive:'rwd',lock:.72,boost:1.9},
 cfg(E,r){const pad=siteWorld('ring').areas.find(q=>q.kind==='drift'),h=r.next()*2*PI;return {speed:0,start:{x:pad.x-22*cos(h),z:pad.z-22*sin(h),h,m:0}}},
 setup(E,r){const e=E.sim.ego;E.g.c={x:e.x+22*cos(e.h),z:e.z+22*sin(e.h),r:22};E.g.hold=0;E.g.best=0;E.g.stall=0;E.g.maxBeta=0},
 path(E,d){const e=E.sim.ego;return {x:e.x+d*sin(e.h),z:e.z-d*cos(e.h),h:e.h}},
 frame(E){
  const e=E.sim.ego,c=E.g.c,dx=e.x-c.x,dz=e.z-c.z,R=hypot(dx,dz),T=wrap(atan2(dx,-dz)+PI/2),beta=atan2(-(e.vl??0),max(.5,e.v)),vs=hypot(e.v,e.vl??0)
  return {R,T,beta,vs,course:wrap(e.h-beta-T)}
 },
 goal(E){const f=this.frame(E);return [(f.R-E.g.c.r)/10,sin(f.course),cos(f.course),f.beta/.8,(E.c.yaw)/1.5,f.vs/15,E.c.vl/8,E.g.hold/100]},
 terms:{
  drift_angle(E){const f=E.task.frame(E);return exp(-sq((abs(f.beta)-.5)/.22))*(f.vs>5?1:0)},
  drift_radius(E){const f=E.task.frame(E);return -min(1,sq((f.R-E.g.c.r)/7))},
  drift_speed(E){const f=E.task.frame(E);return min(f.vs,12)/12}
 },
 end(E){
  const f=this.frame(E),g=E.g;g.maxBeta=max(g.maxBeta,abs(f.beta))
  const ok=abs(f.beta)>.25&&abs(f.R-g.c.r)<7&&f.vs>5;g.hold=ok?g.hold+1:max(0,g.hold-2);g.best=max(g.best,g.hold)
  if(g.hold>=360)return {terminated:true,success:true,reason:'held'}
  if(f.R>50)return {terminated:true,reason:'lost'}
  g.stall=E.c.v<1&&E.t>150?g.stall+1:0;if(g.stall>90)return {terminated:true,reason:'stalled'}
  return null
 },
 pilot(sim){sim.site.pilot='drift';return sitePilot(sim)},
 summary(E){return {hold_best:E.g.best,max_slip:E.g.maxBeta}}}))
// ---- off-road trail
function trailPoints(w){
 if(w.rlTrail)return w.rlTrail
 const r=w.trail,pts=[];for(let q=0;q<r.length;q+=1.5){const p=w.net.pose(r,q,-2.1);pts.push([p.x,p.z,p.y])}
 return w.rlTrail=pts
}
registerTask('trail',o=>({laneOffroad:false,steerScale:.6,zone:'Off-road Park',horizon:o.horizon??600,distance:o.distance??250,obs:['state','lane','goal'],action:'continuous',goalDim:6,preset:'safe',previewScale:1,
 presets:{safe:{progress:.8,trail_dev:.5,rough:.4,speed:.4,collision:20,offroad:2,success:10,jerk:.05},comfort:{progress:.5,trail_dev:.5,rough:1.2,speed:.3,jerk:.4,collision:20,success:10,fail:6},sport:{progress:1.5,fail:6,trail_dev:.3,rough:.05,speed:.2,collision:20,success:10,fail:6}},exclusive:true,
 extras:{drive:'awd',esc:true},target:()=>6.5,
 cfg(E,r){return {speed:r.next()*3}},
 setup(E,r){const pts=trailPoints(E.sim.world),e=E.sim.ego;let b=1e18,k=0;pts.forEach((p,i)=>{const q=(p[0]-e.x)**2+(p[1]-e.z)**2;if(q<b){b=q;k=i}});E.g.pts=pts;E.g.i=k;E.g.k0=k;E.g.stall=0;E.g.dev=0;E.g.rough=0},
 path(E,d){const p=E.g.pts,n=p.length,k=min(n-2,E.g.i+round(d/1.5)),a=p[k],b=p[k+1];return {x:a[0],z:a[1],h:atan2(b[0]-a[0],a[1]-b[1])}},
 tick(E){const e=E.sim.ego,p=E.g.pts;let b=1e18,k=E.g.i;for(let j=max(0,E.g.i-4);j<min(p.length,E.g.i+30);j++){const q=(p[j][0]-e.x)**2+(p[j][1]-e.z)**2;if(q<b){b=q;k=j}};E.g.i=k;E.g.dev=sqrt(b)},
 goal(E){const B=E.sim.ego.body;return [E.g.dev/3,(E.g.pts.length-E.g.i)*1.5/200,B.pitch*3,B.roll*3,hypot(B.w[0],B.w[2])/2,B.slip/2]},
 terms:{trail_dev:E=>-min(4,sq(E.g.dev/2)),rough:E=>{const B=E.sim.ego.body;return -min(4,hypot(B.w[0],B.w[2])/1.5+abs(B.roll)*2)}},
 end(E){
  const g=E.g,B=E.sim.ego.body
  if((g.i-g.k0)*1.5>=E.task.distance)return {terminated:true,success:true,reason:'goal'}
  if(g.dev>7)return {terminated:true,reason:'off_trail'}
  if(abs(B.roll)>1.1||abs(B.pitch)>1.1)return {terminated:true,reason:'rolled'}
  g.stall=E.c.v<.25&&E.t>40?g.stall+1:0;if(g.stall>60)return {terminated:true,reason:'stalled'}
  return null
 },
 pilot(sim){sim.site.pilot='trail';return sitePilot(sim)},
 summary(E){return {progress:(E.g.i-E.g.k0)*1.5}}}))
// ---- NCAP style car to car braking
registerTask('ebrake',o=>({attachable:false,steerScale:.08,zone:'NCAP City',horizon:o.horizon??180,obs:['state','neighbors:2'],action:'continuous',goalDim:0,goal:()=>[],preset:'safe',stopOnContact:true,
 presets:{safe:{ttc:1,stop_gap:1,jerk:.02,collision:30,offroad:20,fail:30,success:10,time:.02},comfort:{ttc:.6,stop_gap:.6,jerk:.15,collision:30,offroad:20,fail:30,success:10,time:.02},sport:{ttc:.3,stop_gap:.6,jerk:0,collision:30,offroad:20,fail:30,success:10,time:.05}},exclusive:true,
 cfg(E,r){
  const {siteWorld,laneFrom}=E.deps,at=laneFrom(siteWorld('ring').net,'Car-to-car straight',-1,60)
  const v0=8+(6+8*E.difficulty)*r.next()+6*E.difficulty;E.pre.v0=v0
  return {speed:v0,startSpeed:v0,start:{x:0,...at}}
 },
 path:laneAhead,target:()=>0,
 setup(E,r){
  E.g.v0=E.pre.v0;const sim=E.sim,e=sim.ego,net=sim.world.net,lane=net.lanes[e.site.lane],v=E.g.v0,gap=v*v/(2*7)*(1.05+.9*r.next())+6
  const m=min(lane.length-6,e.site.m+gap+2.3),p=net.along(lane,m,0),c=E.deps.size({id:49000+(r.int(900)),kind:'car'})
  Object.assign(c,{x:p.x,z:p.z,h:p.h,v:0,s:0,d:0,dir:1,track:0,still:true,parked:true,pinned:true,brake:true,ground:p.y+.018,roll:[0,0,0,0,0]})
  sim.cars.push(c);E.g.target=c;E.g.gap0=gap;E.g.stopped=0
 },
 terms:{
  ttc(E){const c=E.c;if(c.closing<.3||c.gap>1e2)return 0;const t=c.gap/c.closing;return -sq(max(0,1-t/2.5))},
  stop_gap(E){const c=E.c;return E.result.success?-min(1,abs(c.gap-1.5)/6)+.3:0}
 },
 end(E){
  const c=E.c,g=E.g
  g.stopped=c.v<.1?g.stopped+1:0
  if(g.stopped>=5)return {terminated:true,success:c.gap>.2,reason:c.gap>.2?'stopped':'stopped_in_contact'}
  if(c.gap>200&&E.t>20)return {terminated:true,reason:'lost'}
  return null
 },
 // Autonomous emergency braking rule: brake at the required deceleration with a margin.
 pilot(sim,E){
  const c=E.c,need=c.v*c.v/(2*max(.3,c.gap-2.2)),on=need>.8||c.gap<4+c.v
  return {steer:0,throttle:0,brake:on?clamp(need*1.3/9.5+.05,.1,1):0,reverse:false}
 },
 summary(E){return {entry_speed:E.g.v0,start_gap:E.g.gap0,final_gap:E.c.gap}}}))
