import {slopeForce} from './grade.js'
// Offline targets only. Nothing here participates in observation() or control.
import {dimensions,variant,egoSize,rearOffset} from './catalog.js'
import {stations} from './dock-layout.js'
import {bladeState} from './wipers.js'
import {brakeLights} from './road-response.js'
import {flash} from './circulation.js'

export const horizons=[6,9,12,15,18,21,24,27,30]
const {sin,cos,hypot,abs,min,max}=Math
const wrap=x=>Math.atan2(sin(x),cos(x))
const rounded=n=>typeof n==='number'&&Number.isFinite(n)?Math.round(n*1e5)/1e5:n
export const labelLine=row=>JSON.stringify(row,(_,v)=>rounded(v))+'\n'
const point=(x,z,h,dx,dz)=>[sin(h)*(dx-x)-cos(h)*(dz-z),-cos(h)*(dx-x)-sin(h)*(dz-z)]
function rear(r){
 const d=rearOffset(r)
 return [r.x-d*sin(r.h),r.z+d*cos(r.h)]
}
export function localPose(now,next){
 const [x,z]=rear(now)
 return [...point(x,z,now.h,...rear(next)),wrap(now.h-next.h)]
}

export function context(w={},e){
 const {hour,season,snow=0,rain=0,fog=0,wind,clouds,sun,azimuth}=w
 const hourKnown=Number.isFinite(hour)
 const elevation=hourKnown?sin((hour-6)*Math.PI/12):null
 const city=max(abs(e.x)-160,abs(e.z+150)-444)<120
 // Normalized to the renderer's 300 m reference draw distance.
 const density=.0028+fog*.018+rain*.003+snow*.006
 const available=['fog','rain','snow'].every(key=>Number.isFinite(w[key]))
 const weather=!available?'unknown':snow>=.035?'snow':rain>=.035?'rain':fog>=.45?'fog':'clear'
 const surface=!available?'unknown':snow>=.035?'snow_ice':rain>=.035?'wet':'dry'
 const visibility=!available?'unknown':density>=.016?'poor':density>=.009?'reduced':'good'
 const illumination=!hourKnown?'unknown':elevation>.18?'day':elevation>=-.14?'twilight':city?'lit_night':'dark'
 const period_of_day=!hourKnown?'unknown':hour<5||hour>=22?'night':hour<11?'morning':hour<14?'midday':hour<18?'afternoon':'evening'
 return {weather,surface,visibility,illumination,period_of_day,hour_of_day:hour,season,month:null,country:null,
  sun_el_deg_est:hourKnown?Math.asin(elevation)*180/Math.PI:null,
  settings:{rain:w.rain,snow:w.snow,fog:w.fog,wind,clouds,sun,azimuth},source:'simulation_rules_v1'}
}

export function actorsAt(meta,f){
 const e=f.ego,front=egoSize(e)[2]/2
 let lead=null,oncoming=null,walker=null
 const tracks=[]
 for(const list of [f.cars,f.people,f.objects])for(const a of list??[]){
  if(e.parking&&a.level!==e.parking.level-1)continue
  const range=hypot(a.x-e.x,a.z-e.z)
  if(range>100)continue
  const [x,y]=point(e.x,e.z,e.h,a.x,a.z)
  const h=wrap(e.h-a.h),id=a.trackId??a.id
  const size=meta.variants?.[a.id]??a.variant??variant(a.kind,a.id)
  const box=a.box??meta.boxes?.[size]??dimensions[size]
  const speed=a.walk==null&&a.moving===false?0:a.v
  const vx=speed*cos(h),vy=speed*sin(h)
  const t={id,type:a.kind,x,y,h,vx,vy,braking:!!a.brake,turn:a.indicator??0,crossing:!!a.crossing}
  if(e.parking){t.level=e.parking.level;t.parked=!!a.parked}
  if(a.appearance)t.appearance=a.appearance
  if(a.role||a.site)t.role=a.site?'worker':a.role
  if(a.hazard)t.hazard_lights=true
  if(a.blue)t.emergency=true
  if(a.still)t.stationary=true
  if(a.object){
   Object.assign(t,{vx:vx+(a.vd||0)*sin(h),vy:vy-(a.vd||0)*cos(h),height_m:a.ground,vertical_ms:a.vy,spin_rad:a.spin})
   tracks.push(t);continue
  }
  if(a.kind==='person'&&a.walk!=null)t.gait={phase_rad:a.stride,walk:a.walk,pivot:a.pivot,crossing_active:!!a.moving,on_landing:a.landing!=null}
  if(a.longAcc!=null)Object.assign(t,{acc_ms2:a.longAcc,yaw_rads:-a.yawRate,brake_lamps:a.kind==='cyclist'?null:brakeLights(a)})
  tracks.push(t)
  if(a.kind==='person'||a.kind==='cyclist'){
   if(a.crossing&&x>=0&&abs(y)<12&&(!walker||x<walker.x))walker={id,x,y}
   continue
  }
  if(x<2||!box)continue
  const gap=x-front-(box[2]*abs(cos(h))+box[0]*abs(sin(h)))/2
  if(cos(h)>.7&&abs(y)<=1.75&&(!lead||gap<lead.gap_m)){
   const closing=e.v-vx
   lead={id,gap_m:gap,speed_ms:vx,closing_ms:closing,headway_s:e.v>.5&&gap>=0?gap/e.v:null,
    ttc_s:closing>.05&&gap>=0?gap/closing:null}
  }
  if(cos(h)<-.7&&abs(y)<5.5&&(!oncoming||x<oncoming.x))oncoming={id,x,y,closing_ms:e.v-vx}
 }
 return {lead,oncoming,crossing:walker,tracks}
}

function signal(f,r){
 if(!r.approachID)return null
 const s=f.signals?.find(a=>a.s===r.station)
 return {approach:r.approachID,colour:(/\/(west|east)$/.test(r.approachID)?s?.side:s?.state)??null,
  stop_line_gap_m:r.line}
}
export function observed(samples){
 // 10 Hz. Classify what actually happened between +2 and +6 s.
 if(samples.length!==41||samples.some((s,i)=>!s||s.tick!==samples[0].tick+6*i))return {valid:false,reason:'incomplete_band',lat:null,lon:null}
 const avg=a=>a.reduce((n,r)=>n+r.v,0)/a.length
 const start=avg(samples.slice(0,5)),end=avg(samples.slice(-5)),dv=end-start
 const theta=wrap(samples[0].h-samples.at(-1).h)*180/Math.PI
 const ids=new Map()
 for(const s of samples)if(s.follow!=null)ids.set(s.follow,(ids.get(s.follow)||0)+1)
 const follow=[...ids].sort((a,b)=>b[1]-a[1])[0]
 const still=samples.every(s=>abs(s.v)<.5)
 const reverse=samples.some(s=>s.v<-.1)
 const lon=reverse?null:still?'HOLD':end<.5?'STOP':end<2?'CREEP':follow?.[1]>=21?'FOLLOW':dv>=1.5?'ACCELERATE':dv<=-1.5?'DECELERATE':'KEEP'
 const lat=reverse||still?null:abs(theta)>=30?theta>0?'TURN_L':'TURN_R':'LANE_KEEP'
 return {valid:!reverse,reason:reverse?'reverse':null,lat,lon,theta_deg:theta,dv_ms:dv,v_end_ms:end,follow_id:lon==='FOLLOW'?follow[0]:null,
  source:'heading_speed_corridor_proxy',lane_change_valid:false}
}

function snapshot(run,f,r){
 const e=f.ego,w=f.weather??{},nav=f.nav??{},env=context(w,e),actors=actorsAt(run.meta,f)
 const phase=signal(f,r),p=f.result?.plan
 const lead=actors.lead
 const follow=lead&&lead.speed_ms>=2&&lead.headway_s!=null&&lead.headway_s<=3?lead.id:null
 const intent=nav.command==='left'?'TURN_L':nav.command==='right'?'TURN_R':nav.command==='straight'?'FOLLOW_LANE':null
 const sid=String(run.meta.session??run.meta.created??'unknown')
 const offset=f.tick-(run.meta.scheduleOrigin??run.rows[0].tick)
 const row={schema:'taniworld.av/1',sid,k:offset/6,tick:f.tick,t_us:f.t_us??Math.round(f.tick*1e6/60),part:r.part??run.meta.part??1,
  context_5hz:offset%12===0,paths:f.paths??{},source:{build:run.meta.build,mode:run.meta.mode,zone:f.zone??run.meta.zone,model:e.model??'concept',
   assisted:!!run.meta.signalAssist,offline_only:true},
  strategic:{context:env,mission:{start:run.meta.route?.start??null,destination:nav.destination??run.meta.route?.destination??null,
   via:run.meta.route?.via??[],remaining_m:nav.remaining??e.route?.remaining??null,status:nav.status??e.route?.status??null}},
  tactical:{...(nav.lanes?{lanes:nav.lanes}:{}),...(f.encounter?{encounter:f.encounter}:{}),...(f.incidents?{street_events:f.incidents}:{}),command:nav.command??null,instruction:nav.text??null,next:nav.next??null,distance_m:nav.distance??null,intent,
   speed_limit_kmh:nav.limit??null,...(f.site?.signs?{road_messages:f.site.signs.messages.map(({id,type,reason,distance_m,holds,lanes})=>({id,type,cause:reason?.cause??null,distance_m,holds,lanes}))}:{}),signal:phase,yield_to:e.yieldTo??null,lead,oncoming:actors.oncoming,crossing:actors.crossing,
   risk:{nearest:r.nearest,clearance_m:r.clearance,ttc_4s:r.ttc,threat:r.threat,centre_margin_m:r.middle,route_error_m:r.routeError??null},
   cycle_docks:f.cycleDocks?stations.filter(a=>hypot(a.x-e.x,a.z-e.z)<100).map(a=>({id:a.id,xy:point(e.x,e.z,e.h,a.x,a.z),occupied:a.occupied})):[],
   tracks:actors.tracks,guard_count:r.guardCount,guard_events:f.guards??[]},
  operational:{...(e.ride?{suspension:{...e.ride,mode:run.meta.config?.suspension}}:{}),world_body_xzh:[e.x,e.z,e.h],rear_offset_m:rearOffset(e),v_ms:e.v,ax_ms2:e.acc,yaw_right_rad_s:e.yaw,
   ay_right_ms2:e.v*e.yaw,steer_right_rad:e.steer,throttle:e.throttle,brake:e.braking,gear:e.gear,indicator:e.indicator??0,
   indicator_lit:!!e.indicator&&flash(f.tick),wiper_phase:bladeState(f).phase,grip_scale:e.gripScale??null,
   friction:run.meta.config?.friction||null,contacts:f.contacts,impacts:f.impacts??[],event:f.event??null},
  planner:f.result?{tick:f.result.tick,proposal:p?.index,ddc:p?.ddc??null,score:p?.predicted_score,latency_ms:r.latency,
   inference_ms:r.inference,steer:f.result.steer,throttle:f.result.throttle,brake:f.result.brake,camera_brake:p?.cameraBrake?.state??null}:null}
 if(e.parking){
  if(run.meta.config?.rampPhysics)row.operational.grade_accel_ms2=slopeForce(e.parking)
  const q=e.parking,task=run.meta.parking
  Object.assign(row.strategic.context,{setting:'indoor_garage',surface:'sealed_concrete',illumination:'artificial',weather:'sheltered',visibility:'indoor',sun_el_deg_est:null})
  Object.assign(row.strategic.mission,{task:task.task,destination:q.bay,level:task.goal.level+1,status:q.parked?'reached':'positioning'})
  Object.assign(row.tactical,{intent:task.goal.kind==='landing'?'CHANGE_LEVEL':'PARK',command:null,signal:null,
   bay:{id:q.bay,offset_m:q.offset,longitudinal_m:q.long,yaw_error_deg:q.angle,clearance_m:q.clearance,inside_and_stopped:!!q.parked}})
  Object.assign(row.operational,{deck:q.level,elevation_m:q.y,grade_rad:q.grade,bank_rad:q.bank})
 }
 return {row,follow,tick:f.tick,h:e.h,v:e.v}
}

export async function* labelRows(run,{cancelled=()=>false}={}){
 const {rows,meta}=run,origin=meta.scheduleOrigin??rows[0].tick
 const byTick=new Map(rows.map((r,i)=>[r.tick,i]))
 const cache=new Map()
 let page=-1,frames=null
 // Use an independent replay page so export cannot evict the viewer's frame.
 async function at(i){
  if(i==null)return null
  if(!cache.has(i)){
   const r=rows[i]
   if(!run.files&&r.page!==page){frames=await run.readPage(r.page);page=r.page}
   const f=run.files?run.get(i):frames[i-run.pages[page].first]
   cache.set(i,snapshot(run,f,r))
  }
  return cache.get(i)
 }
 const gaps=[0]
 for(let i=1;i<rows.length;i++)gaps.push(gaps[i-1]+Number(rows[i].tick-rows[i-1].tick>60))
 let previous=null
 for(const [i,r] of rows.entries()){
  if((r.tick-origin)%6!==0)continue
  if(cancelled())throw Error('Label export cancelled')
  const {row}=await at(i)
  const checkpoint=t=>{
   const j=byTick.get(r.tick+Math.round(t*60))
   if(j==null||gaps[j]!==gaps[i])return null
   return localPose(r,rows[j])
  }
  row.strategic.horizons_s=horizons
  row.strategic.ck_xyh=horizons.map(checkpoint)
  row.strategic.ck_valid=row.strategic.ck_xyh.map(Boolean)
  const band=[]
  for(let k=1;k<=60;k++){
   const entry=await at(byTick.get(r.tick+6*k))
   if(k>=20)band.push(entry)
  }
  row.tactical.observed_2_6s=observed(band)
  const obs=row.tactical.observed_2_6s
  const checkpoints=row.strategic.ck_xyh.filter(Boolean)
  const future=checkpoints.at(-1),angle=future?future[2]*180/Math.PI:null
  const significant=angle!=null&&abs(angle)>=30
  row.strategic.observed={span_s:horizons.findLast((h,k)=>row.strategic.ck_valid[k])??0,heading_change_deg:angle,
   rotation:!future?null:significant?angle>0?'left':'right':'under_30_deg',source:'last_valid_checkpoint'}
  // A slow cumulative turn or lane drift can look straight in a 4 s window.
  obs.lat_valid=!!obs.lat
  if(obs.lat==='LANE_KEEP'&&(abs(obs.theta_deg)>10||row.tactical.intent?.startsWith('TURN_')||significant||r.middle<0)){
   obs.lat_valid=false
   obs.lat_reason='ambiguous_heading_or_lane'
   obs.lat=null
  }
  const op=row.operational
  op.jerk_ms3=previous&&r.tick-previous.tick===6?(r.a-previous.a)*10:null
  op.path_0_2s=Array.from({length:11},(_,k)=>checkpoint(k/5))
  op.path_valid=op.path_0_2s.every(Boolean)
  previous=r
  cache.delete(i)
  yield row
 }
}
export async function labelFile(run,options={}){
 const batches=[]
 let lines=[],count=0
 for await(const row of labelRows(run,options)){
  lines.push(labelLine(row));count++
  if(lines.length===128){
   batches.push(new Blob(lines));lines=[]
   options.progress?.(count)
   await new Promise(resolve=>setTimeout(resolve,0))
  }
 }
 if(!count)throw Error('No 10 Hz samples available')
 return new Blob([...batches,...lines],{type:'application/x-ndjson'})
}
