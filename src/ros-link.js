// ROS 2 link of the simulator. Works the same in the page and in the headless Node core (no DOM, no three).
// The simulator encodes ROS 2 messages (CDR) itself and sends them as binary frames to a small bridge process that publishes
// them as real ROS 2 topics (ros2/tani_ros2/bridge.py), and the other way round for commands. The same bytes go to MCAP files.
//
//   const link=createRosLink({transport,mode:'lockstep',period:6,rig,cameras,clouds,lidars,recorder})
//   await link.open(sim)            // announces topics, publishes tick 0
//   loop: if(link.canStep()){ step(sim,link.command(sim)); link.afterStep(sim) }
// Lockstep: after the step that makes sim.tick a multiple of `period` the link publishes and then waits for a command that answers it.
import {encode,schemaText,stamp as stampOf} from './ros-messages.js'
import {McapWriter} from './mcap.js'
import {basePose,staticTransforms,odomMessage,stateMessage,twistMessage,imuMessage,fixMessage,objectsMessage,lightsMessage,routeMessage,pointCloudMessage,cameraInfo,
 newCommand,applyAckermann,applyTwist,applyPedals,toDrive,safeStop,FRAMES} from './ros-frames.js'
import {decode} from './ros-messages.js'
import {at,crosses,signal,DT} from './sim.js'
const NS_PER_TICK=1e9/60
export const nsOf=tick=>Math.round(tick*NS_PER_TICK)
export const defaults={mode:'lockstep',period:1,control:true,timeoutMs:500,waitMs:0,
 // ticks between two messages. 1 = every simulation tick (60 Hz).
 rates:{clock:1,tf:1,odom:1,state:1,twist:1,imu:1,gps:1,objects:6,lights:6,route:60,status:60},
 topics:{clock:true,tf:true,odom:true,state:true,twist:true,imu:true,gps:true,objects:true,lights:true,route:true,status:true,camera:true,lidar:true}}
const qos={reliable:'reliable',sensor:'sensor',latched:'latched'}
const group=(name,type,q,key)=>({name,type,qos:q,key})
export function topicTable(rig=[],lidars=[],wall=false,signs=false){
 const t=[
  group('/clock','rosgraph_msgs/msg/Clock','reliable','clock'),
  group('/tf','tf2_msgs/msg/TFMessage','reliable','tf'),
  group('/tf_static','tf2_msgs/msg/TFMessage','latched','tf_static'),
  group('/odom','nav_msgs/msg/Odometry','reliable','odom'),
  group('/vehicle/state','ackermann_msgs/msg/AckermannDriveStamped','reliable','state'),
  group('/vehicle/twist','geometry_msgs/msg/TwistStamped','reliable','twist'),
  group('/imu/data','sensor_msgs/msg/Imu','sensor','imu'),
  group('/gps/fix','sensor_msgs/msg/NavSatFix','sensor','gps'),
  group('/tani/objects','vision_msgs/msg/Detection3DArray','reliable','objects'),
  group('/tani/traffic_lights','vision_msgs/msg/Detection3DArray','reliable','lights'),
  group('/tani/route','nav_msgs/msg/Path','latched','route'),
  group('/tani/status','std_msgs/msg/String','latched','status')
 ]
 // Electronic signs and hazard messages of the large map, JSON with the fields of docs/iteration-120.md.
 if(signs)t.push(group('/tani/road_messages','std_msgs/msg/String','reliable','messages'))
 if(wall)t.push(group('/tani/wall','std_msgs/msg/String','reliable','wall'))
 for(const c of rig){
  t.push(group('/camera/'+c.name+'/image_raw/compressed','sensor_msgs/msg/CompressedImage','sensor','camera'))
  t.push(group('/camera/'+c.name+'/camera_info','sensor_msgs/msg/CameraInfo','sensor','camera'))
 }
 for(const l of lidars)t.push(group('/lidar/'+l.id+'/points','sensor_msgs/msg/PointCloud2','reliable','lidar'))
 t.forEach((x,i)=>x.id=i+1)
 return t
}
export const subscriptions=[
 {id:1,name:'/tani/cmd/ackermann',type:'ackermann_msgs/msg/AckermannDriveStamped'},
 {id:2,name:'/tani/cmd/twist',type:'geometry_msgs/msg/Twist'},
 {id:3,name:'/tani/cmd/pedals',type:'geometry_msgs/msg/Vector3'}
]
// ------------------------------------------------------------------------------------------ MCAP recorder
export function createRecorder(sink){
 const w=new McapWriter(sink),channels=new Map()
 return {
  write(name,type,bytes,ns){
   let c=channels.get(name)
   if(!c){c=w.channel(name,type,schemaText(type));channels.set(name,c)}
   w.message(c,ns,bytes)
  },
  close(){return w.close()},
  get bytes(){return w.pos},get messages(){return Number(w.total)}
 }
}
// ------------------------------------------------------------------------------------------ transports
// A transport: {send(id,bytes), text(obj), onFrame(cb(id,bytes)), onText(cb(obj)), ready:Promise, close()}.
// WebSocket client for the browser and for Node 22+, which has WebSocket as a global.
export function webSocketTransport(url,{WebSocketClass=globalThis.WebSocket}={}){
 const ws=new WebSocketClass(url)
 ws.binaryType='arraybuffer'
 let frame=()=>{},text=()=>{},closed=()=>{}
 const ready=new Promise((ok,fail)=>{ws.onopen=()=>ok();ws.onerror=()=>fail(Error('Cannot connect to the ROS 2 bridge at '+url))})
 ws.onmessage=e=>{
  if(typeof e.data==='string'){try{text(JSON.parse(e.data))}catch{}}
  else{const u=new Uint8Array(e.data);frame(u[0]|u[1]<<8,u.subarray(2))}
 }
 ws.onclose=()=>closed()
 return {
  ready,
  send(id,bytes){
   if(ws.readyState!==1)return false
   const m=new Uint8Array(bytes.length+2);m[0]=id&255;m[1]=id>>8;m.set(bytes,2);ws.send(m);return true
  },
  text(o){if(ws.readyState===1)ws.send(JSON.stringify(o))},
  onFrame(cb){frame=cb},onText(cb){text=cb},onClose(cb){closed=cb},
  get buffered(){return ws.bufferedAmount},
  close(){try{ws.close()}catch{}}
 }
}
// Two linked transports in one process, for tests: what one sends the other receives (in a later microtask, like a socket).
export function loopbackPair(){
 const mk=()=>({sent:[],ready:Promise.resolve(),onClose(){},close(){}})
 const a=mk(),b=mk()
 const wrap=(me,you)=>{
  let cb=()=>{},fcb=()=>{}
  me.onText=f=>{cb=f};me.onFrame=f=>{fcb=f}
  me.deliver=j=>cb(j);me.deliverFrame=(id,c)=>fcb(id,c)
  me.text=o=>{const j=JSON.parse(JSON.stringify(o));queueMicrotask(()=>you.deliver(j))}
  me.send=(id,bytes)=>{me.sent.push([id,bytes]);const c=bytes.slice();queueMicrotask(()=>you.deliverFrame(id,c));return true}
 }
 wrap(a,b);wrap(b,a)
 return [a,b]
}
// ------------------------------------------------------------------------------------------ INS (IMU and GNSS)
async function loadIns(sim,options){
 try{
  const m=await import('./ins.js')
  return m.createIns(sim,options)
 }catch(err){
  return null
 }
}
// ------------------------------------------------------------------------------------------ the link
export function createRosLink(opt){
 const o={...defaults,...opt,rates:{...defaults.rates,...opt.rates},topics:{...defaults.topics,...opt.topics}}
 const transport=o.transport
 const now=o.now??(()=>performance.now())
 let sim=null,ins=null,table=[],byName=new Map(),origin=null,rig=[],lidars=[],lane=0,cmd=newCommand()
 let t0=0,opened=false,repeatAt=0,waiting=false,paused=false,stepTicks=0,pubNs=0,epoch=0,seed=null,openedAt=0,lastCmdWall=0,waitStart=0,lastClouds=new Map()
 const stats={sent:0,bytes:0,commands:0,stale:0,stalls:0,waitMs:0,perTopic:{}}
 const rate=new Map()
 const dead={on:false}
 let recorder=o.recorder??null
 let tfSent=false
 const publish=(topic,msg,ns)=>{
  const bytes=encode(topic.type,msg,topic.hint??256)
  topic.hint=Math.max(256,bytes.length)
  if(!dead.on)transport.send(topic.id,bytes)
  recorder?.write(topic.name,topic.type,bytes,ns)
  stats.sent++;stats.bytes+=bytes.length
  const s=stats.perTopic[topic.name]??={n:0,bytes:0}
  s.n++;s.bytes+=bytes.length
  return bytes.length
 }
 const topic=n=>byName.get(n)
 transport.onFrame((id,bytes)=>{
  const s=subscriptions.find(x=>x.id===id)
  if(!s)return
  const m=decode(s.type,bytes)
  stats.commands++;lastCmdWall=now()
  recorder?.write(s.name,s.type,bytes,nsOf(sim?.tick??0))
  if(id===1){
   const ns=m.header.stamp.sec*1e9+m.header.stamp.nanosec
   // In lockstep an answer must belong to the published step. Older stamps are late answers to an earlier step.
   if(o.mode==='lockstep'&&waiting&&ns<pubNs){stats.stale++;return}
   applyAckermann(cmd,m,sim)
  }else if(id===2)applyTwist(cmd,m,sim)
  else if(id===3)applyPedals(cmd,m)
  if(waiting){waiting=false;stats.waitMs+=now()-waitStart}
 })
 transport.onText(m=>{
  if(m.op!=='ctl')return
  const c=m.cmd
  if(c==='pause')paused=true
  else if(c==='resume'){paused=false;stepTicks=0}
  else if(c==='step'){stepTicks+=Math.max(1,Math.min(100000,m.n|0||1));paused=true}
  else if(c==='seed')seed=m.n|0
  else if(c==='reset')o.onReset?.({seed:m.n!=null?m.n|0:seed})
 })
 function setup(){
  rig=o.rig?.()??[];lidars=o.lidars?.()??[]
  table=topicTable(rig,lidars,!!o.wallStamp,!!sim?.site?.signs||!!sim?.world?.wide);byName=new Map(table.map(t=>[t.name,t]))
  transport.text({op:'setup',topics:table.map(({id,name,type,qos})=>({id,name,type,qos})),subs:subscriptions,mode:o.mode,period:o.period,version:1})
 }
 function statusJson(extra){
  return JSON.stringify({epoch,t0,tick:sim.tick,time:sim.tick*DT,mode:o.mode,period:o.period,paused,seed,world:sim.zone,control:o.control,event:sim.event||'',contacts:sim.contacts||0,rates:{objects:o.rates.objects,route:o.rates.route},
   sent:stats.sent,commands:stats.commands,stale:stats.stale,...extra})
 }
 function reanchor(){
  t0=sim.tick;origin=basePose(sim);cmd=newCommand();waiting=false;epoch++
  const e=sim.ego;lane=e.d??0
 }
 function staticMessages(ns){
  publish(topic('/tf_static'),{transforms:staticTransforms(sim,ns,{rig,lidars:lidars.filter(l=>l.enabled!==false),origin})},ns)
  const r=topic('/tani/route')
  if(o.topics.route&&r)publish(r,routeMessage(ns,at,sim.ego.s??0,lane),ns)
 }
 async function open(simulation){
  sim=simulation;opened=false
  await transport.ready
  setup()
  ins=o.topics.imu||o.topics.gps?await loadIns(sim,{seed:o.seed??7,...o.ins}):null
  reanchor();openedAt=now()
  const ns=nsOf(sim.tick)
  staticMessages(ns)
  opened=true
  afterStep(sim,true)
  return link
 }
 // After a reset the simulator object is new. Frames, INS and the route anchor restart, the epoch counter tells subscribers.
 async function reset(simulation){
  sim=simulation;opened=false
  setup()
  ins=o.topics.imu||o.topics.gps?await loadIns(sim,{seed:o.seed??7,...o.ins}):null
  reanchor()
  staticMessages(nsOf(sim.tick))
  opened=true
  afterStep(sim,true)
 }
 const due=(key,tick,n)=>o.topics[key]!==false&&tick%Math.max(1,n)===0
 function afterStep(simulation,first=false){
  sim=simulation
  if(!opened)return
  const tick=sim.tick,ns=nsOf(tick),r=o.rates,rel=tick-t0
  const p=(n,m)=>{const t=topic(n);if(t)publish(t,m,ns)}
  if(due('clock',rel,r.clock))p('/clock',{clock:stampOf(ns)})
  let odom=null
  if(due('odom',rel,r.odom)||due('tf',rel,r.tf)){
   odom=odomMessage(sim,ns,origin)
   if(due('tf',rel,r.tf))p('/tf',{transforms:[{header:odom.header,child_frame_id:FRAMES.base,transform:{translation:{x:odom.pose.pose.position.x,y:odom.pose.pose.position.y,z:0},rotation:odom.pose.pose.orientation}}]})
   if(due('odom',rel,r.odom))p('/odom',odom)
  }
  if(due('state',rel,r.state))p('/vehicle/state',stateMessage(sim,ns))
  if(due('twist',rel,r.twist))p('/vehicle/twist',twistMessage(sim,ns))
  if(ins&&(o.topics.imu||o.topics.gps)){
   // The INS integrates its own state, so it is sampled at every tick even when nothing is published.
   const s=ins.sample(sim)
   if(o.topics.imu!==false&&rel%Math.max(1,r.imu)===0)p('/imu/data',imuMessage(s,ns))
   if(o.topics.gps!==false&&s.gnss)p('/gps/fix',fixMessage(s.gnss,ns))
  }
  if(due('objects',rel,r.objects))p('/tani/objects',objectsMessage(sim,ns))
  if(o.topics.messages!==false&&sim.site?.signs&&rel%60===0&&topic('/tani/road_messages'))p('/tani/road_messages',{data:JSON.stringify({tick,time:+(tick*DT).toFixed(3),limit_kmh:Math.round((sim.ego.site?.limit??0)*3.6),messages:sim.site.signs.messages.filter(q=>q.received||q.readable)})})
  if(due('lights',rel,r.lights)&&!sim.site&&!sim.garage)p('/tani/traffic_lights',lightsMessage(sim,ns,planOf))
  if(!first&&due('route',rel,r.route)&&topic('/tani/route'))p('/tani/route',routeMessage(ns,at,sim.ego.s??0,lane))
  if(o.topics.camera!==false&&o.cameras&&rig.length){
   const cams=rig.filter(c=>rel%Math.max(1,Math.round(60/(c.fps||10)))===0)
   if(cams.length){
    if(o.wallStamp)p('/tani/wall',{data:JSON.stringify({tick,wall:Date.now()})})
    const images=o.cameras(sim,cams)
    for(const c of cams){
     const img=images?.[c.name];if(!img)continue
     const h={stamp:stampOf(ns),frame_id:c.name+'_optical_frame'}
     p('/camera/'+c.name+'/image_raw/compressed',{header:h,format:'jpeg',data:img})
     p('/camera/'+c.name+'/camera_info',{header:h,...cameraInfo(c)})
    }
   }
  }
  if(o.topics.lidar!==false&&o.clouds){
   for(const [id,cloud] of Object.entries(o.clouds()??{})){
    const t=cloud.meta?.tick??tick
    if(lastClouds.get(id)===cloud)continue
    lastClouds.set(id,cloud)
    if(o.wallStamp)p('/tani/wall',{data:JSON.stringify({tick:t,wall:Date.now(),lidar:id})})
    const topicName='/lidar/'+id+'/points'
    if(topic(topicName))publish(topic(topicName),pointCloudMessage(cloud,id+'_link',nsOf(t)),nsOf(t))
   }
  }
  if(due('status',rel,r.status)||first)p('/tani/status',{data:statusJson()})
  if(o.mode==='lockstep'&&rel%o.period===0&&o.control){waiting=true;pubNs=ns;waitStart=now();repeatAt=waitStart}
  if(stepTicks>0&&--stepTicks===0)paused=true
 }
 function repeat(){
  const ns=nsOf(sim.tick),p=(n,m)=>{const t=topic(n);if(t)publish(t,m,ns)}
  stats.repeats=(stats.repeats||0)+1
  p('/clock',{clock:stampOf(ns)})
  const odom=odomMessage(sim,ns,origin)
  p('/tf',{transforms:[{header:odom.header,child_frame_id:FRAMES.base,transform:{translation:{x:odom.pose.pose.position.x,y:odom.pose.pose.position.y,z:0},rotation:odom.pose.pose.orientation}}]})
  p('/odom',odom);p('/vehicle/state',stateMessage(sim,ns));p('/tani/objects',objectsMessage(sim,ns))
  p('/tani/status',{data:statusJson()})
 }
 const planOf=s=>crosses.map(x=>({id:'junction_'+x,...at(x,0),state:signal(x,s.time)}))
 function canStep(){
  if(!opened)return false
  if(paused&&stepTicks<=0)return false
  if(waiting){
   if(o.waitMs&&now()-waitStart>o.waitMs){stats.stalls++;waiting=false;return true}
   // A node that joined after the step was published never saw it. Say it again, same stamp, until somebody answers.
   if(now()-repeatAt>(o.retryMs??1000)){repeatAt=now();repeat()}
   return false
  }
  if(typeof o.pending==='function'&&o.pending())return false
  return true
 }
 function command(simulation){
  if(!o.control)return null
  if(cmd.kind==null)return o.mode==='lockstep'?{...safeStop,brake:0}:{...safeStop}
  if(o.mode==='realtime'&&o.timeoutMs&&now()-lastCmdWall>o.timeoutMs)return {...safeStop}
  return toDrive(cmd,simulation)
 }
 function startRecording(sink){
  if(!opened)throw Error('The ROS 2 link is still connecting')
  recorder=createRecorder(sink)
  // Static data first so that tools see the frames from the first message.
  staticMessages(nsOf(sim.tick))
  return recorder
 }
 function stopRecording(){const r=recorder;recorder=null;return r?.close()}
 const link={open,reset,afterStep,canStep,command,startRecording,stopRecording,stats,
  get waiting(){return waiting},get paused(){return paused},set paused(v){paused=v},get epoch(){return epoch},get recording(){return recorder},get table(){return table},
  get mode(){return o.mode},get period(){return o.period},get last(){return cmd},
  close(){dead.on=true;transport.close();stopRecording()}}
 return link
}
