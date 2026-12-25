import {test} from 'node:test'
import assert from 'node:assert/strict'
import {deposits,filmSize} from '../src/road-film.js'
import {createSim,step,pilot} from '../src/sim.js'
import {Recording,camera,due} from '../src/data.js'
import {openTimeline} from '../src/timeline.js'
test('road film tile is repeatable and has the intended single-channel allocation',()=>{
 const tile=deposits()
 assert.equal(tile.length,filmSize**2)
 assert.equal(tile.byteLength,262144)
 assert.deepEqual(tile,deposits())
 assert.notDeepEqual(tile,deposits(123))
 const mean=tile.reduce((a,b)=>a+b)/tile.length
 assert.ok(mean>109&&mean<142)
})
async function clip(part,roadFilm,coachwork=true,row=roadFilm){
 const sim=createSim(2,{smoothTraffic:true})
 const advance=()=>step(sim,pilot(sim))
 if(part===2)for(let t=0;t<12;t++)advance()
 const rec=new Recording(sim,[camera()],'Route pilot',[])
 const w={orchardWear:true,streetReflections:true,crossLight:true,sideLighting:true,lensGlare:true,windscreen:true,unmarked:false,amberSignals:false,coachwork,roadFilm}
 Object.assign(rec.meta,{part,scheduleOrigin:0,session:815,build:'TaniWorld 0.65.0',...w})
 for(let n=0;n<12;n++){
  if(n%3===0)rec.push(sim,{hour:12,snow:0,rain:.45,...w,roadFilm:n===6?row:roadFilm},null,due(n,10)?{front:'data:image/jpeg;base64,AQID'}:{})
  advance()
 }
 return rec.zip(part===1?'continuation':'manual')
}
test('four finishes round trip, including light dust and heavier road spray',async()=>{
 for(const [enabled,film]of [[false,0],[true,0],[true,1],[true,2]]){
  const run=await openTimeline([await clip(1,film,enabled),await clip(2,film,enabled)])
  assert.equal(run.meta.coachwork,enabled)
  assert.equal(run.meta.roadFilm,film)
  assert.equal(run.rows.length,8)
 }
})
test('new recordings reject malformed profiles or mixed road film',async()=>{
 const one=await clip(1,1)
 await assert.rejects(openTimeline([one,await clip(2,2)]),/different runs/)
 for(const bad of [await clip(2,3),await clip(2,1,false),await clip(2,1,true,2),await clip(2,undefined),await clip(2,'1')])
  await assert.rejects(openTimeline([one,bad]),/road film/)
})
