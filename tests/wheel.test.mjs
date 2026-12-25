import test from 'node:test'
import assert from 'node:assert/strict'
import {sample,handwheel,readDevices,released,valid,normalized,captureStep,interlock,neutral,gamepads} from '../src/wheel.js'
import {createSim} from '../src/sim.js'
import {Recording,camera} from '../src/data.js'
import {openTimeline} from '../src/timeline.js'
function two(x=.11,t=.9,b=.02,invert=false){
 return sample([{index:invert?4:0,id:'wheel',axes:[0,x],buttons:[]},null,
  {index:invert?0:4,id:'pedals',axes:[t],buttons:[{value:b}]}])
}
function setup(states){
 return states.reduce((draft,s)=>captureStep(draft,s),{}).profile
}
const p=setup([two(),two(-.94),two(.8),two(.11,-1),two(.11,.9,.95)])
test('two devices, independent inversions, asymmetric steering and brake button preserve endpoints on slot changes',()=>{
 assert.ok(valid(p))
 assert.deepEqual(normalized(p,two()),{steer:0,throttle:0,brake:0})
 assert.deepEqual(normalized(p,two(-1,-1,.95,true)),{steer:-1,throttle:1,brake:1})
 assert.deepEqual(normalized(p,two(.8,-1,.02)),{steer:1,throttle:1,brake:0})
 assert.ok(neutral(normalized(p,two(.118,.87,.025))))
 for(let i=1;i<200;i++){
  const u=i/100-1,x=.11+u*(u<0?1.05:.69)
  const q=normalized({...p,steerDead:0,exponent:1.55},two(x))
  assert.ok(Math.abs(q.steer-Math.sign(u)*Math.abs(u)**1.55)<1e-12)
 }
})
test('one USB unit can expose one combined pedal axis with opposite polarity',()=>{
 const one=(x=0,v=.04)=>sample([{id:'combined',index:0,axes:[x,v],buttons:[]}])
 const combined=setup([one(),one(.95),one(-1),one(0,-1),one(0,.92)])
 assert.deepEqual(normalized(combined,one(.95,-1)),{steer:-1,throttle:1,brake:0})
 assert.deepEqual(normalized(combined,one(-1,.92)),{steer:1,throttle:0,brake:1})
 assert.throws(()=>setup([one(),one(.95),one(-1),one(0,-1),one(0,-.8)]),/same direction/)
})
test('ambiguous candidates need explicit selection, no travel and same-side steering fail closed',()=>{
 const draft=captureStep({},two())
 const snap=sample([{index:0,id:'wheel',axes:[-.97,-.89],buttons:[]},{id:'pedals',index:2,axes:[.9],buttons:[{value:.01}]}])
 assert.throws(()=>captureStep(draft,snap),/one control/)
 const candidate=[...snap.channels.values()].find(c=>c.type==='axis'&&c.index===1)
 const left=captureStep(draft,snap,candidate.code)
 assert.equal(left.left.index,1)
 assert.throws(()=>captureStep(left,two(-.7)),/other side/)
 assert.throws(()=>captureStep(draft,two(.13)),/farther/)
 assert.throws(()=>captureStep(draft,sample([])),/devices changed/)
})
test('missing, duplicate, malformed and blocked devices cannot supply input or arm a profile',()=>{
 const w={id:'wheel',index:0,axes:[0,.11],buttons:[]}
 const f={id:'pedals',index:1,axes:[.9],buttons:[{value:.02}]}
 assert.equal(normalized(p,sample([w])),null)
 assert.equal(normalized(p,sample([w,{...w,index:2},f])),null)
 assert.equal(normalized(p,sample([w,{...f,connected:false}])),null)
 assert.equal(normalized(p,two(NaN)),null)
 assert.equal(normalized(p,two(.2,.8,Infinity)),null)
 for(const change of [{version:2},{wheel:null},{exponent:NaN},{steerDead:1},{pedalDead:-.02},{throttle:{...p.throttle,index:999}}]){
  assert.equal(normalized({...p,...change},two()),null)
 }
 assert.deepEqual(gamepads({getGamepads(){throw Error('Permission denied')}}),[])
})
test('interlock never enables on insertion with gas down or with lost focus',()=>{
 const q=interlock(),rest=normalized(p,two()),live=normalized(p,two(.54,-.9,.05))
 const locked={steer:0,throttle:0,brake:1}
 assert.deepEqual(q.step(live,0),{...locked,state:'neutral'})
 assert.equal(q.step(rest,100).state,'neutral')
 assert.equal(q.step(rest,399).state,'neutral')
 assert.equal(q.step(rest,400).state,'ready')
 assert.deepEqual(q.step(live,401),{...live,state:'ready'})
 assert.deepEqual(q.step(null,412),{...locked,state:'missing'})
 assert.equal(q.step(live,2000).state,'neutral')
 assert.equal(q.step(rest,2200).state,'neutral')
 assert.equal(q.step(live,2550).state,'neutral')
 assert.equal(q.step(rest,2600).state,'neutral')
 assert.equal(q.step(rest,2900).state,'ready')
 assert.deepEqual(q.step(live,2950,false),{...locked,state:'focus'})
 assert.equal(q.step(live,3300).state,'neutral')
})
test('recorded blocked controls cannot masquerade as throttle or active steering',async()=>{
 const s=createSim()
 const store=new Recording(s,[camera()],'Manual',[])
 s.ego.wheel={state:'focus',steer:0,brake:1,throttle:0}
 store.push(s,{hour:12},null,{front:'data:image/jpeg;base64,AQID'})
 const run=await openTimeline([await store.zip('manual')])
 assert.equal(run.rows[0].wheelStatus,'focus')
 for(const e of [{state:'unknown'},{brake:0},{steer:.1},{throttle:.5}]){
  store.meta.frames[0].ego.wheel={...s.ego.wheel,...e}
  await assert.rejects(openTimeline([await store.zip('manual')]),/wheel command/)
 }
})

test('wide dead zones do not silently arm a held input and API failures have usable diagnostics',()=>{
 const wide={...p,steerDead:.2,pedalDead:.2,exponent:2}
 const turned=two(.11+.69*.34),pressed=two(.11,.9-1.9*.19)
 for(const q of [turned,pressed]){
  const values=normalized(wide,q)
  assert.ok(neutral(values))
  assert.equal(released(wide,q),false)
  const lock=interlock()
  for(const ms of [0,340,740])assert.equal(lock.step(values,ms,true,released(wide,q,values)).state,'neutral')
 }
 assert.equal(released(wide,two()),true)
 assert.match(readDevices({}).issue,/unavailable/)
 assert.match(readDevices({getGamepads(){throw Error()}}).issue,/blocked/)
})

test('handwheel uses linear travel before the steering curve, unit degrees',()=>{
 const q={...p,rotation:1080,exponent:1.75,steerDead:.15}
 assert.equal(handwheel(q,two()),0)
 assert.equal(handwheel(q,two(-.94)),-540)
 assert.equal(handwheel(q,two(.8)),540)
 assert.ok(Math.abs(handwheel(q,two(.11+.345))-270)<1e-10)
 assert.equal(valid({...q,rotation:99999}),false)
})
test('60 Hz wheel export retains a one-tick dropout over a clip cut and excludes earlier inputs',async()=>{
 const {wheelCSV}=await import('../src/analysis.js')
 const s=createSim(),frame=(tick,state)=>({tick,steer:0,brake:state==='ready'?0:1,throttle:0,state,angle:0})
 const part=n=>{
  const r=new Recording(s,[camera()],'Manual',[])
  Object.assign(r.meta,{session:20,part:n,scheduleOrigin:0})
  return r
 }
 s.ego.wheel={state:'ready',steer:0,throttle:0,brake:0,angle:0}
 s.wheelCommands=[frame(0,'ready')]
 const first=part(1)
 first.push(s,{hour:12},null,{front:'data:image/jpeg;base64,AQID'})
 s.tick=3;s.time=.05
 s.wheelCommands=[frame(1,'missing'),frame(2,'neutral'),frame(3,'neutral')]
 s.ego.wheel={state:'neutral',steer:0,throttle:0,brake:1,angle:0}
 const second=part(2)
 second.push(s,{hour:12},null,{})
 const a=await first.zip('continuation'),b=await second.zip('manual')
 const run=await openTimeline([b,a])
 assert.equal(run.rows[1].wheelStatus,'neutral')
 assert.equal(run.rows[1].wheelInputs[0].tick,1)
 const csv=wheelCSV(run.rows).trim().split('\r\n')
 assert.equal(csv.length,5);assert.match(csv[2],/^1,.*missing,0$/)
 second.meta.frames[0].wheelInputs[1].tick=1
 await assert.rejects(openTimeline([a,await second.zip('manual')]),/wheel timestamp/)
})
