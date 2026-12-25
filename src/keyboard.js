// Keyboard auto-centering can rotate a front tire into a curb even at
// zero speed. Retain the actual angle. Only an explicit Z press in reverse
// requests intermediate alignment at a corner with no full-lock exit.
import {armHit,shortArm} from './side-streets.js'
import {rearOffset,wheelbase} from './catalog.js'

const hold=new WeakMap(),hints=new WeakMap(),contact=new WeakMap()
// About half a Q4 length. Releasing a key must not swing the front
// wheel back through the corner while the body retreats past the tile.
const retreat=2.25
export function keyboardHolding(s){
 const lock=hold.get(s)
 return !!lock&&lock.tick===s.tick-1&&s.meters-lock.start<retreat&&s.ego.v<=0
}
export function keyboardMovedClear(s){
 const origin=contact.get(s)
 if(!origin||origin.tick!==s.lastHit)return false
 // A short roll *forward* after a glancing hit can leave a tyre in
 // the reverse arc. Distance alone cannot tell us it cleared the tile.
 if(keyboardRollStop(s)&&(s.ego.gear===-1||advice(s).key!==''))return false
 return s.meters-origin.start>.12
}
function tireStop(s){
 const hit=s.impacts.at(-1)
 return s.ego.model==='q4'&&s.ego.v===0&&s.lastEvent==='Side street curb'
  &&hit?.event===s.lastEvent&&hit.feature==='curb'&&hit.part!=='body'
}

// A driver may try backing out before noticing the alignment prompt.
// A second front tyre contact can still leave a clear steering interval.
// Do not suggest reversing further after a rear or body strike.
export function keyboardRetry(s){
 if(s.ego.gear!==-1||!tireStop(s))return false
 const hit=s.impacts.at(-1),touch=contact.get(s)
 return hit.v<0&&hit.part?.startsWith('front ')&&
  (s.event==='Side street curb'||touch?.tick===s.lastHit&&s.meters-touch.start<.12)
}

export function keyboardSteer(s,axis,reverse,align=false){
 const e=s.ego
 let lock=hold.get(s)
 if(lock&&(s.tick!==lock.tick+1||s.meters-lock.start>=retreat||e.v>0||
    (e.gear===-1&&(!reverse||axis))||s.event&&s.event!=='Side street curb')){
  hold.delete(s)
  lock=null
 }
 if(s.event&&tireStop(s)){
  contact.set(s,{start:s.meters,farthest:s.meters,tick:s.lastHit})
  if(!lock&&e.gear===1){lock={start:s.meters};hold.set(s,lock)}
 }
 const touch=contact.get(s)
 if(touch&&touch.tick===s.lastHit&&s.meters-touch.start<retreat){
  if(e.v>0)touch.farthest=s.meters
  touch.axis=reverse?axis:0
 }
 // No forward steering intervention. A stationary driver who rolled
 // past the contact can explicitly request a new reverse alignment.
 if(!lock&&align&&reverse&&e.gear===-1&&!axis&&tireStop(s)&&
    (keyboardRollStop(s)||keyboardRetry(s))&&advice(s).target!=null){
  lock={start:s.meters}
  hold.set(s,lock)
 }
 if(lock){
  lock.tick=s.tick
  if(align&&reverse&&e.gear===-1&&!axis&&tireStop(s)&&!keyboardMovedClear(s)){
   const memo=advice(s)
   if(memo.target!=null){
    // A previous hold can be almost spent by the time the second
    // contact occurs. Measure the new reverse arc from this stop.
    if(lock.alignedAt!==s.lastHit)lock.start=s.meters
    lock.alignedAt=s.lastHit
    return memo.target/.57
   }
  }
 }
 return axis||(lock?e.steer/.57:0)
}

// Compare short arcs against the static sidewalk. Other actors and actual
// wheel contacts are still evaluated on every simulation step.
function clearArc(p,arm,steer){
 const k=Math.tan(steer)/wheelbase(p),back=rearOffset(p)
 const {sin,cos}=Math
 const q={model:p.model}
 // Test widely spaced poses first to reject blocked arcs quickly.
 // A successful arc still clears every one of the 90 original poses.
 for(let phase=1;phase<=6;phase++)for(let i=phase;i<=90;i+=6){
  const d=-retreat*i/90,h=p.h+d*k
  q.h=h
  q.x=p.x+(Math.abs(k)<1e-8?d*sin(p.h):(cos(p.h)-cos(h))/k)+back*(sin(h)-sin(p.h))
  q.z=p.z-(Math.abs(k)<1e-8?d*cos(p.h):(sin(h)-sin(p.h))/k)-back*(cos(h)-cos(p.h))
  if(armHit(q,arm,steer))return false
 }
 return true
}
function clearanceKey(p,arm){
 if(arm==null)return null
 if(clearArc(p,arm,p.steer))return ''
 for(const dir of [1,-1]){
  const target=dir*.57
  let possible=true
  for(let i=1;i<=45;i++){
   if(armHit(p,arm,p.steer+(target-p.steer)*i/45)){possible=false;break}
  }
  if(possible&&clearArc(p,arm,target))return dir>0?'D':'A'
 }
 return null
}
// Find a corridor between full lock and the present steering angle. A
// solution must be reachable by turning the tires while stationary. Stop
// the search at the first contact, even if a further angle would fit.
function intermediate(p,arm,step=.005,span=.04){
 if(arm==null)return null
 for(const sign of [1,-1]){
  const steps=Math.ceil(Math.abs(sign*.57-p.steer)/step)
  let a=null,b=null
  for(let i=1;i<=steps;i++){
   const angle=p.steer+(sign*.57-p.steer)*i/steps
   if(armHit(p,arm,angle))break
   if(clearArc(p,arm,angle)){
    a??=angle;b=angle
    if(Math.abs(b-a)>span)break
   }else if(a!==null)break
  }
  if(a!==null&&Math.abs(b-a)>=.004){
   const mid=(a+b)*.5
   if(!armHit(p,arm,mid)&&clearArc(p,arm,mid))return mid
  }
 }
 return null
}
function advice(s){
 const p=s.ego
 let memo=hints.get(s)
 const retry=keyboardRetry(s)
 // During an explicit alignment the car is stationary. Reuse the
 // validated target only while steering along the same checked interval.
 if(retry&&memo?.retry&&memo.target!=null&&memo.x===p.x&&memo.z===p.z&&memo.h===p.h&&
    hold.get(s)?.alignedAt===s.lastHit&&Math.abs(memo.target-p.steer)>1e-8&&
    (p.steer-memo.steer)*(memo.target-p.steer)>=0)return memo
 if(!memo||memo.retry!==retry||memo.x!==p.x||memo.z!==p.z||memo.h!==p.h||memo.steer!==p.steer){
  const {x,z,h,steer}=p
  memo={x,z,h,steer,retry,key:clearanceKey(p,shortArm(p))}
  // A second impact can narrow the reachable angle to under 0.01 rad.
  if(memo.key===null){
   const arm=shortArm(p)
   memo.target=retry?intermediate(p,arm,.005,.009)??intermediate(p,arm,.0015,.009):intermediate(p,arm)
  }
  hints.set(s,memo)
 }
 return memo
}
// Keep guidance available at a stopped wheel even if the driver needs
// time to read the prompt. Clear it once the car backs away or leaves.
export function keyboardRollStop(s){
 const origin=contact.get(s)
 return !!origin&&origin.tick===s.lastHit&&origin.farthest>origin.start&&
  s.meters-origin.start<retreat&&s.meters-origin.farthest<=.12&&tireStop(s)
}
export function keyboardCurbHint(s){
 if(!tireStop(s)||keyboardMovedClear(s))return ''
 const p=s.ego
 const retry=keyboardRetry(s)
 const memo=advice(s)
 if(retry&&p.throttle>0)return memo.target!=null?'Release accelerator · Hold Z at rest':'Release accelerator and brake to rest'
 const shift=p.gear===1?'X for reverse · ':''
 if(memo.target!=null&&(keyboardHolding(s)||s.event&&p.gear===1||keyboardRollStop(s)||retry))return shift+'Hold Z to align wheels'
 if(p.gear===-1&&s.impacts.at(-1).v<0&&hold.get(s)?.alignedAt!==s.lastHit&&
    !(retry&&(memo.key||memo.key===''&&contact.get(s)?.axis)))return 'Check ahead · X for Drive'
 if(memo.key===null)return 'Check clearance before moving'
 if(memo.key)return 'Check behind · '+shift+'Hold '+memo.key+', then W'
 const axis=contact.get(s)?.axis
 if(axis&&p.gear===-1&&(keyboardRollStop(s)||retry))return 'Check behind · Keep holding '+(axis>0?'D':'A')+' · W to back up'
 return 'Check behind · '+shift+'W to back up'
}
