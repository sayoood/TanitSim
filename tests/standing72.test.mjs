import test from 'node:test'
import assert from 'node:assert/strict'
import {armHit,armContact} from '../src/side-streets.js'
import {step,createSim,norm} from '../src/sim.js'

const empty={density:0,walkers:0,shopWalkers:0,circleCars:0,promenade:0,sideTraffic:0,bike:0,overhead:0,transit:0,egoModel:'q4'}
const act=(s,gas,brake,steer,reverse=false)=>step(s,{steer:steer/Math.max(1,s.ego.v*.123),brake:+brake,throttle:+gas,reverse})
function standing(){
 const sim=createSim(0,empty)
 for(let t=0;t<650;t++)act(sim,t>=210&&t<398,t>=519,+(t>=511&&t<542))
 assert.ok(sim.ego.v===0&&sim.contacts===0)
 return sim
}
test('Q4 starts again after a complete stop with a diagonal body across the zebra',()=>{
 const sim=standing()
 let wouldBlock=0
 for(let t=0;t<240;t++){
  act(sim,1,0,+(t>=90&&t<112))
  if(armContact(sim.ego,-60)==='Side street curb')wouldBlock++
 }
 assert.ok(wouldBlock>0)
 assert.ok(sim.ego.x>38&&sim.ego.z< -54&&sim.ego.z> -56)
 assert.equal(sim.contacts,0)
})
test('holding full lock too soon still reaches the tire limit and reverse clears it',()=>{
 const sim=standing()
 for(let n=0;n<80&&!sim.event;n++)act(sim,1,0,1)
 const hit=sim.impacts[0]
 assert.equal(hit?.event,'Side street curb')
 assert.equal(hit?.part,'front right')
 assert.equal(hit?.feature,'curb')
 assert.equal(hit?.steer,.57)
 assert.equal(sim.ego.v,0)
 const x=sim.ego.x
 for(let n=0;n<60;n++)act(sim,1,0,0,true)
 assert.equal(sim.ego.gear,-1)
 assert.ok(sim.ego.x<x-1&&sim.ego.v< -2)
 assert.equal(sim.contacts,1)
})
test('both quadrants of all four short roads distinguish clear overhang from actual tire contacts',()=>{
 for(const [z0,side] of [[-60,1],[-60,-1],[-186,-1],[92,-1]])for(const sign of [-1,1]){
  const pose=(x,d,h)=>({model:'q4',x:x*side,z:z0+sign*d,h:Math.atan2(side*Math.sin(h),sign*Math.cos(h))})
  const p=pose(7.9652,8.18422,.9265)
  assert.equal(armContact(p,z0),'Side street curb')
  assert.equal(armHit(p,z0,.57*side*sign),null)
  assert.equal(armHit(pose(9,8.15,0),z0,0)?.part,side===sign?'rear right':'rear left')
  assert.equal(armHit(pose(8.0854,8.14274,.95471),z0,.57*side*sign)?.part,side===sign?'front right':'front left')
  assert.equal(armHit(pose(124,0,1.57),z0)?.event,'End of side street')
  assert.equal(armHit(pose(42,6.6,1.57),z0)?.event,'Side street curb')
  assert.equal(armHit(pose(7,12.6,.6),z0)?.event,'Parking lane')
 }
})
test('full height mast remains solid and wheel steering cannot penetrate a curb while stopped',()=>{
 const sim=createSim(0,empty)
 const p={model:'q4',x:8.8,z:-50.75,h:0}
 assert.equal(armHit(p,-60)?.event,'Signal post')
 const z=-60+6.5798
 Object.assign(sim.ego,{x:11,z,s:norm(-z),d:11,h:Math.PI/2})
 assert.equal(armHit(sim.ego,-60),null)
 act(sim,0,1,1)
 assert.equal(sim.impacts[0]?.part,'front right')
 assert.equal(sim.ego.steer,0)
 assert.equal(armHit(sim.ego,-60,sim.ego.steer),null)
})
