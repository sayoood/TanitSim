import {test} from 'node:test'
import assert from 'node:assert/strict'
import {navigation,createSim} from '../src/sim.js'
import {beginTrip} from '../src/navigator.js'
import {verifyTracker,verifyArc} from '../src/commands.js'
import {observation,camera,Recording} from '../src/data.js'
import {openTimeline} from '../src/timeline.js'
const options={refeMode:'feedback',egoModel:'q4',repeaters:true}
test('C1 steering uses radians in the left-positive convention, with raw acceleration preserved in the recording',()=>{
 const s=createSim(0,options)
 s.ego.steer=.21;s.ego.acc=-9.67;s.ego.yaw=.1
 const p=observation(s,{},[])
 assert.equal(p.ego.tire_steering_angle,-.21)
 assert.equal(p.ego.yaw_rate,-.1)
 assert.equal(p.ego.ax,-9.67)
 assert.equal(p.ego.wheelbase_m,2.764)
 assert.equal(observation(createSim(),{},[]).ego.tire_steering_angle,undefined)
})
test('ordinary curves, Market and Orchard carry separate discrete commands',()=>{
 for(const [a,b,command] of [[5,6,'straight'],[4,14,'straight'],[9,8,'right'],[2,11,'right'],[2,12,'left']]){
  const {ego}=beginTrip(a,b,'refe',options)
  assert.equal(navigation(ego.s,ego).command,command)
 }
})
test('short stub cannot steer hard left and mismatched feedback replays fail validation',async()=>{
 const trajectory=Array.from({length:20},()=>[.14,.24,0])
 const ego={v:6,junctionsOnly:true,model:'q4'}
 const u=verifyArc(trajectory,6,2.764)
 assert.deepEqual(u,{throttle:0,brake:1,steer:0})
 const plan={trajectory,wheelbase_m:2.764,tracker:'arc-ddc-v1',ddc:.99}
 const row={tick:0,plans:[{...u,plan}]}
 assert.equal(verifyTracker({ego},row),row)
 row.plans[0].steer=-.78
 assert.throws(()=>verifyTracker({ego},row))
 const s=createSim(0,options),r=new Recording(s,[camera()],'Manual',[])
 r.push(s,{},null,{front:'data:image/jpeg;base64,AQID'})
 const run=await openTimeline([await r.zip('manual')])
 assert.equal(run.get(0).repeaters,true)
 r.meta.config.repeaters=false
 await assert.rejects(openTimeline([await r.zip('manual')]),/signal layout/)
})


test('Q4 requires a directed gate crossing and rejects time limits and contacts',async()=>{
 const {assess}=await import('../tools/cases.mjs')
 const gate=(status,error=0,contacts=0,clamps=0)=>assess({id:'q4'},[{status,error,contacts,clamps}]).pass
 assert.equal(gate('driving'),false)
 assert.equal(gate('offRoute'),false)
 assert.equal(gate('reached',2),true)
 assert.equal(gate('reached',.2,1),false)
 assert.equal(gate('reached',.2,0,1),false)
})

test('lateral jitter at rest and the historical feedback tracker remain distinct',()=>{
 const trajectory=Array.from({length:20},(_,i)=>[i===2?.000002:0,i===2?.028194:0,0])
 const ego={v:0,junctionsOnly:true,model:'q4'}
 const prev=verifyArc(trajectory,0,2.764)
 const now=verifyArc(trajectory,0,2.764,'arc-ddc-v2')
 assert.ok(prev.throttle>.066)
 assert.deepEqual(now,{steer:0,throttle:0,brake:0})
 const plan={trajectory,wheelbase_m:2.764,tracker:'arc-ddc-v2',ddc:.99}
 const row={tick:0,plans:[{...now,plan}]}
 assert.equal(verifyTracker({ego},row),row)
 plan.tracker='arc-ddc-v1'
 assert.throws(()=>verifyTracker({ego},row))
 row.plans[0]={...prev,plan}
 assert.equal(verifyTracker({ego},row),row)
 const other={...now,plan:{...plan,tracker:'arc-ddc-v2'}}
 assert.throws(()=>verifyTracker({ego},{tick:0,plans:[...row.plans,other]}))
 plan.tracker='unknown'
 assert.throws(()=>verifyTracker({ego},row))
})
