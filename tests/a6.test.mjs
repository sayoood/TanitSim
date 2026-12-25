import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createSim,step,pilot,overlaps,navigation} from '../src/sim.js'
import {egoSize,rearOffset} from '../src/catalog.js'
import {beginTrip} from '../src/navigator.js'
import {bounds,zc} from '../src/round.js'
import {slices,curbHit} from '../src/contact.js'
import {layout} from '../src/contact-view.js'
import {Recording,camera,observation} from '../src/data.js'
import {openTimeline} from '../src/timeline.js'
import {driven,verifyTracker} from '../src/commands.js'
import {measures,summarize} from '../src/analysis.js'
const audi={egoModel:'a6'}
test('Sportback changes the collision envelope and no-slip wheelbase, preserves Concept default',()=>{
 const s=createSim(0,audi),a=s.ego,c=createSim().ego
 assert.deepEqual(egoSize(a),[2.137,1.467,4.928])
 assert.deepEqual(egoSize(c),[2.21,1.31,4.357])
 assert.equal(2*rearOffset(a),2.95);assert.equal(2*rearOffset(c),2.8)
 const other={kind:'person',id:1000,x:a.x,z:a.z-2.78,h:0}
 assert.equal(overlaps(a,other),true)
 assert.equal(overlaps(c,other),false)
 for(let i=0;i<38;i++)step(s,{throttle:.74,brake:0,steer:.21})
 assert.ok(a.v>0&&a.h>0)
 assert.equal(a.yaw,a.v*Math.tan(a.steer)/2.95)
})
test('Mill Road at tick 1351 clears the low island, actual tyre overlaps still stop the Audi',()=>{
 const a={x:-24.61831196142003,z:-547.934518888251,h:-1.8326257318411725,steer:.19550420973130364,model:'a6'}
 assert.equal(bounds(a,egoSize(a)),'Splitter island')
 assert.equal(curbHit(a),null)
 const b={x:1.55,z:zc+22.825,h:0,model:'a6'}
 const hit=curbHit(b)
 assert.equal(hit?.event,'Splitter island');assert.equal(hit?.part,'front left')
 assert.equal(layout({...b,...hit}).box[0][0],b.x-2.137/2)
 const tire=slices({...b,x:0},0,'nose')[1]
 assert.ok(tire.every(([x,z])=>x<-.65&&Math.abs(z-b.z+1.475)<.32))
})
test('Navigator carries A6 and the planned left exit through the real third-exit pilot drive',()=>{
 const s=beginTrip(2,12,'pilot',audi)
 const planned=beginTrip(2,12,'refe',audi)
 assert.equal(planned.ego.model,'a6')
 assert.equal(navigation(planned.ego.s,planned.ego).command,'left')
 while(s.tick<3600&&s.trip.status==='driving')step(s,pilot(s))
 assert.equal(s.trip.status,'arrived');assert.equal(s.contacts,0)
 assert.equal(s.ego.model,'a6');assert.equal(s.ego.v,0)
})
test('Timeline enforces A6 configuration, size and sample identity',async()=>{
 const make=async(edit=()=>{})=>{
  const s=createSim(0,audi),r=new Recording(s,[camera()],'Route pilot',[])
  for(let i=0;i<10;i++){
   if(i%3===0)r.push(s,{hour:12,snow:0},null,i%6===0?{front:'data:image/jpeg;base64,AQID'}:{})
   step(s,pilot(s))
  }
  r.meta.boxes=structuredClone(r.meta.boxes)
  edit(r.meta)
  return r.zip('manual')
 }
 const run=await openTimeline([await make()])
 assert.equal(run.meta.variants.ego,'a6');assert.ok(run.rows.every(x=>x.model==='a6'))
 await assert.rejects(openTimeline([await make(m=>m.frames[1].ego.model='concept')]),/ego vehicle/)
 await assert.rejects(openTimeline([await make(m=>m.boxes.a6[2]=5)]),/A6 specification/)
 await assert.rejects(openTimeline([await make(m=>m.variants.ego='concept')]),/A6 specification/)
 await assert.rejects(openTimeline([await make(m=>m.config.egoModel='other')]),/ego vehicle/)
})
test('A6 replay computes future rear-axle error after a quarter turn',()=>{
 const s=createSim(0,audi),r=new Recording(s,[camera()],'Route pilot',[])
 r.push(s,{hour:12},null,{})
 const m=measures(r.meta),a=r.meta.frames[0],b=structuredClone(a)
 Object.assign(a.ego,{x:0,z:0,h:0})
 Object.assign(b.ego,{x:4,z:-7,h:Math.PI/2});b.time=1;b.tick=60
 const p=[8.475,-2.525,0]
 a.result={origin:a.ego,plan:{trajectory:Array.from({length:5},()=>p)}}
 const rows=[m(a),m(b)]
 summarize(rows)
 assert.ok(rows[0].error1<1e-10)
 const [x,y]=driven({meta:r.meta,rows},0)[0]
 assert.ok(Math.hypot(x-p[0],y-p[1])<1e-10)
})
test('Observation and replay distinguish the Audi pursuit gain from the original controller',()=>{
 const s=createSim(0,audi)
 assert.equal(observation(s,{},[]).ego.wheelbase_m,2.95)
 assert.equal(Object.hasOwn(observation(createSim(),{},[]).ego,'wheelbase_m'),false)
 const trajectory=Array.from({length:20},(_,i)=>[i+1,1.5,0])
 const row={tick:0,plans:[{steer:-Math.atan2(5.9*1.5,38.25)/.57,throttle:1,brake:0,plan:{trajectory,wheelbase_m:2.95}}]}
 assert.equal(verifyTracker({ego:s.ego},row),row)
 assert.throws(()=>verifyTracker({ego:createSim().ego},row),/comparison/)
 row.plans[0].steer=-Math.atan2(5.6*1.5,38.25)/.57
 assert.throws(()=>verifyTracker({ego:s.ego},row),/comparison/)
})
