// Runs of the simulator without a page: scenario cases, free drives and worlds in which an agent acts itself.
import {src} from './home.mjs'
import {closest} from './schema.mjs'
import {driver,equip,normalise,observer,compile as compileCode} from './stack.mjs'
const [{step,pilot,zones,at,navigation,norm,limit},{pedals},story,ncap,{assistFor},{compile},{egoSize,wheelbase}]=await Promise.all(['sim.js','site.js','story.js','ncap.js','studio.js','net.js','catalog.js'].map(f=>import(src(f))))
export {zones,assistFor}
const {min,max,abs,hypot,sin,cos}=Math,r1=x=>Math.round(x*10)/10,r2=x=>Math.round(x*100)/100
// ---------------------------------------------------------------- what the driver interface needs from the simulator
function lane(sim){
 const e=sim.ego
 if(sim.site){
  const net=sim.world.net,k=e.site,L=k?.lane!=null?net.lanes[k.lane]:null;if(!L)return null
  const here=net.along(L,k.m,0),turn=sim.story?.data.model.ego.turn
  const next=l=>{if(sim.site.path?.length)return null;const all=(l.next??[]).map(i=>net.lanes[i]).filter(Boolean);return all.find(q=>(q.turn??'straight')===(turn??'straight'))??all[0]}
  return {off:k.off??0,h:here.h,w:k.w??3.5,limit:k.limit??13.9,ahead(d){
   let l=L,m=k.m+d,i=0;while(m>l.length){const nx=sim.site.path?.length?net.lanes[sim.site.path[i++]]:next(l);if(!nx)break;m-=l.length;l=nx}
   return net.along(l,min(m,l.length),0)}}
 }
 if(e.u!=null||e.spur||e.parking||e.enter||e.leaving)return null
 const p=at(e.s,e.d),dir=cos(e.h-p.h)<0?-1:1,own=1.85*(e.d>3.7?3:1)*(e.d<0?-1:1)
 return {off:(e.d-own)*dir,h:dir>0?p.h:p.h+Math.PI,w:3.5,limit:limit(e.s)/3.6,ahead:d=>at(norm(e.s+d*dir),own)}
}
const tools={egoSize,wheelbase,navigation,lane,pedals:(e,a)=>e.body?pedals(e,a):a>=0?{throttle:min(1,(a+.13)/4.3),brake:0}:{throttle:0,brake:min(1,-a/9.5)},wish:sim=>sim.story?story.egoAccel(sim):sim.ego.acc??0}
export const see=()=>observer(tools)
let ring=null;const theRing=()=>ring??=ncap.ncapMap().net
// ---------------------------------------------------------------- scenario cases
const run=await import(src('agent-run.js')),{scene,openCase,prepare,tell,tidy,pack}=run
export {scene}
export const {places,parkingTasks}=run
const pose=a=>[r2(a.x),r2(a.z),Math.round((a.h??0)*1000)/1000]
/** Runs one case. c = {id, params, twin} or {model}; stack in the form of normalise(). */
export async function runCase(c,stack,{physics='full',trace=false,code=null,policy=null}={}){
 const m=equip(scene(c),stack,assistFor),custom=m.map?.kind==='custom'
 if(stack.assist===undefined&&!stack.base)m.ego.controller='cruise'
 const own=await driver(stack,{tools,code,policy}),d=c.model?null:ncap.ncapScenario(c.id)
 let sim,brake=0,low=0,peak=0,lat=0,vmin=Infinity,jolt=-99,wall=null;const frames=[],speeds=[],commands=[]
 const each=()=>{
  const v=abs(sim.ego.v??0);speeds.push(v);const n=speeds.length;vmin=min(vmin,v)
  // The speed drops by more than any brake can: the car touched something beside the road. That is no braking.
  if(n>1&&speeds[n-2]-v>.4){jolt=n;if(!sim.story.data.coll.length)wall??=sim.time}
  if(n>12&&n-jolt>12&&!sim.story.data.coll.length){const a=(v-speeds[n-13])/.2;brake=min(brake,a);if(a<-3)low++}
  peak=max(peak,v);if(sim.ego.site?.off!=null)lat=max(lat,abs(sim.ego.site.off))
  if(trace&&(sim.tick-1)%6===0)frames.push({t:r2(sim.time),ego:[...pose(sim.ego),r2(sim.ego.v??0)],others:Object.values(sim.story.data.rt).filter(r=>!r.ego&&!r.hidden).map(r=>[r.name,...pose(r),r2(r.v??0)]),...(sim.ego.site?.off!=null?{lane:r2(-sim.ego.site.off)}:{}),...(own?.note!=null?{note:String(own.note).slice(0,60)}:{})})
 }
 if(physics==='light'){
  if(own)throw Error('Code, programs and trained networks need physics "full"')
  const run=story.runLight(m,{net:custom?compile(m.map.source):theRing(),maxTime:60,onStep:s=>{sim=s;each()}});sim=run.sim
 }else{
  sim=openCase(m,c.seed)
  for(let i=0;i<3600&&!sim.story.data.done;i++){
   const base=story.egoCommand(sim),cmd=own?await own.command(sim,base):base
   const now=tidy(cmd??base);if(trace)commands.push(pack(now));step(sim,now);each()
  }
  story.finishStory(sim)
 }
 const data=sim.story.data,result=data.result,hit=data.coll.find(k=>!k.pair),s=d?.score?.(result)??{colour:result.criteria.every(k=>k.pass)?'green':'red',points:result.criteria.every(k=>k.pass)?1:0}
 const alarm=!!c.twin&&low>=12&&!hit
 const row={points:s.points,colour:s.colour,hit:hit?r1(abs(hit.egoSpeed)*3.6):null,...(hit?{t:r2(hit.t),with:hit.b,side:hit.side}:{}),ttc:Number.isFinite(result.minTTC)&&result.minTTC<99?r2(result.minTTC):null,gap:Number.isFinite(result.minDistance)?r2(result.minDistance):null,brake:r1(-brake),...(c.twin?{alarm}:{}),...(wall!==null?{wall:r2(wall)}:{})},failed=!c.twin&&!hit&&s.points<1?result.criteria.find(k=>!k.pass)?.label:null;if(failed)row.miss=failed
 if(c.twin){const ok=!hit&&!alarm;row.points=ok?1:0;row.colour=ok?'green':'red'}
 if(trace)Object.assign(row,{frames,commands,model:m,seconds:r2(data.t),criteria:result.criteria.map(k=>({label:k.label,pass:k.pass,value:typeof k.value==='number'?r2(k.value):k.value,limit:k.limit})),log:data.log.slice(0,40).map(k=>({...k,t:r2(k.t)})),peak:r1(peak*3.6),offset:r2(lat),v0:r1((result.v0??0)*3.6),vEnd:r1((result.vEnd??0)*3.6),basis:s.basis,size:{ego:egoSize(sim.ego),others:Object.fromEntries(Object.values(data.rt).filter(r=>!r.ego).map(r=>[r.name,[r2(r.w),r2(r.l),r.category]]))}})
 return row
}
export {compileCode,normalise}
// ---------------------------------------------------------------- free drives
const {signal:lightOf}=await import(src('traffic.js'))
export function placeOf(name){
 const hit=run.placeOf(name);if(hit)return hit
 const near=closest(name,places.map(p=>p.name));throw Error('Unknown place "'+name+'"'+(near.length?'. Did you mean '+near.join(' or ')+'?':'. Places: '+places.map(p=>p.name).join(', ')))
}
export function begin(o){placeOf(o.place);return run.begin(o)}
const extent=a=>({w:a.w??(a.kind==='person'?.5:1.85),l:a.l??(a.kind==='person'?.5:4.4)})
/** Watches a run ten times a second and keeps what matters for a judgement. */
export function watcher(sim){
 const t0=sim.time,m0=sim.meters,[ew,,el]=egoSize(sim.ego),events=[],last={};let n=0,contacts=sim.contacts,v0=sim.ego.v,a0=0,jerk=0,lat=0,brake=0,over=0,off=0,ttc=Infinity,gap=Infinity,slow=0,peak=0,red=0,light=null
 const note=(kind,text,every=1.5)=>{if(last[kind]!==undefined&&sim.time-last[kind]<every){last[kind]=sim.time;return}last[kind]=sim.time;if(events.length<60)events.push([r1(sim.time-t0),text])}
 return {
  tick(){
   const e=sim.ego
   if(sim.contacts>contacts){const k=sim.impacts?.at(-1);contacts=sim.contacts;note('contact','contact'+(k?.actor!=null?' with '+who(sim,k.actor):'')+' at '+r1(abs(k?.v??e.v)*3.6)+' km/h'+(k?.event?' ('+k.event+')':''),.4)}
   if(sim.tick%6)return
   n++
   const a=(e.v-v0)/.1;v0=e.v;if(n>2){const j=(a-a0)/.1;jerk+=j*j}a0=a
   if(a<-3.5&&abs(e.v)>.5)note('brake','hard braking '+r1(-a)+' m/s2')
   brake=min(brake,a);lat=max(lat,abs(e.v*(e.yaw??0)));peak=max(peak,abs(e.v))
   const lim=e.site?e.site.limit*3.6:e.parking?null:limit(e.s);if(lim&&abs(e.v)*3.6>lim+3){over+=.1;note('speed',Math.round(abs(e.v)*3.6)+' km/h where '+Math.round(lim)+' is allowed',4)}
   if(sim.site?.off){off+=.1;note('off','off the road')}
   if(abs(e.v)<.3)slow+=.1
   const A={x:e.x,z:e.z,h:e.h,v:e.v,w:ew,l:el}
   if(!e.parking)for(const list of [sim.cars,sim.people,sim.objects??[]])for(const o of list){
    if(!Number.isFinite(o.x)||o.parked||abs(o.x-e.x)>45||abs(o.z-e.z)>45)continue
    const B={x:o.x,z:o.z,h:o.h??0,v:o.v??0,...extent(o)},d=hypot(o.x-e.x,o.z-e.z)
    if(d<14)gap=min(gap,story.boxGap(A,B))
    if(abs(e.v)>1){const t=story.ttcOf(A,B,3);if(t<ttc)ttc=t;if(t<1.5&&t>0)note('ttc','only '+r1(t)+' s to '+who(sim,o.id))}
   }
   const net=sim.world?.net,L=e.site?.lane!=null&&net?net.lanes[e.site.lane]:null
   if(L){if(light==='red'&&L.junction&&abs(e.v)>1){red++;note('red','crossed on red')}const via=!L.junction&&L.gate&&sim.site.path.length?net.lanes[sim.site.path[0]]:null;light=via?.junction!=null?lightOf(L.gate,via.arm,sim.time):null}
  },
  result:()=>({seconds:r1(sim.time-t0),metres:Math.round(sim.meters-m0),mean_kmh:r1((sim.meters-m0)/max(.1,sim.time-t0)*3.6),top_kmh:r1(peak*3.6),contacts:sim.contacts,min_ttc:Number.isFinite(ttc)?r2(ttc):null,min_gap:Number.isFinite(gap)?r2(gap):null,max_brake:r1(-brake),jerk_rms:r1(Math.sqrt(jerk/max(1,n))),lat_acc:r1(lat),over_limit_s:r1(over),off_road_s:r1(off),standing_s:r1(slow),...(sim.site?{red_lights:red}:{}),events})
 }
}
const who=(sim,id)=>{for(const l of [sim.cars,sim.people,sim.objects??[]]){const a=l.find(x=>x.id===id);if(a)return a.kind+' #'+id}return '#'+id}
export async function drive({o,stack,code,policy,trace}){
 await prepare(o);const sim=begin(o),own=await driver(stack,{tools,code,policy}),w=watcher(sim),track=[],commands=[]
 for(let i=0;i<o.seconds*60;i++){
  const base=pilot(sim),now=tidy(own?await own.command(sim,base)??base:base);if(trace)commands.push(pack(now));step(sim,now);w.tick()
  if(trace&&i%30===0)track.push([r1(sim.time),...pose(sim.ego),r1(sim.ego.v*3.6)])
  if(o.stop!==false&&sim.contacts&&!o.pilot)break
  if(sim.parking?.done||sim.ego.parking?.parked||sim.site?.park?.done)break
 }
 const parked=!!(sim.ego.parking?.parked||sim.site?.park?.done)
 return {...w.result(),...(o.parking||o.pilot==='park'?{parked}:{}),end:where(sim),...(trace?{track,commands}:{})}
}
// ---------------------------------------------------------------- worlds in which an agent acts
const open=new Map()
const where=sim=>{const e=sim.ego;return e.site?.road?e.site.road:e.parking?'garage level P'+e.parking.level:zones[sim.zone].name}
/** The scene in few words: what a driver would say, nearest first. */
export function describe(sim){
 const e=sim.ego,o=observer(tools)(sim),n=navigation(e.s,e)
 return {t:r1(sim.time),kmh:r1(e.v*3.6),limit_kmh:Math.round(e.site?e.site.limit*3.6:n?.limit??50),road:where(sim),lane:o.lane?{offset:r2(o.lane.offset),heading_deg:r1(o.lane.heading*57.3),width:r2(o.lane.width)}:null,next:n?.text?{text:n.text,metres:Math.round(n.distance??0)}:null,signal:signalAhead(sim),contacts:sim.contacts,off_road:!!sim.site?.off,
  near:o.objects.filter(a=>a.x>-15&&!(abs(a.y)>9&&abs(a.vx)+abs(a.vy)<.3)&&abs(a.y)<30).slice(0,8).map(a=>({id:a.id,kind:a.kind,ahead:r1(a.x),left:r1(a.y),kmh:r1(hypot(a.vx,a.vy)*3.6),closing_kmh:r1((e.v-a.vx)*3.6)})),...(sim.ops?{fleet:fleetOf(sim)}:{})}
}
// The fleet of the operation center in few words: what the desks see, and the systems next to the car.
function fleetOf(sim){
 const c=sim.ops.center,states={};for(const s of c.systems)states[s.state]=(states[s.state]??0)+1
 return {states,done:{...c.k.done},contacts:c.k.contacts,open:[...c.tasks.values()].filter(t=>t.rank<=4).slice(0,6).map(t=>({sys:t.sys,kind:t.kind,seconds:Math.round(c.t-t.t0)})),near:[...sim.ops.units.values()].map(u=>({id:u.s.id,state:u.s.state,metres:Math.round(hypot(u.body.x-sim.ego.x,u.body.z-sim.ego.z)),kmh:r1(u.body.v*3.6)})).sort((a,b)=>a.metres-b.metres).slice(0,5),news:c.feed.slice(-3).map(f=>(f.sys?f.sys+': ':'')+f.text)}
}
function signalAhead(sim){const e=sim.ego,net=sim.world?.net,L=e.site?.lane!=null&&net?net.lanes[e.site.lane]:null;if(!L||L.junction||!L.gate||!sim.site.path.length)return null;const via=net.lanes[sim.site.path[0]],c=via?.junction!=null?lightOf(L.gate,via.arm,sim.time):null;return c?{light:c,metres:Math.round(L.length-e.site.m)}:null}
const TOWARD={left:-1,right:1}
function act(sim,a,commands){
 const w=watcher(sim),n=Math.round((a.seconds??2)*60);let why='time',said=null
 if(TOWARD[a.lane]&&sim.site)sim.site.wish=TOWARD[a.lane]
 for(let i=0;i<n;i++){
  const base=pilot(sim),cmd={...base},v=sim.ego.v
  if(a.kmh!==undefined&&a.kmh!==null){const p=tools.pedals(sim.ego,Math.max(-6,Math.min(2.2,1.2*(a.kmh/3.6-v))));Object.assign(cmd,p);if(a.kmh===0&&abs(v)<.2)Object.assign(cmd,{throttle:0,brake:1})}
  if(a.care!==false&&a.kmh!==undefined&&base.throttle-base.brake<cmd.throttle-cmd.brake)Object.assign(cmd,{throttle:base.throttle,brake:base.brake})
  if(a.throttle!==undefined||a.brake!==undefined){cmd.throttle=a.throttle??0;cmd.brake=a.brake??0}
  if(a.steer!==undefined)cmd.steer=-a.steer
  if(a.reverse!==undefined)cmd.reverse=a.reverse
  if(a.fleet&&i===0)cmd.ops=a.fleet
  const c0=sim.contacts,now=tidy(cmd);if(now.ops)said=tell(sim,now)
  commands?.push(pack(now));step(sim,now);w.tick()
  if(sim.contacts>c0){why='contact';break}
  if(a.until==='stop'&&abs(sim.ego.v)<.05&&i>10){why='stopped';break}
 }
 return {why,...(said?{fleet:said}:{}),...w.result()}
}
/** One call: opens the world or plays it again from its recipe when this process does not hold it, then acts. */
export async function world({key,o,acts,next,trace}){
 await prepare(o)
 let w=open.get(key)
 if(!w||w.n!==acts.length){w={sim:begin(o),n:0,commands:[]};for(const a of acts){act(w.sim,a,w.commands);w.n++}open.set(key,w)}
 const did=next?act(w.sim,next,w.commands):null;if(next)w.n++
 return {did,scene:describe(w.sim),tick:w.sim.tick,...(trace?{commands:w.commands}:{})}
}
