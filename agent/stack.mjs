// What drives the car in a test. Four kinds, one interface:
//   assist   the driver assistance of TanitSim, by name and with parameters: "aeb+elk", {assist:"acc+aeb",params:{"aeb.ttc":1.2}}
//   code     a controller written by an agent, kept in the store: {code:"code-abc123",params:{...}}; with base:"aeb+elk" it
//            stands on these functions: their command comes as o.base, and what it does not change stays theirs
//   url      a program of the user on this computer, asked over HTTP: {url:"http://127.0.0.1:9000/act"}
//   policy   a trained network from the learning lab: {policy:"model-abc123"}
// All of them see the same observation. SI units, vehicle frame of ISO 8855: x forward, y left, angles to the left.
import vm from 'node:vm'
import {src} from './home.mjs'
import {closest} from './schema.mjs'
const {hypot,sin,cos,atan2,min,max}=Math,clamp=(v,l,h)=>max(l,min(h,v)),wrap=a=>atan2(sin(a),cos(a)),r3=x=>Math.round(x*1000)/1000
export const ASSISTS=['cruise','aeb','acc','elk','lka','isa','door']
// Parameters of the assistance functions: default, lowest, highest, meaning.
export const KNOBS={
 'aeb.ttc':[1.6,.4,4,'emergency brake starts below this time to collision, s'],
 'aeb.decel':[9,3,9.5,'deceleration of the emergency brake, m/s2'],
 'acc.gap':[1.5,.8,3,'time gap to the car ahead, s'],
 'elk.margin':[.15,0,.8,'emergency lane keeping starts this far before the edge, m'],
 'elk.time':[1.6,.8,3,'time for steering back, s'],
 'lka.line':[.02,-.3,.3,'lane keeping assist starts this far behind the line, m']}
const where={'elk.margin':['elk','margin'],'elk.time':['elk','time'],'lka.line':['elk','line']}
const localUrl=u=>{try{const x=new URL(u);return x.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(x.hostname)}catch{return false}}
/** One form for every way to name a stack. Throws a message that says how to do it right. */
export function normalise(s){
 if(s===undefined||s===null||s==='')s='assist'
 if(typeof s==='string')s=/^code-/.test(s)?{code:s}:/^model-/.test(s)?{policy:s}:/^https?:/.test(s)?{url:s}:{assist:s}
 const params={...(s.params??{})}
 if(s.url){if(!localUrl(s.url))throw Error('A driving program must run on this computer: http://127.0.0.1:<port>/..., not '+s.url);return {url:s.url,...(Object.keys(params).length?{params}:{})}}
 if(s.code){
  if(s.base===undefined||s.base===null||s.base==='cruise')return {code:s.code,...(Object.keys(params).length?{params}:{})}
  // numbers with a dot belong to the functions below, the others to the controller
  const low=normalise({assist:s.base,params:Object.fromEntries(Object.entries(params).filter(([k])=>k.includes('.')))}),all={...Object.fromEntries(Object.entries(params).filter(([k])=>!k.includes('.'))),...(low.params??{})}
  return {code:s.code,base:low.assist,...(Object.keys(all).length?{params:all}:{})}
 }
 if(s.policy)return {policy:s.policy}
 let name=String(s.assist??'assist').toLowerCase().replace(/\s/g,'');if(name==='none')name='cruise'
 if(name!=='assist'&&name!=='pilot')for(const p of name.split('+'))if(!ASSISTS.includes(p)){const near=closest(p,[...ASSISTS,'assist','pilot']);throw Error('Unknown stack "'+name+'". Assistance functions: '+ASSISTS.join(', ')+', joined with "+"; or "assist" (what each protocol asks for), "pilot", a code- or model- id, or http://127.0.0.1:<port>'+(near.length?'. Did you mean '+near[0]+'?':''))}
 for(const [k,v] of Object.entries(params)){
  if(!KNOBS[k]){const near=closest(k,Object.keys(KNOBS));throw Error('Unknown parameter '+k+'. Known: '+Object.keys(KNOBS).join(', ')+(near.length?'. Did you mean '+near[0]+'?':''))}
  const [d,lo,hi]=KNOBS[k];if(typeof v!=='number'||v<lo||v>hi)throw Error(k+' must be a number from '+lo+' to '+hi+', not '+v)
  if(v===d)delete params[k]
 }
 return {assist:name,...(Object.keys(params).length?{params}:{})}
}
export const label=s=>(s.assist??s.code??s.policy??s.url)+(s.base?' on '+s.base:'')+(s.params&&Object.keys(s.params).length?'('+Object.entries(s.params).map(([k,v])=>k+'='+(typeof v==='number'?r3(v):JSON.stringify(v))).join(', ')+')':'')
/** Writes the parameters of an assistance stack into the ego of a scenario. */
export function equip(model,stack,assistFor){
 const id=model.meta?.ncap?.id
 const name=stack.assist??stack.base
 model.ego.controller=name&&name!=='assist'?name==='pilot'?'cruise':name:name?(id?assistFor(id):null)??model.ego.controller??'cruise':'cruise'
 if(name)for(const [k,v] of Object.entries(stack.params??{}))if(KNOBS[k]){const [a,b]=where[k]??k.split('.');model.ego[a]={...(model.ego[a]??{}),[b]:v}}
 return model
}
// ---------------------------------------------------------------- what a driver sees
const PATH=[3,6,10,15,22,30,40,55]
export function observer(tools){
 const last=new Map();let t0=null
 return sim=>{
  const e=sim.ego,[w,,l]=tools.egoSize(e),s=sin(e.h),c=cos(e.h),dt=t0===null?0:sim.time-t0;t0=sim.time
  const local=(x,z)=>{const dx=x-e.x,dz=z-e.z;return [dx*s-dz*c,-(dx*c+dz*s)]}
  const objects=[]
  for(const list of [sim.cars,sim.people,sim.objects??[]])for(const a of list){
   if(!Number.isFinite(a.x)||a.hidden||Math.abs(a.x-e.x)>90||Math.abs(a.z-e.z)>90)continue
   const [x,y]=local(a.x,a.z);if(x<-40)continue
   const p=last.get(a.id);let wx,wz
   if(p&&dt>0){wx=(a.x-p[0])/dt;wz=(a.z-p[1])/dt}else{wx=(a.v??0)*sin(a.h??0);wz=-(a.v??0)*cos(a.h??0)}
   last.set(a.id,[a.x,a.z])
   objects.push({id:a.id,kind:a.category??a.kind??'object',x:r3(x),y:r3(y),vx:r3(wx*s-wz*c),vy:r3(-(wx*c+wz*s)),heading:r3(-wrap((a.h??0)-e.h)),length:r3(a.l??.5),width:r3(a.w??.5)})
  }
  objects.sort((a,b)=>hypot(a.x,a.y)-hypot(b.x,b.y));objects.length=min(objects.length,16)
  const lane=tools.lane(sim),nav=tools.navigation(e.s,e)
  return {t:r3(sim.time),v:r3(e.v??0),accel:r3(e.acc??0),yaw_rate:r3(-(e.yaw??0)),steer:r3(-(e.steer??0)),length:r3(l),width:r3(w),wheelbase:r3(tools.wheelbase(e)),
   lane:lane?{offset:r3(-lane.off),heading:r3(-wrap(e.h-lane.h)),width:r3(lane.w),limit:r3(lane.limit),path:PATH.map(d=>{const p=lane.ahead(d);return local(p.x,p.z).map(r3)})}:null,
   route:nav?.command?{command:nav.command,distance:r3(nav.distance??0)}:null,objects}
 }
}
// ---------------------------------------------------------------- drivers
let asked=0
const HZ=3 // A stack is asked every third step, 20 times a second, and its answer is held in between.
function apply(base,a,sim,tools){
 if(a==null)return base
 if(typeof a!=='object')throw Error('The stack must return {accel, steer} or {throttle, brake, steer}, not '+JSON.stringify(a))
 for(const k of ['accel','steer','throttle','brake'])if(a[k]!==undefined&&!Number.isFinite(a[k]))throw Error('The stack returned '+k+' = '+a[k])
 const cmd={...base}
 if(a.accel!==undefined)Object.assign(cmd,tools.pedals(sim.ego,clamp(a.accel,-9.8,4.3)))
 if(a.throttle!==undefined||a.brake!==undefined){cmd.throttle=clamp(a.throttle??0,0,1);cmd.brake=clamp(a.brake??0,0,1)}
 if(a.steer!==undefined)cmd.steer=clamp(-a.steer,-1,1)
 if(typeof a.reverse==='boolean')cmd.reverse=a.reverse
 return cmd
}
/** Compile the text of a controller. It must define function drive(o, memory). It sees plain mathematics, nothing else. */
export function compile(text){
 const box=vm.createContext(Object.create(null),{codeGeneration:{strings:false,wasm:false}})
 vm.runInContext('Math.random=()=>{throw Error("No random numbers: a run must be repeatable")};delete globalThis.Date',box)
 const f=vm.runInContext('"use strict";'+text+'\n;typeof drive==="function"?drive:null',box,{timeout:1000,filename:'controller.js'})
 if(!f)throw Error('The code must define function drive(o, memory) and return {accel, steer}')
 return f
}
/** Returns {command(sim, base)} for stacks that are not one of the built-in functions; null when the simulator drives itself. */
export async function driver(stack,{tools,code=null,policy=null}){
 if(stack.assist)return null
 const see=observer(tools);let held=null,n=0
 const withBase=(o,base,sim)=>({...o,base:{accel:r3(tools.wish(sim)),steer:r3(-(base.steer??0))},params:stack.params??{}})
 if(stack.code){
  const f=compile(code),memory={}
  // o.base given back as it came means: leave it to the functions below, step by step and without a detour
  return {note:null,command(sim,base){if(n++%HZ===0){const o=withBase(see(sim),base,sim),a=f(o,memory);this.note=a?.note??null;held=a===o.base?null:a}return apply(base,held,sim,tools)}}
 }
 // Several runs are asked at the same time: `run` names the run, `reset` is true at its first question.
 if(stack.url){const run=process.pid+'-'+ ++asked;return {async:true,async command(sim,base){
  if(n++%HZ===0){const reset=n===1
   const answer=await fetch(stack.url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({obs:withBase(see(sim),base,sim),run,reset}),signal:AbortSignal.timeout(5000)}).catch(e=>{throw Error('The driving program at '+stack.url+' does not answer: '+(e.cause?.code??e.message))})
   if(!answer.ok)throw Error('The driving program answered with status '+answer.status)
   held=await answer.json()
  }
  return apply(base,held,sim,tools)
 }}}
 if(stack.policy){const {driverFromPolicy}=await import(src('rl-env.js')),f=driverFromPolicy(policy.policy,policy.task,policy.env);return {command:sim=>f(sim)}}
 throw Error('Unknown stack')
}
