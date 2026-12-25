import test from 'node:test'
import assert from 'node:assert/strict'
import {availableGrip} from '../src/grip.js'
import {createSim,step,DT} from '../src/sim.js'
import {Recording,camera} from '../src/data.js'
import {openTimeline} from '../src/timeline.js'
test('Combined acceleration bound holds while braking, turning and reversing',()=>{
 for(const v of [-7,-2,0,1,7,23,45])for(const a of [-9,-3,0,3,7])for(const curvature of [-.2,0,.2])for(const mu of [.1,.45,.9]){
  const p=availableGrip(v,v+DT*a,curvature,mu,DT)
  assert.ok(Math.hypot((p.speed-v)/DT,p.speed*p.yaw)<=9.80665*mu+1e-10)
  assert.ok(p.scale>0&&p.scale<=1)
 }
})
test('Lower grip lengthens a straight stop. Reference run stays reproducible',()=>{
 const stop=mu=>{
  const s=createSim(0,{density:0,walkers:0,friction:mu})
  s.ego.v=10
  while(s.tick<600&&s.ego.v>0)step(s,{throttle:0,steer:0,brake:1})
  assert.equal(s.contacts,0);assert.equal(s.ego.v,0)
  return s.meters
 }
 assert.equal(stop(undefined),stop(0))
 assert.ok(Math.abs(stop(.25)-100/(2*.25*9.80665))<.09)
 assert.ok(stop(.25)>3*stop(1))
 for(const bad of [false,null,NaN,-.1,1.3,'0.5'])assert.throws(()=>createSim(0,{friction:bad}),/tire grip/)
})
test('Unmarked capture keeps weather and grip settings, rejects inconsistent masks',async()=>{
 const make=async edit=>{
  const s=createSim(5,{friction:.45}),r=new Recording(s,[camera()],'Route pilot',[])
  r.meta.unmarked=true
  r.push(s,{unmarked:true,hour:12},null,{})
  edit?.(r.meta)
  return r.zip('manual')
 }
 const t=await openTimeline([await make()])
 assert.equal(t.meta.unmarked,true);assert.equal(t.meta.config.friction,.45)
 await assert.rejects(openTimeline([await make(m=>m.frames[0].weather.unmarked=false)]),/Stone Lane/)
 await assert.rejects(openTimeline([await make(m=>m.config.friction=10)]),/tire grip/)
})

