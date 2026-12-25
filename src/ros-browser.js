// ROS 2 in the running page: panel, connection to the local bridge, and the three hooks main.js calls.
// Loaded on demand (import('./ros-browser.js')), so the simulator pays nothing while ROS 2 is off.
//   const ros=createRosBrowser(host)   host: {sim(), rig(), jpeg(cams)->{name:dataURL}, lidars():[cfg], clouds():{id:cloud}, enableLidar():Promise, reset(seed), toast(text)}
//   ros.canStep()  false while the link waits for a command (lockstep) or is paused
//   ros.command()  the driving command from ROS 2, or null when ROS 2 is off or does not drive
//   ros.after(sim) once per simulation step, after step()
//   ros.reset(sim) after the simulator object was replaced
import {createRosLink,webSocketTransport} from './ros-link.js'
const bytesOfDataUrl=s=>{const b=atob(s.slice(s.indexOf(',')+1)),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);return u}
export function createRosBrowser(host){
 let link=null,transport=null,timer=0,last={t:0,sent:0,bytes:0,rate:0,mbps:0},error='',parts=null
 const opts={url:'ws://127.0.0.1:8795',mode:'lockstep',period:6,control:true,cameras:true,lidar:false}
 async function start(){
  if(link)return
  error=''
  try{
   transport=webSocketTransport(opts.url)
   transport.onClose(()=>{if(link){error='Bridge closed the connection';stop(true)}})
   const needCloud=opts.lidar
   if(needCloud)await host.enableLidar?.()
   link=createRosLink({transport,mode:opts.mode,period:opts.period,control:opts.control,wallStamp:location.search.includes('rosWall'),rig:()=>host.rig(),lidars:()=>needCloud?host.lidars():[],
    cameras:opts.cameras?(sim,cams)=>{const urls=host.jpeg(cams),out={};for(const c of cams)if(urls[c.name])out[c.name]=bytesOfDataUrl(urls[c.name]);return out}:null,
    clouds:needCloud?()=>host.clouds():null,pending:needCloud?()=>host.lidarBusy?.():false,
    onReset:r=>host.reset(r.seed)})
   await link.open(host.sim())
   last={t:performance.now(),sent:0,bytes:0,rate:0,mbps:0}
   host.toast('ROS 2 connected · '+(opts.mode==='lockstep'?'Lockstep, '+opts.period+' ticks per command':'Real time'),3500)
  }catch(e){
   error=e.message;try{transport?.close()}catch{}
   link=null;transport=null
   host.toast(error,5200)
  }
 }
 function stop(silent=false){
  if(!link)return
  const l=link;link=null
  l.close();transport=null
  if(parts)stopRecording()
  if(!silent)host.toast('ROS 2 off',2200)
 }
 function startRecording(){
  if(!link||parts)return
  parts=[]
  try{link.startRecording(b=>parts.push(b.slice()))}catch(e){parts=null;host.toast(e.message,3000)}
 }
 function stopRecording(){
  if(!parts)return
  const summary=link?.stopRecording()
  const blob=new Blob(parts,{type:'application/octet-stream'})
  parts=null
  const a=document.createElement('a')
  a.href=URL.createObjectURL(blob);a.download='taniworld-'+Date.now()+'.mcap';a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),4000)
  return summary
 }
 function status(){
  if(!link)return error||'Off'
  const now=performance.now(),s=link.stats
  if(now-last.t>800){last={t:now,sent:s.sent,bytes:s.bytes,rate:(s.sent-last.sent)*1000/(now-last.t),mbps:(s.bytes-last.bytes)/1048.576/(now-last.t)}}
  return 'Connected · '+Math.round(last.rate)+' msg/s · '+last.mbps.toFixed(2)+' MB/s · '+s.commands+' commands'+(link.waiting?' · waiting for command':'')+(link.paused?' · paused':'')+(parts?' · recording '+(link.recording.bytes/1048576).toFixed(1)+' MiB':'')
 }
 function panel(ctx){
  const {add,select,on,$}=ctx
  ctx.panel('ROS 2')
  add('<p>Publishes /clock, /tf, /odom, IMU, GPS, cameras, lidar and ground truth objects as real ROS 2 topics and takes AckermannDriveStamped, Twist or pedal commands. Start the bridge first: <code>ros2 run tani_ros2 bridge</code>. It listens on this computer only.</p>')
  select('ROS 2',['Off','On'],link?1:0,async i=>{if(i)await start();else stop();panel(ctx)})
  select('Mode',['Lockstep · waits for each command','Real time'],opts.mode==='lockstep'?0:1,i=>{opts.mode=i?'realtime':'lockstep';if(link)host.toast('Applies at the next start',2200)})
  select('Ticks per command',['1 · 60 Hz','2 · 30 Hz','3 · 20 Hz','6 · 10 Hz','10 · 6 Hz','30 · 2 Hz'],[1,2,3,6,10,30].indexOf(opts.period),i=>{opts.period=[1,2,3,6,10,30][i]})
  select('Driving',['ROS 2 commands','Built-in driver or keyboard'],opts.control?0:1,i=>{opts.control=!i})
  select('Camera pictures',['Off','On'],opts.cameras?1:0,i=>{opts.cameras=!!i})
  select('Lidar',['Off','On (needs Lidar settings)'],opts.lidar?1:0,i=>{opts.lidar=!!i})
  add('<label class="field"><span>Bridge</span><input id="rosUrl" type="text" spellcheck="false"></label>')
  const url=$('rosUrl');url.value=opts.url;url.onchange=()=>{if(/^ws:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/?$/.test(url.value))opts.url=url.value;else{url.value=opts.url;host.toast('Only this computer is allowed (127.0.0.1 or localhost)',3200)}}
  add('<div class="split"><button id="rosRec">Record MCAP</button><button id="rosSave">Stop and save</button></div><p id="rosStatus"></p>')
  on('rosRec',()=>{if(!link)return host.toast('Switch ROS 2 on first',2400);startRecording()})
  on('rosSave',()=>{stopRecording()})
  const tick=()=>{const e=$('rosStatus');if(!e||!e.isConnected){clearInterval(timer);timer=0;return}e.textContent=status()}
  clearInterval(timer);timer=setInterval(tick,500);tick()
 }
 return {
  get active(){return !!link},panel,start,stop,status,
  canStep:()=>!link||link.canStep(),
  command:()=>link&&opts.control?link.command(host.sim()):null,
  after:sim=>{if(link)link.afterStep(sim)},
  reset:sim=>{if(link)return link.reset(sim)}
 }
}
