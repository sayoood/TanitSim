import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createSim,step,pilot,navigation} from '../src/sim.js'
import {egoSize,rearOffset} from '../src/catalog.js'
import {beginTrip} from '../src/navigator.js'
import {slices} from '../src/contact.js'
import {Recording,camera,observation} from '../src/data.js'
import {openTimeline} from '../src/timeline.js'
import {verifyTracker} from '../src/commands.js'
const options={egoModel:'avant'}
test('Avant uses the taller envelope, loaded Audi wheelbase and shared low curb profile',()=>{
 const s=createSim(0,options)
 const a=createSim(0,{egoModel:'a6'})
 assert.equal(s.ego.model,'avant')
 assert.deepEqual(egoSize(s.ego),[2.137,1.527,4.928])
 assert.equal(2*rearOffset(s.ego),2.95)
 assert.deepEqual(slices(s.ego,0,'nose'),slices(a.ego,0,'nose'))
 assert.equal(observation(s,{},[]).ego.wheelbase_m,2.95)
 const trajectory=Array.from({length:20},(_,i)=>[i+1,1.5,0])
 const row={tick:0,plans:[{steer:-Math.atan2(5.9*1.5,38.25)/.57,throttle:1,brake:0,plan:{trajectory,wheelbase_m:2.95}}]}
 assert.equal(verifyTracker({ego:s.ego},row),row)
 for(let i=0;i<38;i++)step(s,{throttle:.74,brake:0,steer:.21})
 assert.ok(s.ego.h>0)
 assert.equal(s.ego.yaw,s.ego.v*Math.tan(s.ego.steer)/2.95)
})
test('Avant recordings cannot silently reopen as a Sportback',async()=>{
 const make=async(edit=()=>{})=>{
  const s=createSim(0,options),r=new Recording(s,[camera()],'Route pilot',[])
  for(let i=0;i<10;i++){
   if(i%3===0)r.push(s,{hour:12,snow:0},null,i%6===0?{front:'data:image/jpeg;base64,AQID'}:{})
   step(s,pilot(s))
  }
  r.meta.boxes=structuredClone(r.meta.boxes)
  edit(r.meta)
  return r.zip('manual')
 }
 const run=await openTimeline([await make()])
 assert.equal(run.meta.variants.ego,'avant')
 assert.ok(run.rows.every(x=>x.model==='avant'))
 await assert.rejects(openTimeline([await make(m=>m.frames[1].ego.model='a6')]),/ego vehicle/)
 await assert.rejects(openTimeline([await make(m=>m.boxes.avant=m.boxes.a6)]),/A6 specification/)
 await assert.rejects(openTimeline([await make(m=>m.variants.ego='a6')]),/A6 specification/)
 await assert.rejects(openTimeline([await make(m=>m.build='TaniWorld 0.52.0')]),/A6 specification/)
})
test('Avant navigator selects commands in both modes and route pilot reaches the first exit',()=>{
 const p=beginTrip(2,11,'refe',options)
 assert.equal(p.ego.model,'avant')
 assert.equal(navigation(p.ego.s,p.ego).command,'right')
 const s=beginTrip(2,11,'pilot',options)
 while(s.tick<3600&&s.trip.status==='driving')step(s,pilot(s))
 assert.equal(s.trip.status,'arrived')
 assert.equal(s.contacts,0)
 assert.equal(s.ego.model,'avant')
})
