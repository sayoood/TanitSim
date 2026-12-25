import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {bankProfile,bankGeometry,snowbanks} from '../src/snowbank.js'
import {showers} from '../src/precipitation.js'
import {entrances,planVillage,first,last} from '../src/court-layout.js'
import {width,createSim,step,pilot} from '../src/sim.js'
import {Recording,camera,due} from '../src/data.js'
import {openTimeline} from '../src/timeline.js'
const gates=entrances(planVillage().houses)
test('snow stays off the road and leaves the full driveway throat clear',()=>{
 let crest=0
 for(const side of [-1,1])for(let s=first;s<last;s+=.14){
  let x=width(s)
  for(const p of bankProfile(gates,s,side)){
   assert.ok(p.d*side>x)
   x=p.d*side
   crest=Math.max(crest,p.y)
  }
 }
 assert.ok(crest>.36&&crest<.53)
 assert.ok(gates.length>80)
 for(const {s,side} of gates)for(const d of [-3.18,0,3.18])
  assert.ok(bankProfile(gates,s+d,side).every(p=>p.y<-.05))
})
test('continuous indexed geometry faces up on both verges',()=>{
 const a=bankGeometry(gates,first,first+96),b=bankGeometry(gates,first+96,first+192)
 for(const g of [a,b]){
  const {position,normal}=g.attributes
  assert.ok(position.array.every(Number.isFinite))
  for(let i=0;i<normal.count;i++)assert.ok(normal.getY(i)>0)
  assert.ok(g.index.array.every(n=>n<position.count))
 }
 const p=a.attributes.position.array,q=b.attributes.position.array
 for(const k of [.5,1])assert.deepEqual(p.slice(p.length*k-24,p.length*k),q.slice(q.length*(k-.5),q.length*(k-.5)+24))
})
test('3D banks allocate once, follow weather and stay absent on legacy runs',()=>{
 const scene=new T.Scene(),apply=snowbanks(scene,gates,new T.Texture()),group=scene.children[0]
 for(const w of [{snow:1},{snow:0,roadWeather:true}]){
  apply(w)
  assert.equal(group.visible,false)
  assert.equal(group.children.length,0)
 }
 apply({snow:.9,roadWeather:true})
 const geo=group.children[0].geometry,scale=group.scale.y
 assert.ok(group.visible&&group.children.length===Math.ceil((last-first)/96))
 assert.ok(group.children.every(o=>o.material.depthWrite&&o.receiveShadow))
 apply({snow:.45,roadWeather:true})
 assert.ok(group.scale.y<scale)
 apply({snow:1,roadWeather:false})
 assert.ok(!group.visible)
 apply({snow:1,roadWeather:true})
 assert.equal(group.children[0].geometry,geo)
})
test('precipitation uses static seeds with clock and velocity uniforms, outside geometry labels',()=>{
 const scene=new T.Scene(),run=showers(scene),mesh=scene.children[0]
 const {seed}=mesh.geometry.attributes,initial=seed.version
 const e={x:5,z:2,v:10,h:0}
 run(e,4,{rain:.5,snow:0,wind:2,roadWeather:true},.7)
 assert.ok(mesh.visible&&mesh.layers.isEnabled(1)&&!mesh.layers.isEnabled(0))
 assert.equal(mesh.material.depthWrite,false)
 assert.equal(mesh.geometry.instanceCount,4600)
 assert.deepEqual(mesh.material.uniforms.motion.value.toArray(),[0,-10,0,0])
 run(e,8,{snow:.85,rain:.2,wind:3,roadWeather:true},.8)
 assert.equal(mesh.material.uniforms.motion.value.z,1)
 assert.equal(seed.version,initial)
 run(e,9,{rain:1,snow:0},1)
 assert.ok(!mesh.visible)
})
async function clip(part,option,row=option,minor=81){
 const sim=createSim(2,{smoothTraffic:true})
 const advance=()=>step(sim,pilot(sim))
 if(part===2)for(let t=0;t<12;t++)advance()
 const rec=new Recording(sim,[camera()],'Route pilot',[])
 const w={orchardWear:true,streetReflections:true,crossLight:true,sideLighting:true,lensGlare:true,windscreen:true,unmarked:false,amberSignals:false,coachwork:true,roadFilm:1,fittedTrim:true,frontOptics:true,rollingWheels:true,roadWeather:option}
 Object.assign(rec.meta,{part,scheduleOrigin:0,session:881,build:'TaniWorld 0.'+minor+'.0',...w})
 for(let n=0;n<12;n++){
  if(n%3===0)rec.push(sim,{hour:12,snow:.85,rain:0,...w,roadWeather:n===6?row:option},null,due(n,10)?{front:'data:image/jpeg;base64,AQID'}:{})
  advance()
 }
 return rec.zip(part===1?'continuation':'manual')
}
test('weather choice survives split recordings and legacy imports',async()=>{
 for(const option of [true,false,undefined]){
  const part=n=>clip(n,option,option,option==null?79:81)
  const run=await openTimeline([await part(1),await part(2)])
  assert.equal(run.meta.roadWeather,option)
  assert.equal(run.rows.length,8)
 }
})
test('reject corrupt weather fields and inconsistent parts',async()=>{
 const first=await clip(1,true)
 await assert.rejects(openTimeline([first,await clip(2,false)]),/different runs/)
 for(const bad of [await clip(2,true,false),await clip(2,1),await clip(2,undefined)])
  await assert.rejects(openTimeline([first,bad]),/road weather/)
})
