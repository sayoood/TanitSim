import {test} from 'node:test'
import assert from 'node:assert/strict'
import {armContact,shortArm,armGuidance,endX} from '../src/side-streets.js'
import {createSim,step,norm,navigation} from '../src/sim.js'
const clear={density:0,walkers:0,shopWalkers:0,sideTraffic:0,circleCars:0,promenade:0,transit:0,overhead:0}
const coast={throttle:0,brake:0,steer:0}
const power={...coast,throttle:1}
function place(z0,side,x=1.85,dz=0,model='q4'){
 const sim=createSim(0,{...clear,egoModel:model})
 Object.assign(sim.ego,{x:side*x,d:side*x,z:z0+dz,s:norm(-z0-dz),h:side*Math.PI/2})
 return sim
}
test('first green, manual Q4, the two key sequences cross the old 9.5 m bound and continue',()=>{
 for(const [accel,start,release] of [[188,331,385],[400,274,330]]){
  const sim=createSim(0,{egoModel:'q4',smoothTraffic:true,orbitPreview:true,refeMode:'original',repeaters:false})
  const e=sim.ego
  for(let i=-210;i<450;i++){
   const steer=i>=start&&i<release?1/Math.max(1,e.v*.123):0
   step(sim,{steer,throttle:Number(i>=0&&(i<accel||i>=400)),brake:0})
  }
  assert.equal(sim.contacts,0)
  assert.ok(e.x>20&&e.z> -60&&e.z< -52.5)
  assert.ok(e.v>9&&Math.abs(e.h-Math.PI/2)<.02)
  assert.equal(navigation(e.s,e).next,'End of side street')
 }
})
const streets=[[-60,1],[-60,-1],[-186,-1],[92,-1]]
test('all four short arms support each ego footprint out to a visible gate and a real reverse',()=>{
 for(const [z,d] of streets)for(const model of ['concept','q4','avant','a6']){
  const sim=place(z,d,1.85,1.86*d,model),e=sim.ego
  while(!sim.event&&sim.tick<620)step(sim,power)
  assert.equal(sim.event,'End of side street')
  assert.ok(Math.abs(e.x)>122.3&&Math.abs(e.x)<endX)
  assert.equal(armGuidance(e).command,'unknown')
  const old=e.x
  for(let i=0;i<80;i++)step(sim,{...power,reverse:true})
  assert.equal(e.gear,-1)
  assert.ok(e.v< -3&&Math.abs(e.x)<Math.abs(old)-2)
  assert.equal(sim.contacts,1)
 }
})
test('continuous corners protect the sidewalk and the end of the parking bays without blocking the open mouth',()=>{
 for(const [z,d] of streets)for(const side of [-1,1]){
  const pose=(x,dist)=>({x:x*d,z:z+side*dist,h:.85*side*d,model:'q4'})
  assert.equal(shortArm(pose(9,8)),z)
  assert.equal(armContact(pose(6.94,6.31),z),'')
  assert.equal(armContact(pose(10.43,8.4),z),'Side street curb')
  assert.equal(armContact(pose(7.5,12.7),z),'Parking lane')
  assert.equal(armContact(pose(53,5.3),z),'Side street curb')
  assert.equal(armContact(pose(53,4.7),z),'')
 }
 assert.equal(shortArm({x:10,z:92}),null)
 assert.equal(shortArm({x:10,z:-186}),null)
 assert.equal(shortArm({x:5,z:-60,u:94}),null)
})
test('pedestrians retain priority on the receiving crosswalk',()=>{
 const real=createSim(0,{egoModel:'q4',smoothTraffic:true})
 for(let i=0;i<410&&!real.contact;i++)step(real,{throttle:i<188?1:0,brake:0,steer:i>=331&&i<385?1/Math.max(1,real.ego.v*.123):0})
 assert.equal(real.event,'Pedestrian contact')
 assert.equal(real.lastActor,1003)
})
test('a stopped car on a branch is seen before the last-resort overlap guard',()=>{
 const sim=place(-60,1,48,1.864)
 const car={id:310,trackId:310,instance:0,kind:'car',s:58.136,d:19,x:19,z:-58.136,h:Math.PI/2,cross:60,dir:1,v:9,brake:false}
 sim.cars.push(car)
 for(let i=0;i<600;i++)step(sim,coast)
 assert.ok(car.x<43&&car.x>39&&car.v<.05)
 assert.equal(sim.contacts,0)
 assert.equal(sim.emergencyClamps,0)
})
