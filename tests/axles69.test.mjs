import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {readFileSync} from 'node:fs'
import {axles,advanceRoll,steerAt,validRoll,restRoll} from '../src/axles.js'
import {wheelGeometry,mountWheels,poseWheels} from '../src/rolling-wheels.js'
import {createSim,step,pilot,DT} from '../src/sim.js'
import {Recording,camera,due} from '../src/data.js'
import {openTimeline} from '../src/timeline.js'
import {vehicles,variant} from '../src/catalog.js'
const fit=JSON.parse(readFileSync(new URL('../evidence/wheel-fit69.json',import.meta.url)))
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b)
test('24 surveyed centres and ground contact for both levels of detail',()=>{
 assert.deepEqual(Object.keys(axles),vehicles.map(v=>v[0]))
 for(const [name,g] of Object.entries(axles)){
  for(const [i,w] of fit[name].entries()){
   assert.ok(w.support>14)
   assert.ok(Math.abs(w.z-(i<2?g.front:g.rear))<.003)
   assert.ok(Math.abs(w.x-(i%2?g.right:g.left))<.004)
   assert.ok(Math.abs(w.r-g.r)<.035)
  }
  for(const near of [true,false]){
   const geo=wheelGeometry(g,near)
   geo.computeBoundingBox()
   close(geo.boundingBox.min.y,-g.r)
   for(const a of Object.values(geo.attributes))assert.ok(a.array.every(Number.isFinite))
   assert.ok(geo.index.count<(near?9500:1100)*3)
  }
 }
})
test('signed travel freezes at rest, reverses and resets across recycling',()=>{
 const a={kind:'car',id:17,x:0,z:-.22,h:0}
 advanceRoll(a,0,0,0,DT,1)
 assert.deepEqual(a.roll,[.22,.22,.22,.22,0])
 advanceRoll(a,0,-.22,0,DT,2)
 assert.deepEqual(a.roll,[.22,.22,.22,.22,0])
 a.z=0;advanceRoll(a,0,-.22,0,DT,3)
 assert.deepEqual(a.roll,restRoll())
 a.roll[0]=33;a.born=4
 advanceRoll(a,0,-.5,0,DT,4);assert.deepEqual(a.roll,restRoll())
 a.roll[2]=81;advanceRoll(a,9,0,0,DT,5);assert.deepEqual(a.roll,restRoll())
})
test('wrapped right turn has shorter inside travel, common centre, bounded steering rate',()=>{
 const a={kind:'car',id:17,x:0,z:.12,h:-Math.PI+.003}
 const g=axles[variant('car',a.id)]
 advanceRoll(a,0,0,Math.PI-.003,DT,1)
 const [fl,fr,rl,rr,centre]=a.roll
 assert.ok(fl>fr&&rl>rr&&fl>rl&&fr>rr)
 close(centre,1.55*DT)
 close(rl-rr,(g.right-g.left)*.006)
 for(const x of [g.left,g.right])close(g.base/Math.tan(steerAt(g,x,centre))+x,g.base/Math.tan(centre))
 assert.ok(validRoll(a))
})
test('model geometry switches back to unmodified scan and positive travel rolls towards -Z on both sides',()=>{
 const obj=new T.Group(),geo=new T.BoxGeometry(1.93,1.45,4.7).translate(0,.725,0)
 obj.add(new T.Mesh(geo));obj.userData={variant:'luxury-station-wagon',finishId:17}
 mountWheels(obj)
 const a={roll:restRoll()}
 const tyres=obj.getObjectByName('Rolling wheels')
 function down(i){
  const m=new T.Matrix4()
  tyres.getMatrixAt(i,m)
  return new T.Vector3(0,-1,0).transformDirection(m.clone().invert())
 }
 poseWheels(obj,a,true,6,0)
 const local=Array.from({length:4},(_,i)=>down(i))
 assert.notEqual(obj.children[0].geometry,geo)
 poseWheels(obj,{roll:[.03,.03,.03,.03,0]},true,6,0)
 for(let i=0;i<4;i++){
  const m=new T.Matrix4()
  tyres.getMatrixAt(i,m)
  assert.ok(local[i].transformDirection(m).z>0)
 }
 poseWheels(obj,a,false,6,0)
 assert.equal(tyres.visible,false)
 assert.equal(obj.children[0].geometry,geo)
})
async function clip(minor,roll,bad){
 const sim=createSim(2,{smoothTraffic:true})
 const rec=new Recording(sim,[camera()],'Route pilot',[])
 const w={orchardWear:true,streetReflections:true,crossLight:true,sideLighting:true,lensGlare:true,windscreen:true,unmarked:false,amberSignals:false,coachwork:true,roadFilm:1,fittedTrim:true,frontOptics:true,rollingWheels:roll}
 Object.assign(rec.meta,{part:1,scheduleOrigin:0,session:869,build:'TaniWorld 0.'+minor+'.0',...w})
 for(let n=0;n<12;n++){
  if(n%3===0)rec.push(sim,{hour:12,snow:0,rain:.45,...w},null,due(n,10)?{front:'data:image/jpeg;base64,AQID'}:{})
  step(sim,pilot(sim))
 }
 if(bad)bad(rec.meta.frames[1])
 return rec.zip('manual')
}
test('legacy imports and corrupt wheel or street state',async()=>{
 assert.equal((await openTimeline([await clip(68)])).meta.rollingWheels,undefined)
 assert.equal((await openTimeline([await clip(69,true)])).meta.rollingWheels,true)
 await assert.rejects(openTimeline([await clip(69)]),/wheel motion/)
 for(const bad of [f=>delete f.cars.find(a=>a.kind==='car').roll,f=>f.cars.find(a=>a.kind==='car').roll[4]=1,f=>f.weather.rollingWheels=false])
  await assert.rejects(openTimeline([await clip(69,true,bad)]),/wheel motion/)
 await assert.rejects(openTimeline([await clip(69,true,f=>delete f.streetEnds)]),/street boundaries/)
})
