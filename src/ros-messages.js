// ROS 2 message definitions (kilted / jazzy layout) and a CDR (XCDR1, little endian) encoder and decoder.
// Pure, no DOM, no three. Messages are given as .msg text; the same text is the MCAP schema (ros2msg encoding).
// encode(type,obj) -> Uint8Array with the 4 byte encapsulation header. decode(type,bytes) -> object.
const defs={
'builtin_interfaces/msg/Time':'int32 sec\nuint32 nanosec',
'builtin_interfaces/msg/Duration':'int32 sec\nuint32 nanosec',
'std_msgs/msg/Header':'builtin_interfaces/Time stamp\nstring frame_id',
'std_msgs/msg/String':'string data',
'std_msgs/msg/UInt32':'uint32 data',
'std_msgs/msg/Float64':'float64 data',
'rosgraph_msgs/msg/Clock':'builtin_interfaces/Time clock',
'geometry_msgs/msg/Point':'float64 x\nfloat64 y\nfloat64 z',
'geometry_msgs/msg/Vector3':'float64 x\nfloat64 y\nfloat64 z',
'geometry_msgs/msg/Quaternion':'float64 x\nfloat64 y\nfloat64 z\nfloat64 w',
'geometry_msgs/msg/Pose':'Point position\nQuaternion orientation',
'geometry_msgs/msg/PoseStamped':'std_msgs/Header header\nPose pose',
'geometry_msgs/msg/PoseWithCovariance':'Pose pose\nfloat64[36] covariance',
'geometry_msgs/msg/Twist':'Vector3 linear\nVector3 angular',
'geometry_msgs/msg/TwistStamped':'std_msgs/Header header\nTwist twist',
'geometry_msgs/msg/TwistWithCovariance':'Twist twist\nfloat64[36] covariance',
'geometry_msgs/msg/Transform':'Vector3 translation\nQuaternion rotation',
'geometry_msgs/msg/TransformStamped':'std_msgs/Header header\nstring child_frame_id\nTransform transform',
'tf2_msgs/msg/TFMessage':'geometry_msgs/TransformStamped[] transforms',
'nav_msgs/msg/Odometry':'std_msgs/Header header\nstring child_frame_id\ngeometry_msgs/PoseWithCovariance pose\ngeometry_msgs/TwistWithCovariance twist',
'nav_msgs/msg/Path':'std_msgs/Header header\ngeometry_msgs/PoseStamped[] poses',
'sensor_msgs/msg/RegionOfInterest':'uint32 x_offset\nuint32 y_offset\nuint32 height\nuint32 width\nbool do_rectify',
'sensor_msgs/msg/CameraInfo':'std_msgs/Header header\nuint32 height\nuint32 width\nstring distortion_model\nfloat64[] d\nfloat64[9] k\nfloat64[9] r\nfloat64[12] p\nuint32 binning_x\nuint32 binning_y\nRegionOfInterest roi',
'sensor_msgs/msg/CompressedImage':'std_msgs/Header header\nstring format\nuint8[] data',
'sensor_msgs/msg/PointField':'string name\nuint32 offset\nuint8 datatype\nuint32 count',
'sensor_msgs/msg/PointCloud2':'std_msgs/Header header\nuint32 height\nuint32 width\nPointField[] fields\nbool is_bigendian\nuint32 point_step\nuint32 row_step\nuint8[] data\nbool is_dense',
'sensor_msgs/msg/Imu':'std_msgs/Header header\ngeometry_msgs/Quaternion orientation\nfloat64[9] orientation_covariance\ngeometry_msgs/Vector3 angular_velocity\nfloat64[9] angular_velocity_covariance\ngeometry_msgs/Vector3 linear_acceleration\nfloat64[9] linear_acceleration_covariance',
'sensor_msgs/msg/NavSatStatus':'int8 status\nuint16 service',
'sensor_msgs/msg/NavSatFix':'std_msgs/Header header\nNavSatStatus status\nfloat64 latitude\nfloat64 longitude\nfloat64 altitude\nfloat64[9] position_covariance\nuint8 position_covariance_type',
'ackermann_msgs/msg/AckermannDrive':'float32 steering_angle\nfloat32 steering_angle_velocity\nfloat32 speed\nfloat32 acceleration\nfloat32 jerk',
'ackermann_msgs/msg/AckermannDriveStamped':'std_msgs/Header header\nAckermannDrive drive',
'vision_msgs/msg/ObjectHypothesis':'string class_id\nfloat64 score',
'vision_msgs/msg/ObjectHypothesisWithPose':'ObjectHypothesis hypothesis\ngeometry_msgs/PoseWithCovariance pose',
'vision_msgs/msg/BoundingBox3D':'geometry_msgs/Pose center\ngeometry_msgs/Vector3 size',
'vision_msgs/msg/Detection3D':'std_msgs/Header header\nObjectHypothesisWithPose[] results\nBoundingBox3D bbox\nstring id',
'vision_msgs/msg/Detection3DArray':'std_msgs/Header header\nDetection3D[] detections'
}
const prim={bool:[1,'Uint8'],byte:[1,'Uint8'],char:[1,'Uint8'],int8:[1,'Int8'],uint8:[1,'Uint8'],int16:[2,'Int16'],uint16:[2,'Uint16'],int32:[4,'Int32'],uint32:[4,'Uint32'],
 int64:[8,'BigInt64'],uint64:[8,'BigUint64'],float32:[4,'Float32'],float64:[8,'Float64']}
const typed={uint8:Uint8Array,byte:Uint8Array,char:Uint8Array,int8:Int8Array,int16:Int16Array,uint16:Uint16Array,int32:Int32Array,uint32:Uint32Array,float32:Float32Array,float64:Float64Array}
const parsed=new Map()
// 'pkg/msg/Name' from a field type written in a definition of package pkg.
function qualify(t,pkg){
 const parts=t.split('/')
 if(parts.length===1)return pkg+'/msg/'+t
 if(parts.length===2)return parts[0]+'/msg/'+parts[1]
 return t
}
export function schemaOf(name){
 let s=parsed.get(name)
 if(s)return s
 const text=defs[name]
 if(text==null)throw Error('Unknown message type '+name)
 const pkg=name.split('/')[0]
 s=text.split('\n').map(line=>{
  const [t,n]=line.trim().split(/\s+/)
  const m=/^([^\[]+)(?:\[(\d*)\])?$/.exec(t)
  const base=m[1],seq=m[2]===''?'seq':m[2]===undefined?null:Number(m[2])
  return {name:n,base:prim[base]||base==='string'?base:qualify(base,pkg),array:seq,prim:prim[base]?base:null,str:base==='string'}
 })
 parsed.set(name,s)
 return s
}
export const messageTypes=()=>Object.keys(defs)
// Full ros2msg schema text for MCAP and Foxglove: the type followed by every nested type.
export function schemaText(name){
 const seen=new Set([name]),order=[]
 const walk=n=>{for(const f of schemaOf(n))if(!f.prim&&!f.str&&!seen.has(f.base)){seen.add(f.base);order.push(f.base);walk(f.base)}}
 walk(name)
 const line='='.repeat(80)
 const short=n=>{const [p,,t]=n.split('/');return p+'/'+t}
 // Nested type names in the text are written the way .msg files write them (pkg/Name).
 return defs[name]+order.map(n=>'\n'+line+'\nMSG: '+short(n)+'\n'+defs[n]).join('')
}
export class Cdr{
 constructor(size=256){this.buf=new Uint8Array(size);this.view=new DataView(this.buf.buffer);this.pos=4;this.buf[1]=1}
 grow(n){
  if(this.pos+n<=this.buf.length)return
  let size=this.buf.length*2
  while(size<this.pos+n)size*=2
  const next=new Uint8Array(size);next.set(this.buf);this.buf=next;this.view=new DataView(next.buffer)
 }
 align(n){
  const pad=(n-((this.pos-4)&(n-1)))&(n-1)
  if(pad){this.grow(pad);this.buf.fill(0,this.pos,this.pos+pad);this.pos+=pad}
 }
 result(){return this.buf.slice(0,this.pos)}
}
function write(w,type,v){
 const schema=schemaOf(type)
 for(const f of schema){
  let x=v?.[f.name]
  if(f.array!==null){
   const n=f.array==='seq'?(x?.length??0):f.array
   if(f.array==='seq'){w.align(4);w.grow(4);w.view.setUint32(w.pos,n,true);w.pos+=4}
   if(f.prim){
    const [size,kind]=prim[f.prim]
    if(size===1){
     w.grow(n)
     if(x&&x.length>=n){if(x instanceof Uint8Array||x instanceof Int8Array)w.buf.set(x.length===n?x:x.subarray(0,n),w.pos);else for(let i=0;i<n;i++)w.buf[w.pos+i]=x[i]}
     w.pos+=n
    }else{
     w.align(size);w.grow(n*size)
     for(let i=0;i<n;i++){w.view['set'+kind](w.pos,x?x[i]??0:0,true);w.pos+=size}
    }
   }else if(f.str){for(let i=0;i<n;i++)wstr(w,x?.[i]??'')}
   else for(let i=0;i<n;i++)write(w,f.base,x?.[i])
   continue
  }
  if(f.str)wstr(w,x??'')
  else if(f.prim){
   const [size,kind]=prim[f.prim]
   w.align(size);w.grow(size)
   if(f.prim==='bool')x=x?1:0
   w.view['set'+kind](w.pos,kind.startsWith('Big')?BigInt(x??0):(x??0),size>1?true:undefined);w.pos+=size
  }else write(w,f.base,x)
 }
}
const enc=new TextEncoder(),dec=new TextDecoder()
function wstr(w,s){
 w.align(4)
 w.grow(4+3*s.length+1)
 const n=enc.encodeInto(s,w.buf.subarray(w.pos+4)).written
 w.buf[w.pos+4+n]=0
 w.view.setUint32(w.pos,n+1,true);w.pos+=5+n
}
export function encode(type,obj,hint=256){
 const w=new Cdr(hint)
 write(w,type,obj)
 return w.result()
}
function read(r,type){
 const out={}
 for(const f of schemaOf(type)){
  if(f.array!==null){
   let n=f.array
   if(n==='seq'){align(r,4);n=r.view.getUint32(r.pos,true);r.pos+=4}
   if(f.prim){
    const [size,kind]=prim[f.prim]
    if(size===1){const a=r.buf.slice(r.pos,r.pos+n);r.pos+=n;out[f.name]=f.prim==='int8'?new Int8Array(a.buffer):a}
    else{
     align(r,size)
     const T=typed[f.prim]
     if(T){const a=new T(n);for(let i=0;i<n;i++){a[i]=r.view['get'+kind](r.pos,true);r.pos+=size}out[f.name]=a}
     else{const a=[];for(let i=0;i<n;i++){a.push(r.view['get'+kind](r.pos,true));r.pos+=size}out[f.name]=a}
    }
   }else if(f.str){const a=[];for(let i=0;i<n;i++)a.push(rstr(r));out[f.name]=a}
   else{const a=[];for(let i=0;i<n;i++)a.push(read(r,f.base));out[f.name]=a}
   continue
  }
  if(f.str)out[f.name]=rstr(r)
  else if(f.prim){
   const [size,kind]=prim[f.prim]
   align(r,size)
   let x=r.view['get'+kind](r.pos,size>1?true:undefined);r.pos+=size
   if(f.prim==='bool')x=!!x
   out[f.name]=x
  }else out[f.name]=read(r,f.base)
 }
 return out
}
const align=(r,n)=>{r.pos+=(n-((r.pos-4)&(n-1)))&(n-1)}
function rstr(r){
 align(r,4)
 const n=r.view.getUint32(r.pos,true)
 const s=dec.decode(r.buf.subarray(r.pos+4,r.pos+4+Math.max(0,n-1)))
 r.pos+=4+n
 return s
}
export function decode(type,bytes){
 const u=bytes instanceof Uint8Array?bytes:new Uint8Array(bytes)
 if(u.length<4||u[1]!==1)throw Error('Only little endian CDR is supported')
 return read({buf:u,view:new DataView(u.buffer,u.byteOffset,u.byteLength),pos:4},type)
}
// ------------------------------------------------------------------ helpers shared by the link
export const stamp=ns=>({sec:Math.floor(ns/1e9),nanosec:ns%1e9})
export const header=(ns,frame)=>({stamp:stamp(ns),frame_id:frame})
export const timeNs=t=>t.sec*1e9+t.nanosec
