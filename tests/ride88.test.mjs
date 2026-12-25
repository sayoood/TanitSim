import test from 'node:test'
import assert from 'node:assert/strict'
import {createSim,step,pilot} from '../src/sim.js'
import {beginTrip} from '../src/navigator.js'
import {rideStep,localPoint,selectRide,checkRide,bodyBasis} from '../src/ride.js'
import {cameraTransform} from '../src/projection.js'
import {calibratedRig} from '../src/calibrated.js'
import {laneGuide} from '../src/lane-guide.js'
import {validateManifest} from '../src/data.js'
const cfg={suspension:1,cityScan:true,smoothTraffic:true,egoModel:'q4'}
const settle=(s,n=240)=>{for(let i=0;i<n;i++)rideStep(s,1/60)}
const near=(x,y,t=1e-8)=>assert.ok(Math.abs(x-y)<t,x+' vs '+y)
test('rigid fallback is unchanged and switching removes wheel history',()=>{
 const a=createSim(20),b=createSim(20,{suspension:0})
 for(let i=0;i<60;i++){step(a,pilot(a));step(b,pilot(b))}
 assert.deepEqual(a,b)
 selectRide(a,1);settle(a);assert.ok(a.damper.prior)
 selectRide(a,0);assert.deepEqual(a,b)
 assert.throws(()=>selectRide(a,3))
})
test('load transfer, differential wheel displacement, settling and firmer sport springs',()=>{
 const deflections=[]
 for(const suspension of [1,2]){
  const s=createSim(20,{...cfg,suspension}),e=s.ego,r=e.ride
  settle(s)
  const {pitch,roll,heave}=r
  assert.ok(new Set(r.wheels).size===4)
  Object.assign(e,{acc:3,v:10,yaw:.3});settle(s)
  assert.ok(r.pitch>pitch+.005&&r.roll>roll+.006)
  deflections.push([r.pitch-pitch,r.roll-roll])
  Object.assign(e,{acc:-6,v:10,yaw:-.3});settle(s)
  assert.ok(r.pitch<pitch-.01&&r.roll<roll-.006)
  Object.assign(e,{acc:0,v:0,yaw:0});settle(s)
  near(r.pitch,pitch,1e-6);near(r.roll,roll,1e-6);near(r.heave,heave,1e-6)
 }
 for(let i=0;i<2;i++)assert.ok(deflections[0][i]>deflections[1][i])
})
test('body attitude reaches all four calibrated projections exactly once',()=>{
 const e=createSim(3,cfg).ego
 Object.assign(e.ride,{pitch:.046,roll:-.031,heave:-.036})
 e.h=1.89
 const {right,up,back}=bodyBasis(e)
 for(const a of [right,up,back])near(Math.hypot(...a),1)
 for(const c of calibratedRig()){
  const p=cameraTransform(e,c),flat=cameraTransform({x:0,z:0,h:0},c)
  for(const a of [[c.right,c.up,-c.forward],[7,2,-40],[-24,0,9]]){
   const q=p(...localPoint(e,...a))
   flat(...a).forEach((v,i)=>near(q[i],v))
  }
 }
})
test('reject inconsistent or invalid captured body poses and scan flags',()=>{
 const s=createSim(0,cfg),r=s.ego.ride
 checkRide(cfg,r)
 for(const b of [null,{...r,pitch:NaN},{...r,heave:1},{...r,wheels:[0]},{...r,rollRate:Infinity}])assert.throws(()=>checkRide(cfg,b))
 assert.throws(()=>checkRide({},r))
 for(const config of [{cityScan:1},{suspension:3}])assert.throws(()=>validateManifest({schema:'taniworld/1',config,frames:[{}],rig:[]},{}),/suspension|3DGS/)
})
test('lane advice distinguishes the Market turn, widening, merges and single-lane roundabout exits',()=>{
 const g=(i,j)=>laneGuide(beginTrip(i,j,'pilot',cfg).ego)
 assert.equal(g(9,8).target,2)
 assert.equal(g(9,8).current,2)
 assert.equal(g(9,1).target,null)
 assert.equal(g(8,3).lanes,3);assert.equal(g(10,3).current,2)
 assert.equal(g(1,2).target,1)
 assert.equal(g(2,11).text,'First exit');assert.equal(g(2,12).text,'Third exit')
 const e=createSim(3).ego
 e.gear=-1;assert.equal(laneGuide(e),null)
})
test('the 3DGS block is reachable in both legs and does not change planar motion',()=>{
 const a=createSim(20,cfg),b=createSim(20,{...cfg,cityScan:false,suspension:0})
 for(let i=0;i<840;i++){
  step(a,pilot(a));step(b,pilot(b));checkRide(a.cfg,a.ego.ride)
  for(const k of ['x','z','v','h'])assert.equal(a.ego[k],b.ego[k])
 }
 assert.ok(a.ego.s>495)
 for(const [from,to] of [[1,20],[20,3]]){
  const sim=beginTrip(from,to,'pilot',{...cfg,density:0,walkers:0,sideTraffic:0,circleCars:0})
  while(sim.tick<6000&&sim.trip.status==='driving')step(sim,pilot(sim))
  assert.equal(sim.trip.status,'arrived');assert.equal(sim.contacts,0)
 }
})
