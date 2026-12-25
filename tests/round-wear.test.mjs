import {test} from 'node:test'
import assert from 'node:assert/strict'
import {hub,zc,lane,crossing} from '../src/round.js'
import {curvedSurface,curvedSnow,coldShoulders,islandWeathering} from '../src/round-wear.js'

test('both nominal tire paths at each exit agree with tangent or ring wear',()=>{
 const {abs,cos,sin,hypot,min,max}=Math
 // Match the analytic road mask with independent routes from the simulator.
 for(const arm of [0,1,2,3])for(const exit of [1,2,3]){
  for(let t=-4;t<hub.distance(exit)+4;t+=.039){
   const pose=crossing(t,arm,exit)
   for(const side of [-.806,.806]){
    const x=abs(pose.x+side*cos(pose.h)),z=abs(pose.z+side*sin(pose.h)-zc)
    const X=min(x,z),Y=max(x,z)
    const bend=hypot(hub.turn+lane-X,max(0,hub.q-Y))
    const ring=hypot(x,z)
    const d=min(abs(abs(ring-hub.R)-.806),Y<hub.R*cos(hub.angle)-1.4?Infinity:abs(abs(bend-hub.turn)-.806))
    assert.ok(d<1e-8,JSON.stringify({d,arm,exit,t,side}))
   }
  }
 }
 for(const v of [zc,hub.R,hub.turn+lane,hub.q])assert.ok(curvedSurface.includes(v.toFixed(7)))
})
test('compaction follows the road in world coordinates including distant views',()=>{
 assert.match(curvedSurface,/float arcMask=orchardWear\*\(1\.-smoothstep\(32\.,43\.,hubY\)\);/)
 assert.match(curvedSurface,/if\(arcMask>\.0\)/)
 assert.doesNotMatch(curvedSnow,/arcFade|distP|vViewPosition/)
 assert.match(curvedSnow,/footprint/)
 assert.match(curvedSnow,/mix\(slushy,.*arcMask\)/)
})
test('Orchard shaders retain earlier surface passes and share one snow uniform',()=>{
 const mat=()=>({onBeforeCompile(shader){shader.previous=true}})
 const fake=()=>({uniforms:{},fragmentShader:'#include <color_fragment>'})
 const chip=mat(),leaves=mat(),cement=mat()
 const setSnow=coldShoulders(chip,[leaves])
 const gravel=fake(),trees=fake(),edge=fake()
 chip.onBeforeCompile(gravel)
 leaves.onBeforeCompile(trees)
 islandWeathering(cement,{repairs:'source'})
 cement.onBeforeCompile(edge)
 assert.ok([gravel,trees,edge].every(s=>s.previous))
 assert.equal(edge.uniforms.islandGrit.value,'source')
 assert.equal(gravel.uniforms.frost,trees.uniforms.frost)
 assert.notEqual(chip.customProgramCacheKey(),leaves.customProgramCacheKey())
 for(const snow of [0,.9,1,0]){
  setSnow({snow,orchardWear:true})
  assert.equal(gravel.uniforms.frost.value,snow)
  setSnow({snow})
  assert.equal(gravel.uniforms.frost.value,0)
 }
})

import {createSim,step,pilot} from '../src/sim.js'
import {Recording,camera,due} from '../src/data.js'
import {openTimeline} from '../src/timeline.js'
test('Orchard appearance stays fixed across frame and multipart boundaries',async()=>{
 async function clip(part,option,row=option){
  const sim=createSim(2)
  const advance=()=>step(sim,pilot(sim))
  if(part===2)for(let t=0;t<12;t++)advance()
  const rec=new Recording(sim,[camera()],'Route pilot',[])
  Object.assign(rec.meta,{part,scheduleOrigin:0,session:813,build:'TaniWorld 0.41.0',orchardWear:option})
  for(let n=0;n<12;n++){
   if(n%3===0)rec.push(sim,{hour:12,snow:0,orchardWear:n===6?row:option},null,due(n,10)?{front:'data:image/jpeg;base64,AQID'}:{})
   advance()
  }
  return rec.zip(part===1?'continuation':'manual')
 }
 const a=await clip(1,true),b=await clip(2,true)
 const run=await openTimeline([b,a])
 assert.equal(run.rows.length,8)
 assert.equal(run.meta.orchardWear,true)
 await assert.rejects(openTimeline([a,await clip(2,false)]),/different runs/)
 for(const broken of [await clip(2,false,true),await clip(2,undefined),await clip(2,'false'),await clip(2,true,null)])
  await assert.rejects(openTimeline([broken]),/Orchard surface/)
})
