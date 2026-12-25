import {flash} from './circulation.js'
import {bladeState} from './wipers.js'
import {motorway,town} from './sim.js'
const clamp=(v,max=1)=>Math.max(0,Math.min(max,v))
export const initialMix=()=>({level:42,motor:70,road:76,air:60,traffic:74,cabin:78,station:0,radio:24,listener:0})

// Everything is derived from one live or recorded state. No microphone or fetch.
export function soundFrame(sim,w,view,mix){
 const e=sim.ego,speed=Math.abs(e.v),s=Math.sin(e.h),c=Math.cos(e.h)
 const garage=!!e.parking
 const inside=mix.listener===1||mix.listener===0&&view==='cabin'
 const snow=garage?0:clamp(w.snow||0),rain=garage?0:clamp(w.rain||0)
 const fast=motorway(e.s),urban=town(e.s)||e.u!=null
 const rolling=clamp(Math.sqrt(speed/23),1.4)
 const vehicles=[]
 for(const a of sim.cars){
  if(a.kind==='person'||a.kind==='cyclist'||a.parked||garage&&
    (a.level!==e.parking.level-1||a.v===0))continue
  const dx=a.x-e.x,dz=a.z-e.z,r=Math.hypot(dx,dz)
  if(r>75||!Number.isFinite(r))continue
  const right=dx*c+dz*s,forward=dx*s-dz*c
  const radial=((a.v*Math.sin(a.h)-e.v*s)*dx+(e.v*c-a.v*Math.cos(a.h))*dz)/Math.max(1,r)
  const heavy=a.kind==='truck'||a.kind==='bus'
  const gain=(heavy?1.32:1)*(forward<0?.77:1)/Math.sqrt(1+(r/4)**2)
  const doppler=343/(343+Math.max(-90,Math.min(90,radial)))
  const rpm=760+Math.abs(a.v)*76/(1+.24*Math.floor(Math.abs(a.v)/9))
  const hz=rpm/60*(heavy?1.55:2.1)*doppler
  const voice={id:a.id,gain,hz,pan:Math.max(-1,Math.min(1,right/Math.max(3,r))),roll:clamp(Math.abs(a.v)/18)}
  let k=0
  while(k<vehicles.length&&vehicles[k].gain>=gain)k++
  if(k<4){vehicles.splice(k,0,voice);vehicles.length=Math.min(4,vehicles.length)}
 }
 const blade=bladeState(sim)
 const wipe=blade.duration?Math.abs(Math.sin(blade.phase*2*Math.PI)):0
 const slip=clamp((Math.abs(e.yaw*speed)-3)*.16+1-(e.gripScale??1))
 return {tick:sim.tick,level:mix.level/100,inside,garage,vehicles,traffic:mix.traffic/100,
  hz:52+speed*16.8,drive:mix.motor/100*clamp(speed/2)*(.16+.27*rolling+.44*e.throttle+.25*e.braking),
  regen:e.braking>.04||e.acc<-.65,road:mix.road/100*rolling*(garage?.83:fast?.88:urban?1:1.13),slip,
  snow:Math.sqrt(snow),wet:Math.sqrt(rain)*(1-snow),rain,wind:mix.air/100*clamp((speed+(garage?0:.56*(w.wind||0)))/32,1.5)**1.55,
  cab:inside?mix.cabin/100:0,wipe,indicator:e.indicator?flash(sim.tick)?1:-1:0,
  radio:inside&&mix.station?mix.radio/100:0,station:mix.station}
}

export function audioDevice(){
 const mix=initialMix()
 let ctx,node,enabling,last=-1,live=false,active=false
 function silence(){
  if(live)node.port.postMessage(null)
  last=-1;live=false
 }
 async function enable(){
  if(enabling)return enabling
  enabling=(async()=>{
   try{
    if(!ctx)ctx=new AudioContext({latencyHint:'interactive'})
    await ctx.resume()
    if(!node){
     await ctx.audioWorklet.addModule(new URL('./audio-worklet.js',import.meta.url))
     node=new AudioWorkletNode(ctx,'taniworld-road',{numberOfInputs:0,numberOfOutputs:1,outputChannelCount:[2]})
     node.connect(ctx.destination)
    }
    active=true
   }catch(err){
    await dispose()
    throw err
   }finally{enabling=null}
  })()
  return enabling
 }
 async function dispose(){
  active=false;silence()
  node?.disconnect()
  const old=ctx;node=ctx=null
  if(old&&old.state!=='closed')await old.close()
 }
 function update(sim,w,view,running,force=false){
  if(!active)return
  if(!running||document.hidden){silence();return}
  if(!force&&sim.tick===last)return
  last=sim.tick
  node.port.postMessage(soundFrame(sim,w,view,mix))
  live=true
 }
 return {mix,get active(){return active},enable,dispose,silence,update}
}
