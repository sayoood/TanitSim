// Coordinate frames and message builders for the ROS 2 link. Pure: no DOM, no three, no clock.
// Simulator world: X east, Y up, Z south, heading h clockwise from north, (x,z) of the ego is the body centre.
// ROS (REP-103, REP-105): map is ENU (x east, y north, z up). base_link is the rear axle on the ground, x forward, y left, z up.
// odom starts at the pose of the last reset and does not drift. map -> odom is therefore a static transform.
// Camera optical frames: x right, y down, z forward (REP-103).
import {rearOffset,wheelbase,dimensions,variant,isAudi} from './catalog.js'
import {mountRotation} from './lidar-models.js'
const {sin,cos,atan2,sqrt,abs,min,max,PI,hypot}=Math
export const MAX_ROAD_ANGLE=.57
export const wrap=a=>atan2(sin(a),cos(a))
export const clamp=(v,l,h)=>v<l?l:v>h?h:v
export const yawEnu=h=>wrap(PI/2-h)
export const quatYaw=yaw=>({x:0,y:0,z:sin(yaw/2),w:cos(yaw/2)})
export const FRAMES={map:'map',odom:'odom',base:'base_link',imu:'imu_link',gps:'gps_link'}
// Rear axle pose in the map frame.
export function basePose(sim){
 const e=sim.ego,r=rearOffset(e),h=e.h
 return {x:e.x-r*sin(h),y:-(e.z+r*cos(h)),z:0,yaw:yawEnu(h),h}
}
// ---------------------------------------------------------------- 3x3 matrices, row major
const mm=(A,B)=>{const C=new Array(9);for(let i=0;i<3;i++)for(let j=0;j<3;j++)C[3*i+j]=A[3*i]*B[j]+A[3*i+1]*B[3+j]+A[3*i+2]*B[6+j];return C}
const tr=A=>[A[0],A[3],A[6],A[1],A[4],A[7],A[2],A[5],A[8]]
const Rx=a=>[1,0,0,0,cos(a),-sin(a),0,sin(a),cos(a)],Ry=a=>[cos(a),0,sin(a),0,1,0,-sin(a),0,cos(a)],Rz=a=>[cos(a),-sin(a),0,sin(a),cos(a),0,0,0,1]
export function matToQuat(M){
 const t=M[0]+M[4]+M[8]
 let x,y,z,w
 if(t>0){const s=sqrt(t+1)*2;w=s/4;x=(M[7]-M[5])/s;y=(M[2]-M[6])/s;z=(M[3]-M[1])/s}
 else if(M[0]>M[4]&&M[0]>M[8]){const s=sqrt(1+M[0]-M[4]-M[8])*2;w=(M[7]-M[5])/s;x=s/4;y=(M[1]+M[3])/s;z=(M[2]+M[6])/s}
 else if(M[4]>M[8]){const s=sqrt(1+M[4]-M[0]-M[8])*2;w=(M[2]-M[6])/s;x=(M[1]+M[3])/s;y=s/4;z=(M[5]+M[7])/s}
 else{const s=sqrt(1+M[8]-M[0]-M[4])*2;w=(M[3]-M[1])/s;x=(M[2]+M[6])/s;y=(M[5]+M[7])/s;z=s/4}
 return {x,y,z,w}
}
const rad=d=>d*PI/180
// ---------------------------------------------------------------- static extrinsics
// rig camera {right,up,forward,yaw,pitch,roll} are metres from the body centre (as in view.js setup), yaw right+, pitch up+.
// Returns the transform base_link -> camera_link (x forward, y left, z up) and -> optical frame.
export function cameraExtrinsics(c,rear){
 const t=[c.forward+rear,-c.right,c.up]
 // three.js camera rotation 'YXZ' at heading 0 (the car looks north): R = Ry(-yaw) Rx(pitch) Rz(roll), camera looks down -z with y up.
 const Rt=mm(mm(Ry(-rad(c.yaw||0)),Rx(rad(c.pitch||0))),Rz(rad(c.roll||0)))
 // three world (x east, y up, z south) -> ENU is M. The car at heading 0 faces north: base_link in ENU has yaw 90 degrees.
 const M=[1,0,0,0,0,-1,0,1,0],flip=[1,0,0,0,-1,0,0,0,-1]
 const Rbase=Rz(PI/2)
 const optical=mm(tr(Rbase),mm(M,mm(Rt,flip)))
 // camera_link: x forward (optical z), y left (optical -x), z up (optical -y)
 const toLink=[0,0,1,-1,0,0,0,-1,0] // columns are link axes in optical coordinates, rows: link->optical basis change below
 const link=mm(optical,tr(toLink))
 return {translation:t,optical:matToQuat(optical),link:matToQuat(link)}
}
export function lidarExtrinsics(m){return {translation:[m.x,m.y,m.z],rotation:matToQuat([].concat(...mountRotation(m)))}}
// Pinhole model from the horizontal field of view of the rig.
export function cameraInfo(c){
 const fx=(c.width/2)/Math.tan(rad(c.fov)/2),cx=c.width/2,cy=c.height/2
 return {height:c.height,width:c.width,distortion_model:'plumb_bob',d:[0,0,0,0,0],k:[fx,0,cx,0,fx,cy,0,0,1],r:[1,0,0,0,1,0,0,0,1],
  p:[fx,0,cx,0,0,fx,cy,0,0,0,1,0],binning_x:0,binning_y:0,roi:{x_offset:0,y_offset:0,height:0,width:0,do_rectify:false}}
}
const tf=(ns,parent,child,t,q)=>({header:{stamp:{sec:Math.floor(ns/1e9),nanosec:ns%1e9},frame_id:parent},child_frame_id:child,transform:{translation:{x:t[0],y:t[1],z:t[2]},rotation:q}})
export const transform=tf
// All transforms that do not change while the car drives. rig = camera list, lidars = enabled lidar configs, ins = {imu:{x,y,z},gps:{x,y,z}}.
export function staticTransforms(sim,ns,{rig=[],lidars=[],origin}={}){
 const e=sim.ego,rear=rearOffset(e),list=[]
 const o=origin??basePose(sim)
 list.push(tf(ns,FRAMES.map,FRAMES.odom,[o.x,o.y,0],quatYaw(o.yaw)))
 list.push(tf(ns,FRAMES.base,FRAMES.imu,[rear,0,.5],{x:0,y:0,z:0,w:1}))
 list.push(tf(ns,FRAMES.base,FRAMES.gps,[rear,0,1.4],{x:0,y:0,z:0,w:1}))
 for(const c of rig){
  const x=cameraExtrinsics(c,rear)
  list.push(tf(ns,FRAMES.base,c.name+'_link',x.translation,x.link))
  list.push(tf(ns,c.name+'_link',c.name+'_optical_frame',[0,0,0],opticalFromLink))
 }
 for(const l of lidars){const x=lidarExtrinsics(l.mount);list.push(tf(ns,FRAMES.base,l.id+'_link',x.translation,x.rotation))}
 return list
}
// Fixed rotation camera_link -> optical (columns are the optical axes in link coordinates): optical z = link x, optical x = -link y, optical y = -link z.
export const opticalFromLink=matToQuat([0,0,1,-1,0,0,0,-1,0])
// ---------------------------------------------------------------- vehicle state
export function odomMessage(sim,ns,o){
 const p=basePose(sim),e=sim.ego
 // odom frame: origin and heading of the reset pose
 const c=cos(-o.yaw),s=sin(-o.yaw),dx=p.x-o.x,dy=p.y-o.y
 const x=c*dx-s*dy,y=s*dx+c*dy,yaw=wrap(p.yaw-o.yaw)
 const cov=(v)=>{const a=new Array(36).fill(0);a[0]=a[7]=a[14]=a[21]=a[28]=a[35]=v;return a}
 return {header:{stamp:{sec:Math.floor(ns/1e9),nanosec:ns%1e9},frame_id:FRAMES.odom},child_frame_id:FRAMES.base,
  pose:{pose:{position:{x,y,z:0},orientation:quatYaw(yaw)},covariance:cov(1e-4)},
  twist:{twist:{linear:{x:e.v,y:0,z:0},angular:{x:0,y:0,z:-(e.yaw||0)}},covariance:cov(1e-4)},local:{x,y,yaw}}
}
export function stateMessage(sim,ns){
 const e=sim.ego
 return {header:{stamp:{sec:Math.floor(ns/1e9),nanosec:ns%1e9},frame_id:FRAMES.base},
  drive:{steering_angle:-e.steer,steering_angle_velocity:0,speed:e.v,acceleration:e.acc||0,jerk:0}}
}
export function twistMessage(sim,ns){
 const e=sim.ego
 return {header:{stamp:{sec:Math.floor(ns/1e9),nanosec:ns%1e9},frame_id:FRAMES.base},twist:{linear:{x:e.v,y:0,z:0},angular:{x:0,y:0,z:-(e.yaw||0)}}}
}
// ---------------------------------------------------------------- IMU and GNSS from src/ins.js
export function imuMessage(s,ns){
 const [qx,qy,qz,qw]=s.imu.orientation,d=a=>a.length===9?a:[a[0],0,0,0,a[0],0,0,0,a[0]]
 return {header:{stamp:{sec:Math.floor(ns/1e9),nanosec:ns%1e9},frame_id:FRAMES.imu},orientation:{x:qx,y:qy,z:qz,w:qw},orientation_covariance:d(s.imu.orientationCov),
  angular_velocity:{x:s.imu.gyro[0],y:s.imu.gyro[1],z:s.imu.gyro[2]},angular_velocity_covariance:d(s.imu.gyroCov),
  linear_acceleration:{x:s.imu.accel[0],y:s.imu.accel[1],z:s.imu.accel[2]},linear_acceleration_covariance:d(s.imu.accelCov)}
}
export function fixMessage(g,ns){
 return {header:{stamp:{sec:Math.floor(ns/1e9),nanosec:ns%1e9},frame_id:FRAMES.gps},status:{status:g.status===2?2:g.status===1?1:0,service:1},
  latitude:g.lat,longitude:g.lon,altitude:g.alt,position_covariance:g.cov,position_covariance_type:2}
}
// ---------------------------------------------------------------- ground truth objects, in base_link
const dimsOf=a=>dimensions[a.appearance??variant(a.kind,a.id)]??[2,2,4.6]
export function objectsMessage(sim,ns,range=100){
 const e=sim.ego,rear=rearOffset(e),fx=sin(e.h),fz=-cos(e.h),list=[]
 const stampv={sec:Math.floor(ns/1e9),nanosec:ns%1e9}
 for(const [kind,items] of [['car',sim.cars],['person',sim.people],['object',sim.objects??[]]]){
  for(const a of items??[]){
   if(a.x==null||a.z==null)continue
   const dx=a.x-e.x,dz=a.z-e.z
   if(dx*dx+dz*dz>range*range)continue
   // body centre of ego is rear metres ahead of base_link. forward = (sin h, -cos h), left = (-cos h, -sin h)
   const lx=dx*fx+dz*fz+rear,ly=dx*(-fz)+dz*(fx)
   const [w,h,l]=dimsOf(a),yaw=wrap(-(a.h-e.h))
   list.push({header:{stamp:stampv,frame_id:FRAMES.base},
    results:[{hypothesis:{class_id:a.kind??kind,score:1},pose:{pose:{position:{x:lx,y:ly,z:h/2},orientation:quatYaw(yaw)},covariance:new Array(36).fill(0)}}],
    bbox:{center:{position:{x:lx,y:ly,z:h/2},orientation:quatYaw(yaw)},size:{x:l,y:w,z:h}},id:String(a.id??'')})
  }
 }
 return {header:{stamp:stampv,frame_id:FRAMES.base},detections:list}
}
// Velocity of each object in base_link, parallel to objectsMessage detections (for tools that want it).
export function objectVelocities(sim,range=100){
 const e=sim.ego,out=[]
 for(const items of [sim.cars,sim.people,sim.objects??[]])for(const a of items??[]){
  if(a.x==null)continue
  const dx=a.x-e.x,dz=a.z-e.z
  if(dx*dx+dz*dz>range*range)continue
  out.push({id:a.id,v:a.v??0,heading:wrap(-(a.h-e.h))})
 }
 return out
}
// Traffic lights from the junction signal plan of the first world, as 3D detections with class red, amber or green.
export function lightsMessage(sim,ns,plan,range=150){
 const e=sim.ego,rear=rearOffset(e),fx=sin(e.h),fz=-cos(e.h),list=[],stampv={sec:Math.floor(ns/1e9),nanosec:ns%1e9}
 for(const j of plan?.(sim)??[]){
  const dx=j.x-e.x,dz=j.z-e.z
  if(dx*dx+dz*dz>range*range)continue
  const lx=dx*fx+dz*fz+rear,ly=dx*(-fz)+dz*fx
  list.push({header:{stamp:stampv,frame_id:FRAMES.base},results:[{hypothesis:{class_id:j.state,score:1},pose:{pose:{position:{x:lx,y:ly,z:5},orientation:quatYaw(0)},covariance:new Array(36).fill(0)}}],
   bbox:{center:{position:{x:lx,y:ly,z:5},orientation:quatYaw(0)},size:{x:.4,y:.4,z:1.2}},id:j.id})
 }
 return {header:{stamp:stampv,frame_id:FRAMES.base},detections:list}
}
// Route: centre line of the lane the car started in, in the map frame. at(s,d) is the road model of the first world.
export function routeMessage(ns,at,s0,d,{back=15,ahead=400,step=4}={}){
 const poses=[],stampv={sec:Math.floor(ns/1e9),nanosec:ns%1e9}
 for(let s=s0-back;s<=s0+ahead;s+=step){
  const p=at(s,d)
  poses.push({header:{stamp:stampv,frame_id:FRAMES.map},pose:{position:{x:p.x,y:-p.z,z:0},orientation:quatYaw(yawEnu(p.h))}})
 }
 return {header:{stamp:stampv,frame_id:FRAMES.map},poses}
}
// ---------------------------------------------------------------- point cloud
// x y z intensity (float32), ring (uint16), time (float32), 24 bytes per point. Points are in the lidar frame (cloud.local).
export const POINT_STEP=24
export function pointCloudMessage(cloud,frame,ns){
 const n=cloud.n,data=new Uint8Array(n*POINT_STEP),dv=new DataView(data.buffer),src=cloud.local
 for(let i=0,o=0;i<n;i++,o+=POINT_STEP){
  dv.setFloat32(o,src[3*i],true);dv.setFloat32(o+4,src[3*i+1],true);dv.setFloat32(o+8,src[3*i+2],true)
  dv.setFloat32(o+12,cloud.intensity[i],true);dv.setUint16(o+16,cloud.ring[i],true);dv.setFloat32(o+20,cloud.time[i],true)
 }
 const f=(name,offset,datatype)=>({name,offset,datatype,count:1})
 return {header:{stamp:{sec:Math.floor(ns/1e9),nanosec:ns%1e9},frame_id:frame},height:1,width:n,
  fields:[f('x',0,7),f('y',4,7),f('z',8,7),f('intensity',12,7),f('ring',16,4),f('time',20,7)],
  is_bigendian:false,point_step:POINT_STEP,row_step:n*POINT_STEP,data,is_dense:true}
}
// ---------------------------------------------------------------- commands in
// A command holds the last request. toDrive turns it into the simulator command of one step.
export function newCommand(){return {kind:null,steer:0,speed:0,throttle:0,brake:0,stamp:-1,seq:0}}
export function applyAckermann(cmd,m,sim){
 cmd.kind='speed';cmd.steer=clamp(-m.drive.steering_angle/MAX_ROAD_ANGLE,-1,1);cmd.speed=m.drive.speed;cmd.accel=m.drive.acceleration||0
 cmd.stamp=m.header.stamp.sec*1e9+m.header.stamp.nanosec;cmd.seq++
}
export function applyTwist(cmd,m,sim){
 const v=m.linear.x,w=m.angular.z,L=wheelbase(sim.ego)
 // Steering angle that yields yaw rate w at speed v (bicycle model). Standing still: no steering demand.
 const angle=abs(v)>.2?Math.atan(L*w/v):0
 cmd.kind='speed';cmd.steer=clamp(-(v<0?-angle:angle)/MAX_ROAD_ANGLE,-1,1);cmd.speed=v;cmd.accel=0;cmd.stamp=-1;cmd.seq++
}
export function applyPedals(cmd,m){
 cmd.kind='pedals';cmd.throttle=clamp(m.x,0,1);cmd.brake=clamp(m.y,0,1);cmd.steer=clamp(-m.z,-1,1);cmd.stamp=-1;cmd.seq++
}
// Longitudinal controller for speed targets: the same proportional law as the built-in driver, with a feed-forward for drag at speed.
export function toDrive(cmd,sim){
 const e=sim.ego
 if(cmd.kind==='pedals')return {steer:cmd.steer,throttle:cmd.throttle,brake:cmd.brake,reverse:e.gear<0&&abs(e.v)<.01?true:cmd.reverse??false}
 if(cmd.kind==='speed'){
  const reverse=cmd.speed<-.05,target=abs(cmd.speed),v=abs(e.v)
  const u=clamp((target-v)*(cmd.accel?1:1),-30,30)
  const gearOk=reverse===(e.gear<0)||abs(e.v)<.01
  const brakeAll=!gearOk
  return {steer:cmd.steer,throttle:brakeAll?0:clamp(u*.65,0,1),brake:brakeAll?1:target<.05&&v<.3?1:clamp(-u*.32,0,1),reverse}
 }
 return null
}
// A brake demand used when no command arrives in time in free running mode.
export const safeStop={steer:0,throttle:0,brake:.5,reverse:false}
