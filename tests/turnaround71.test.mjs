import test from 'node:test'
import assert from 'node:assert/strict'
import {createSim,step,at,overlaps,wrap,DT,norm} from '../src/sim.js'
import {variant,dimensions} from '../src/catalog.js'
import {turnPose,turnSpan,turnStart,rear} from '../src/turnaround.js'
import {roadHalf,endX} from '../src/side-streets.js'
import {span} from '../src/promenade.js'

const idle={throttle:0,brake:1,steer:0}
const empty={density:0,sideTraffic:0,bike:0,overhead:0,walkers:0,shopWalkers:0,circleCars:0,promenade:0,transit:0,egoModel:'q4',smoothTraffic:true}
function vehicle(id,side=1,cross=60,lane=0){
 const x=side*50,z=at(cross).z+side*(1.864+3.7*lane)
 const c={id,trackId:id,kind:'car',s:norm(-z),d:x,x,z,h:side*Math.PI/2,cross,dir:side,v:10.66,released:true}
 if(cross===186)Object.assign(c,{lane,flow:-side,u:span-x,lateral:-side*(1.864+3.7*lane)})
 return c
}

test('every side vehicle footprint stays inside the paved turning area, in either direction',()=>{
 for(let id=0;id<6;id++)for(const d of [-1,1])for(const lane of [0,1]){
  const [w,,l]=dimensions[variant('car',id)],r=rear({id})
  let last
  for(let m=48;m<turnSpan-48;m+=.025){
   const {x,z,h}=turnPose(m,d,0,lane,r)
   const a=Math.abs(Math.sin(h)),b=Math.abs(Math.cos(h))
   assert.ok(Math.abs(x)+(w*b+l*a)*.5<endX)
   assert.ok(Math.abs(z)+(w*a+l*b)*.5<roadHalf)
   if(last){
    assert.ok(Math.abs(wrap(h-last.h))<.005)
    assert.ok(Math.hypot(x-last.x,z-last.z)<.027)
   }
   last={x,z,h}
  }
 }
})
test('one continuous wheel and track history across a full U-turn, with a left indication',()=>{
 for(const [d,cross,lane] of [[1,60,0],[-1,60,0],[-1,186,0],[-1,186,1]]){
  const sim=createSim(0,empty),a=vehicle(310,d,cross,lane)
  sim.cars.push(a)
  let blink=0
  for(let n=0;n<1500;n++){
   const {x,z,h,v}=a,roll=a.roll?.[2]??0
   step(sim,idle)
   assert.equal(a.trackId,310)
   assert.ok(Math.hypot(a.x-x,a.z-z)<.2&&Math.abs(wrap(a.h-h))<.012)
   assert.ok(a.roll[2]>roll&&a.roll[2]-roll<.2)
   assert.ok(v-a.v<=6.51*DT)
   if(a.indicator===-1)blink++
   if(a.x*d<49)break
  }
  assert.ok(blink>300)
  assert.equal(a.indicator,0)
  assert.ok(a.x*d<49&&a.turnM==null&&a.dir===-d&&!a.released)
  if(a.flow)assert.equal(a.flow,d)
  assert.equal(sim.emergencyClamps+sim.contacts,0)
 }
})
test('the returning car waits for an occupied lane and continues once the Q4 clears',()=>{
 const sim=createSim(0,empty),a=vehicle(310)
 sim.cars.push(a)
 Object.assign(sim.ego,{x:103,d:103,z:-65.3,s:65.3,h:-Math.PI/2})
 for(let i=0;i<1300;i++)step(sim,idle)
 assert.ok(a.turnM>turnStart&&a.x>108&&a.x<112&&a.v<.02)
 assert.ok(!overlaps(a,sim.ego,.5))
 Object.assign(sim.ego,{x:29,d:29})
 for(let i=0;i<660;i++)step(sim,idle)
 assert.ok(a.x<49&&a.v>5)
 assert.equal(sim.emergencyClamps+sim.contacts,0)
})
test('two lanes merge into the turning area without tripping the overlap guard',()=>{
 for(const order of [[321,524],[524,321]])for(const pace of [.68,1.26]){
  const sim=createSim(0,{...empty,pace})
  sim.cars=order.map(id=>vehicle(id,-1,186,Number(id===524)))
  for(let t=0;t<2080;t++){
   step(sim,idle)
   assert.ok(!overlaps(...sim.cars))
   if(sim.cars.every(a=>a.x> -49))break
  }
  assert.ok(sim.cars.every(a=>a.x> -49&&a.dir===1&&a.turnM==null))
  assert.equal(sim.emergencyClamps+sim.contacts,0)
 }
})
