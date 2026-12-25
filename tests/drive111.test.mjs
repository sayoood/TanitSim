import test from 'node:test'
import assert from 'node:assert/strict'
import * as S from '../src/sim.js'
import * as Q from '../src/site.js'
import * as L from '../src/loop-physics.js'
import * as K from '../src/kerb-park.js'
import {addWalker,moveWalkers} from '../src/traffic.js'
import {dent} from '../src/body.js'
const zone=name=>S.zones.findIndex(z=>z.name===name)
const make=(name,o={})=>S.createSim(zone(name),{smoothTraffic:true,egoModel:'q4',physics:'rigid',seed:5,...o})
const calm={density:0,walkers:0,shopWalkers:0}
const run=(s,n,ctrl)=>{for(let i=0;i<n;i++)S.step(s,ctrl(s,i));return s}

test('the route pilot drives every open area without a contact',()=>{
 for(const [name,least] of [['Little Germany',150],['Little America',150],['Little China',250],['Ring Motorway',700],['Service Area',60],['NCAP City',120]]){
  const s=run(make(name,{density:18}),60*60,s=>S.pilot(s))
  assert.equal(s.contacts,0,name+' '+s.lastEvent);assert.ok(s.meters>least,name+' '+s.meters.toFixed(0)+' m')
 }
})
test('leaving the road does not stop the car: it runs over kerb and grass and can return',()=>{
 const s=make('Meadow Valley',calm);let far=0,fast=0
 run(s,3600,(s,i)=>{if(s.rigid.left>.5){far=Math.max(far,Math.abs(s.ego.d));fast=Math.max(fast,s.ego.v)}return i<300||i>375?S.pilot(s):{steer:-.25,throttle:.3,brake:0}})
 assert.ok(far>12,'metres beside the centre line '+far.toFixed(1));assert.ok(fast>8,'speed on the grass '+fast.toFixed(1))
 assert.equal(s.rigid.left,0,'back on the road');assert.ok(s.ego.v>8,'driving again '+s.ego.v.toFixed(1))
})
test('after impacts and departures the driver finds the way back to the route',()=>{
 let back=0,all=0
 for(const name of ['Meadow Valley','Central Boulevard','Little Germany','Ring Motorway'])for(const [from,steer] of [[150,.3],[450,-.25],[750,.15]]){
  const s=make(name,calm);let fast=0
  run(s,from+2700,(s,i)=>{if(i>from+2300)fast=Math.max(fast,s.ego.v);return i<from||i>from+75?S.pilot(s):{steer,throttle:.3,brake:0}})
  all++;if(fast>4)back++
 }
 assert.ok(back>=all-1,back+' of '+all)
})
test('a crash moves both cars, dents them and keeps every number finite',()=>{
 const s=make('Central Boulevard');let hit=0
 run(s,900,(s,i)=>{if(s.contacts&&!hit)hit=i;return i<240?S.pilot(s):{steer:.12,throttle:hit?0:.6,brake:hit?1:0}})
 assert.ok(hit>240);const d=s.ego.damage
 assert.ok(d?.dents.length>=1&&d.level>0&&d.level<=1);for(const row of d.dents)assert.ok(row.length===7&&row.every(Number.isFinite)&&row[5]<=.62)
 assert.ok(s.cars.some(c=>c.loose||c.damage),'the other car was pushed')
 assert.ok([s.ego.x,s.ego.z,s.ego.h,s.ego.v].every(Number.isFinite))
})
test('a harder impact leaves a deeper dent',()=>{
 const depth=v=>{const car={x:0,z:0,h:0};dent(car,{x:.5,z:-2.2,nx:0,nz:1},v);return car.damage?.dents[0][5]??0}
 assert.equal(depth(1),0);assert.ok(depth(4)>0&&depth(9)>depth(4)&&depth(40)<=.62)
})
test('kerbside and bay parking end inside the bay without a contact',()=>{
 for(const [name,parallel] of [['Little Germany',true],['Little America',true],['NCAP City',true],['Service Area',false]]){
  const s=make(name,calm);run(s,90,s=>S.pilot(s));const slot=K.seekParking(s,null,true);assert.ok(slot,name+' has a bay');assert.equal(!!slot.parallel,parallel,name)
  let i=0;for(;i<60*200&&!s.site.park?.done;i++)S.step(s,S.pilot(s))
  assert.ok(s.site.park?.done,name+' parked');assert.equal(s.contacts,0,name)
  const at=K.parked(s.ego,s.site.park.goal??{x:slot.x,z:slot.z,h:slot.h});assert.ok(Math.abs(at.offset)<.15&&Math.abs(at.long)<.15,name+' '+JSON.stringify(at))
 }
})
test('the bays of the first world are open for parking too',()=>{
 const s=make('Market Crossing',calm);run(s,60,s=>S.pilot(s));const list=L.freeKerbBays(s);assert.ok(list.length>3)
 assert.ok(L.seekKerbParking(s,list[0]));for(let i=0;i<60*100&&s.parking&&!s.parking.done;i++)S.step(s,S.pilot(s))
 assert.ok(s.parking?.done);assert.equal(s.contacts,0)
})
test('the race pilot laps the ring, the drift pilot holds an angle, the trail pilot stays on the trail',()=>{
 const race=make('Tanit Ring',calm);run(race,60*40,s=>{s.site.pilot='race';return S.pilot(s)});assert.equal(race.contacts,0);assert.ok(race.meters>900,race.meters.toFixed(0))
 const drift=make('Tanit Ring',calm);Q.toSkidPad(drift);let held=0,most=0
 run(drift,60*25,s=>{s.site.pilot='drift';const e=s.ego,b=Math.abs(Math.atan2(e.vl??0,Math.max(1,e.v)));if(b>.3&&Math.hypot(e.v,e.vl)>6)held++;most=Math.max(most,b);return S.pilot(s)})
 assert.ok(held>60*8,(held/60).toFixed(1)+' s');assert.equal(drift.contacts,0)
 const trail=make('Off-road Park',calm);run(trail,60*40,s=>{s.site.pilot='trail';return S.pilot(s)});assert.equal(trail.contacts,0);assert.ok(trail.meters>120)
})
test('a walker goes around a car that stands on the crossing',()=>{
 const s=make('Little Germany',calm),net=s.world.net,e=net.foot.edges.find(e=>e.cross&&e.length>8);s.people.length=0;s.cars.length=0
 const [A,B]=[e.pts[0],e.pts.at(-1)],h=Math.atan2(B[0]-A[0],A[1]-B[1]),car={id:1,kind:'car',x:(A[0]+B[0])/2,z:(A[1]+B[1])/2,h:h+Math.PI/2,v:0,w:1.9,l:4.5,ground:e.flat}
 s.cars.push(car);Object.assign(s.ego,{x:A[0]+300,z:A[1]+300})
 const a=addWalker(s,e,.3,1,{pinned:true});let inside=0,i=0
 for(;i<60*30&&a.edge===e.i;i++){moveWalkers(s,1/60);const dx=a.x-car.x,dz=a.z-car.z,f=dx*Math.sin(car.h)-dz*Math.cos(car.h),r=dx*Math.cos(car.h)+dz*Math.sin(car.h);if(Math.abs(f)<car.l/2&&Math.abs(r)<car.w/2)inside++}
 assert.equal(inside,0);assert.ok(i<60*30,'reached the other side')
})
test('two runs with the same seed are identical',()=>{
 const print=()=>{const s=run(make('Little China',{density:20}),600,s=>S.pilot(s));return JSON.stringify([s.ego.x,s.ego.z,s.cars.map(c=>[c.id,c.x,c.z]),s.people.map(p=>[p.id,p.x,p.z])])}
 assert.equal(print(),print())
})
