import test from 'node:test'
import assert from 'node:assert/strict'
import {checkActions,checkLive,driverCSV} from '../src/manual.js'
import {Controller} from '../src/data.js'
const meta={mode:'External · live',build:'TaniWorld 0.31.0',part:1,scheduleOrigin:0,driverHz:60,liveTargetHz:20}
const origin={x:1,z:2,h:0}
const plan={profile:'trt-graph'}
const control={throttle:.4,brake:0,steer:.1}
const answer={tick:0,...control,origin,plan,policy:'live',latencyMs:20,captureMs:23}
const a=tick=>({tick,...control,device:'refe',sourceTick:0,ageMs:40,sensorAgeMs:63,indicator:0,reverse:false})
const fallback=tick=>({tick,steer:0,brake:1,throttle:0,device:'fallback',sourceTick:null,ageMs:null,sensorAgeMs:null,indicator:0,reverse:false})
const rows=[
 {tick:0,ego:origin,result:answer,request:'received'},
 {tick:3,ego:{...origin,throttle:.4,braking:0,gear:1},actions:[fallback(1),fallback(2),a(3)],prediction:{tick:0,...control,origin,plan}},
 {tick:6,ego:{...origin,throttle:.4,braking:0,gear:1},actions:[a(4),a(5),a(6)],request:'busy'}
]
function verify(entries,header=meta){
 for(const [i,row] of entries.entries())checkActions(row,entries[i-1],header)
 checkLive(header,entries)
}
test('live recording binds applied controls to the source response and the 60 Hz clock',()=>{
 verify(rows)
 assert.throws(()=>verify(rows,{...meta,driverHz:null}))
 for(const field of [{tick:4},{ageMs:401},{ageMs:10},{sensorAgeMs:65},{sourceTick:3},{throttle:.9},{device:'wheel'},{reverse:true},{indicator:1}]){
  const copy=structuredClone(rows);Object.assign(copy[1].actions[2],field)
  assert.throws(()=>verify(copy))
 }
 for(const change of [r=>r[0].request='busy',r=>r[1].actions.shift(),r=>r[1].actions[0].throttle=.1,
  r=>r[1].prediction.throttle=.999,r=>r[1].prediction.plan={},r=>r[0].result.latencyMs=401,r=>r[0].result.captureMs=null,
  r=>r[1].actions[2]=fallback(3),r=>r[2].actions[0]=fallback(4),
  r=>Object.assign(r[1].actions[2],{ageMs:399,sensorAgeMs:422}),
  r=>r[0].result.origin={},r=>r[2].request=null]){
  const copy=structuredClone(rows);change(copy)
  assert.throws(()=>verify(copy))
 }
 const csv=driverCSV(rows)
 assert.match(csv,/source_tick,dispatch_age_ms,sensor_age_ms/)
 assert.match(csv,/fallback,0,0,1,0,0,,,\r\n/)
 assert.match(csv,/refe,0.1,0.4,0,0,0,0,40,63/)
 assert.equal(csv.trim().split('\n').length,7)
})
test('clip joins verify commands consumed after the source clip ends',()=>{
 const second={...meta,part:2}
 const tail=structuredClone(rows.slice(1))
 verify(tail,second)
 checkLive(second,tail,[rows[0]])
 tail[1].actions[0].steer=.2
 assert.throws(()=>checkLive(second,tail,[rows[0]]))
})
test('live dispatch and sensor clocks remain distinct and fallback is immediate',t=>{
 const c=new Controller()
 let now=1000
 t.mock.method(performance,'now',()=>now)
 c.last={control,tick:0,sent:600,captureStart:542}
 assert.equal(c.get(24),control)
 assert.deepEqual(c.applied,{sourceTick:0,ageMs:400,sensorAgeMs:458})
 assert.equal(c.get(25).brake,1)
 assert.equal(c.applied.sourceTick,null)
 now+=.1
 assert.equal(c.get(24).brake,1)
})

