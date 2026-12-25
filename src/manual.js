import {since} from './build.js'
// Applied inputs are indexed by the physics step that consumed them.
// Keep separately from model output, which belongs to the source image.
export function manualSample(sim,cmd,device,source={}){
 const a=sim.actions??=[]
 a.push({tick:sim.tick,device,...source,steer:cmd.steer,throttle:cmd.throttle,brake:cmd.brake,reverse:!!cmd.reverse,indicator:cmd.indicator??0})
 if(a.length>3)a.shift()
}
export function checkActions(f,prev,meta){
 const live=meta.mode==='External · live'
 const list=f.actions
 const fail=()=>{throw Error('Invalid 60 Hz driver stream')}
 if(meta.driverHz===60){
  const n=prev?f.tick-prev.tick:f.tick===meta.scheduleOrigin?0:null
  if(n!==null&&(list?.length??0)!==n)fail()
  if(n===null&&(!list?.length||list[0].tick<=meta.scheduleOrigin))fail()
 }
 if(list==null)return
 if(!Array.isArray(list)||list.length>3)fail()
 for(const [i,c] of list.entries()){
  if(!c||c.tick!==f.tick+i+1-list.length||c.tick<=0||!(live?['refe','fallback']:['keyboard','gamepad','wheel']).includes(c.device)||
   ![c.steer,c.throttle,c.brake].every(Number.isFinite)||Math.abs(c.steer)>1||c.throttle<0||c.throttle>1||c.brake<0||c.brake>1||
   typeof c.reverse!=='boolean'||![-1,0,1,2].includes(c.indicator))fail()
  if(live){
   if(c.reverse||c.indicator!==0)fail()
   if(c.device==='fallback'){
    if(c.throttle!==0||c.steer!==0||c.brake!==1||c.sourceTick!==null||c.ageMs!==null||c.sensorAgeMs!==null)fail()
   }else if(!Number.isSafeInteger(c.sourceTick)||c.sourceTick>=c.tick||c.tick-1-c.sourceTick>24||
     !Number.isFinite(c.ageMs)||c.ageMs<0||c.ageMs>400||!Number.isFinite(c.sensorAgeMs)||c.sensorAgeMs<c.ageMs)fail()
  }
 }
}
export function driverCSV(rows){
 const live=rows.some(r=>r.actions?.some(c=>c.device==='refe'||c.device==='fallback'))
 const data=['tick,time_s,device,steer,throttle,brake,reverse,indicator'+(live?',source_tick,dispatch_age_ms,sensor_age_ms':'')]
 for(const r of rows)for(const c of r.actions??[])data.push([c.tick,(c.tick/60).toFixed(7),c.device,c.steer,c.throttle,c.brake,Number(c.reverse),c.indicator,...(live?[c.sourceTick,c.ageMs,c.sensorAgeMs]:[])].join(','))
 return data.join('\r\n')+'\r\n'
}
export function shadowStats(rows){
 const opportunities=rows.filter(r=>r.request)
 const predictions=opportunities.filter(r=>r.request==='received'&&Number.isFinite(r.latency))
 const ms=predictions.map(r=>r.latency).sort((a,b)=>a-b)
 const count=k=>opportunities.filter(r=>r.request===k).length
 const busy=count('busy'),pending=count('pendingAtStop')
 const duration=rows.length?rows.at(-1).time-rows[0].time:0
 return {opportunities:opportunities.length,received:predictions.length,busy,pending,
  failed:opportunities.length-busy-pending-predictions.length,
  medianMs:ms.length?(ms[Math.floor(ms.length/2)]+ms[Math.floor((ms.length-1)/2)])/2:null,
  responseHz:duration>0?predictions.length/duration:null,
  within400:predictions.filter(r=>r.latency<=400&&(r.arrived==null||r.arrived-r.tick<=24)).length}
}

// Validate live actions against their own camera sample. A single continuation
// may refer to a preceding clip. The complete session also verifies that seam.
export function checkLive(meta,frames,carry=[]){
 if(meta.mode!=='External · live'||!since(meta,31))return
 const origin=meta.scheduleOrigin,prior=new Map()
 const invalid=()=>{throw Error('Inconsistent live control history')}
 if(meta.driverHz!==60||!Number.isSafeInteger(origin)||![0,10,20,30].includes(meta.liveTargetHz))invalid()
 const first=frames[0].tick
 let source=-1,age=0,broken=false
 function checkTime(a){
  if(a.device==='fallback'){broken=true;return}
  if(a.sourceTick<source||a.sourceTick===source&&(broken||a.ageMs<age))invalid()
  source=a.sourceTick;age=a.ageMs;broken=false
 }
 for(const f of carry){
  prior.set(f.tick,f.result)
  for(const a of f.actions??[])checkTime(a)
 }
 for(const f of frames){
  const due=(f.tick-origin)%6===0
  if(due?!['received','busy','pendingAtStop','failedOrCancelled'].includes(f.request):f.request!=null)invalid()
  if((f.request==='received')!==(f.result!=null))invalid()
  const r=f.result
  if(r&&(r.tick!==f.tick||r.policy!=='live'||r.origin?.x!==f.ego.x||r.origin?.z!==f.ego.z||r.origin?.h!==f.ego.h||
    !Number.isFinite(r.latencyMs)||r.latencyMs<0||r.latencyMs>400||!validControl(r)))invalid()
  prior.set(f.tick,r)
  function compare(tick,c,isPlan){
   if(!Number.isSafeInteger(tick)||tick<origin||(tick-origin)%6!==0)invalid()
   if(tick<first&&meta.part>1&&!carry.length)return
   const ref=prior.get(tick)
   if(!ref||['steer','throttle','brake'].some(k=>ref[k]!==c[k]))invalid()
   if(isPlan){
    if(JSON.stringify(ref.plan)!==JSON.stringify(c.plan)||JSON.stringify(ref.origin)!==JSON.stringify(c.origin))invalid()
   }else if(c.ageMs<ref.latencyMs||c.sensorAgeMs<c.ageMs||Math.abs(c.sensorAgeMs-c.ageMs-ref.captureMs)>1e-4)invalid()
  }
  if(r&&(!Number.isFinite(r.captureMs)||r.captureMs<0))invalid()
  if(f.prediction!=null){
   const p=f.prediction
   if(!validControl(p)||p.tick>f.tick||f.tick-p.tick>24)invalid()
   compare(p.tick,p,true)
  }
  for(const a of f.actions??[]){
   checkTime(a)
   if(a.device==='refe')compare(a.sourceTick,a,false)
  }
  const last=f.actions?.at(-1)
  if(last){
   const shifting=f.ego.gear===-1
   if(![-1,1].includes(f.ego.gear)||f.ego.throttle!==(shifting?0:last.throttle)||f.ego.braking!==(shifting?1:last.brake))invalid()
  }
 }
}
function validControl(c){
 return [c.steer,c.throttle,c.brake].every(Number.isFinite)&&Math.abs(c.steer)<=1&&c.throttle>=0&&c.throttle<=1&&c.brake>=0&&c.brake<=1
}

