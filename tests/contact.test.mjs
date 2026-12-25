import test from 'node:test'
import assert from 'node:assert/strict'
import {createSim,step} from '../src/sim.js'
import {bounds,zc,hub,rotate,armLength,end} from '../src/round.js'
import {curbHit,egoBounds,overlap,slices,islands} from '../src/contact.js'
import {nose,stem,rim,full,apron,hubs} from '../src/contact-profile.js'
import {camera,Recording} from '../src/data.js'
import {openTimeline} from '../src/timeline.js'
import {metricsCSV} from '../src/analysis.js'
const clear={density:0,walkers:0,sideTraffic:0,circleCars:0,promenade:0,transit:0}
function parked(){
 const s=createSim(2,clear)
 Object.assign(s.ego,{x:1.30,z:-514,h:0,v:0,steer:0,d:1.30,s:514})
 return s
}
test('body, steerable hubs and ramp use convex consistently oriented metric sections',()=>{
 for(const a of [...nose,...stem,...rim,...full,apron,...islands[0].blocks.map(b=>b.poly)]){
  for(let i=0;i<a.length;i++){
   const [x,z]=a[i],[b,c]=a[(i+1)%a.length],[u,v]=a[(i+2)%a.length]
   assert.ok((b-x)*(v-z)-(c-z)*(u-x)>0,'invalid section')
  }
 }
 const p={x:0,z:0,h:0}
 const a=slices(p,0),b=slices(p,.52)
 assert.deepEqual(a[0],b[0])
 assert.deepEqual(a.slice(3),b.slice(3))
 assert.notDeepEqual(a[1],b[1])
 for(const [i,[x,z]] of hubs.entries()){
  assert.ok(Math.abs((hubs[2][1]-hubs[0][1])-2.8)<.001)
  for(const [k,[u,v]] of a[i+1].entries()){
   const [U,V]=b[i+1][k]
   assert.ok(Math.abs(Math.hypot(u-x,v-z)-Math.hypot(U-x,V-z))<1e-10)
  }
 }
 const r=[[0,0],[1,0],[1,1],[0,1]]
 const d=v=>r.map(([x,z])=>[x+v,z+.5])
 for(const [v,hit] of [[.999,true],[1,true],[1.001,false]]){
  assert.equal(overlap(r,d(v)),hit);assert.equal(overlap(d(v),r),hit)
 }
})
test('old C1 rejected poses clear the lower surfaces, later attempted poses reach the left front',()=>{
 for(const [x,z,h,steer] of [[.949758023,-509.15451,.0125882,.06578],[.94720686,-509.12614,.01102,-.0627],
  [8.727523,-534.87836,.5496353,.014555],[8.710317,-534.85116,.5493026,.00245]]){
  const p={x,z,h,steer}
  assert.ok(bounds(p))
  assert.equal(egoBounds(p,steer,'rectangle'),bounds(p))
  assert.equal(curbHit(p),null);assert.equal(egoBounds(p,steer),'')
 }
 for(const [x,z,h,steer,feature] of [[.95566026,-509.80088,.0105024,-.034916,'stem'],[9.298595,-535.789265,.55437468,-.007552,'curb']]){
  const hit=curbHit({x,z,h,steer})
  assert.equal(hit.part,'front left');assert.equal(hit.feature,feature)
 }
})
test('four splitters share one coordinate convention, sign boards and end-loop curbs block overhang',()=>{
 for(let arm=0;arm<4;arm++){
  assert.equal(curbHit(rotate(arm,1.3,32)),null)
  assert.equal(curbHit(rotate(arm,1.3,32),.157).part,'front left')
  assert.equal(curbHit(rotate(arm,1.35,28.96)).feature,'sign')
  assert.equal(curbHit(rotate(arm,0,13.95)).feature,'curb')
  assert.equal(curbHit(rotate(arm,0,13.98)),null)
 }
 for(const x of [-armLength,armLength]){
  assert.equal(curbHit({x,z:zc+end.inner+1.6,h:0}),null)
  assert.equal(curbHit({x,z:zc+end.inner+1.4,h:0}).event,'Island')
 }
 assert.equal(curbHit({x:0,z:zc+hub.inner-2,h:0}).feature,'core')
})
test('steering cannot penetrate a splitter on a rejected move and the car can back away',()=>{
 const sim=parked()
 for(let i=0;i<60;i++){
  step(sim,{steer:1,brake:0,throttle:0})
  assert.equal(curbHit(sim.ego),null)
 }
 const onset=sim.impacts[0]
 assert.equal(sim.contacts,1);assert.equal(onset.tick,6)
 assert.equal(onset.feature,'stem');assert.equal(onset.part,'front left')
 assert.ok(onset.steer>sim.ego.steer&&curbHit(onset))
 for(let i=0;i<90;i++)step(sim,{reverse:true,steer:0,brake:0,throttle:.65})
 assert.equal(sim.contacts,1);assert.ok(sim.ego.z> -511);assert.equal(curbHit(sim.ego),null)
})
test('contact labels, attempted steer and onset survive ZIP, scrub and numeric CSV export',async()=>{
 const s=parked(),rec=new Recording(s,[camera()],'Manual',[])
 rec.push(s,{hour:12},null,{front:'data:image/jpeg;base64,AQID'})
 for(let i=1;i<=6;i++){
  step(s,{steer:1,brake:0,throttle:0})
  if(i%3===0)rec.push(s,{hour:12},null,i===6?{front:'data:image/jpeg;base64,AQID'}:{})
 }
 const run=await openTimeline([await rec.zip('manual')])
 assert.equal(run.meta.config.curbMode,'profile')
 assert.deepEqual(run.rows[2].impacts,s.impacts)
 assert.ok(run.summary.events.some(e=>e.title.includes('stem / front left')))
 assert.ok(metricsCSV(run.rows).includes(',stem,front left,0.155,'))
 rec.meta.frames.at(-1).impacts[0].part='invalid'
 await assert.rejects(openTimeline([await rec.zip('manual')]),/contact geometry/)
})

