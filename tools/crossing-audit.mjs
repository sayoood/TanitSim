import * as S from '../src/sim.js'
import {dimensions,variant} from '../src/catalog.js'
const idle={steer:0,brake:1,throttle:0,reverse:false,indicator:0}
function keys(n){return {...idle,throttle:+(n<236||n>=1170&&n<1296),brake:+(n>=816&&n<1170||n>=1296)}}
function move(sim,dest){const v=sim.ego.v;return sim.meters+v*v/19.4<dest-.05?{...idle,brake:v>14.1?.23:0,throttle:v<13.7?1:0}:idle}
const rnd=v=>Number(v.toFixed(5))
export function audit({seed=42,release=1170,hold=130,end=hold+55,dest=190,mode='delayed',cfg={}}={}){
 const sim=S.createSim(0,{seed,...cfg}),p=sim.people.find(p=>p.id===1001)
 const events=[],watch=new Map(),sample=[],last=new Map(),sideRed=[],sideEntered=[]
 let walked=0,completed=0,overlaps=0,enteredRed=0,exited=0,maxBrake=0,releaseMeters
 const trace=(id,startState,tag)=>events.push({id,start:startState.t,tag,duration:rnd(sim.time-startState.t),s:startState.s,d:startState.d})
 function note(a,tag){
  const was=watch.get(a.id)
  if(was&&was.tag!==tag){
   if(sim.time-was.t>=.25)trace(a.id,was,was.tag)
   watch.delete(a.id)
  }
  if(tag&&!watch.has(a.id))watch.set(a.id,{t:rnd(sim.time),s:rnd(a.s),d:rnd(a.d),tag})
 }
 while(sim.tick<end*60){
  const e=sim.ego,first=mode==='delayed'&&sim.tick<release
  const cmd=sim.tick>=hold*60?S.pilot(sim):mode==='idle'?idle:mode==='keys'?keys(sim.tick):move(sim,first?177:dest)
  const before=!!p?.moving
  S.step(sim,cmd)
  if(sim.tick===hold*60)releaseMeters=sim.meters
  if(p){
   if(!before&&p.moving)walked++
   if(before&&!p.moving)completed++
   note(p,p.moving&&p.v===0&&Math.abs(p.d)<9.99?'frozen':null)
  }
  for(const q of sim.people){
   if(q.crossing||q.kind!=='person'||q.shop!=null||q.u!=null)continue
   const near=Math.abs(q.s-186)<7.46&&Math.abs(q.d)<14
   note(q,near&&q.v===0?'sideWalker':null)
  }
  for(const a of sim.cars){
   if(a.cross===186){
    const len=dimensions[variant(a.kind,a.id)][2]/2
    const stripe=Math.abs(Math.abs(a.x)-11.74)<1.26+len
    const prev=last.get(a.id),u=a.x*a.dir
    if(prev&&prev.u+len< -15&&u+len>=-15&&S.sideSignal(186,sim.time)==='red')sideRed.push([a.id,rnd(sim.time)])
    if(prev&&prev.u+len< -7.5&&u+len>=-7.5&&S.signal(186,sim.time)==='green')sideEntered.push([a.id,rnd(sim.time)])
    note(a,a.v<.1?(stripe?'sideStripe':Math.abs(a.x)<8+len?'sideBox':null):null)
    last.set(a.id,{u})
   }
   if(a.cross||a.orbit!=null)continue
   const prev=last.get(a.id),ds=S.delta(a.s,186),half=dimensions[variant(a.kind,a.id)][2]/2
   if(Math.abs(ds)<32){
    const x=Math.abs(ds),stripe=Math.abs(x-9)<1.43+half,inside=x<7.5+half
    if(p&&S.overlaps(a,p))overlaps++
    if(prev){
     if(prev.ds*a.dir+half< -12.69&&ds*a.dir+half>= -12.69&&S.signal(186,sim.time)==='red')enteredRed++
     if(prev.ds*a.dir-half<=10.43&&ds*a.dir-half>10.43)exited++
     maxBrake=Math.max(maxBrake,(prev.v-a.v)*60)
    }
    note(a,a.v<.1?(stripe?'zebra':inside?'junction':null):null)
   }else note(a,null)
   last.set(a.id,{ds,v:a.v})
  }
  if([1140,1300,1520,4500,hold*60,end*60].includes(sim.tick)){
   const near=sim.cars.filter(c=>!c.cross&&Math.abs(S.delta(c.s,186))<20).map(c=>[c.id,rnd(c.s),rnd(c.d),rnd(c.v)])
   sample.push({tick:sim.tick,ego:rnd(e.s),meters:rnd(sim.meters),signal:S.signal(186,sim.time),walker:p?[rnd(p.d),p.v,!!p.moving]:null,near})
  }
 }
 for(const [id,state] of watch)trace(id,state,state.tag)
 return {seed,release,hold,end,dest,mode,cfg,sample,events,walked,completed,overlaps,enteredRed,sideRed,sideEntered,exited,contacts:sim.contacts,clamps:sim.emergencyClamps,maxBrake:rnd(maxBrake),travelAfterRelease:rnd(sim.meters-releaseMeters)}
}
if(process.argv[1]?.endsWith('crossing-audit.mjs')){
 const opts=process.argv[2]?JSON.parse(process.argv[2]):{}
 for(const o of Array.isArray(opts)?opts:[opts])console.log(JSON.stringify(audit(o)))
}

