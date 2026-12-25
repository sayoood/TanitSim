import test from 'node:test'
import assert from 'node:assert/strict'
import {verifyArc} from '../src/track-check.js'
import {brakeStep,checkAssist,detector,signalVersion} from '../src/signal-assist.js'
import {calibratedRig} from '../src/calibrated.js'
import {calibrate} from '../src/data.js'
const raw={steer:-.07,brake:0,throttle:.34}
const lamp=(line=10,color='red')=>({color,line,heads:color==='green'?[410,166,500,168]:[410,146,500,148]})
const none={color:'unknown',line:null,heads:null}
const first=brakeStep(null,lamp(),6,2.4,raw)
const second=brakeStep(first.trace.state,lamp(9.4),6,2.4,raw)
test('only two consistent observations of the red pair and stop stripe enable braking',()=>{
 assert.deepEqual(first.applied,raw)
 assert.equal(second.trace.action,'brake')
 assert.ok(second.applied.brake>.28)
 assert.equal(second.applied.throttle,0)
 assert.equal(second.applied.steer,raw.steer)
 const prev=first.trace.state
 for(const o of [lamp(19),lamp(null),lamp(9,'green'),lamp(9,'amber'),none]){
  assert.deepEqual(brakeStep(prev,o,6,2.4,raw).applied,raw)
 }
 assert.deepEqual(first.trace.raw,raw)
 const full={...raw,brake:1,throttle:0}
 assert.deepEqual(brakeStep(prev,lamp(9.4),6,2.4,full).applied,full)
})
test('signal loss cannot release a hold and only three green observations return pedal control',()=>{
 let step=second
 for(const o of [none,none,lamp(4.5,'green'),none,lamp(4.5,'green'),lamp(4.5,'green')]){
  step=brakeStep(step.trace.state,o,0,2.4,raw)
  assert.equal(step.trace.action,'hold');assert.ok(step.applied.brake>0)
 }
 step=brakeStep(step.trace.state,lamp(4.5,'green'),0,2.4,raw)
 assert.equal(step.trace.action,'release')
 assert.deepEqual(step.applied,raw)
})
test('single light, mixed colours, missing lamps and wrong rig cannot produce a red pair',()=>{
 const c=calibrate(calibratedRig()[0])
 assert.throws(()=>detector({...c,width:1920}))
 const read=detector(c)
 const pixels=new Uint8ClampedArray(960*512*4)
 const dot=(x,y,k)=>{for(let a=-4;a<=4;a++)for(let b=-4;b<=4;b++){
  const i=4*(x+a+(y+b)*960)
  pixels[i]=pixels[i+1]=pixels[i+2]=0
  if(a*a+b*b<=16)pixels[i+k]=230
 }}
 assert.equal(read(pixels).color,'unknown')
 dot(440,150,0)
 assert.equal(read(pixels).color,'unknown')
 dot(525,152,1)
 assert.equal(read(pixels).color,'unknown')
 dot(525,152,0)
 assert.equal(read(pixels).color,'red')
 assert.equal(read(pixels).line,null)
})
test('an assisted recording must explain all changes to applied pedals',()=>{
 const trajectory=Array.from({length:20},(_,i)=>[1.32*(i+1),0,0])
 const input=verifyArc(trajectory,6,2.8,'arc-ddc-v2')
 const a=brakeStep(null,lamp(),6,2.4,input)
 const b=brakeStep(a.trace.state,lamp(9.4),6,2.4,input)
 const frames=[a,b].map(({trace,applied},i)=>({tick:i*6,ego:{v:6,junctionsOnly:true},result:{...applied,plan:{
  name:'REFe P5C C1',tracker:'arc-ddc-v2',ddc:.9,trajectory,cameraBrake:trace}}}))
 const m={frames,part:1,scheduleOrigin:0,rig:calibratedRig(),signalAssist:signalVersion,route:{driver:'refe'},mode:'External · sync',syncTicks:6,config:{repeaters:true,refeMode:'feedback'}}
 checkAssist(m,2.4)
 assert.throws(()=>checkAssist({...m,scheduleOrigin:6},2.4))
 assert.throws(()=>checkAssist({...m,frames:frames.slice(1)},2.4))
 assert.throws(()=>checkAssist({...m,signalAssist:undefined},2.4))
 assert.throws(()=>checkAssist({...m,syncTicks:12},2.4))
 const copy=structuredClone(m)
 copy.frames[1].result.steer=.2
 assert.throws(()=>checkAssist({...m,rig:[...m.rig].reverse()},2.4))
 const fake=structuredClone(m)
 fake.frames[1].result.plan.cameraBrake.raw.throttle=.999
 assert.throws(()=>checkAssist(fake,2.4))
 assert.throws(()=>checkAssist(copy,2.4))
 const extra=structuredClone(m)
 extra.frames[1].result.brake=1
 assert.throws(()=>checkAssist(extra,2.4))
})

test('synchronized controller reads vx from the actual C1 packet and keeps the raw pedals',async t=>{
 const {Controller}=await import('../src/data.js')
 const base=new Controller()
 const cam={name:'CAM_F0',jpeg:'data:image/jpeg;base64,AQID'}
 const packet={ego:{vx:6,tire_steering_angle:0},tick:6,cameras:[cam]}
 const trajectory=Array.from({length:20},(_,i)=>[1.32*(i+1),0,0])
 const input=verifyArc(trajectory,6,2.8,'arc-ddc-v2')
 const expected=brakeStep(first.trace.state,lamp(9.4),6,2.4,input)
 const response={...input,tick:6,plan:{name:'REFe P5C C1',tracker:'arc-ddc-v2',ddc:.91,trajectory}}
 t.mock.method(globalThis,'fetch',async()=>({ok:true,json:async()=>structuredClone(response)}))
 const brake={read:async bytes=>bytes[0]===1?lamp(9.4):none,
  apply:(o,v,command)=>brakeStep(first.trace.state,o,v,2.4,command)}
 const result=await base.request(packet,{},'sync',null,brake)
 assert.deepEqual(result.control,expected.applied)
 assert.deepEqual(result.plan.cameraBrake,expected.trace)
 const stock=await base.request(packet,{},'sync')
 assert.deepEqual(stock.control,input)
 assert.equal(stock.plan.cameraBrake,undefined)
 const invalid=await base.request({...packet,ego:{tire_steering_angle:0}}, {},'sync',null,brake)
 assert.equal(invalid,undefined);assert.equal(base.last,null)
 response.throttle=.999
 assert.equal(await base.request(packet,{},'sync',null,brake),undefined)
 response.throttle=input.throttle
 response.plan={tracker:'arc-ddc-v2'}
 assert.equal(await base.request(packet,{},'sync',null,brake),undefined)
})
test('unrelated greens or a shifted red pair do not advance the same track',()=>{
 const wrong={...lamp(9.4),heads:[300,160,397,162]}
 assert.equal(brakeStep(first.trace.state,wrong,6,2.4,raw).trace.action,'observe')
 for(const heads of [wrong.heads,[410,146,500,148],[411,166,475,168],[410,110,500,112]]){
  let entry=second
  for(let i=0;i<5;i++){
   entry=brakeStep(entry.trace.state,{heads,color:'green',line:null},0,2.4,raw)
   assert.equal(entry.trace.action,'hold')
   assert.equal(entry.trace.state.greens,0)
  }
 }
})
test('stalled image decode is cancelled and failed decode cancels the bridge',async t=>{
 const {Controller}=await import('../src/data.js')
 const base=new Controller()
 const packet={ego:{vx:6,tire_steering_angle:0},tick:6,cameras:[{name:'CAM_F0',jpeg:'data:image/jpeg;base64,AQID'}]}
 let signal,updates=0
 t.mock.method(globalThis,'fetch',async(_,args)=>{signal=args.signal;return {ok:true}})
 const pending=base.request(packet,{},'sync',null,{read:()=>new Promise(()=>{}),apply:()=>updates++})
 base.abort.abort()
 assert.equal(await pending,undefined)
 assert.equal(base.failure.reason,'deadline')
 assert.equal(base.completed,6)
 await base.request(packet,{},'sync',null,{read:()=>{throw Error('decode')},apply:()=>updates++})
 assert.equal(signal.aborted,true)
 assert.equal(updates,0)
})

test('predict signal size through a brief occlusion as ego moves forward',()=>{
 const red={color:'red',line:17.8,heads:[481,174.5,546,176]}
 let entry=brakeStep(null,red,8,2.4,raw)
 entry=brakeStep(entry.trace.state,{...red,line:17},8,2.4,raw)
 assert.equal(entry.trace.action,'brake')
 for(const v of [7.75,7.5,7.25])entry=brakeStep(entry.trace.state,none,v,2.4,raw)
 for(const [v,gap] of [[7,71],[6.75,72],[6.5,73.5]]){
  entry=brakeStep(entry.trace.state,{color:'green',line:null,heads:[481,183,481+gap,184.5]},v,2.4,raw)
 }
 assert.equal(entry.trace.action,'release')
})
