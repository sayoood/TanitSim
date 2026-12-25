import test from 'node:test'
import assert from 'node:assert/strict'
import {zones,createSim,step,pilot,at,overlaps,defaults} from '../src/sim.js'
import {firstRail,railLast,beamLength,crossings,deckY,bridgeFleet} from '../src/spans.js'
import {dimensions} from '../src/catalog.js'
import {Recording,camera,unpack,validateManifest} from '../src/data.js'
import {projectBoxes} from '../src/projection.js'

test('all three elevated roads have bounded, forward-moving traffic with unique passes',()=>{
 const {cos,sin,abs,hypot}=Math
 const visited=new Set()
 let passages=0
 for(const s of crossings){
  const p=at(s),c=cos(p.h),sn=sin(p.h),cfg={...defaults,overhead:5,pace:1.35}
  assert.deepEqual(bridgeFleet(21,p,{...cfg,overhead:0},at),[])
  let last=new Map()
  for(let n=0;n<1800;n++){
   const cars=bridgeFleet(n/60,p,cfg,at)
   assert.equal(cars.length,10)
   const next=new Map()
   for(const a of cars){
    assert.equal(a.ground,deckY+.011)
    assert.equal(a.s,s)
    const x=(a.x-p.x)*c+(a.z-p.z)*sn,z=-(a.x-p.x)*sn+(a.z-p.z)*c
    const [w,,l]=dimensions[a.variant]
    assert.ok(abs(x)+l/2<104&&abs(z)+w/2<4.32)
    assert.ok(abs(abs(z)-2.016)<1e-8)
    assert.ok(z*sin(a.h-p.h)>0)
    assert.ok(!cars.some(b=>a!==b&&overlaps(a,b,.05)))
    const b=last.get(a.trackId)
    if(b)assert.ok(hypot(a.x-b.x-a.v*sin(a.h)/60,a.z-b.z+a.v*cos(a.h)/60)<1e-8)
    else{
     assert.ok(!visited.has(a.trackId))
     visited.add(a.trackId);passages++
    }
    next.set(a.trackId,a)
   }
   last=next
  }
 }
 assert.ok(passages>100)
})
test('overhead cars survive archive, project above the horizon and cannot brake or collide with ground actors',async()=>{
 const cfg={density:0,walkers:0,sideTraffic:0,promenade:0,transit:0}
 const s=createSim(3,{...cfg,overhead:5}),empty=createSim(3,{...cfg,overhead:0})
 const rec=new Recording(s,[camera()],'Route pilot',[])
 for(let t=0;t<560;t++){
  if(s.tick%6===0)rec.push(s,{hour:12},null,{front:'data:image/jpeg;base64,AQID'})
  step(s,pilot(s));step(empty,pilot(empty))
  assert.deepEqual(s.ego,empty.ego)
 }
 assert.ok(s.ego.s>crossings[0]);assert.equal(s.contacts,0)
 const {meta,files}=await unpack(await rec.zip('manual'))
 let n=0
 for(const f of meta.frames){
  assert.equal(f.elevated.length,10)
  const boxes=projectBoxes(meta,f,meta.rig[0])
  for(const a of boxes){
   assert.equal(a.parked,false)
   assert.ok(f.elevated.some(b=>b.trackId===a.id))
   assert.ok(a.lines.flat().every(([,y])=>y<256))
   n++
  }
 }
 assert.ok(n>40)
 const f=meta.frames[0],items=f.elevated
 for(const change of [{ground:null},{ground:-342},{trackId:undefined},{kind:'person'},{variant:undefined},{v:undefined},items[1]]){
  f.elevated=[{...items[0],...change},...items.slice(1)]
  assert.throws(()=>validateManifest(meta,files),/elevated/)
 }
 delete f.elevated
 assert.doesNotThrow(()=>validateManifest(meta,files))
})

test('front and rear bumper stop at the finite ends of the A6 median',()=>{
 const half=dimensions.concept[2]/2
 for(const dir of [1,-1]){
  const end=dir>0?firstRail-beamLength/2:railLast(zones[4].s-90)+beamLength/2
  for(const d of [0,.9,1.85,-1.85]){
   const s=createSim(3,{density:0,walkers:0,sideTraffic:0,promenade:0,transit:0,overhead:0})
   const initial=end-dir*5
   Object.assign(s.ego,at(initial,d),{s:initial,d,v:dir*5,gear:dir})
   for(let i=0;i<100&&!s.contact;i++)step(s,{throttle:0,steer:0,brake:0,reverse:dir<0})
   if(Math.abs(d)<1.5){
    assert.equal(s.event,'Median barrier')
    const gap=(end-s.ego.s)*dir-half
    assert.ok(gap>=-.001&&gap<.1,'bumper gap '+gap)
   }else{
    assert.equal(s.contacts,0)
    assert.ok((s.ego.s-end)*dir>2)
   }
  }
 }
})
