import test from 'node:test'
import assert from 'node:assert/strict'
import {orbitClearance,moveOrbit} from '../src/circulation.js'
import {halfLap,loopPose} from '../src/round.js'
import {overlaps,DT,defaults,createSim,step,clamp} from '../src/sim.js'
function stalled(){
 // Front-right splitter case with a mismatched map projection.
 const orbit=halfLap+40
 const ego={x:17.7563,z:-544.1647,h:.88135,v:0,s:546,d:1.75}
 const c={...loopPose(orbit),kind:'car',id:4006,orbit,v:5.7}
 return {ego,cars:[c],cfg:{...defaults,orbitPreview:true},tick:0,emergencyClamps:0}
}
test('Preview detects curved-lane occupancy without relying on the ego map match',()=>{
 const s=stalled(),c=s.cars[0]
 const gap=orbitClearance(c,s.ego,overlaps)
 assert.ok(gap>10&&gap<12)
 assert.equal(orbitClearance(c,{...s.ego,spur:{arm:1,t:28}},overlaps),gap)
 assert.equal(orbitClearance(c,{...s.ego,z:s.ego.z+45},overlaps),Infinity)
 assert.equal(orbitClearance(c,{...s.ego,...loopPose(c.orbit-4)},overlaps),Infinity)
 assert.equal(orbitClearance(c,{...s.ego,v:4},overlaps),Infinity)
})
test('Synthetic removal of an obstacle releases a car even with a stale map projection',()=>{
 const s=stalled(),c=s.cars[0]
 for(;s.tick<60*20;s.tick++){
  const prior=c.v
  moveOrbit(s,c,DT,overlaps)
  assert.ok(prior-c.v<=7.21*DT)
  assert.equal(overlaps(c,s.ego,.7),false)
 }
 assert.ok(c.v<.001)
 assert.equal(s.emergencyClamps,0)
 const rest=c.orbit
 for(;s.tick<60*27;s.tick++){
  const e=s.ego
  e.v=Math.min(6,e.v+.045)
  e.x+=Math.sin(e.h)*e.v*DT;e.z-=Math.cos(e.h)*e.v*DT
  moveOrbit(s,c,DT,overlaps)
  assert.equal(overlaps(c,e),false)
 }

 assert.ok(c.orbit>rest+15)
 assert.equal(s.emergencyClamps,0)
})

test('A scripted reverse and recovery clears the splitter, and the queue restarts',()=>{
 const s=createSim(2,{orbitPreview:true,density:0,circleCars:0,walkers:0,shopWalkers:0,sideTraffic:0,promenade:0,transit:0,overhead:0})
 const e=s.ego,c=stalled().cars[0]
 Object.assign(e,stalled().ego)
 s.cars.push(c)
 function drive(cmd){
  step(s,cmd)
  assert.equal(s.contacts+s.emergencyClamps,0)
  assert.equal(overlaps(c,e),false)
 }
 for(let t=0;t<1200;t++)drive({throttle:0,brake:1,steer:0})
 assert.ok(c.v<.001)
 const rest=c.orbit
 for(let t=0;t<104;t++)drive({throttle:t<38?.6:0,brake:t<38?0:1,steer:t<35?-1:1,reverse:t<63})
 for(let t=0;t<420;t++)drive({throttle:e.v<6?.65:.04,brake:0,steer:clamp((1.57-e.h)*4+(-544.15-e.z)*.2,-1,1)})
 assert.ok(c.orbit>rest+20)
 assert.ok(e.x>40&&e.v>5)
})
