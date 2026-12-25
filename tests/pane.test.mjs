import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createSim,step,pilot} from '../src/sim.js'
import {Recording,camera,due} from '../src/data.js'
import {openTimeline} from '../src/timeline.js'
test('Windshield profile choice stays fixed across frame and multipart boundaries',async()=>{
 async function clip(part,option,row=option){
  const sim=createSim(2)
  const advance=()=>step(sim,pilot(sim))
  if(part===2)for(let t=0;t<12;t++)advance()
  const rec=new Recording(sim,[camera()],'Route pilot',[])
  Object.assign(rec.meta,{part,scheduleOrigin:0,session:813,build:'TaniWorld 0.50.0',orchardWear:true,streetReflections:true,crossLight:true,sideLighting:true,lensGlare:true,windscreen:option})
  for(let n=0;n<12;n++){
   if(n%3===0)rec.push(sim,{hour:12,snow:0,orchardWear:true,streetReflections:true,crossLight:true,sideLighting:true,lensGlare:true,windscreen:n===6?row:option},null,due(n,10)?{front:'data:image/jpeg;base64,AQID'}:{})
   advance()
  }
  return rec.zip(part===1?'continuation':'manual')
 }
 const a=await clip(1,true),b=await clip(2,true)
 const run=await openTimeline([b,a])
 assert.equal(run.rows.length,8)
 assert.equal(run.meta.windscreen,true)
 await assert.rejects(openTimeline([a,await clip(2,false)]),/different runs/)
 for(const broken of [await clip(2,false,true),await clip(2,undefined),await clip(2,'false'),await clip(2,true,null)])
  await assert.rejects(openTimeline([broken]),/windshield/)
})

import {windshields} from '../src/windshield.js'
import {vehicles} from '../src/catalog.js'
test('Windshield envelopes lie in front of the passenger compartment on all cars',()=>{
 assert.equal(Object.keys(windshields).length,vehicles.length)
 for(const [id,w,h,d] of vehicles){
  const [base,top,lower,upper,z,depth,curve,seats]=windshields[id]
  assert.ok(base>.85&&top<h&&top-base>.25)
  assert.ok(lower<w/2&&upper<lower&&upper>.44)
  assert.ok(z>-d/2&&z+depth<0&&z+seats<d/2)
  assert.ok(seats>depth&&curve>0)
 }
})
