// The own pilot when a car changes into its lane: calm when the speeds are alike, hard when it has to be.
import test from 'node:test'
import assert from 'node:assert/strict'
import {createSim,step,pilot,zones,defaults} from '../src/sim.js'
import {addCar,nearestThreat} from '../src/traffic.js'
const id=zones.findIndex(z=>z.name==='Motorway A 90')
// gap: metres between the bumpers at the moment the car appears before ours. slower: difference in speed. brake: what the car ahead brakes from then on.
const run=(gap,slower,brake=0)=>{
 const s=createSim(id,{...defaults,seed:4,density:0,roadEvents:'none'});for(let i=0;i<60*14;i++)step(s,pilot(s));const net=s.world.net,e=s.ego
 let lane=net.lanes[e.site.lane],m=e.site.m+gap+4.7;const path=[...s.site.path];while(m>lane.length&&path.length){m-=lane.length;lane=net.lanes[path.shift()]}
 const c={id:99001,kind:'car',l:4.6,w:1.8,height:1.5,pinned:true,scripted:true,v:e.v-slower,s:0};s.cars.push(c);let far=0,low=0,least=1e9;const go=()=>{let at=lane,q=m+far,i=0;while(q>at.length&&at.next.length){q-=at.length;at=at.next.find(l=>l.type==='driving')??at.next[0]}const p=net.along(at,q);Object.assign(c,{x:p.x,z:p.z,h:p.h,ground:p.y})};go()
 for(let i=0;i<60*12;i++){step(s,pilot(s));c.v=Math.max(0,c.v-brake/60);far+=c.v/60;go();low=Math.min(low,e.acc);{const dx=c.x-e.x,dz=c.z-e.z;if(Math.abs(dx*Math.cos(e.h)+dz*Math.sin(e.h))<1.9)least=Math.min(least,dx*Math.sin(e.h)-dz*Math.cos(e.h)-4.7)}/* beside it on the next lane is no gap */}
 return {low,least,contacts:s.contacts,v:e.v}
}
test('a car that cuts in a little slower makes the pilot ease off, not brake hard',()=>{for(const [gap,slower] of [[13,3.4],[16,2],[22,5]]){const r=run(gap,slower);assert.equal(r.contacts,0);assert.ok(r.low>-3.2,gap+' m '+slower+' m/s: '+r.low.toFixed(1));assert.ok(r.least>3,'least gap '+r.least.toFixed(1))}})
test('it still brakes hard when the car is much slower or brakes itself',()=>{for(const [gap,slower,brake] of [[30,14,0],[18,2,5]]){const r=run(gap,slower,brake);assert.equal(r.contacts,0,gap+' '+slower+' '+brake);assert.ok(r.low<-4&&r.low>-7.5,'brakes '+r.low.toFixed(1));assert.ok(r.least>3,'least gap '+r.least.toFixed(1))}})
test('what stands ahead counts before a car that drives further ahead',()=>{
 const s=createSim(id,{...defaults,seed:4,density:0,roadEvents:'none'});for(let i=0;i<120;i++)step(s,pilot(s));const net=s.world.net,lane=net.lanes[s.ego.site.lane],m=s.ego.site.m
 const at=(d,o)=>{const p=net.along(lane,m+d);return {kind:'car',l:4.6,w:1.8,x:p.x,z:p.z,h:p.h,ground:p.y,...o}},me=at(0,{v:22,lane:lane.index,m,path:[],points:Array.from({length:60},(_,i)=>{const p=net.along(lane,m+i*2);return [p.x,p.z,p.h,i*2]})})
 const beacon=at(20,{kind:'beacon',l:.3,w:.3,v:0,id:1}),car=at(42,{v:15,id:2})
 assert.equal(nearestThreat(net,me,[beacon,car],110).who,beacon);assert.equal(nearestThreat(net,me,[car,beacon],110).who,beacon)
 // A slow end of a queue behind a car that drives as fast as we do.
 const near=at(26,{v:22,id:3}),queue=at(70,{v:1,id:4});assert.equal(nearestThreat(net,me,[near,queue],110).who,queue)
})
test('a lorry does not drive into the lorry ahead',()=>{
 const s=createSim(id,{...defaults,seed:7,density:0,roadEvents:'none'});for(let i=0;i<480;i++)step(s,pilot(s));const net=s.world.net,lane=net.lanes[s.ego.site.lane],m=s.ego.site.m
 const front=addCar(s,lane,m+66,{as:'rig',id:40110,v:17}),fast=addCar(s,lane,m+92,{kind:'car',id:40210,v:26}),back=addCar(s,lane,m+34,{as:'rig',id:40125,v:24});assert.ok(front&&fast&&back)
 let least=99;for(let i=0;i<60*20;i++){step(s,pilot(s));const dx=front.x-back.x,dz=front.z-back.z,f=dx*Math.sin(back.h)-dz*Math.cos(back.h),q=Math.abs(dx*Math.cos(back.h)+dz*Math.sin(back.h));if(q<2.4&&f>0)least=Math.min(least,f-16.6)}
 assert.ok(least>1.5,'least gap '+least.toFixed(1));assert.equal(s.contacts,0)
})
