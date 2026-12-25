import test from 'node:test'
import assert from 'node:assert/strict'
import {createSim,step,pilot} from '../src/sim.js'
import {Recording,camera,due} from '../src/data.js'
import {openTimeline} from '../src/timeline.js'
async function clip(part,option,row=option,minor=86){
 const sim=createSim(2,{smoothTraffic:true})
 const advance=()=>step(sim,pilot(sim))
 if(part===2)for(let t=0;t<12;t++)advance()
 const rec=new Recording(sim,[camera()],'Route pilot',[])
 const w={orchardWear:true,streetReflections:true,crossLight:true,sideLighting:true,lensGlare:true,windscreen:true,unmarked:false,amberSignals:false,coachwork:true,roadFilm:1,fittedTrim:true,frontOptics:true,rollingWheels:true,roadWeather:true,tyreSpray:true,rearOptics:option}
 Object.assign(rec.meta,{part,scheduleOrigin:0,session:881,build:'TaniWorld 0.'+minor+'.0',...w})
 for(let n=0;n<12;n++){
  if(n%3===0)rec.push(sim,{hour:12,snow:.85,rain:0,...w,rearOptics:n===6?row:option},null,due(n,10)?{front:'data:image/jpeg;base64,AQID'}:{})
  advance()
 }
 return rec.zip(part===1?'continuation':'manual')
}
test('rear optics choice survives split recordings and legacy imports',async()=>{
 for(const option of [true,false,undefined]){
  const part=n=>clip(n,option,option,option==null?85:86)
  const run=await openTimeline([await part(1),await part(2)])
  assert.equal(run.meta.rearOptics,option)
  assert.equal(run.rows.length,8)
 }
})
test('reject corrupt optics fields and inconsistent parts',async()=>{
 const first=await clip(1,true)
 await assert.rejects(openTimeline([first,await clip(2,false)]),/different runs/)
 for(const bad of [await clip(2,true,false),await clip(2,1),await clip(2,undefined)])
  await assert.rejects(openTimeline([first,bad]),/rear optics/)
})

import {brakeLights,rearIntensity,response} from '../src/road-response.js'
test('release hold keeps roadway and semantic lamp state together on new captures only',()=>{
 const sim={cfg:{smoothTraffic:true},tick:3},a={kind:'car',v:3,h:0,brake:true}
 const w={rearOptics:true,fittedTrim:true,coachwork:true}
 for(let i=0;i<11;i++){
  a.brake=i===0
  response(sim,a,3,0,1/60)
  assert.equal(brakeLights(a),i<9)
  assert.equal(rearIntensity(a,w),i<9?2:.47)
  for(const key of Object.keys(w)){
   const old={...w};delete old[key]
   assert.equal(rearIntensity(a,old),i===0?2:.47)
  }
  assert.equal(rearIntensity({...a,kind:'truck'},w),i===0?2:.47)
 }
})
