import test from 'node:test'
import assert from 'node:assert/strict'
import {beginTrip} from '../src/navigator.js'
import {step} from '../src/sim.js'
import {progressHint,belowResistance,progressLimit} from '../src/progress.js'
import {measures,summarize,metricsCSV} from '../src/analysis.js'
const clear={density:0,walkers:0,sideTraffic:0,promenade:0,transit:0,circleCars:0,overhead:0,bike:0}
test('Low request against reference physics counts simulated route seconds and ends without modifying controls',()=>{
 const s=beginTrip(2,11,'refe',clear)
 const cmd={steer:0,throttle:.022,brake:0}
 for(let i=0;i<progressLimit;i++){
  if(s.tick===359)assert.equal(progressHint(s),'')
  if(s.tick===360)assert.match(progressHint(s),/Low throttle at rest.*6 s · 39 s/)
  if(s.tick===2699)assert.match(progressHint(s),/1 s to timeout/)
  step(s,cmd)
 }
 assert.equal(s.trip.status,'blocked')
 assert.equal(s.meters,0)
 assert.equal(progressHint(s),'')
 assert.equal(s.ego.throttle,cmd.throttle)
})
test('Reset after advance, braking, rolling profile and built-in driver are distinguished',()=>{
 const s=beginTrip(2,11,'refe',clear)
 for(let i=0;i<361;i++)step(s,{throttle:0,steer:0,brake:.1})
 assert.match(progressHint(s),/Braking/)
 assert.equal(progressHint({...s,trip:{...s.trip,driver:'pilot'}}),'')
 for(let i=0;i<60;i++)step(s,{throttle:.9,steer:0,brake:0})
 assert.ok(s.trip.best>1)
 assert.equal(progressHint(s),'')
 for(const e of [{v:0,braking:0,throttle:0},{v:.0001,braking:0,throttle:.02},{v:0,braking:.002,throttle:.02}])assert.equal(belowResistance(e,clear),false)
 assert.equal(belowResistance({v:0,braking:0,throttle:.022},{rolling:'smooth'}),false)
})
const map=measures({mode:'External · sync',route:{driver:'refe'},engine:'trt-review',config:clear})
function sample(i){
 const plan={review:{triggered:i===8,margin:.00004,mixed_index:6,separation_m:.7},index:12}
 return map({tick:i*3,time:i/20,meters:0,contacts:0,ego:{x:1.85,z:0,h:0,v:0,acc:0,s:0,d:1.85,braking:0,throttle:i<5?0:.02,route:{remaining:85,error:.96}},cars:[],people:[],
  prediction:{tick:Math.floor(i/8)*24,plan},result:i%8?undefined:{tick:i*3,latencyMs:1220,throttle:.036,brake:0,plan}})
}
test('Intervals cross parts, use source responses once, export numerical checks and locate first held sample',()=>{
 const rows=Array.from({length:101},(_,i)=>({...sample(i),part:i<50?1:2}))
 const {events}=summarize(rows)
 const slow=events.find(e=>e.code==='slow'),checks=events.filter(e=>e.code==='review')
 assert.deepEqual([slow.index,slow.start,slow.end,slow.value,slow.held],[5,0,100,5,96])
 assert.match(slow.title,/13 replies/)
 assert.equal(checks.length,1);assert.equal(checks[0].index,8);assert.match(checks[0].title,/6 → 12/)
 const [header,data,empty]=metricsCSV(rows.slice(8,10)).trim().split(/\r?\n/).map(r=>r.split(','))
 for(const [k,v] of Object.entries({refe_request_throttle:.036,refe_request_brake:0,refe_request_stationary_below_rolling_resistance:0,fp32_rechecked:1,mixed_plan_index:6,plan_index:12,mixed_score_gap:.00004,mixed_top_two_separation_m:.7,route_error_m:.96,route_remaining_m:85,stationary_below_rolling_resistance:1}))assert.equal(data[header.indexOf(k)],String(v))
 assert.equal(empty[header.indexOf('fp32_rechecked')],'')
})
test('No slow label on brief stops, missing data, moving, or non-REFe periods',()=>{
 const rows=Array.from({length:103},(_,i)=>sample(i))
 const has=a=>summarize(a).events.some(e=>e.code==='slow')
 assert.equal(has(rows.slice(0,100)),false)
 assert.equal(has(rows.filter((_,i)=>i!==43)),false)
 assert.equal(has(rows.map((r,i)=>i===80?{...r,v:-.1}:r)),false)
 assert.equal(has(rows.map(r=>({...r,syncRoute:false}))),false)
})

test('The CSV keeps both sides of the FP32 review threshold distinct',()=>{
 const gap=Math.fround(.7001)-Math.fround(.7)
 assert.ok(gap>.0001&&gap<.00010005)
 const [header,row]=metricsCSV([{scoreGap:gap,reviewed:false}]).trim().split(/\r?\n/).map(x=>x.split(','))
 assert.equal(Number(row[header.indexOf('mixed_score_gap')]),gap)
})
