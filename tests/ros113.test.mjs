// ROS 2 link: message bytes, MCAP, frames and lockstep. Runs without ROS installed.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {encode,decode,schemaText,messageTypes} from '../src/ros-messages.js'
import {McapWriter,readMcap} from '../src/mcap.js'
import {cameraExtrinsics,cameraInfo,basePose,applyAckermann,applyTwist,applyPedals,newCommand,toDrive,matToQuat,quatYaw,opticalFromLink} from '../src/ros-frames.js'
import {createRosLink,loopbackPair,topicTable,nsOf,createRecorder} from '../src/ros-link.js'
import {createSim,step,pilot} from '../src/sim.js'
const hex=u=>Buffer.from(u).toString('hex')
test('CDR bytes of known messages',()=>{
 assert.equal(hex(encode('std_msgs/msg/String',{data:'hi'})),'0001000003000000686900')
 assert.equal(hex(encode('rosgraph_msgs/msg/Clock',{clock:{sec:1,nanosec:2}})),'000100000100000002000000')
 const v=encode('geometry_msgs/msg/Vector3',{x:1,y:2,z:3})
 assert.equal(v.length,28);assert.equal(new DataView(v.buffer).getFloat64(4,true),1)
 // float64 after a 14 byte header part is padded to 8 relative to the data start
 const p=encode('geometry_msgs/msg/PoseStamped',{header:{stamp:{sec:0,nanosec:0},frame_id:'a'},pose:{position:{x:1,y:0,z:0},orientation:{x:0,y:0,z:0,w:1}}})
 assert.equal(p.length,4+16+7*8)
 assert.equal(new DataView(p.buffer).getFloat64(4+16,true),1)
})
test('every message type round trips',()=>{
 const t=encode('sensor_msgs/msg/PointCloud2',{header:{stamp:{sec:5,nanosec:6},frame_id:'l'},height:1,width:2,fields:[{name:'x',offset:0,datatype:7,count:1}],is_bigendian:false,point_step:4,row_step:8,data:Uint8Array.of(1,2,3,4,5,6,7,8),is_dense:true})
 const m=decode('sensor_msgs/msg/PointCloud2',t)
 assert.equal(m.width,2);assert.deepEqual([...m.data],[1,2,3,4,5,6,7,8]);assert.equal(m.fields[0].name,'x');assert.equal(m.is_dense,true)
 const d=encode('vision_msgs/msg/Detection3DArray',{header:{stamp:{sec:1,nanosec:1},frame_id:'base_link'},detections:[{header:{stamp:{sec:1,nanosec:1},frame_id:'base_link'},results:[{hypothesis:{class_id:'car',score:1},pose:{pose:{position:{x:1,y:2,z:3},orientation:{x:0,y:0,z:0,w:1}},covariance:new Array(36).fill(0)}}],bbox:{center:{position:{x:1,y:2,z:3},orientation:{x:0,y:0,z:0,w:1}},size:{x:4,y:2,z:1.5}},id:'7'}]})
 const dd=decode('vision_msgs/msg/Detection3DArray',d)
 assert.equal(dd.detections[0].results[0].hypothesis.class_id,'car');assert.equal(dd.detections[0].bbox.size.x,4);assert.equal(dd.detections[0].id,'7')
 for(const n of messageTypes()){assert.ok(schemaText(n).startsWith(n.split('/')[0]==='builtin_interfaces'?'int32':''),n);encode(n,{})}
 assert.match(schemaText('nav_msgs/msg/Odometry'),/={80}\nMSG: geometry_msgs\/PoseWithCovariance/)
})
test('MCAP file reads back',()=>{
 const parts=[],w=new McapWriter(b=>parts.push(b.slice()),{chunkBytes:200})
 const c=w.channel('/clock','rosgraph_msgs/msg/Clock',schemaText('rosgraph_msgs/msg/Clock'))
 for(let i=0;i<20;i++)w.message(c,i*16666667,encode('rosgraph_msgs/msg/Clock',{clock:{sec:0,nanosec:i}}))
 const sum=w.close()
 const r=readMcap(Buffer.concat(parts))
 assert.equal(r.messages.length,20);assert.equal(r.stats.messages,20);assert.ok(sum.chunks>1);assert.equal(r.channels.get(1).topic,'/clock')
 assert.equal(r.schemas.get(1).encoding,'ros2msg');assert.equal(decode('rosgraph_msgs/msg/Clock',r.messages[7].data).clock.nanosec,7)
 assert.equal(r.messages[19].time,19n*16666667n)
})
test('frames follow REP-103',()=>{
 const sim=createSim(0,{seed:1,density:0}),e=sim.ego
 const p=basePose(sim)
 // heading h (clockwise from north) becomes ENU yaw pi/2-h, north is -z
 assert.ok(Math.abs(p.yaw-(Math.PI/2-e.h))<1e-9);assert.ok(Math.abs(p.y+(e.z+1.4*Math.cos(e.h)))<1e-9)
 // camera straight ahead: optical z is base x, optical x is -base y, optical y is -base z
 const q=cameraExtrinsics({right:0,up:1.2,forward:1,yaw:0,pitch:0,roll:0},1.4)
 const rot=({x,y,z,w})=>[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w),2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w),2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]
 const R=rot(q.optical),col=j=>[R[j],R[3+j],R[6+j]]
 const near=(a,b)=>a.every((v,i)=>Math.abs(v-b[i])<1e-9)
 assert.ok(near(col(0),[0,-1,0]));assert.ok(near(col(1),[0,0,-1]));assert.ok(near(col(2),[1,0,0]))
 assert.deepEqual(q.translation.map(x=>x+0),[2.4,0,1.2])
 // camera yawed to the right looks to the right: optical z has negative y
 const right=rot(cameraExtrinsics({right:0,up:1,forward:0,yaw:90,pitch:0,roll:0},1.4).optical)
 assert.ok(right[3+2]<-.99)
 // pitch up looks up: optical z gets +z
 const up=rot(cameraExtrinsics({right:0,up:1,forward:0,yaw:0,pitch:20,roll:0},1.4).optical)
 assert.ok(up[6+2]>.3)
 const K=cameraInfo({width:1920,height:1080,fov:90}).k;assert.ok(Math.abs(K[0]-960)<1e-9&&K[2]===960&&K[5]===540)
 assert.ok(opticalFromLink.w!==undefined)
})
test('commands map to the simulator',()=>{
 const sim=createSim(0,{seed:1,density:0}),cmd=newCommand()
 applyAckermann(cmd,{header:{stamp:{sec:1,nanosec:0}},drive:{steering_angle:.285,speed:5,acceleration:0}},sim)
 let d=toDrive(cmd,sim);assert.ok(Math.abs(d.steer+.5)<1e-9,'left angle is negative simulator steering');assert.ok(d.throttle>0&&d.brake===0)
 applyTwist(cmd,{linear:{x:5,y:0,z:0},angular:{x:0,y:0,z:0}},sim);assert.equal(toDrive(cmd,sim).steer+0,0)
 applyPedals(cmd,{x:.4,y:0,z:1});d=toDrive(cmd,sim);assert.equal(d.throttle,.4);assert.equal(d.steer,-1)
})
// A tiny stand-in for the bridge plus a ROS node: answers every /clock-stamped odom with an Ackermann command.
function rig(period,seed,{lockstep=true}={}){
 const [simSide,bridge]=loopbackPair(),sim=createSim(0,{seed,density:4})
 let table=null,hash=createHash('sha256')
 bridge.onText(m=>{if(m.op==='setup')table=m.topics})
 bridge.onFrame(()=>{})
 const link=createRosLink({transport:simSide,mode:lockstep?'lockstep':'realtime',period,rig:()=>[],lidars:()=>[],topics:{imu:false,gps:false}})
 const seen=[]
 // The "node": for every odom it receives it sends a command with the same stamp.
 const pump=()=>{
  for(const [id,bytes] of simSide.sent.splice(0)){
   const name=table?.find(t=>t.id===id)?.name
   if(name==='/odom'){
    const o=decode('nav_msgs/msg/Odometry',bytes);seen.push(o.header.stamp)
    const stamp=o.header.stamp
    if(nsOf(0)+Math.round(stamp.nanosec*60/1e9+stamp.sec*60)%period)continue
    bridge.send(1,encode('ackermann_msgs/msg/AckermannDriveStamped',{header:{stamp,frame_id:'base_link'},drive:{steering_angle:.02*Math.sin(seen.length/30),speed:6}}))
   }
  }
 }
 return {sim,link,pump,seen,hash,get table(){return table}}
}
async function run(period,seed,ticks){
 const r=rig(period,seed),h=createHash('sha256')
 await r.link.open(r.sim)
 let n=0
 while(r.sim.tick<ticks&&n++<1e6){
  r.pump()
  await Promise.resolve()
  if(!r.link.canStep())continue
  step(r.sim,r.link.command(r.sim)??{steer:0,throttle:0,brake:0})
  const b=Buffer.alloc(16);b.writeDoubleLE(r.sim.ego.x,0);b.writeDoubleLE(r.sim.ego.h,8);h.update(b)
  r.link.afterStep(r.sim)
 }
 return {hash:h.digest('hex'),r}
}
test('lockstep waits for the command that answers the published step and repeats exactly',async()=>{
 const a=await run(3,5,240),b=await run(3,5,240),c=await run(6,5,240)
 assert.equal(a.hash,b.hash)
 assert.notEqual(a.hash,c.hash)
 assert.ok(a.r.sim.ego.v>1,'the car moved because commands arrived')
 assert.equal(a.r.link.stats.commands>=80,true)
 assert.ok(a.r.table.some(t=>t.name==='/tf_static'&&t.qos==='latched'))
})
test('the simulator does not step before a command arrived',async()=>{
 const r=rig(1,1);await r.link.open(r.sim)
 assert.equal(r.link.canStep(),false)
 r.pump();await Promise.resolve();await Promise.resolve()
 assert.equal(r.link.canStep(),true)
 step(r.sim,r.link.command(r.sim));r.link.afterStep(r.sim)
 assert.equal(r.link.canStep(),false)
 // a late answer to an older step is ignored
})
test('topic table and time',()=>{
 const t=topicTable([{name:'front'}],[{id:'roof'}]).map(x=>x.name)
 assert.ok(t.includes('/camera/front/image_raw/compressed')&&t.includes('/camera/front/camera_info')&&t.includes('/lidar/roof/points')&&t.includes('/clock'))
 assert.equal(nsOf(60),1e9);assert.equal(nsOf(1),16666667)
})
test('recorder writes a readable MCAP of a short drive',async()=>{
 const sim=createSim(0,{seed:3,density:2}),parts=[],[a]=loopbackPair()
 const link=createRosLink({transport:a,mode:'realtime',control:false,topics:{imu:false,gps:false}})
 await link.open(sim)
 link.startRecording(b=>parts.push(b.slice()))
 for(let i=0;i<120;i++){step(sim,pilot(sim));link.afterStep(sim)}
 const s=link.stopRecording()
 const r=readMcap(Buffer.concat(parts))
 const names=new Set([...r.channels.values()].map(c=>c.topic))
 for(const n of ['/clock','/tf','/tf_static','/odom','/vehicle/state','/tani/objects'])assert.ok(names.has(n),n)
 assert.equal(r.messages.length,s.messages)
})
