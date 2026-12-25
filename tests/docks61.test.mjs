import test from 'node:test'
import assert from 'node:assert/strict'
import {fenderHeight} from '../src/fender-profile.js'
import {stations,docks} from '../src/dock-layout.js'
import {registerHooks} from 'node:module'
import {lampStation} from '../src/plane-trees.js'
import {createSim,step,pilot} from '../src/sim.js'
import {camera,Recording,observation} from '../src/data.js'
import {beginTrip} from '../src/navigator.js'
import {openTimeline} from '../src/timeline.js'
// Match the browser's import map without requiring npm install on the drive.
const hook=registerHooks({resolve(id,context,next){
 if(id==='three')return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
 return next(id,context)
}})
const {bicycleParts}=await import('../src/bike-share.js').finally(()=>hook.deregister())

test('The actual rack meshes remain clear of walking, crossing, parking and furnishing footprints',()=>{
 const parts=bicycleParts()
 const original=bicycleParts(false)
 assert.ok(Object.values(original).reduce((sum,g)=>sum+g.index.count/3,0)<5100)
 // 292 triangles for the fitted plates and 508 for closing exposed tubes and joining the levers.
 assert.equal((parts.bike.index.count-original.bike.index.count)/3,800)
 assert.ok(parts.bike.index.count/3<5000)
 assert.equal(parts.bike.boundingBox.min.x,original.bike.boundingBox.min.x)
 assert.equal(parts.bike.boundingBox.max.x,original.bike.boundingBox.max.x)
 const {min,max}=parts.bike.boundingBox
 assert.ok(min.y>-.0001&&Math.abs(min.y)<.001)
 assert.equal(stations.flatMap(docks).length,48)
 for(const group of stations)for(const d of docks(group)){
  assert.ok(Math.abs(d.x)-max.x>9.9)
  assert.ok(Math.abs(d.x)-min.x<12.576-.365)
  assert.ok(max.z-min.z<group.spacing)
  for(const s of [-92,60,186]){
   assert.ok(Math.abs(d.z+s)>15)
   assert.ok(Math.abs(d.z+s+15.3*group.side)>1.3)
  }
  for(let s=-224;s<290;s+=15){
   assert.ok(Math.abs(d.z+s)>1.25)
   if((s+224)%30===0)assert.ok(Math.abs(d.z+lampStation(s,group.side))>.75)
   else assert.ok(Math.abs(d.z+s-1.8)>1.08)
  }
 }
})
test('Both side plates contain all fitted vertices at inferred metric scale',()=>{
 const g=bicycleParts().bike.attributes.position
 const profile=[]
 for(let i=0;i<g.count;i++)if(Math.abs(Math.abs(g.getZ(i))-.08)<1e-6)profile.push([g.getX(i),g.getY(i),g.getZ(i)])
 for(let j=0;j<=32;j++)for(const d of [-1,1]){
  const u=j/32
  assert.ok(profile.some(([x,y,z])=>Math.abs(x+.18+.702*u)<1e-6&&Math.abs(y-.475-.702*fenderHeight(u))<1e-6&&z*d>0))
 }
})

test('Recorded dock occupancy can be replayed and inconsistent flags are rejected',async()=>{
 const s=createSim(0,{cycleDocks:true})
 const rec=new Recording(s,[camera()],'Manual',[])
 rec.push(s,{},null,{front:'data:image/jpeg;base64,AQID'})
 const read=async()=>openTimeline([await rec.zip('manual')])
 assert.equal((await read()).get(0).cycleDocks,true)
 assert.equal((await read()).get(0).cycleProfile,1)
 rec.meta.frames[0].cycleDocks=false
 await assert.rejects(read(),/bike sharing/)
})
test('Furniture preserves the motion and navigation of the Q4, cars and people over 35 seconds',()=>{
 const [a,b]=[false,true].map(cycleDocks=>beginTrip(9,8,'pilot',{egoModel:'q4',cycleDocks}))
 for(let i=0;i<2100;i++){
  if(i%30===0)assert.deepEqual(observation(a,{},[]),observation(b,{},[]))
  for(const s of [a,b])step(s,pilot(s))
 }
 assert.ok(a.ego.x>37)
 assert.deepEqual(a.ego,b.ego)
 assert.deepEqual(a.cars,b.cars)
 assert.deepEqual(a.people,b.people)
})
