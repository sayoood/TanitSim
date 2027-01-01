import {cast,summary,validIncidents,objectKinds,reserved} from './incidents.js'
import {slopeForce} from './grade.js'
import {validRoll} from './axles.js'
import {verifyArc} from './track-check.js'
import {checkAssist} from './signal-assist.js'
import {validateCameraReport} from './camera-check.js'
import {binaryReady,learnWire,stepBody,jpegBytes} from './observation-wire.js'
import {finishJPEGs} from './sync-jpeg.js'
import {zipSync,strToU8} from '../vendor/fflate.js'
import {checkRecordedEngine,checkEngine,stepURL,engines,syncOnly} from './engines.js'
import {since} from './build.js'
import {interval,checkSync} from './cadence.js'
import {checkTrip,checkHit} from './trip-check.js'
import {checkActions,checkLive} from './manual.js'
import {validateWash} from './wipers.js'
import {causes} from './interventions.js'
import {rasterPath,mapPayload} from './raster.js'
import {inspectZip} from './stored.js'
import {trackRecord,checkTracks} from './imprints.js'
import {readRig} from './rig.js'
import {IMAGERS,card,sizes} from './imagers.js'
import {cameraSettings} from './camera-look.js'
import {Kc1,isCalibrated} from './calibrated.js'
import {cameraMatrix,lensModel} from './projection.js'
import {variant,dimensions,isAudi,wheelbase,egoSize} from './catalog.js'
import {boxOf,checkWorld,describeWorld,parkedNow,worldRow} from './site-record.js'
import {validateSensorFiles,pushSensors} from './lidar-files.js'
import {navigation,rad,clamp,DT,crosses,signal,sideSignal} from './sim.js'
export function camera(name='front',yaw=0,right=0,forward=1.28){
 return {name,width:960,height:512,fps:10,fov:92,exposure:1,right,up:1.47,forward,yaw,pitch:-2,roll:0}
}
export const lensPreset={optics:true,auto:true,middleGray:.195,slew:3,cornerK:-.047,sigma:1.04,vignette:.39,veil:.011,noise:.28}
export const cameraRig=()=>refeRig().map(c=>({...c,...lensPreset}))
export const refeRig=()=>[camera('CAM_F0'),camera('CAM_L0',-58,-.87,.67),camera('CAM_R0',58,.87,.67),camera('CAM_B0',180,0,-1.92),camera('CAM_L1',-121,-.87,-.3),camera('CAM_R1',121,.87,-.3)]
// six cameras as in a car of today, each with another real imager (half of their pixels, so that six fit into one recording)
export function imagerRig(){
 const one=(name,preset,yaw,right,forward,fov,o={},k=2)=>{const m=IMAGERS[preset],{width,height}=sizes(m).find(s=>s.k===k),c={...camera(name,yaw,right,forward),...lensPreset,width,height,fov,...o},{limited,...set}=cameraSettings({preset},c);return {...c,...set}}
 return [one('CAM_FRONT_WIDE','imx728',0,0,1.28,120),one('CAM_FRONT_FAR','ar0823',0,.08,1.28,30,{pitch:-.5}),one('CAM_SIDE_LEFT','ox03c10',-75,-.92,.6,100),one('CAM_SIDE_RIGHT','ox03c10',75,.92,.6,100),one('CAM_REAR','ar0233',180,0,-1.92,60),one('CAM_PARK_FRONT','auto4ac',0,0,2.2,150,{up:.62,pitch:-18})]
}
export const c1Rig=()=>[camera('CAM_F0',1,.016,.271),camera('CAM_L0',-55,-.143,.253),camera('CAM_R0',55,.17,.225),camera('CAM_B0',180,-.015,-1.901)].map((c,i)=>({...c,up:[1.499,1.504,1.506,1.45][i],pitch:-1.6,fov:71}))
export function calibrate(c){
 const f=c.width/(2*Math.tan(rad(c.fov)*.5))
 return {...c,...(c.optics?{distortion:lensModel(c)}:{}),...(c.optics&&Object.hasOwn(IMAGERS,c.look?.preset)?{imager:card(IMAGERS[c.look.preset])}:{}),opticalFromRightUpForward:cameraMatrix(c),K:isCalibrated(c)?Kc1():[[f,0,c.width/2],[0,f,c.height/2],[0,0,1]]}
}
export const due=(tick,fps)=>Math.floor(tick*fps/60)>Math.floor((tick-1)*fps/60)
export function observation(sim,frames,cameras){
 const e=sim.ego,{command,text}=navigation(e.s,e)
 return {protocol:'tani.observation/1',...(sim.garage?{parking:garagePacket(sim)}:{}),tick:sim.tick,t_us:Math.round(sim.time*1e6),ego:{vx:e.v,vy:0,ax:e.acc,ay:-e.yaw*e.v,yaw_rate:-e.yaw,...(sim.cfg?.refeMode==='feedback'?{tire_steering_angle:-e.steer}:{}),...(isAudi(e.model)?{wheelbase_m:wheelbase(e)}:{})},navigation:{command,instruction:text,one_hot:['left','straight','right','unknown'].map(k=>+(k===command))},cameras:cameras.map(({maps,...c})=>({...calibrate(c),jpeg:frames[c.name]}))}
}
function garagePacket({garage:{goal,job},ego:e,cfg}){
 const x=goal.x-e.x,z=goal.z-e.z
 return {schema:'tani.parking/1',level:e.parking.level,bay:goal.id,gear:e.gear,action:job.ramp?'ramp':job.reverse?'reverse':'forward',
  ...(cfg?.rampPhysics?{grade_rad:e.parking.grade,gravity_ms2:slopeForce(e.parking)}:{}),
  target:{right_m:x*Math.cos(e.h)+z*Math.sin(e.h),forward_m:x*Math.sin(e.h)-z*Math.cos(e.h),up_m:goal.level*H-e.parking.y,
  yaw_right_rad:Math.atan2(Math.sin(goal.h-e.h),Math.cos(goal.h-e.h)),width_m:goal.w,length_m:goal.l}}
}
export function validateControl(response,tick){
 const good=(v,min)=>Number.isFinite(v)&&v>=min&&v<=1
 if(response?.tick!==tick||!good(response.steer,-1)||!good(response.throttle,0)||!good(response.brake,0))throw Error('Rejected invalid or mismatched response')
 if(response.reverse!==undefined&&typeof response.reverse!=='boolean')throw Error('Invalid gear command')
 return {steer:response.steer,throttle:response.throttle,brake:response.brake,...(response.reverse!==undefined?{reverse:response.reverse}:{})}
}
export class Controller{
 constructor(){this.engine='auto';this.syncTicks=6;this.clear()}
 setIntervalTicks(ticks){
  if(interval(ticks)!==this.syncTicks){this.clear();this.syncTicks=ticks}
 }
 clear(){
  this.abort?.abort();this.abort=null;this.last=null;this.completed=null;this.state='Idle';this.failure=null;this.sent=0;this.replies=0;this.seq=(this.seq||0)+1
 }
 fresh(tick,now=performance.now()){
  const r=this.last
  if(!r||tick<r.tick)return false
  if(r.sync)return tick-r.tick<this.syncTicks
  return tick-r.tick<=24&&now-r.sent<=400
 }
 get(tick){
  const now=performance.now(),p=this.last
  if(this.fresh(tick,now)){
   this.applied={sourceTick:p.tick,ageMs:now-p.sent,sensorAgeMs:now-(p.captureStart??p.sent)}
   return p.control
  }
  this.applied={sourceTick:null,ageMs:null,sensorAgeMs:null}
  return {steer:0,throttle:0,brake:1}
 }
 selectEngine(name){
  stepURL(name)
  if(name!==this.engine){this.clear();this.engine=name}
 }
 async request(packet,origin,policy='live',captureStart=null,assist=null,shared=null){
  if(this.abort)return
  if(syncOnly(this.engine)&&policy!=='sync'){this.clear();this.state='Choose synchronized mode';return}
  this.sent++;this.failure=null
  let stage='transport'
  const binary=binaryReady(),mode=this.engine,seq=this.seq,abort=this.abort=new AbortController(),started=performance.now()
  let sent=started
  const timeout=policy==='live'?400:8000
  const timer=setTimeout(()=>abort.abort(),timeout)
  try{
   if(policy==='sync'&&packet.cameras?.some(c=>typeof c.jpeg!=='string')){
    stage='JPEG encoding'
    packet=await finishJPEGs(packet,abort.signal,binary)
    if(this.seq!==seq)return
    if(abort.signal.aborted)throw Error('Cancelled')
    sent=performance.now()
    if(sent-started>=timeout){stage='deadline';throw Error('Timeout')}
    stage='transport'
   }
   if(assist&&(policy!=='sync'||this.syncTicks!==6||packet.cameras[0].name!=='CAM_F0'))throw Error('Camera brake configuration changed')
   const cancelled=assist?new Promise((_,reject)=>abort.signal.addEventListener('abort',()=>reject(Error('Cancelled')),{once:true})):null
   const {body,type,transport,frames}=stepBody(packet,binary)
   // During synchronous capture the recorder takes ownership of the same
   // four immutable image buffers. Workers already share the JPEG promises.
   if(shared&&frames)for(const [i,f] of frames.entries())shared[packet.cameras[i].name]=f
   const pending=Promise.all([fetch(stepURL(mode),{method:'POST',headers:{'Content-Type':type},body,signal:abort.signal,redirect:'error',credentials:'omit'}),assist?Promise.resolve().then(()=>assist.read(frames?.[0]??decodeURL(packet.cameras[0].jpeg))):null])
   const [res,visual]=await (assist?Promise.race([pending,cancelled]):pending)
   if(this.seq===seq)learnWire(res)
   if(!res.ok){stage='HTTP '+res.status;throw Error('Request rejected')}
   stage='invalid response'
   const result=await (assist?Promise.race([res.json(),cancelled]):res.json()),control=validateControl(result,packet.tick)
   if(result.plan?.name==='REFe P5C C1'&&result.plan.tracker!==(packet.ego?.tire_steering_angle!=null?'arc-ddc-v2':undefined)){
    stage='Restart REFe for the updated tracker';throw Error(stage)
   }
   if(packet.ego?.wheelbase_m!=null&&result.plan?.name==='REFe P5C C1'&&result.plan.wheelbase_m!==packet.ego.wheelbase_m){
    stage='Restart REFe for the Audi wheelbase';throw Error(stage)
   }
   if(this.seq!==seq)return
   checkEngine(mode,result.plan,packet.t_us)
   if(assist){
    const p=result.plan
    if(p?.name!=='REFe P5C C1'||p.tracker!=='arc-ddc-v2'||p.cameraBrake!==undefined||
       !Number.isFinite(p.ddc)||p.ddc<0||p.ddc>1||(p.wheelbase_m??2.8)!==(packet.ego.wheelbase_m??2.8)||
       !Array.isArray(p.trajectory)||p.trajectory.length!==20||p.trajectory.some(a=>
        !Array.isArray(a)||a.length!==3||!a.every(x=>Number.isFinite(x)&&Math.abs(x)<1000)))throw Error('Unexpected base tracker')
    const expected=verifyArc(p.trajectory,packet.ego.vx,p.wheelbase_m??2.8,p.tracker)
    for(const k of Object.keys(expected))if(Math.abs(expected[k]-control[k])>1e-7)throw Error('Inconsistent base tracker')
    if(abort.signal.aborted||performance.now()-started>=timeout){stage='deadline';throw Error('Timeout')}
    const {applied,trace}=assist.apply(visual,packet.ego.vx,{...control},packet.tick)
    Object.assign(control,applied)
    result.plan.cameraBrake=trace
   }
   const received=performance.now()
   if(received-started>timeout){stage='deadline';throw Error('Timeout')}
   this.replies++
   this.last={control,tick:packet.tick,sent,received,transport,wireBytes:frames?body.length:utf8.encode(body).length,jpegWaitMs:sent-started,captureStart:captureStart??sent,sync:policy==='sync',origin,plan:result.plan??null}
   this.state=(mode==='trt-review'?(result.plan.review.triggered?'FP32 reviewed':'FP16 graph'):mode==='auto'?result.plan?.profile||'Connected':engines[mode])+' · '+Math.round(received-sent)+' ms'
   return this.last
  }catch{
   if(this.seq===seq){
    this.failure={tick:packet.tick,reason:abort.signal.aborted?'deadline':stage,elapsedMs:Math.round(performance.now()-started)}
    this.last=null;this.state=stage.startsWith('Restart REFe')?stage:stage==='HTTP 409'?'Engine unavailable':stage==='invalid response'?'Rejected response':'Offline or late'
   }
  }finally{clearTimeout(timer);if(assist&&(this.failure||this.seq!==seq))abort.abort();if(this.seq===seq){this.abort=null;this.completed=packet.tick}}
 }
}
export const decodeURL=jpegBytes
const MB=1024**2
const utf8=new TextEncoder()
const sizeOf=value=>utf8.encode(JSON.stringify(value)).length
async function pack(files,meta){
 if(typeof Worker==='undefined')return new Blob([zipSync({...files,'manifest.json':strToU8(JSON.stringify(meta))},{level:0})],{type:'application/zip'})
 const worker=new Worker(new URL('./archive.js',import.meta.url),{type:'module'})
 try{
  return await new Promise((resolve,reject)=>{
   worker.onmessage=({data})=>data.archive?resolve(data.archive):reject(Error(data.error))
   worker.onerror=event=>reject(Error(event.message||'Archive worker unavailable'))
   worker.postMessage({files,meta},Array.from(new Set(Object.values(files).map(v=>v.buffer))))
  })
 }finally{worker.terminate()}
}
import {laneGuide} from './lane-guide.js'
import {garageZone,tasks,planGarage,H,inspectGarage,validatePace} from './garage.js'
import {checkRide} from './ride.js'
import {outfit} from './pedestrians.js'
export class Recording{
 constructor(sim,rig,mode,parked){
  this.meta={schema:'taniworld/1',...(sim.trip?{route:{...sim.trip.spec}}:{}),created:new Date().toISOString(),zone:sim.zone,config:{...sim.cfg},mode,dt:DT,rig:rig.map(calibrate),origin:sim.tick,frames:[],samples:0,
   ...(sim.cfg.cityScan?{cityConvention:'3DGS City campus88. UCLA-VAIL SidewalkBench ucla_crosswalk, revision 5754b469ee4c5ccd4bb6452cede5a7b007ed5392. Static ID 0, nearest Gaussian centre depth at filtered opacity >= 0.26. Geometry of drivable road is simulated.'}:{}),
   ...(sim.cfg.suspension?{rideConvention:'ego.ride is relative to static sag. Translation up in metres, rotation pitch nose up then roll right side up in radians around a 0.54 m pivot. Rates per second. wheels in metres FL FR RL RR. Apply body pose before the fixed camera mounts.'}:{}),
   contactConvention:'impacts lists new contact onsets through the sample tick. Pose is the rejected body-center pose. For profiled curb and island events, feature and part identify the approximate surfaces and steer is the attempted road-wheel angle in radians. v is the speed before the tick. A repeated hit counts again when the label or actor changes, or after more than 18 ticks between hits.',
   roadCoordinates:'s indexes the main loop, not distance travelled. For an Orchard Circle detour use ego.spur.arm (1 east, 3 west), t in route metres and d right of the lane path. For transverse traffic orbit is a looping path coordinate in metres. Use x,z,h for all participants and meters for trip length.',
   coordinateSystem:'SI. x east, z south, h radians clockwise from north. Camera pose metres right/up/forward, degrees yaw right, pitch up, roll CCW, ideal horizontal FOV. Optical axes right, down, forward. Project normalized X/Z, Y/Z through the rig distortion model when present, then K. Pinhole, radial k1 or Brown-Conrady (k1,k2,p1,p2,k3). Use each K matrix for separate fx and fy and principal point cx,cy in output pixels. Pixel centers start at (0.5,0.5). Optional imaging data per optical sample gives relative EV, target EV and effective gain. JPEG sRGB.',
   wheelConvention:'Optional wheelInputs carries each 60 Hz wheel command since the previous sample. The initial command is included if available. ego.wheel reports normalized driver commands after dead zones and brake override. Steering -1 left, +1 right. Throttle and brake 0..1. state is ready, neutral, missing or focus. angle is estimated handwheel degrees from calibrated travel before dead zone and curve. ego.steer is the integrated road-wheel angle in radians. Device names stay local.',
   wiperConvention:'Optional wash stores the current and previous blade stroke in 60 Hz simulation ticks. An idle blade has a null start. Wipers and refracted water affect the cabin display only. All rig cameras exclude ego geometry.',
   tireConvention:'Optional imprints record 6 s of nearby snow tracks. Each tuple contains track ID (-1 ego), rear axle x and z in centimetres, heading in milliradians and lateral half-track in centimetres. A resetImprints row starts a fresh history.',
   boxConvention:'Metres [width, height, length], local rest-pose AABB at ground footprint centre, including mirrors. Animated limbs may extend outside. Amodal boxes include hidden actors. Elevated traffic uses ground in metres above the road and is excluded from road-level contact tests.',boxes:dimensions,
   variants:Object.fromEntries([['ego',sim.ego.model??'concept'],...(sim.incidents?Object.entries(cast):[]),...[...sim.cars,...sim.people,...(sim.objects||[])].map(a=>[a.id,a.appearance??variant(a.kind,a.id)])]),
   parked:parkedNow(sim,parked).map(({c,id,s})=>({id,s,x:c.position.x,z:c.position.z,h:-c.rotation.y,kind:'car',ground:c.position.y,variant:c.userData.variant}))}
  Object.assign(this.meta,describeWorld(sim))
  if(sim.garage){
   this.meta.parking={schema:'tani.parking/1',...(sim.garage.lanes?{lanes:1}:{}),index:sim.ego.parking.index,goal:sim.garage.goal,task:sim.garage.job.name,levelSpacing:H}
   this.meta.roadCoordinates='Garage X east and Z south in metres. Heading clockwise from north. ego.parking.y is absolute deck height. Use ego.parking.level for deck number. Road s and d are inactive.'
   if(sim.cfg.rampPhysics)this.meta.roadCoordinates+=' Signed speed and odometer follow the incline. Grade is positive uphill. Gravity acts along the vehicle heading.'
  }
  if(rig.some(c=>c.maps)){
   this.meta.mapSamples=0
   this.meta.mapConvention='Each selected camera image has matching depth and instance files. Both are lossless single-channel 16-bit PNGs, top row first. Depth is axial camera Z in centimetres. 0 means no surface and 65535 is saturated. Instance is actor id + 1. Zero is static environment or sky. Use the matched frame for moving and elevated actors and the manifest parked list for parked vehicles. Resolve trackId for respawns. Maps sample the nearest rendered depth-writing surface before camera blur or noise. They exclude effects and the ego car.'
  }
  this.overhead=sizeOf(this.meta)+4096
  this.files=Object.create(null);this.bytes=0;this.queuedBytes=0;this.pending=new Set();this.error=null;this.meterCount=0
 }
 push(sim,weather,prediction,images,maps={}){
  const paths={},rasters={}
  for(const c of this.meta.rig)if(c.maps&&Object.hasOwn(images,c.name)&&!Object.hasOwn(maps,c.name))throw Error('Missing matching maps for JPEG')
  for(const [name,source] of Object.entries(maps)){
   const c=this.meta.rig.find(v=>v.name===name)
   if(!c?.maps||!Object.hasOwn(images,name))throw Error('Missing matching JPEG for map')
   const keys={depth:rasterPath('depth',name,sim.tick),instance:rasterPath('instance',name,sim.tick)}
   rasters[name]=keys;this.meta.mapSamples++
   const estimate=c.width*c.height*4
   this.queuedBytes+=estimate;this.overhead+=202+2*(keys.depth.length+keys.instance.length)
   const task=Promise.resolve(source).then(pair=>{
    for(const plane of ['depth','instance']){
     const raw=pair[plane]
     mapPayload(raw,c.width,c.height)
     this.bytes+=raw.length;this.files[keys[plane]]=raw
    }
   }).catch(err=>{this.error=err}).finally(()=>{this.pending.delete(task);this.queuedBytes-=estimate})
   this.pending.add(task)
  }
  for(const [name,url] of Object.entries(images)){
   const key='cameras/'+name+'/'+String(sim.tick).padStart(9,'0')+'.jpg'
   const save=raw=>{this.files[key]=raw;this.bytes+=raw.length}
   if(url instanceof Uint8Array)save(url)
   else if(typeof url==='string')save(decodeURL(url))
   else{
    const c=this.meta.rig.find(v=>v.name===name),estimate=c.width*c.height*4
    this.queuedBytes+=estimate
    const task=url.then(save).catch(err=>{this.error??=Error(key+' · '+err.message)}).finally(()=>{this.pending.delete(task);this.queuedBytes-=estimate})
    this.pending.add(task)
   }
   paths[name]=key;this.meta.samples++
   this.overhead+=96+2*key.length
  }
  const {tick,time,ego,cars,people,contacts,event,meters,zone}=sim
  const imprints=trackRecord(sim,this.meta.frames.at(-1)?.tick)
  const nav=sim.site?{...navigation(ego.s,ego),lanes:null}:{...navigation(ego.s,ego),lanes:laneGuide(ego)}
  const boxed=list=>list?.map(a=>{const box=boxOf(a);return box?{...a,box}:a})
  const last=this.meta.frames.at(-1)?.tick??(this.meta.part>1?
    tick-[1,2,3].find(k=>{const elapsed=tick-k-this.meta.scheduleOrigin;return elapsed%3===0||this.meta.rig.some(c=>due(elapsed,c.fps))}):tick)
  const guards=sim.interventions?.filter(p=>p.tick>last&&p.tick<=tick)??[]
  const changes=sim.passingEvents?.filter(p=>p.tick>last&&p.tick<=tick)??[]
  const impacts=sim.impacts?.filter(hit=>hit.tick>last&&hit.tick<=tick)??[]
  const start=this.meta.frames.length||this.meta.part>1?last+1:tick
  const actions=sim.actions?.filter(row=>row.tick>=start&&row.tick<=tick)??[]
  const inputs=sim.wheelCommands?.filter(row=>row.tick>=start&&row.tick<=tick)??[]
  this.meta.frames.push(structuredClone({tick,time,...(sim.cfg.cityScan?{cityScan:true}:{}),...(sim.encounter?{encounter:sim.encounter,objects:sim.objects}:{}),...(sim.incidents?{incidents:summary(sim.incidents),objects:sim.objects}:{}),streetEnds:sim.streetEnds,railYards:sim.railYards,courtyards:sim.courtyards,...(sim.orchardFronts?{orchardFronts:true}:{}),...(sim.orchardDetails?{orchardDetails:true}:{}),...(sim.millDetails?{millDetails:true}:{}),...(sim.cfg.repeaters!=null?{repeaters:sim.cfg.repeaters}:{}),...(sim.cfg.cycleDocks!=null?{cycleDocks:sim.cfg.cycleDocks,...(sim.cfg.cycleDocks?{cycleProfile:1}:{})}:{}),...(sim.cfg.flowPaint!=null?{flowPaint:sim.cfg.flowPaint}:{}),...(actions.length?{actions}:{}),...(sim.wash?{wash:sim.wash}:{}),...imprints,...(guards.length?{guards}:{}),...(changes.length?{changes}:{}),...(inputs.length?{wheelInputs:inputs}:{}),...(impacts.length?{impacts}:{}),t_us:Math.round(time*1e6),zone,ego,contacts,event,meters,...worldRow(sim),cars:boxed(cars),people:boxed(people),...(sim.site&&sim.objects?.length?{objects:boxed(sim.objects)}:{}),elevated:sim.elevated,nav,weather,paths,...(Object.keys(rasters).length?{rasters}:{}),prediction:prediction?{tick:prediction.tick,...prediction.control,plan:prediction.plan,origin:prediction.origin}:null,signals:sim.garage||sim.site?[]:crosses.map(s=>({s,state:signal(s,time),side:sideSignal(s,time)}))}))
  // Frames, including dense actor lists, can outweigh the JPEG stream.
  // Reserve some space for the request status and later additions.
  this.overhead+=sizeOf(this.meta.frames.at(-1))+161
 }
 // Clouds and top views arrive a few pictures after their tick.
 sensorFiles(tick,sets){
  if(this.sealed)return
  const frame=this.meta.frames.findLast(f=>f.tick===tick);if(!frame)return
  pushSensors(this,tick,sets,frame)
 }
 accountResult(frame,shadow){
  this.overhead+=sizeOf(frame.result)*(shadow?2:1)+64
 }
 attachMeter(readings){
  const frame=this.meta.frames.at(-1)
  frame.imaging={}
  for(const [name,reading] of Object.entries(readings)){
   let timer
   this.meterCount++
   const timedOut=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Exposure read timeout')),5000)})
   const task=Promise.race([reading,timedOut]).then(state=>{
    frame.imaging[name]=state
    this.overhead+=sizeOf(state)+name.length+24
   }).catch(err=>{this.error=err}).finally(()=>{clearTimeout(timer);this.meterCount--;this.pending.delete(task)})
   this.pending.add(task)
  }
 }
 get size(){return this.overhead+this.bytes}
 get full(){return !!this.error||this.size>=160*MB||this.meta.frames.length>=3600}
 capacity(cams,draining=[]){
  let bytes=this.queuedBytes,meters=this.meterCount
  for(const previous of draining){bytes+=previous.queuedBytes;meters+=previous.meterCount}
  for(const c of cams){bytes+=(c.maps?8:4)*c.width*c.height;if(c.optics)meters++}
  if(meters>256||bytes>128*MB)return 'backlog'
  if(this.meta.samples+2*(this.meta.mapSamples||0)+cams.reduce((n,c)=>n+(c.maps?3:1),0)>65534||this.size+bytes>=224*MB)return 'rotate'
  return 'ready'
 }
 accepts(cams,draining){return this.capacity(cams,draining)==='ready'}
 async zip(reason){
  await Promise.all(this.pending)
  if(this.error)throw this.error
  this.meta.stopReason=reason
  const result=await pack(this.files,this.meta)
  if(result.size>280*MB)throw Error('Archive too large')
  return result
 }
}
const knownLidars=['at128p','ft120','vlp16','vls128','pandar128']
export async function unpack(blob){
 const {meta,files}=await inspectZip(blob)
 validateManifest(meta,files)
 return {meta,files}
}
function validateElevated(list,meta){
 if(!Array.isArray(list)||list.length>32)throw Error('Invalid elevated traffic')
 const ids=new Set(),tracks=new Set()
 for(const a of list){
  if(!a||![a.x,a.z,a.h,a.s,a.d,a.ground,a.v].every(Number.isFinite)||
     a.ground<0||a.ground>100||a.v<0||a.v>100||!Number.isSafeInteger(a.id)||a.id<3000||a.id>=3036||
     !Number.isSafeInteger(a.trackId)||a.trackId%10000!==a.id||a.trackId<500000||a.kind!=='car'||a.elevated!==true||
     !a.variant||a.variant!==variant('car',a.id)||!Object.hasOwn(meta.boxes||{},a.variant)||
     ids.has(a.id)||tracks.has(a.trackId))throw Error('Invalid elevated traffic')
  ids.add(a.id);tracks.add(a.trackId)
 }
}
function sameCalibration(a,b){
 if(typeof b==='number')return Number.isFinite(a)&&Math.abs(b-a)<1e-10
 if(!b||typeof b!=='object')return a===b
 return a&&typeof a==='object'&&Array.isArray(a)===Array.isArray(b)&&Object.keys(a).length===Object.keys(b).length&&
   Object.keys(b).every(key=>Object.hasOwn(a,key)&&sameCalibration(a[key],b[key]))
}
export function validateShadow(meta,f){
 if(meta.mode!=='Manual + shadow'||!(since(meta,20)||meta.driverHz===60))return
 const fail=()=>{throw Error('Invalid shadow response at tick '+f.tick)}
 if(meta.driverHz!==60||!Number.isSafeInteger(meta.scheduleOrigin)||f.tick<meta.scheduleOrigin)fail()
 const sent=(f.tick-meta.scheduleOrigin)%6===0
 if(!sent){
  if(f.request!=null||f.result!=null||f.prediction!=null)fail()
  return
 }
 if(!['received','busy','pendingAtStop','failedOrCancelled'].includes(f.request))fail()
 if(f.request!=='received'){
  if(f.result!=null||f.prediction!=null)fail()
  return
 }
 const r=f.result
 if(!r||r.policy!=='shadow'||!Number.isSafeInteger(r.arrived)||r.arrived<f.tick||
  !Number.isFinite(r.latencyMs)||r.latencyMs<0||r.latencyMs>8000||r.tick!==f.tick||
  r.origin?.x!==f.ego.x||r.origin?.z!==f.ego.z||r.origin?.h!==f.ego.h)fail()
 validateControl(r,f.tick)
 if(!f.prediction||f.prediction.tick!==r.tick||f.prediction.arrived!==r.arrived)fail()
 // Use the canonical received result for all retrospective overlays.
 f.prediction=r
}
export function validateManifest(meta,files){
 if(meta?.schema!=='taniworld/1'||!meta.frames?.length||meta.frames.length>3600||!Array.isArray(meta.rig))throw Error('Invalid manifest')
 validateCameraReport(meta)
 const garage=meta.zone===garageZone
 let layout
 if(garage){
  if(meta.config?.rampPhysics!==undefined&&typeof meta.config.rampPhysics!=='boolean')throw Error('Invalid ramp physics')
  const i=meta.parking?.index
  if(!Number.isInteger(i)||!tasks[i]||i!==(meta.config?.parkingTask??0)||meta.parking.schema!=='tani.parking/1')throw Error('Invalid parking task')
  if(meta.parking.lanes!==undefined&&meta.parking.lanes!==1||since(meta,97)&&meta.parking.lanes!==1)throw Error('Invalid garage profile')
  validatePace(meta.config,tasks[i])
  const m=meta.config?.rampStart
  if(m!==undefined&&(!Number.isFinite(m)||m<0||m>34||(!tasks[i].ramp&&m!==0)))throw Error('Invalid ramp start')
  layout=planGarage(i,meta.parking.lanes??0)
  const target=layout.goal
  if(meta.parking.levelSpacing!==H||meta.parking.task!==tasks[i].name)throw Error('Invalid garage description')
  if(Object.keys(target).some(k=>meta.parking.goal?.[k]!==target[k]))throw Error('Invalid parking target')
 }else if(meta.parking!==undefined)throw Error('Unexpected garage')
 if(meta.config?.cityScan!==undefined&&typeof meta.config.cityScan!=='boolean')throw Error('Invalid 3DGS setting')
 if(meta.config?.suspension!==undefined&&![0,1,2].includes(meta.config.suspension))throw Error('Invalid suspension mode')
 if(meta.config?.cycleDocks!==undefined&&(typeof meta.config.cycleDocks!=='boolean'||meta.config.cycleDocks&&meta.config.walkways===false))throw Error('Invalid bike sharing layout')
 if(meta.config?.smoothTraffic!==undefined&&typeof meta.config.smoothTraffic!=='boolean')throw Error('Invalid traffic response')
 if(meta.config?.flowPaint!==undefined&&typeof meta.config.flowPaint!=='boolean')throw Error('Invalid Promenade markings')
 if(meta.config?.marketTires!==undefined&&typeof meta.config.marketTires!=='boolean')throw Error('Invalid Q4 curb setting')
 if(meta?.config?.refeMode!=null&&!['feedback','original'].includes(meta.config.refeMode))throw Error('Invalid REFe control')
 if(meta?.config?.repeaters!=null&&typeof meta.config.repeaters!=='boolean')throw Error('Invalid signal layout')
 if(meta?.config?.egoModel!=null&&!['a6','avant','q4','concept'].includes(meta.config.egoModel))throw Error('Unknown ego vehicle')
 if(isAudi(meta?.config?.egoModel)||isAudi(meta?.variants?.ego)){
  const model=meta.config?.egoModel
  if(meta.variants?.ego!==model||!isAudi(model)||(model!=='a6'&&meta.build!=null&&!since(meta,53))||meta.config?.curbMode!=='profile'||
     JSON.stringify(meta.boxes?.[model])!==JSON.stringify(dimensions[model]))throw Error('Invalid A6 specification')
 }
 if(since(meta,50)&&(typeof meta.windscreen!=='boolean'||meta.windscreen&&!meta.sideLighting))throw Error('Missing or inconsistent windshield option')
 if(since(meta,49)&&typeof meta.crossLight!=='boolean')throw Error('Missing crossing light option')
 if(since(meta,48)&&(typeof meta.sideLighting!=='boolean'||meta.sideLighting&&!meta.streetReflections))throw Error('Missing or inconsistent side lighting option')
 if(since(meta,47)&&typeof meta.lensGlare!=='boolean')throw Error('Missing headlight glare option')
 if(since(meta,46)&&typeof meta.streetReflections!=='boolean')throw Error('Missing vehicle reflection option')
 if(since(meta,52)&&typeof meta.amberSignals!=='boolean')throw Error('Missing signal housing option')
 if(since(meta,84)&&typeof meta.tyreSpray!=='boolean')throw Error('Missing tyre spray option')
 if(since(meta,81)&&typeof meta.roadWeather!=='boolean')throw Error('Missing road weather option')
 if(since(meta,110)&&typeof meta.photo!=='boolean')throw Error('Missing photographic image option')
 if(since(meta,110)&&typeof meta.sodium!=='boolean')throw Error('Missing street lamp option')
 if(since(meta,121)&&typeof meta.landLight!=='boolean')throw Error('Missing outdoor light option')
 if(![undefined,0,1,2].includes(meta.config?.incidents))throw Error('Invalid street event setting')
 if(since(meta,69)&&meta.rollingWheels!==true)throw Error('Missing wheel motion')
 if(since(meta,86)&&typeof meta.rearOptics!=='boolean')throw Error('Missing rear optics option')
 if(since(meta,68)&&meta.frontOptics!==true)throw Error('Missing front optics')
 if(since(meta,66)&&meta.fittedTrim!==true)throw Error('Missing fitted trim')
 if((since(meta,65)||Object.hasOwn(meta,'roadFilm'))&&(![0,1,2].includes(meta.roadFilm)||meta.roadFilm&&!meta.coachwork))throw Error('Missing or inconsistent road film')
 if(since(meta,64)&&typeof meta.coachwork!=='boolean')throw Error('Missing traffic vehicle finish')
 if(since(meta,52)&&typeof meta.unmarked!=='boolean')throw Error('Missing Stone Lane marking option')
 const mu=meta.config?.friction
 if(mu!==undefined&&mu!==0&&!(Number.isFinite(mu)&&mu>=.1&&mu<=1.2))throw Error('Invalid tire grip configuration')
 if(since(meta,41)&&typeof meta.orchardWear!=='boolean')throw Error('Missing Orchard surface option')
 if(since(meta,20)&&['Manual','Manual + shadow'].includes(meta.mode)&&meta.driverHz!==60)throw Error('Missing driver clock')
 checkTrip(meta)
 const rig=readRig(meta),names=new Set(rig.map(c=>c.name))
 if(meta.boxes&&Object.values(meta.boxes).some(a=>!Array.isArray(a)||a.length!==3||!a.every(x=>Number.isFinite(x)&&x>0&&x<80)))throw Error('Invalid actor bounds')
 if(meta.parked!=null&&(!Array.isArray(meta.parked)||meta.parked.length>2000||!meta.parked.every(a=>a&&[a.x,a.z,a.h,a.id].every(Number.isFinite))))throw Error('Invalid parked vehicles')
 // Derive the lens parameters from the bounded rig. A file cannot
 // introduce a different or unbounded warp into the overlay.
 const fixed=rig.some(isCalibrated),mapped=rig.some(c=>c.maps)
 const canonical=rig.map(calibrate)
 if(fixed){
  if(meta.dt!==DT)throw Error('Invalid calibrated clock')
  for(const [i,c] of canonical.entries())if(isCalibrated(c)){
   for(const k of ['K','distortion','opticalFromRightUpForward'])if(!sameCalibration(meta.rig[i][k],c[k]))throw Error('Contradictory '+c.name+' '+k)
  }
 }
 meta.rig=canonical
 let count=0,mapCount=0,tick=-1,previousTime=-Infinity
 const cameraByName=new Map(rig.map(c=>[c.name,c]))
 for(const [frameIdx,f] of meta.frames.entries()){
  checkRide(meta.config,f.ego?.ride)
  if(garage){
   const p=f.ego?.parking
   if(!p||p.lanes!==meta.parking.lanes||p.index!==meta.parking.index||f.zone!==garageZone||p.bay!==meta.parking.goal.id||![0,1].includes(p.parked)||
     ![p.y,p.grade,p.bank,p.distance,p.offset,p.angle,p.long,p.clearance].every(Number.isFinite)||p.level!==1+Math.round(p.y/H)||p.y<0||p.y>2*H)throw Error('Invalid parking frame')
   if(!Array.isArray(f.cars)||!Array.isArray(f.people)||f.cars.length!==layout.cars.length||f.people.length!==layout.people.length||
     layout.cars.some((b,i)=>['id','kind','level','ground','h','x','z','w','l','v'].some(k=>b[k]!==f.cars[i]?.[k]))||
     layout.people.some((b,i)=>['id','kind','level','ground','h','z','w','l'].some(k=>b[k]!==f.people[i]?.[k])))throw Error('Invalid garage occupants')
   const actual=inspectGarage({...f,garage:layout},f.ego).parking
   if(!actual||Object.keys(actual).some(k=>typeof actual[k]==='number'&&Math.abs(p[k]-actual[k])>1e-6))throw Error('Invalid parking measurements')
  }else if(f.ego?.parking!==undefined)throw Error('Unexpected parking frame')
  checkWorld(meta,f)
  if(f.nav?.lanes!==undefined&&!f.site){
   const lane=laneGuide(f.ego),stored=f.nav.lanes
   if(lane===null?stored!==null:!stored||Object.keys(stored).length!==Object.keys(lane).length||Object.keys(lane).some(k=>lane[k]!==stored[k]))throw Error('Incorrect lane guidance')
  }
  if((f.cityScan!==undefined&&typeof f.cityScan!=='boolean')||(meta.config?.cityScan===true)!==(f.cityScan===true))throw Error('Inconsistent 3DGS scene')
  if(!Number.isSafeInteger(f.tick)||f.tick<=tick||!Number.isFinite(f.ego?.s)||!Array.isArray(f.cars)||!Array.isArray(f.people)||!f.weather||!f.paths)throw Error('Invalid frame data')
  if((meta.config?.refeMode==='feedback')!==!!f.ego.junctionsOnly)throw Error('Incorrect driving command mode')
  if(since(meta,62)&&f.cycleProfile!==(meta.config?.cycleDocks?1:undefined))throw Error('Inconsistent bike sharing profile')
  if(f.cycleDocks!==meta.config?.cycleDocks)throw Error('Inconsistent bike sharing layout')
  if(f.flowPaint!==meta.config?.flowPaint)throw Error('Inconsistent Promenade markings')
  if(f.repeaters!==meta.config?.repeaters)throw Error('Inconsistent signal layout')
  checkRecordedEngine(meta,f,validateControl)
  for(const plan of [f.result?.plan,f.prediction?.plan]){
   const oldSupport=!since(meta,54)&&plan?.tracker==='support-2m'
   const tracker=meta.config?.refeMode==='feedback'?(since(meta,56)?'arc-ddc-v2':'arc-ddc-v1'):oldSupport?'support-2m':undefined
   if(plan?.name==='REFe P5C C1'&&plan.tracker!==tracker)throw Error('Incorrect REFe tracker')
   if((plan?.tracker==='arc-ddc-v1'||plan?.tracker==='arc-ddc-v2')&&(!Number.isFinite(plan.ddc)||plan.ddc<0||plan.ddc>1))throw Error('Invalid DDC score')
   if(plan?.name==='REFe P5C C1'&&((plan.wheelbase_m??2.8)!==wheelbase(f.ego)))throw Error('Incorrect tracker wheelbase')
  }
  if(!Number.isFinite(f.time)||f.time<=previousTime)throw Error('Invalid frame time')
  if(fixed&&(Math.abs(f.time-f.tick*DT)>1e-9||f.t_us!==Math.round(f.tick*DT*1e6)))throw Error('Inconsistent calibrated timestamp')
  previousTime=f.time
  tick=f.tick
  if((f.ego.model??'concept')!==(meta.config?.egoModel??'concept'))throw Error('Inconsistent ego vehicle')
  if(since(meta,71)&&f.railYards!==true)throw Error('Missing railway portals')
  if(since(meta,78)?f.courtyards!==true:f.courtyards!=null&&typeof f.courtyards!=='boolean')throw Error('Inconsistent Stone Lane version')
  if((since(meta,103)&&!garage)?f.orchardFronts!==true:f.orchardFronts!=null&&typeof f.orchardFronts!=='boolean')throw Error('Inconsistent Orchard Circle version')
  if((since(meta,107)&&!garage)?f.orchardDetails!==true:f.orchardDetails!=null&&typeof f.orchardDetails!=='boolean')throw Error('Inconsistent Orchard edge version')
  if((since(meta,108)&&!garage)?f.millDetails!==true:f.millDetails!=null&&typeof f.millDetails!=='boolean')throw Error('Inconsistent mill version')
  if(since(meta,69)&&f.streetEnds!==true)throw Error('Missing side street boundaries')
  if(f.weather.rollingWheels!==meta.rollingWheels||Object.hasOwn(f.weather,'rollingWheels')&&typeof f.weather.rollingWheels!=='boolean'||meta.rollingWheels&&f.cars.some(a=>a?.kind==='car'&&!validRoll(a)))throw Error('Invalid wheel motion')
  if(f.weather.rearOptics!==meta.rearOptics||Object.hasOwn(f.weather,'rearOptics')&&typeof f.weather.rearOptics!=='boolean')throw Error('Invalid rear optics option')
  if(f.weather.frontOptics!==meta.frontOptics||Object.hasOwn(f.weather,'frontOptics')&&typeof f.weather.frontOptics!=='boolean')throw Error('Invalid front optics')
  if(f.weather.fittedTrim!==meta.fittedTrim||Object.hasOwn(f.weather,'fittedTrim')&&typeof f.weather.fittedTrim!=='boolean')throw Error('Invalid fitted trim')
  if(f.weather.roadFilm!==meta.roadFilm)throw Error('Invalid road film')
  if(f.weather.coachwork!==meta.coachwork||Object.hasOwn(f.weather,'coachwork')&&typeof f.weather.coachwork!=='boolean')throw Error('Invalid vehicle finish')
  if(f.weather.windscreen!==meta.windscreen||Object.hasOwn(f.weather,'windscreen')&&typeof f.weather.windscreen!=='boolean')throw Error('Invalid windshield option')
  if(f.weather.crossLight!==meta.crossLight||Object.hasOwn(f.weather,'crossLight')&&typeof f.weather.crossLight!=='boolean')throw Error('Invalid crossing light option')
  if(f.weather.sideLighting!==meta.sideLighting||Object.hasOwn(f.weather,'sideLighting')&&typeof f.weather.sideLighting!=='boolean')throw Error('Invalid side lighting option')
  if(f.weather.lensGlare!==meta.lensGlare||Object.hasOwn(f.weather,'lensGlare')&&typeof f.weather.lensGlare!=='boolean')throw Error('Invalid headlight glare option')
  if(f.weather.streetReflections!==meta.streetReflections||Object.hasOwn(f.weather,'streetReflections')&&typeof f.weather.streetReflections!=='boolean')throw Error('Invalid vehicle reflection option')
  if(f.weather.amberSignals!==meta.amberSignals||Object.hasOwn(f.weather,'amberSignals')&&typeof f.weather.amberSignals!=='boolean')throw Error('Invalid signal housing option')
  if(f.weather.unmarked!==meta.unmarked||Object.hasOwn(f.weather,'unmarked')&&typeof f.weather.unmarked!=='boolean')throw Error('Invalid Stone Lane marking option')
  if(f.weather.tyreSpray!==meta.tyreSpray||Object.hasOwn(f.weather,'tyreSpray')&&typeof f.weather.tyreSpray!=='boolean')throw Error('Invalid tyre spray option')
  if(f.weather.photo!==meta.photo||Object.hasOwn(f.weather,'photo')&&typeof f.weather.photo!=='boolean')throw Error('Invalid photographic image option')
  if(f.weather.landLight!==meta.landLight||Object.hasOwn(f.weather,'landLight')&&typeof f.weather.landLight!=='boolean')throw Error('Invalid outdoor light option')
  if(f.weather.sodium!==meta.sodium||Object.hasOwn(f.weather,'sodium')&&typeof f.weather.sodium!=='boolean')throw Error('Invalid street lamp option')
  if(f.weather.roadWeather!==meta.roadWeather||Object.hasOwn(f.weather,'roadWeather')&&typeof f.weather.roadWeather!=='boolean')throw Error('Invalid road weather option')
  if(f.weather.orchardWear!==meta.orchardWear||Object.hasOwn(f.weather,'orchardWear')&&typeof f.weather.orchardWear!=='boolean')throw Error('Invalid Orchard surface option')
  if(![f.ego.x,f.ego.z,f.ego.h,f.ego.v,f.weather.hour??0].every(Number.isFinite)||f.cars.length+f.people.length>1000)throw Error('Invalid pose')
  checkTracks(f)
  validateWash(f,meta.frames[frameIdx-1])
  checkActions(f,meta.frames[frameIdx-1],meta)
  validateShadow(meta,f)
  if('elevated' in f)validateElevated(f.elevated,meta)
  if(f.ego.spur!=null&&(![1,3].includes(f.ego.spur.arm)||![f.ego.spur.t,f.ego.spur.d].every(Number.isFinite)||Math.abs(f.ego.spur.t)>1500))throw Error('Invalid detour pose')
  if(f.cars.some(a=>a?.orbit!=null&&(!Number.isFinite(a.orbit)||a.orbit<0||a.orbit>1000)))throw Error('Invalid roundabout vehicle')
  if(f.signals!=null&&(!Array.isArray(f.signals)||f.signals.some(a=>!Number.isFinite(a?.s))))throw Error('Invalid signal data')
  if(![...f.cars,...f.people].every(a=>a&&[a.x,a.z,a.h,a.id].every(Number.isFinite)))throw Error('Invalid actor')
  for(const a of [...f.people,...f.cars]){
   if((a.appearance!=null||outfit.has(meta.variants?.[a.id]))&&
    (a.kind!=='person'||!outfit.has(a.appearance)||a.appearance!==meta.variants?.[a.id]))throw Error('Invalid pedestrian appearance')
   if(!since(meta,63))continue
   for(const k of ['stride','walk','pivot','settle','longAcc','yawRate','pedal','lean','lamps','driveAcc'])if(k in a&&!Number.isFinite(a[k]))throw Error('Invalid motion')
   for(const k of ['plantA','plantB'])if(k in a&&(!Array.isArray(a[k])||![3,6].includes(a[k].length)||!a[k].every(Number.isFinite)))throw Error('Invalid foot contact')
  }
  if((!!meta.config?.incidents&&!garage)!==(f.incidents!==undefined)||f.incidents!==undefined&&!validIncidents(f.incidents))throw Error('Invalid street events')
  if(f.objects!=null&&f.site){if(!Array.isArray(f.objects)||f.objects.length>400||!f.objects.every(a=>[a.x,a.z,a.h,a.id].every(Number.isFinite)))throw Error('Invalid objects')}
  else if(f.objects!=null){
   const added=a=>meta.augment?.render?.objectsAdded>0&&a?.id>=9100&&a.id<=9199&&['cone','chicane'].includes(a.kind)
   if(!Array.isArray(f.objects)||f.objects.length>20||!f.encounter&&!f.incidents&&!f.objects.every(added)||
       !f.objects.every(a=>a?.object===true&&(added(a)||['football','wheel','roll','chicane'].includes(a.kind)&&!!f.encounter&&a.id>=8820&&a.id<=8872||
         !!f.incidents&&objectKinds.includes(a.kind)&&a.id>=reserved[0]&&a.id<=reserved[1])&&
        a.variant===variant(a.kind,a.id)&&Number.isInteger(a.id)&&
        [a.x,a.z,a.h,a.s,a.d,a.ground,a.spin,a.v,a.vd,a.vy].every(Number.isFinite)))throw Error('Invalid encounter object')
  }
  if(mapped){
   const ids=new Set()
   for(const a of [...f.cars,...f.people,...(f.objects||[]),...(f.elevated||[]),...(meta.parked||[]).filter(p=>!f.cars.some(c=>c.kerb&&c.id===p.id))]){
    if(!Number.isInteger(a.id)||a.id<0||a.id>65533||ids.has(a.id))throw Error('Ambiguous actor ID in annotated recording')
    if(a.trackId!=null&&!Number.isSafeInteger(a.trackId))throw Error('Invalid actor track')
    ids.add(a.id)
   }
  }
  if(f.wheelInputs!=null){
   if(!Array.isArray(f.wheelInputs)||f.wheelInputs.length>3)throw Error('Invalid wheel stream')
   let t=Math.max(f.tick-3,frameIdx?meta.frames[frameIdx-1].tick:meta.part>1?-1:f.tick-1)
   for(const cmd of f.wheelInputs){
    if(!Number.isSafeInteger(cmd?.tick)||cmd.tick<=t||cmd.tick>f.tick)throw Error('Invalid wheel timestamp')
    t=cmd.tick
   }
   const latest=f.wheelInputs.at(-1)
   if(latest?.tick===f.tick&&['state','angle','throttle','brake','steer'].some(k=>latest[k]!==f.ego.wheel?.[k]))
    throw Error('Contradictory wheel input')
  }
  for(const entry of [f.ego?.wheel,...(f.wheelInputs??[])]){
   if(entry==null)continue
   const {steer,throttle,brake,state}=entry
   if(entry.angle!=null&&(!Number.isFinite(entry.angle)||Math.abs(entry.angle)>1260))throw Error('Invalid wheel angle')
   if(![steer,throttle,brake].every(Number.isFinite)||Math.abs(steer)>1||throttle<0||throttle>1||brake<0||brake>1||
      !['ready','neutral','missing','focus'].includes(state)||state!=='ready'&&(steer!==0||throttle!==0||brake!==1))throw Error('Invalid wheel command')
  }
  if(f.guards!=null){
   if(!Array.isArray(f.guards)||f.guards.length>1024)throw Error('Invalid traffic interventions')
   let prior=frameIdx?meta.frames[frameIdx-1].tick+1:f.tick-2
   for(const g of f.guards){
    if(!g||!Number.isSafeInteger(g.tick)||g.tick<prior||g.tick>tick||g.tick<f.tick-2||
       !Number.isSafeInteger(g.actor)||g.blocker!=null&&!Number.isSafeInteger(g.blocker)||
       !causes.includes(g.reason)||![g.x,g.z,g.h,g.before,g.after].every(Number.isFinite)||
       g.before<=g.after||g.after<0||g.before>100)throw Error('Invalid traffic intervention')
    prior=g.tick
   }
  }
  if(f.changes!=null){
   if(!Array.isArray(f.changes)||f.changes.length>128)throw Error('Invalid lane changes')
   let prior=frameIdx?meta.frames[frameIdx-1].tick+1:f.tick-2
   for(const p of f.changes){
    if(!p||!Number.isSafeInteger(p.tick)||p.tick<prior||p.tick>tick||p.tick<f.tick-2||
       !['signal','commit','cancel','complete'].includes(p.type)||![0,1].includes(p.to)||p.from!==1-p.to||
       !Number.isSafeInteger(p.actor)||!f.cars.some(a=>a.id===p.actor)||![p.s,p.d,p.v].every(Number.isFinite)||
       p.veto!=null&&!['','leader','follower','reserved','no pass','return gap','source','closing'].includes(p.veto)||
       ['rearGap','frontGap','gain','rearAfter','lead','targetLead','follower'].some(k=>p[k]!=null&&!Number.isFinite(p[k])))throw Error('Invalid passing decision')
    prior=p.tick
   }
  }
  if(f.impacts!=null){
   if(!Array.isArray(f.impacts)||f.impacts.length>3)throw Error('Invalid contact log')
   let prior=Math.max(f.tick-3,meta.frames[0]===f?-1:meta.frames[frameIdx-1].tick)
   for(const hit of f.impacts){
    checkHit(hit,prior,f.tick)
    prior=hit.tick
   }
  }
  if('imaging' in f){
   if(!f.imaging||typeof f.imaging!=='object'||Array.isArray(f.imaging))throw Error('Invalid exposure metadata')
   for(const [name,m] of Object.entries(f.imaging)){
    if(!Object.hasOwn(f.paths,name)||!Number.isFinite(m?.gain)||m.gain<=0||!Number.isFinite(m.ev)||!Number.isFinite(m.targetEV))throw Error('Invalid exposure metadata')
   }
  }
  if('rasters' in f&&(!f.rasters||Array.isArray(f.rasters)||typeof f.rasters!=='object'||Object.keys(f.rasters).some(name=>!Object.hasOwn(f.paths,name))))throw Error('Invalid map sample')
  for(const [name,k] of Object.entries(f.paths)){
   if(!names.has(name)||k!=='cameras/'+name+'/'+String(tick).padStart(9,'0')+'.jpg')throw Error('Wrong camera or tick')
   if(typeof k!=='string'||!k.startsWith('cameras/')||!files[k]?.length)throw Error('Missing sensor image')
   const c=cameraByName.get(name),pair=f.rasters?.[name]
   if(!!c.maps!==!!pair||(!c.maps&&Object.hasOwn(f.rasters||{},name)))throw Error('Map schedule mismatch')
   if(c.maps){
    if(Object.keys(pair).length!==2)throw Error('Expected a depth and an instance map')
    for(const plane of ['depth','instance']){
     const path=rasterPath(plane,name,tick)
     if(pair[plane]!==path||!files[path]?.length)throw Error('Wrong map, camera or tick')
     mapPayload(files[path],c.width,c.height,true)
    }
    mapCount++
   }
   count++
  }
 }
 if(mapCount!==(meta.mapSamples??0))throw Error('Map count mismatch')
 const sensorFiles=validateSensorFiles(meta,files,knownLidars)
 if(count+sensorFiles+mapCount*2!==Object.keys(files).length-1||count!==meta.samples)throw Error('Image count mismatch')
 checkLive(meta,meta.frames)
 checkSync(meta,meta.frames)
 checkAssist(meta,egoSize(meta.frames[0].ego)[2]/2)
 return meta
}
const open=()=>new Promise((resolve,reject)=>{
 const req=indexedDB.open('TaniWorld',1)
 req.onupgradeneeded=()=>req.result.createObjectStore('runs',{keyPath:'id'})
 req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)
})
export async function db(method,arg){
 const conn=await open()
 return new Promise((resolve,reject)=>{
  const tx=conn.transaction('runs',method.startsWith('get')?'readonly':'readwrite')
  const req=tx.objectStore('runs')[method](arg)
  tx.oncomplete=()=>{conn.close();resolve(req.result)}
  tx.onabort=()=>{conn.close();reject(tx.error)}
 })
}
export function download(run){
 const a=document.createElement('a');a.href=URL.createObjectURL(run.blob)
 a.download='TaniWorld-'+run.id+'.zip';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}

