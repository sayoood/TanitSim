import {since} from './build.js'

// One command per whole number of 10 Hz camera intervals at 60 Hz physics.
export const periods=Object.freeze([6,12,18,24])
export function interval(ticks){
 if(!periods.includes(ticks))throw Error('Unsupported synchronized planner interval')
 return ticks
}
export function frequency(ticks){
 return ({6:'10 Hz',12:'5 Hz',18:'3⅓ Hz',24:'2.5 Hz'})[interval(ticks)]
}
export function rateOptions(select,ticks){
 for(const n of periods)select.add(new Option(frequency(n)+' · '+n/6*100+' ms',n))
 select.value=String(interval(ticks))
}
export function rateWarning(ticks){
 return ticks===6?'One decision per frame. The clock waits for REFe.':'Commands held for '+interval(ticks)/6*100+' ms can increase collision risk. Cameras stay at 10 Hz.'
}
export function isSyncRecording(meta){
 return meta.mode==='External · sync'&&since(meta,34)
}
export function checkSync(meta,frames,carry=[]){
 if(!isSyncRecording(meta)){
  if(meta.syncJPEG!==undefined)throw Error('Unexpected synchronized JPEG setting')
  if(meta.syncTicks!==undefined)throw Error('Unexpected synchronized planner interval')
  return
 }
 if(since(meta,42)?!['serial','workers'].includes(meta.syncJPEG):meta.syncJPEG!==undefined)throw Error('Invalid synchronized JPEG setting')
 const n=interval(meta.syncTicks),origin=meta.scheduleOrigin
 const fail=()=>{throw Error('Inconsistent synchronized planner history')}
 if(!['paced','immediate'].includes(meta.syncPace)||meta.clock!=='synchronized'||!Number.isSafeInteger(origin)||origin<0)fail()
 // During reassembly only the first nine samples may be rechecked.
 if(meta.route?.end?.status==='offline'&&(!carry.length||meta.route.end.tick<=frames.at(-1).tick)){
  const last=frames.at(-1)
  if(last.tick!==meta.route.end.tick||last.request!=='failedOrCancelled')fail()
 }
 const byTick=new Map(carry.map(f=>[f.tick,f.result]))
 let previous=carry.at(-1)
 for(const f of frames){
  // The new result at this tick only controls subsequent integration steps.
  if(previous){
   const applied=previous.prediction??{throttle:0,brake:1,steer:0}
   const e=f.ego,shifting=e.gear===-1
   if(![-1,1].includes(e.gear)||e.throttle!==(shifting?0:applied.throttle)||e.braking!==(shifting?1:applied.brake))fail()
   const dt=f.tick-previous.tick
   if(dt!==3)fail()
   if(f.contacts===0){
    let wheel=previous.ego.steer
    for(let i=0;i<dt;i++)wheel+=Math.max(-1.55/60,Math.min(1.55/60,.57*applied.steer-wheel))
    if(!Number.isFinite(wheel)||!Number.isFinite(e.steer)||Math.abs(wheel-e.steer)>1e-8)fail()
   }
  }
  previous=f
  const age=(f.tick-origin)%n
  if(f.tick<origin)fail()
  const key=f.tick-age,p=f.prediction
  const terminal=f.ego.route&&f.ego.route.status!=='driving'
  if(!age&&!terminal){
   if(!['received','failedOrCancelled','pendingAtStop'].includes(f.request))fail()
   if(f.request==='pendingAtStop'&&(f!==frames.at(-1)||meta.stopReason==='continuation'||meta.route?.end))fail()
   if(f.request==='failedOrCancelled'&&meta.route){
    // A user may stop while paused before the next advance ends the trip.
    const manual=!meta.route.end&&['manual','manual override'].includes(meta.stopReason)
    if(f!==frames.at(-1)||!manual&&(meta.route.end?.status!=='offline'||meta.route.end.tick!==f.tick))fail()
   }
   const r=f.result
   if((r!=null)!==(f.request==='received'))fail()
   if(r&&(r.tick!==f.tick||r.policy!=='sync'||!Number.isFinite(r.latencyMs)||r.latencyMs<0||r.latencyMs>8000||
      r.origin?.x!==f.ego.x||r.origin?.z!==f.ego.z||r.origin?.h!==f.ego.h||
      !Number.isFinite(r.steer)||Math.abs(r.steer)>1||![r.throttle,r.brake].every(v=>Number.isFinite(v)&&v>=0&&v<=1)))fail()
   if(r&&(meta.syncJPEG==='workers'?(!Number.isFinite(r.jpegWaitMs)||r.jpegWaitMs<0||r.jpegWaitMs+r.latencyMs>8000.001):r.jpegWaitMs!==undefined))fail()
   byTick.set(f.tick,r)
  }else if(f.request!=null||f.result!=null)fail()
  if(p&&p.tick!==key)fail()
  if(key<frames[0].tick&&!carry.length&&meta.part>1)continue
  if(!byTick.has(key)&&!(terminal&&age===0))fail()
  const ref=byTick.get(key)
  if(ref==null){if(p!=null)fail();continue}
  if(!p||['tick','steer','throttle','brake'].some(k=>ref[k]!==p[k])||
     JSON.stringify(ref.plan)!==JSON.stringify(p.plan)||JSON.stringify(ref.origin)!==JSON.stringify(p.origin))fail()
 }
}
