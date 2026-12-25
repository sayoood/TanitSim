// Synthetic load for the ROS 2 transport: sends camera-size and lidar-size messages at a fixed rate to the tani bridge
// (binary CDR frames) or to rosbridge (JSON with base64), so that tani_ros2/probe.py can measure rate, bandwidth and latency.
//   node tools/ros-bridge-bench.mjs --target bridge|rosbridge --hz 10 --seconds 15 [--camera-kb 150] [--lidar-points 150000]
import {encode} from '../src/ros-messages.js'
const args=process.argv.slice(2),val=(k,d)=>{const i=args.indexOf('--'+k);return i<0?d:args[i+1]}
const target=val('target','bridge'),hz=Number(val('hz',10)),seconds=Number(val('seconds',15)),camKb=Number(val('camera-kb',150)),points=Number(val('lidar-points',150000))
const url=target==='bridge'?'ws://127.0.0.1:8795':'ws://127.0.0.1:9191'
const ws=new WebSocket(url);ws.binaryType='arraybuffer'
await new Promise((ok,fail)=>{ws.onopen=ok;ws.onerror=()=>fail(Error('cannot connect '+url))})
const cam=new Uint8Array(camKb*1000).map((_,i)=>i*7&255),lidar=new Uint8Array(points*24).map((_,i)=>i*13&255)
const hdr=tick=>({stamp:{sec:Math.floor(tick/60),nanosec:Math.round((tick%60)*1e9/60)},frame_id:'bench'})
const camMsg=tick=>({header:hdr(tick),format:'jpeg',data:cam})
const f=(name,offset,datatype)=>({name,offset,datatype,count:1})
const lidarMsg=tick=>({header:hdr(tick),height:1,width:points,fields:[f('x',0,7),f('y',4,7),f('z',8,7),f('intensity',12,7),f('ring',16,4),f('time',20,7)],is_bigendian:false,point_step:24,row_step:points*24,data:lidar,is_dense:true})
const topics=[{id:1,name:'/bench/camera',type:'sensor_msgs/msg/CompressedImage',qos:'sensor'},{id:2,name:'/bench/lidar',type:'sensor_msgs/msg/PointCloud2',qos:val('lidar-qos','sensor')},{id:3,name:'/tani/wall',type:'std_msgs/msg/String',qos:'reliable'}]
const b64=u=>Buffer.from(u.buffer,u.byteOffset,u.byteLength).toString('base64')
if(target==='bridge')ws.send(JSON.stringify({op:'setup',topics,subs:[],mode:'bench',period:1}))
else for(const t of topics)ws.send(JSON.stringify({op:'advertise',topic:t.name,type:t.type}))
await new Promise(r=>setTimeout(r,1500))
const send=(id,topic,msg,bytes)=>{
 if(target==='bridge'){const b=bytes??encode(topics[id-1].type,msg),m=new Uint8Array(b.length+2);m[0]=id;m[1]=0;m.set(b,2);ws.send(m)}
 else ws.send(JSON.stringify({op:'publish',topic,msg:msg.data instanceof Uint8Array?{...msg,data:b64(msg.data)}:msg}))
}
let tick=0,encodeMs=0,t0=performance.now()
const step=1000/hz
for(let n=0;n<seconds*hz;n++){
 const due=t0+n*step
 while(performance.now()<due)await new Promise(r=>setTimeout(r,1))
 tick=n*6
 const a=performance.now()
 send(3,'/tani/wall',{data:JSON.stringify({tick,wall:Date.now()})})
 send(1,'/bench/camera',camMsg(tick))
 send(2,'/bench/lidar',lidarMsg(tick))
 encodeMs+=performance.now()-a
 while(ws.bufferedAmount>8e6)await new Promise(r=>setTimeout(r,1))
}
await new Promise(r=>setTimeout(r,1500))
console.log('BENCH',JSON.stringify({target,hz,sent:seconds*hz,encodeAndSendMsPerStep:+(encodeMs/(seconds*hz)).toFixed(2),cameraKB:camKb,lidarPoints:points}))
ws.close();process.exit(0)
