import test from 'node:test'
import assert from 'node:assert/strict'
import {planRoute,origins,destinations,beginTrip} from '../src/navigator.js'
import {pilot,step,navigation} from '../src/sim.js'
import {observation,c1Rig} from '../src/data.js'
import {trackTrip} from '../src/route-track.js'
import {checkTrip} from '../src/trip-check.js'
const clear={density:0,walkers:0,sideTraffic:0,promenade:0,transit:0,circleCars:0,overhead:0,bike:0}
test('all directed itineraries have finite, ordered, connected paths',()=>{
 let n=0
 for(const a of origins)for(const b of destinations)if(a!==b){
  const route=planRoute(a,b)
  assert.ok(route.distance>12&&route.distance<6700)
  for(const [i,p] of route.path.entries()){
   if(!i)continue
   const q=route.path[i-1]
   assert.ok(p.m>q.m&&p.m-q.m<4)
   if(i>1&&['entry','exit','link','merge'].includes(p.kind)){
    const r=route.path[i-2]
    const dot=((q.x-r.x)*(p.x-q.x)+(q.z-r.z)*(p.z-q.z))/((q.m-r.m)*(p.m-q.m))
    assert.ok(dot>.89)
   }
  }
  n++
 }
 assert.equal(n,197)
 assert.ok(origins.includes(20)&&destinations.includes(20))
 for(const t of [[2,2],[0,9],[99,7],[1,null]])assert.throws(()=>planRoute(...t))
})
test('selected Orchard exit changes the C1 command without exposing a route polyline or actors',()=>{
 for(const [to,command,v] of [[11,'right',[0,0,1,0]],[3,'straight',[0,1,0,0]],[12,'left',[1,0,0,0]]]){
  const sim=beginTrip(2,to,'refe',clear)
  const packet=observation(sim,{},c1Rig())
  assert.equal(packet.navigation.command,command)
  assert.deepEqual(packet.navigation.one_hot,v)
  assert.deepEqual(Object.keys(packet.navigation).sort(),['command','instruction','one_hot'])
  assert.deepEqual(Object.keys(packet).sort(),['cameras','ego','navigation','protocol','t_us','tick'])
 }
})
test('a stationary REFe car just short of the end has not crossed it',()=>{
 const s=beginTrip(0,7,'refe',clear),e=s.ego,t=s.trip
 t.cursor=t.path.length-2;e.z=-100.95;e.v=0
 trackTrip(s);assert.equal(t.status,'driving')
 e.v=5;e.z=-101.03;trackTrip(s)
 assert.equal(t.status,'reached')
 assert.equal(e.v,5)
})
test('an immobilized route times out without artificial movement',()=>{
 const s=beginTrip(0,7,'refe',clear)
 for(let i=0;i<2700;i++)step(s,{throttle:0,brake:1,steer:0})
 assert.equal(s.trip.status,'blocked')
 assert.equal(s.meters,0)
})
test('right turn is completed at rest and invalid end data is rejected',()=>{
 const sim=beginTrip(9,8,'pilot',clear)
 assert.equal(navigation(sim.ego.s,sim.ego).command,'right')
 while(sim.trip.status==='driving'&&sim.tick<4000)step(sim,pilot(sim))
 assert.equal(sim.trip.status,'arrived');assert.equal(sim.ego.v,0);assert.equal(sim.contacts,0)
 const e=sim.ego
 const end={status:'arrived',tick:sim.tick,meters:sim.meters,remaining:e.route.remaining,error:e.route.error,speed:e.v}
 const meta={mode:'Route pilot',zone:9,route:{...sim.trip.spec,end},stopReason:'Arrived',frames:[{ego:e,tick:sim.tick,meters:sim.meters,nav:navigation(e.s,e)}]}
 checkTrip(meta)
 for(const patch of [{tick:-1},{speed:20},{remaining:-1},{status:'reached'}])assert.throws(()=>checkTrip({...meta,route:{...meta.route,end:{...end,...patch}}}))
 e.route.remaining=-800;assert.throws(()=>checkTrip(meta))
})
test('starting traffic at Canal can stop within the available queue distance',()=>{
 const s=beginTrip(7,2)
 const a=s.cars.find(c=>c.id===31)
 assert.equal(a.v,0)
 for(let i=0;i<90;i++)step(s,pilot(s))
 assert.equal(s.emergencyClamps,0)
})
test('the bridge stores only sanitized failure categories and response timing',async()=>{
 const {Controller}=await import('../src/data.js')
 const original=globalThis.fetch
 try{
  for(const [reason,handler] of [
   ['HTTP 503',async()=>new Response('private message',{status:503})],
   ['transport',async()=>{throw Error('private message')}],
   ['invalid response',async()=>new Response('{"debug":"private message"}')]
  ]){
   globalThis.fetch=handler
   const c=new Controller()
   assert.equal(await c.request({tick:12},{},'sync'),undefined)
   assert.equal(c.failure.reason,reason)
   assert.equal(c.failure.tick,12)
   assert.ok(c.failure.elapsedMs>=0)
   assert.equal(JSON.stringify(c.failure).includes('private'),false)
   assert.equal(c.last,null);assert.equal(c.abort,null)
   c.clear();assert.equal(c.failure,null)
  }
 }finally{globalThis.fetch=original}
})

test('a contact between two samples preserves both body poses and the actor',async()=>{
 const {tripEnd}=await import('../src/route-track.js')
 const s=beginTrip(2,11,'refe',clear)
 const f={ego:structuredClone(s.ego),tick:s.tick,contacts:0,meters:s.meters,nav:navigation(s.ego.s,s.ego)}
 s.tick++;s.contacts=1;s.contact=true
 s.impacts.push({event:'Vehicle contact',tick:s.tick,x:s.ego.x,z:s.ego.z-.004,h:s.ego.h,v:.3,actor:9})
 trackTrip(s)
 const end=tripEnd(s)
 const meta={mode:'External · sync',zone:2,route:{...s.trip.spec,end},stopReason:'Contact',frames:[f]}
 checkTrip(meta)
 assert.equal(end.impact.actor,9)
 assert.notEqual(end.impact.z,end.pose.z)
 for(const patch of [{impact:null},{impact:{...end.impact,tick:0}},{contacts:0},{pose:{...end.pose,x:60}}]){
  assert.throws(()=>checkTrip({...meta,route:{...meta.route,end:{...end,...patch}}}))
 }
})
