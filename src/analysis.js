// Replay-only diagnostics. These values never enter the driving policy.
import {at,crosses,motorway} from './sim.js'
import {belowResistance,lowSpeedEvents} from './progress.js'
import {since} from './build.js'
import {zc,armLength,end,splitter} from './round.js'
import {medianHalf} from './spans.js'
import {dimensions,variant,rearOffset} from './catalog.js'
import {direction,localize,divider} from './promenade.js'

const {abs,min,max,sin,cos,hypot}=Math
function footprint(actor,size){
 const [width,,length]=size,c=cos(actor.h),s=sin(actor.h),v=actor.v||0
 return {x:actor.x,z:actor.z,rx:c,rz:s,fx:s,fz:-c,w:width/2,l:length/2,vx:v*s+(actor.object?actor.vd*c:0),vz:-v*c+(actor.object?actor.vd*s:0)}
}
function vertexDistance(a,b){
 let best=Infinity
 for(const x of [-a.w,a.w])for(const z of [-a.l,a.l]){
  const X=a.x-b.x+x*a.rx+z*a.fx,Z=a.z-b.z+x*a.rz+z*a.fz
  const dx=max(0,abs(X*b.rx+Z*b.rz)-b.w),dz=max(0,abs(X*b.fx+Z*b.fz)-b.l)
  best=min(best,dx*dx+dz*dz)
 }
 return best
}
function radius(a,x,z){return a.w*abs(x*a.rx+z*a.rz)+a.l*abs(x*a.fx+z*a.fz)}
// Intersect the time intervals of overlap on all four separating axes.
// Constant heading and constant velocity. No route or anticipation.
function approach(a,b,lookahead=4,upper=Infinity){
 const dx=b.x-a.x,dz=b.z-a.z,vx=b.vx-a.vx,vz=b.vz-a.vz
 let enter=0,exit=lookahead,overlap=true
 for(const [x,z] of [[a.rx,a.rz],[a.fx,a.fz],[b.rx,b.rz],[b.fx,b.fz]]){
  const gap=dx*x+dz*z,rate=vx*x+vz*z,bound=radius(a,x,z)+radius(b,x,z)
  if(abs(gap)>bound)overlap=false
  if(abs(rate)<1e-8){
   if(abs(gap)>bound)exit=-1
  }else{
   const t1=(-bound-gap)/rate,t2=(bound-gap)/rate
   enter=max(enter,min(t1,t2))
   exit=min(exit,max(t1,t2))
  }
 }
 const lower=hypot(dx,dz)-hypot(a.w,a.l)-hypot(b.w,b.l)
 const clearance=overlap?0:lower>upper?Infinity:Math.sqrt(min(vertexDistance(a,b),vertexDistance(b,a)))
 return {clearance,ttc:enter<=exit?enter:null}
}
export const motionProbe=(a,sa,b,sb)=>approach(footprint(a,sa),footprint(b,sb))

function pose(actor,meta){
 const v=actor.variant??meta.variants?.[actor.id]??variant(actor.kind,actor.id)
 const size=meta.boxes?.[v]??dimensions[v]
 return size?footprint(actor,size):null
}
function margins(e,body,frame,orchard){
 let middle=null,line=null,station=null,red=false,approachID=null
 if(e.parking)return {middle,line,station,red,approachID,deck:e.parking.level,bayOffset:e.parking.offset,bayYaw:e.parking.angle,bayGap:e.parking.clearance,bayReady:e.parking.parked}
 if(e.u!=null&&!e.enter&&!e.leaving){
  const {u,lateral,tangent}=localize(e.x,e.z)
  middle=direction(e)*lateral-divider(u)-radius(body,cos(tangent),sin(tangent))
 }else if(!e.enter&&!e.leaving){
  const h=at(e.s).h
  // Only the forward itinerary has a defined signed road-side margin.
  if(orchard&&(e.spur||e.s>=485&&e.s<=605)){
   const z=e.z-zc,across=abs(e.x)>abs(z),along=across?abs(e.x):abs(z)
   const orientation=across?sin(e.h):cos(e.h)
   // Fixed street axes on the straight approaches, including the
   // dashed taper before each splitter. No divider within the circle.
   if(along>=splitter.at(-1)[0]&&(!across||along<armLength-end.q)&&abs(orientation)>.55){
    middle=Math.sign(orientation)*(across?z:e.x)-radius(body,+!across,+across)
   }
  }else if(!e.spur&&(e.s<490||e.s>605)&&Number.isFinite(e.d)){
   middle=e.d-radius(body,cos(h),sin(h))-(motorway(e.s)?medianHalf:0)
  }
 }
 // Stop bars are fixed in the world. Check all four approaches even
 // when the itinerary has begun a turn and link coordinates take over.
 for(const s of crosses){
  const z=at(s).z,dz=e.z-z
  if(abs(dz)>110||abs(e.x)>110)continue
  const phase=frame.signals?.find(a=>a.s===s)
  function check(name,x,y,d,lane,bar,state){
   if(d<3||d>95||lane<0||lane>7.6||body.fx*x+body.fz*y<.65||state==null)return
   const gap=d-bar-radius(body,x,y)
   if(line!=null&&line<=gap)return
   line=gap;station=s;approachID=s+'/'+name;red=state==='red'
  }
  check('north',0,-1,dz,e.x,12.69,phase?.state)
  check('south',0,1,-dz,-e.x,12.69,phase?.state)
  check('east',1,0,-e.x,dz,15,phase?.side)
  check('west',-1,0,e.x,-dz,15,phase?.side)
 }
 return {middle,line,station,approachID,red}
}
export function measures(meta){
 const orchard=since(meta,8)
 const parked=(meta.parked??[]).map(a=>[a,pose(a,meta)])
 const shape=meta.boxes?.[meta.variants?.ego??'concept']??dimensions.concept
 return f=>{
  const e=f.ego,body=footprint(e,shape)
  let clearance=Infinity,nearest=null,ttc=null,threat=null
  function visit(actor,b){
   if(!b)return
   const {clearance:d,ttc:t}=approach(body,b,4,clearance)
   if(d<clearance){clearance=d;nearest=actor.trackId??actor.id}
   if(t!=null&&(ttc==null||t<ttc)){ttc=t;threat=actor.trackId??actor.id}
  }
  for(const p of parked)if(abs(p[0].x-e.x)<220&&abs(p[0].z-e.z)<220)visit(...p)
  for(const list of [f.cars,f.people,f.objects??[]])for(const a of list){
   if(e.parking&&a.level!==e.parking.level-1)continue
   if(a.object&&a.ground>(dimensions[e.model]??dimensions.concept)[1])continue
   if(abs(a.x-e.x)>220||abs(a.z-e.z)>220)continue
   visit(a,pose(a,meta))
  }
  const r=f.result,p=r?.plan
  function plan(step){
   const xy=p?.trajectory?.[step-1],o=r?.origin
   if(!o||!Array.isArray(xy)||![xy[0],xy[1],o.x,o.z,o.h].every(Number.isFinite))return null
   const c=cos(o.h),s=sin(o.h),x=xy[0]-rearOffset(e),y=xy[1]
   return [o.x+x*s-y*c,o.z-x*c-y*s]
  }
  const end=f===meta.frames?.at(-1)?meta.route?.end:null
  const post=end?.status==='impact'&&end.tick>f.tick
  const final=post?{terminalTick:end.tick,terminalHit:end.impact,terminalSpeed:end.impact?.v,terminalActor:end.impact?.actor}:{}
  const syncRoute=meta.mode==='External · sync'&&meta.route?.driver==='refe'
  const review=p?.review
  const requested=syncRoute&&r?{requestedThrottle:r.throttle,requestedBrake:r.brake,
   requestedBelowResistance:belowResistance({v:e.v,throttle:r.throttle,braking:r.brake},meta.config)}:{}
  return {...final,...requested,...(e.model?{model:e.model}:{}),syncRoute,belowResistance:syncRoute?belowResistance(e,meta.config):undefined,
   proposal:p?.index,reviewed:review?.triggered,mixedProposal:review?.mixed_index,scoreGap:review?.margin,
   separationM:review?.separation_m,routeRemaining:e.route?.remaining,routeError:e.route?.error,tick:f.tick,time:f.time,x:e.x,z:e.z,v:e.v,h:e.h,a:e.acc,brake:e.braking,steer:e.steer,actions:f.actions,request:f.request,...(r?.policy==='shadow'?{replySteer:r.steer,replyThrottle:r.throttle,replyBrake:r.brake}:{}),arrived:r?.arrived,wheelInputs:f.wheelInputs,driverTurn:e.wheel?.steer,driverGas:e.wheel?.throttle,driverBrake:e.wheel?.brake,wheelStatus:e.wheel?.state,throttle:e.throttle,indicator:e.indicator,yieldTo:e.yieldTo,changes:f.changes,guards:f.guards,guardCount:f.guards?.length??0,arm:e.spur?.arm,along:e.spur?.t,
   resultTick:r?.tick,predictionTick:f.prediction?.tick,planTick:f.prediction?.tick??(r?.policy!=='live'?r?.tick:undefined),gear:e.gear,limit:f.nav?.limit,meters:f.meters,contacts:f.contacts,event:f.event,impacts:f.impacts,impactTick:f.impacts?.[0]?.tick,impactSpeed:f.impacts?.[0]?.v,impactActor:f.impacts?.[0]?.actor,impactFeature:f.impacts?.[0]?.feature,impactPart:f.impacts?.[0]?.part,impactSteer:f.impacts?.[0]?.steer,clearance:Number.isFinite(clearance)?clearance:null,
   nearest,ttc,threat,...margins(e,body,f,orchard),inference:p?.inference_ms,latency:r?.latencyMs,score:p?.predicted_score,plan1:plan(5),plan4:plan(20)}
 }
}
export function summarize(rows){
 const events=[],badges=new Map()
 const start=rows[0],last=rows.at(-1),byTick=new Map(rows.map(r=>[r.tick,r]))
 let peak=0,gap=Infinity,ttc=Infinity,margin=Infinity,braking=0,total=0
 const errors={1:[],4:[]}
 function hit(code,i,title,value){
  let a=badges.get(code)
  if(!a||rows[i].time-rows[a.end].time>.4){
   a={code,title,start:i,index:i,end:i,value}
   events.push(a);badges.set(code,a)
  }
  if(value>a.value){a.value=value;a.index=i;a.title=title}
  a.end=i
 }
 for(let i=0;i<rows.length;i++){
  const r=rows[i],prev=rows[i-1]
  const reverse=r.v<0||r.v===0&&(prev?.v<0||r.gear<0)
  r.travelAcc=reverse?-r.a:r.a
  const active=byTick.get(r.planTick)
  if(active&&active.tick<=r.tick&&Number.isFinite(active.latency))r.activePlan=active.time-start.time
  peak=max(peak,abs(r.v))
  const reset=!!r.impacts?.length||r.contacts>(prev?.contacts??r.contacts)
  if(!reset)braking=min(braking,r.travelAcc||0)
  if(r.ttc!=null)ttc=min(ttc,r.ttc)
  if(r.clearance!=null)gap=min(gap,r.clearance)
  if(r.middle!=null)margin=min(margin,r.middle)
  if(r.yieldTo!=null&&r.brake>.03)hit('yield',i,'Yield to #'+r.yieldTo,r.brake)
  for(const g of r.guards??[]){
   const source=g.blocker===-1?'ego':g.blocker==null?g.reason:'#'+g.blocker
   events.push({code:'guard',title:'Traffic guard · #'+g.actor+' / '+source,tick:g.tick,index:i,start:i,end:i,value:g.before-g.after})
  }
  for(const p of r.changes??[]){
   if(p.follower!==-1&&p.targetLead!==-1&&p.lead!==-1&&p.actor!==5203)continue
   const label={signal:'Signal',commit:'Merge',cancel:'Canceled',complete:'Settled'}[p.type]
   events.push({code:'pass',title:'#'+p.actor+' · '+label+' '+(p.to?'right':'left'),tick:p.tick,index:i,start:i,end:i,value:p.rearGap})
  }
  if(r.impacts?.length){
   for(const x of r.impacts)events.push({code:'contact',title:x.event+(x.actor==null?'':' · #'+x.actor)+(x.part?' · '+x.feature+' / '+x.part:''),tick:x.tick,index:i,start:i,end:i,value:Math.abs(x.v)})
  }else if(r.contacts>(prev?.contacts??r.contacts))hit('contact',i,r.event||'Recorded contact',1)
  if(!reset&&r.travelAcc< -3.5)hit('braking',i,'Strong deceleration',-r.travelAcc)
  if(r.clearance!=null&&r.clearance<.75)hit('gap',i,'Close pass · #'+r.nearest,-r.clearance)
  if(r.ttc!=null&&r.ttc<2)hit('ttc',i,'Projected contact · #'+r.threat,-r.ttc)
  if(r.middle!=null&&r.middle<-.01)hit('margin',i,'Across center or median edge',-r.middle)
  if(prev&&prev.approachID===r.approachID&&prev.line>0&&r.line<=0&&r.red)hit('red',i,'Stop line crossed on red',1)
  if(abs(r.v)*3.6>r.limit+1)hit('speed',i,'Above indicated speed limit',abs(r.v)*3.6-r.limit)
  if(r.reviewed===true)events.push({code:'review',title:'FP32 check · '+r.mixedProposal+' → '+r.proposal,index:i,start:i,end:i,value:r.latency})
  if(Number.isFinite(r.latency))total++
  for(const seconds of [1,4]){
   const point=r['plan'+seconds],future=byTick.get(r.tick+60*seconds)
   if(point&&future){
    // C1 predicts rear-axle positions. The recorded ego pose is at
    // body center, including after a turn, so use the future heading.
    const err=hypot(point[0]-future.x+rearOffset(future)*sin(future.h),point[1]-future.z-rearOffset(future)*cos(future.h))
    errors[seconds].push(err);r['error'+seconds]=err
   }
   delete r['plan'+seconds]
  }
 }
 if(last.terminalTick!=null){
  const i=rows.length-1,x=last.terminalHit
  events.push({code:'contact',title:(x?.event??'Contact')+(x?.actor==null?'':' · #'+x.actor)+' · after sample',
   tick:last.terminalTick,index:i,start:i,end:i,value:x?Math.abs(x.v):null})
 }
 lowSpeedEvents(rows,events)
 events.sort((a,b)=>a.index-b.index)
 const mean=a=>a.length?a.reduce((s,n)=>s+n,0)/a.length:null
 const finite=x=>Number.isFinite(x)?x:null
 return {duration:last.time-start.time,distance:last.meters-start.meters,contacts:last.contacts-start.contacts+(start.impacts?.length??0)+Number(last.terminalTick!=null),
  peak,braking,ttc:finite(ttc),margin:finite(margin),gap:finite(gap),responses:total,error1:mean(errors[1]),error4:mean(errors[4]),
  pairs1:errors[1].length,pairs4:errors[4].length,events}
}
export function metricsCSV(rows){
 const columns={tick:'tick',time:'time_s',x:'x_m',z:'z_m',h:'heading_rad',v:'speed_m_s',a:'acceleration_m_s2',travelAcc:'travel_accel_m_s2',steer:'steer_rad',driverTurn:'wheel_steer_normalized',driverGas:'wheel_throttle',driverBrake:'wheel_brake',wheelStatus:'wheel_status',throttle:'throttle',brake:'brake',
  guardCount:'traffic_interventions',meters:'odometer_m',arm:'detour_arm',along:'detour_m',indicator:'indicator',yieldTo:'yield_actor_id',limit:'limit_kmh',contacts:'contacts',impactTick:'first_contact_tick',impactSpeed:'first_contact_speed_m_s',impactActor:'first_contact_actor',impactFeature:'first_contact_feature',impactPart:'first_contact_part',impactSteer:'first_contact_steer_rad',nearest:'closest_id',clearance:'clearance_m',threat:'projected_contact_id',ttc:'ttc_s',middle:'center_margin_m',
  station:'signal_station_m',line:'front_stop_line_margin_m',red:'red',predictionTick:'prediction_source_tick',resultTick:'response_source_tick',arrived:'received_at_tick',request:'request_status',replySteer:'shadow_steer',replyThrottle:'shadow_throttle',replyBrake:'shadow_brake',latency:'response_ms',inference:'inference_ms',score:'predicted_score',proposal:'plan_index',reviewed:'fp32_rechecked',mixedProposal:'mixed_plan_index',scoreGap:'mixed_score_gap',separationM:'mixed_top_two_separation_m',
  routeRemaining:'route_remaining_m',routeError:'route_error_m',belowResistance:'stationary_below_rolling_resistance',
  requestedThrottle:'refe_request_throttle',requestedBrake:'refe_request_brake',requestedBelowResistance:'refe_request_stationary_below_rolling_resistance',error1:'plan_delta_1s_m',error4:'plan_delta_4s_m',terminalTick:'post_sample_contact_tick',terminalSpeed:'post_sample_contact_speed_m_s',terminalActor:'post_sample_contact_actor'}
 if(rows.some(r=>r.decision!=null))Object.assign(columns,{decision:'rl_decision',policyReturn:'rl_return',policySteer:'rl_action_steer',policyPedal:'rl_action_pedal',policyGear:'rl_action_gear'})
 if(rows.some(r=>r.deck!=null))Object.assign(columns,{deck:'parking_level',bayOffset:'parking_offset_m',bayYaw:'parking_yaw_error_deg',bayGap:'parking_clearance_m',bayReady:'parking_reached'})
 const keys=Object.keys(columns)
 return [Object.values(columns).join(','),...rows.map(r=>keys.map(k=>{
  const value=r[k]
  if(k==='scoreGap'&&Number.isFinite(value))return String(value)
  if(k==='request'&&['received','busy','pendingAtStop','failedOrCancelled','pending'].includes(value))return value
  if((k==='impactPart'||k==='impactFeature'||k==='wheelStatus')&&typeof value==='string'&&/^[a-z ]{1,20}$/.test(value))return value
  return typeof value==='boolean'?+value:Number.isFinite(value)?Number(value.toFixed(7)):''
 }).join(','))].join('\r\n')+'\r\n'
}

export function wheelCSV(rows){
 const data=['tick,time_s,normalized_turn,throttle,brake,wheel_status,handwheel_degrees']
 for(const r of rows)for(const cmd of r.wheelInputs??[]){
  data.push([cmd.tick,(cmd.tick/60).toFixed(7),cmd.steer,cmd.throttle,cmd.brake,cmd.state,cmd.angle].join(','))
 }
 return data.join('\r\n')+'\r\n'
}

export function passingCSV(rows){
 const out=['tick,time_s,actor_id,decision,from_lane,to_lane,station_m,offset_m,speed_m_s,original_leader_id,new_leader_id,new_follower_id,front_gap_m,rear_gap_m,follower_accel_m_s2,incentive_m_s2,veto']
 for(const row of rows)for(const p of row.changes??[]){
  out.push([p.tick,p.tick/60,p.actor,p.type,p.from,p.to,p.s,p.d,p.v,p.lead,p.targetLead,p.follower,p.frontGap,p.rearGap,p.rearAfter,p.gain,p.veto].map(x=>
   Number.isFinite(x)?Number(x.toFixed(7)):typeof x==='string'&&/^[a-z ]{1,20}$/.test(x)?x:'').join(','))
 }
 return out.join('\r\n')+'\r\n'
}
