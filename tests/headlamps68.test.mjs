import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {readFileSync} from 'node:fs'
import {lamps,centre,covers,alignFront} from '../src/headlamps.js'
import {vehicles} from '../src/catalog.js'
import {createSim,step,pilot} from '../src/sim.js'
import {Recording,camera,due} from '../src/data.js'
import {openTimeline} from '../src/timeline.js'
test('the six curved covers and twelve projector anchors match the mesh survey',()=>{
 const fit=JSON.parse(readFileSync(new URL('../evidence/fit68.json',import.meta.url)))
 assert.deepEqual(Object.keys(lamps),vehicles.map(v=>v[0]))
 for(const [name] of vehicles){
  const r=fit[name],[x,y]=centre(name)
  assert.deepEqual(covers[name][0],r.coeff)
  assert.ok(r.samples>=230&&r.p95_mm<28)
  for(const [i,[xs,ys,z]] of r.anchors.entries())assert.deepEqual([(2*i-1)*x,y,covers[name][1][i]],[xs,ys,z])
 }
})
test('restoring legacy lamps and moving both glare origins preserves the independent rear lamps',()=>{
 const car=new T.Group()
 car.userData={turns:{},variant:'luxury-station-wagon'}
 const running=new T.Group()
 running.name='running';car.add(running)
 for(const i of [-1,1]){
  const group=new T.Group()
  car.userData.turns[i]=group
  for(const z of [-2,2]){
   const fake=new T.Mesh(),glow=new T.Sprite(),blink=new T.Mesh()
   for(const obj of [fake,glow,blink])obj.position.set(i*.65,.69,z)
   running.add(fake,glow);group.add(blink)
  }
 }
 for(const on of [true,true,false,true,false,false]){
  alignFront(car,on)
  for(const part of running.children){
   if(part.position.z>0){assert.equal(part.visible,true);assert.equal(part.position.y,.69);continue}
   assert.equal(part.visible,on?!!part.isSprite:true)
   if(part.isSprite){
    const orig=[.65,.69,-2]
    assert.deepEqual([Math.abs(part.position.x),part.position.y,part.position.z],on?[...centre(car.userData.variant),-2.117-.042]:orig)
   }
  }
  for(const group of Object.values(car.userData.turns))assert.deepEqual(group.children.map(x=>x.visible),[!on,true])
 }
})
async function clip(minor,opt,row=opt){
 const sim=createSim(2,{smoothTraffic:true})
 const rec=new Recording(sim,[camera()],'Route pilot',[])
 const w={orchardWear:true,streetReflections:true,crossLight:true,sideLighting:true,lensGlare:true,windscreen:true,unmarked:false,amberSignals:false,coachwork:true,roadFilm:1,fittedTrim:true,frontOptics:opt}
 Object.assign(rec.meta,{part:1,scheduleOrigin:0,session:815,build:'TaniWorld 0.'+minor+'.0',...w})
 for(let n=0;n<12;n++){
  if(n%3===0)rec.push(sim,{hour:12,snow:0,rain:.45,...w,frontOptics:n===6?row:opt},null,due(n,10)?{front:'data:image/jpeg;base64,AQID'}:{})
  step(sim,pilot(sim))
 }
 return rec.zip('manual')
}
test('0.66 remains readable and 0.68 rejects missing or changing projector states',async()=>{
 assert.equal((await openTimeline([await clip(66)])).meta.frontOptics,undefined)
 assert.equal((await openTimeline([await clip(68,true)])).meta.frontOptics,true)
 for(const c of [await clip(68),await clip(68,true,false),await clip(68,'true')])await assert.rejects(openTimeline([c]),/front optics/)
})

test('front glare keeps legacy opacity and restores its material when switching profiles',async()=>{
 const {headlightGlare}=await import('../src/glare.js')
 const glare=headlightGlare()
 const running=new T.Group(),body=new T.Mesh(),base=body.material
 const original=new T.SpriteMaterial({opacity:.93,blending:T.AdditiveBlending})
 const a=new T.Sprite(original),b=new T.Sprite(original)
 a.position.set(-.6,.7,-2);b.position.set(.6,.7,-2);running.add(a,b)
 glare(running,true,body)
 const classic=a.material,old=body.material
 assert.equal(classic.blending,T.AdditiveBlending)
 for(const sprite of [a,b])sprite.userData.projector=true
 body.material=base;glare(running,true,body)
 assert.notEqual(body.material,old)
 assert.equal(a.material.blending,T.CustomBlending)
 assert.equal(a.material.blendSrc,T.OneMinusDstColorFactor)
 assert.equal(a.material.blendDst,T.OneFactor)
 assert.equal(a.material,b.material)
 glare(running,false,body)
 assert.equal(a.visible,false)
 for(const sprite of [a,b])sprite.userData.projector=false
 body.material=base;glare(running,true,body)
 assert.equal(a.material,classic)
 assert.equal(a.visible,true)
 assert.equal(body.material,old)
 glare(running,false,body)
 assert.equal(b.material,original)
 assert.equal(b.material.opacity,.93)
})
