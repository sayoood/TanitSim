import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createSim,step,pilot} from '../src/sim.js'
import {Recording,camera,due} from '../src/data.js'
import {openTimeline} from '../src/timeline.js'
import {panels,panelNormals} from '../src/coachwork.js'
import {vehicles} from '../src/catalog.js'
test('the finish remains fixed within a file and across multipart recordings',async()=>{
 async function clip(part,option,row=option){
  const sim=createSim(2,{smoothTraffic:true})
  const advance=()=>step(sim,pilot(sim))
  if(part===2)for(let t=0;t<12;t++)advance()
  const rec=new Recording(sim,[camera()],'Route pilot',[])
  const profile={orchardWear:true,streetReflections:true,crossLight:true,sideLighting:true,lensGlare:true,windscreen:true,unmarked:false,amberSignals:false,coachwork:option}
  Object.assign(rec.meta,{part,scheduleOrigin:0,session:813,build:'TaniWorld 0.64.0',...profile})
  for(let n=0;n<12;n++){
   if(n%3===0)rec.push(sim,{hour:12,snow:0,...profile,coachwork:n===6?row:option},null,due(n,10)?{front:'data:image/jpeg;base64,AQID'}:{})
   advance()
  }
  return rec.zip(part===1?'continuation':'manual')
 }
 const a=await clip(1,true),b=await clip(2,true)
 const run=await openTimeline([b,a])
 assert.equal(run.rows.length,8)
 assert.equal(run.meta.coachwork,true)
 await assert.rejects(openTimeline([a,await clip(2,false)]),/different runs/)
 for(const broken of [await clip(2,false,true),await clip(2,undefined),await clip(2,'false'),await clip(2,true,null)])
  await assert.rejects(openTimeline([broken]),/vehicle finish/)
})
test('material regions fit all six bodies and cargo doors remain solid',()=>{
 for(const [name,w,h,d]of vehicles){
  const [rim,shape,side,tail]=panels[name]
  assert.equal(shape[3]===2,name==='white-delivery-van')
  if(shape[3]!==2)assert.ok(rim[0]<rim[1]&&rim[1]<h&&rim[2]>rim[3]&&shape[0]<d/2)
  assert.ok(tail[0]<tail[1]&&tail[1]<w/2&&tail[2]>tail[3]/2)
  assert.ok(side[0]<side[1]&&side[1]<side[3]&&side[3]<=side[2])
 }
})
test('paint normal smoothing preserves geometric creases, vertices and topology',()=>{
 const pos=[0,0,0,.03,0,0,.03,.03,0],n=[0,0,1,.1,0,Math.sqrt(.99),1,0,0],ix=[0,1,2]
 const reference=JSON.stringify({pos,n,ix}),smoothed=panelNormals(pos,n,ix)
 assert.equal(JSON.stringify({pos,n,ix}),reference)
 assert.equal(smoothed[6],32767);assert.equal(smoothed[8],0)
 assert.ok(smoothed[0]>0&&smoothed[0]<1639)
 for(let i=0;i<9;i+=3)assert.ok(Math.abs(Math.hypot(...smoothed.slice(i,i+3))-32767)<1)
})
