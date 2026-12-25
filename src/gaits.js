// Behaviour and motion model of people. Pure and deterministic: the same actor state gives the same clips, phases and
// weights (Node and browser, no three import, no clock, no random numbers). Replays may seek backwards.
//
// Actor fields read (all optional but id): id, v (m/s), h, stride (rad, distance driven, see sim movePhase), walk (0..1),
// pivot, t or time (s) or tick (1/60 s), mode, side, crossing, lookYaw, carTime, crossT, fallT, dir.
// mode: 'walk' (default, speed decides) | 'wait' (at the kerb) | 'talk' | 'phone' | 'sit' | 'wave' | 'hail' | 'fall' | 'lying' | 'dummy'
// body: {S: hip height / 0.902 (leg scale), sex:'m'|'f', style}, style: neutral brisk cool old sport child phone call carry dummy
import {clips as META} from './people-clips.js'
export const HIP=.902,TAU=Math.PI*2
const {sin,cos,abs,min,max,floor,PI}=Math
const clamp=(x,a=0,b=1)=>x<a?a:x>b?b:x
const smooth=x=>(x=clamp(x))*x*(3-2*x)
// Integer hash to [0,1): a person's habits come from the id and nothing else.
export function hash(id,k=0){
 let x=(Math.imul(id|0,0x9E3779B1)^Math.imul(k+0x7F4A7C15|0,0x85EBCA6B))>>>0
 x^=x>>>15;x=Math.imul(x,0x2C1B3C6D)>>>0;x^=x>>>12;x=Math.imul(x,0x297A2D39)>>>0;x^=x>>>15
 return (x>>>0)/4294967296
}
export const timeOf=a=>a.t??a.time??(a.tick!=null?a.tick/60:0)
const ladders={
 neutral:['walkStroll','walkSlow','walk','jog','run','sprint'],
 brisk:['walkSlow','walkBrisk','jog','run','sprint'],
 cool:['walkStroll','walkCool','walk','jog','run','sprint'],
 old:['walkOld','walkSlow','walk','jog'],
 sport:['walkSlow','walk','jog','run','sprint'],
 child:['walkSlow','walk','jog','run','sprint'],
 dummy:['walkSlow','walk','jog','run']
}
// which arms-only overlay a style wears on top of the locomotion
const overlay={phone:['idlePhone','arms'],call:['idleTalk','armR'],carry:['bag','armR'],dummy:['idleStand','arms']}
export const clipFor=(name,sex)=>META[name+'.'+sex]?name+'.'+sex:META[name+'.m']?name+'.m':META[name]?name:null
export const info=name=>META[name]
function rung(name,body){
 const c=clipFor(name,body.sex),m=META[c],S=body.S||1
 return {clip:c,D:m.dist*S,dur:m.dur,v:m.dist*S/m.dur,m}
}
const cache=new Map()
function ladder(body){
 const key=(body.style in ladders?body.style:'neutral')+body.sex+(body.S||1).toFixed(3)
 let l=cache.get(key)
 if(!l){l=ladders[body.style in ladders?body.style:'neutral'].map(n=>rung(n,body)).sort((a,b)=>a.v-b.v);if(cache.size>200)cache.clear();cache.set(key,l)}
 return l
}
// Weights of the locomotion clips for a ground speed: linear between neighbouring natural speeds.
export function weights(v,body){
 const l=ladder(body),out=[]
 if(v<=l[0].v)out.push([l[0],1])
 else if(v>=l[l.length-1].v)out.push([l[l.length-1],1])
 else for(let i=0;i<l.length-1;i++)if(v<=l[i+1].v){const w=(v-l[i].v)/(l[i+1].v-l[i].v);out.push([l[i],1-w],[l[i+1],w]);break}
 return out
}
// Ground distance covered by one full gait cycle at this speed. A foot that is planted moves backwards under the body at
// the speed v only if the common phase advances by v/cycleLength per second, so a simulation integrates
// stride += TAU*v*dt/cycleLength(v,body) (the legacy movePhase uses a constant length and plan() corrects for it).
export function cycleLength(v,body){let D=0;for(const [r,w] of weights(max(v,.05),body))D+=r.D*w;return D}
export const advance=(stride,v,dt,body)=>stride+TAU*v*dt/cycleLength(v,body)
const legacyStride=id=>id%2?1.16:1.32
// body proportions from height: pelvis height of the avatar is about .497 of the stature
export const bodyFor=(height,sex,style)=>({S:height*.497/HIP,sex,style})
const IDLE={
 wait:[['idleWait',.34],['idleLook',.24],['idlePhone',.14],['idleNervous',.14],['idleStand',.14]],
 talk:[['chat',.6],['idleTalk',.2],['idleStand',.2]],
 phone:[['idlePhone',.7],['idleWait',.3]],
 stand:[['idleStand',.4],['idleWait',.3],['idleLook',.15],['idleNervous',.15]]
}
function pick(table,r){let a=0;for(const [n,p] of table){a+=p;if(r<a)return n}return table[0][0]}
// A person stands for 5..9 s in one idle, then fades to the next one.
function idle(a,body,t,kind,out){
 const seg=5+4*hash(a.id,3),off=hash(a.id,4)*seg,k=floor((t+off)/seg),into=t+off-k*seg
 const cur=pick(IDLE[kind]??IDLE.stand,hash(a.id,10+k)),prev=pick(IDLE[kind]??IDLE.stand,hash(a.id,9+k))
 const f=smooth(into/.7),res=[]
 const add=(n,w)=>{if(w<.002)return;const c=clipFor(n,body.sex),m=META[c];res.push({clip:c,time:((t+hash(a.id,5)*3)%m.dur+m.dur)%m.dur,w})}
 if(cur===prev)add(cur,1);else{add(prev,1-f);add(cur,f)}
 for(const r of res)out.push(r)
 return res.length
}
// Smooth glances: piecewise targets with eased hand-overs, deterministic in time.
function glance(a,t,period,amp){
 const k=floor(t/period+hash(a.id,20)),f=smooth((t/period+hash(a.id,20)-k)*3)
 const tgt=i=>(hash(a.id,30+i)<.5?-1:1)*(.45+.55*hash(a.id,60+i))*amp*(hash(a.id,90+i)<.28?0:1)
 return tgt(k-1)*(1-f)+tgt(k)*f
}
// Returns {layers:[{clip,time,w,mask?}], head:{yaw,pitch}, lean, speed, phase}
export function plan(a,body={},out={layers:[]}){
 body={S:1,sex:'m',style:'neutral',...body}
 const t=timeOf(a),L=out.layers;L.length=0
 const v=max(0,a.v??0),mode=a.mode??'walk'
 let yaw=0,pitch=0,lean=0
 if(mode==='fall'||mode==='lying'){
  const dir=(a.dir??0)>=0?'fallBack':'fallFwd',c=clipFor(mode==='lying'?'lying'+dir.slice(4):dir,body.sex),m=META[c]
  const ft=mode==='lying'?t:max(0,a.fallT??0)
  const k=mode==='fall'?smooth(ft/.18):1
  if(k<1){const sub=plan({...a,mode:'walk',fallT:0},body,{layers:[]});for(const l of sub.layers)L.push({...l,w:l.w*(1-k)})}
  if(m)L.push({clip:c,time:mode==='lying'?(ft%m.dur+m.dur)%m.dur:min(ft,m.dur-1/m.fps),w:k})
  out.head={yaw:0,pitch:0};out.lean=0;out.speed=0;out.phase=0;return out
 }
 if(mode==='sit'){idle(a,body,t,'stand',L);const c=clipFor('sit',body.sex),m=META[c];L.length=0;L.push({clip:c,time:((t+hash(a.id,5)*3)%m.dur),w:1});out.head={yaw:glance(a,t,6,.5),pitch:0};out.lean=0;out.speed=0;out.phase=0;return out}
 if(mode==='wave'||mode==='hail'){const c=clipFor(mode,body.sex),m=META[c];L.push({clip:c,time:(t%m.dur+m.dur)%m.dur,w:1});out.head={yaw:0,pitch:0};out.lean=0;out.speed=0;out.phase=0;return out}
 // locomotion weight: the sim's smoothed `walk` when present, else the speed itself
 const energy=a.walk??clamp(v/.8),moving=smooth((max(energy,clamp(v/.9))-.06)/.5)
 let phase=0
 if(moving>.002){
  const ws=weights(max(v,.3),body),Dm=cycleLength(max(v,.3),body)
  const cycles=a.gait?(a.stride??0)/TAU:(a.stride??0)/TAU*legacyStride(a.id)/Dm
  phase=((cycles+hash(a.id,1))%1+1)%1
  for(const [r,w] of ws)L.push({clip:r.clip,time:phase*r.dur,w:w*moving,phase})
  const ov=overlay[body.style]
  if(ov){const c=clipFor(ov[0],body.sex),m=META[c];L.push({clip:c,time:((t+hash(a.id,5)*3)%m.dur),w:.9*moving,mask:ov[1]})}
 }
 const still=1-moving
 if(still>.002){
  const kind=mode==='wait'?'wait':mode==='talk'?'talk':mode==='phone'||body.style==='phone'&&hash(a.id,7)<.5?'phone':'stand'
  const n0=L.length;idle(a,body,t,kind,L)
  for(let i=n0;i<L.length;i++)L[i].w*=still
 }
 // head: scan the road while waiting, look to the traffic when stepping off, phone glances
 if(mode==='wait'||mode==='talk'&&false)yaw=glance(a,t,2.3+hash(a.id,8)*1.2,.95)
 else if(a.crossing&&(a.crossT??9)<1.6){const f=smooth(1-abs((a.crossT??0)-.7)/.9);yaw=(a.lookYaw??(a.side??1)*.9)*f}
 else if(moving>.5)yaw=glance(a,t,5+4*hash(a.id,8),.35)
 if(body.style==='phone'||body.style==='call'&&false){const k=(t+hash(a.id,12)*7)%6;pitch=.38*smooth((k-.2)/.5)*(1-smooth((k-3.2)/.6))}
 if(a.carTime!=null&&a.carTime<4)yaw=(a.lookYaw??(a.side??1)*.9)*smooth((4-a.carTime)/1.2)
 lean=clamp((v-1.5)/3.5)*.12
 out.head={yaw,pitch};out.lean=lean;out.speed=v;out.phase=phase
 return out
}
// ---- intent helpers for the simulation: speed changes of a pedestrian facing a car
// ttc: time until the nearest car reaches the crossing (s). Returns the speed factor and whether to wait.
export function crossingPace(a,ttc,gapNeeded=4.2){
 const timid=.75+.5*hash(a.id,40)
 if(ttc==null||ttc>gapNeeded*timid+3)return {factor:1,wait:false}
 if(ttc>gapNeeded*timid)return {factor:1.18,wait:false}       // quicker steps
 if(ttc>gapNeeded*timid*.6)return {factor:1.7,wait:false}      // jog
 return {factor:0,wait:true}
}
// A short hesitation (seconds) before leaving the kerb. Zero for most people.
export const hesitation=(a,k=0)=>hash(a.id,50+k)<.3?.4+1.6*hash(a.id,70+k):0
// Groups of 2..3 walking side by side: lateral offset (m, + to the right) and a small distinct phase.
export function groupSlot(id,n,i){const sp=.78;return {offset:(i-(n-1)/2)*sp,phase:hash(id,80+i)*.35}}
// Typical walking speeds (m/s) of the cast by style; the sim may use them as free-flow speeds.
export const freeSpeed=(id,style='neutral')=>({old:.95,child:1.1,brisk:1.75,sport:2.1,neutral:1.35,cool:1.3,phone:1.15,call:1.25,carry:1.2}[style]??1.35)*(.92+.16*hash(id,2))
