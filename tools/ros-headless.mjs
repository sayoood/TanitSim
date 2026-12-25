// Headless TaniWorld with ROS 2: the 60 Hz core in Node, no pictures, faster than real time.
//   node --import ./tools/test-scene.mjs tools/ros-headless.mjs [options]
// Options: --url ws://127.0.0.1:8795 (bridge; --no-ros disables it)  --mode lockstep|realtime  --period 1 (ticks per command)
//   --zone 0 --seed 42 --density 32  --seconds 60 | --ticks N  --speed 0 (1 = real time, 0 = as fast as possible)
//   --mcap file.mcap  --pilot (built-in driver instead of ROS commands)  --rates imu=1,gps=1  --quiet
import {openSync,writeSync,closeSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {createSim,step,pilot,DT} from '../src/sim.js'
import {createRosLink,webSocketTransport,loopbackPair} from '../src/ros-link.js'
const args=process.argv.slice(2)
const flag=k=>args.includes('--'+k)
const val=(k,d)=>{const i=args.indexOf('--'+k);return i<0?d:args[i+1]}
const num=(k,d)=>Number(val(k,d))
const mode=val('mode','lockstep'),period=num('period',1),zone=num('zone',0),seed=num('seed',42),density=num('density',32)
const ticksMax=args.includes('--ticks')?num('ticks',0):Math.round(num('seconds',60)*60),paceFactor=num('speed',0)
const url=val('url','ws://127.0.0.1:8795')
const noRos=flag('no-ros'),usePilot=flag('pilot')||noRos
const rates={},topics={}
for(const kv of (val('rates','')||'').split(',').filter(Boolean)){const [k,v]=kv.split('=');rates[k]=Number(v)}
for(const k of (val('off','')||'').split(',').filter(Boolean))topics[k]=false
const sleep=()=>new Promise(r=>setImmediate(r))
const make=()=>createSim(zone,{seed,density})
let sim=make(),link=null,fd=null,epochHash=createHash('sha256')
let resetRequested=null
const transport=noRos?loopbackPair()[0]:webSocketTransport(url)
if(!noRos&&!flag('quiet'))console.error('connecting to',url)
try{
 link=createRosLink({transport,mode,period,rig:()=>[],lidars:()=>[],control:!usePilot,rates,topics,seed:seed,wallStamp:flag('wall'),
  onReset:r=>{resetRequested=r}})
 await link.open(sim)
}catch(err){console.error(err.message);process.exit(2)}
if(val('mcap')){
 fd=openSync(val('mcap'),'w')
 link.startRecording(bytes=>writeSync(fd,bytes))
}
const t0=performance.now()
let steps=0
const hashTick=()=>{
 const e=sim.ego,b=Buffer.alloc(32);b.writeDoubleLE(e.x,0);b.writeDoubleLE(e.z,8);b.writeDoubleLE(e.h,16);b.writeDoubleLE(e.v,24)
 epochHash.update(b)
}
let wallNext=performance.now()
while(sim.tick<ticksMax||resetRequested){
 if(resetRequested){
  const r=resetRequested;resetRequested=null
  if(r.seed!=null)sim=createSim(zone,{seed:r.seed,density});else sim=make()
  epochHash=createHash('sha256')
  await link.reset(sim)
  continue
 }
 if(!link.canStep()){await sleep();continue}
 if(paceFactor>0){
  // Sleep most of the wait, then yield in a tight loop: Windows timers are too coarse for 60 Hz.
  for(let wait=wallNext-performance.now();wait>0;wait=wallNext-performance.now())await (wait>4?new Promise(r=>setTimeout(r,wait-3)):sleep())
  wallNext=Math.max(wallNext+DT*1000/paceFactor,performance.now()-100)
 }
 const cmd=usePilot?pilot(sim):link.command(sim)??{steer:0,throttle:0,brake:.3,reverse:false}
 step(sim,cmd)
 steps++
 hashTick()
 link.afterStep(sim)
 // Let incoming frames in. In lockstep this happens while waiting; in real time every few steps.
 if(mode==='realtime'&&steps%4===0)await sleep()
}
const wall=(performance.now()-t0)/1000
const mcap=link.stopRecording?.()
if(fd!=null)closeSync(fd)
const summary={ticks:sim.tick,simSeconds:+(sim.tick*DT).toFixed(2),wallSeconds:+wall.toFixed(2),speedupFactor:+(sim.tick*DT/wall).toFixed(2),stepsPerSecond:Math.round(steps/wall),
 mode,period,hash:epochHash.digest('hex'),egoX:sim.ego.x,egoZ:sim.ego.z,event:sim.event||'',contacts:sim.contacts||0,
 sent:link.stats.sent,mbSent:+(link.stats.bytes/1e6).toFixed(2),commands:link.stats.commands,stale:link.stats.stale,mcap}
console.log('SUMMARY '+JSON.stringify(summary))
link.close()
process.exit(0)
