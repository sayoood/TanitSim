import test from 'node:test'
import assert from 'node:assert/strict'
import {actorsAt,context,labelRows,observed,localPose,labelFile} from '../src/labels.js'
const e={x:0,z:0,h:0,v:8,model:'q4',yaw:0,indicator:0}
const person={id:1001,x:1,z:-4,v:1,h:Math.PI/2,kind:'person',crossing:true}
const car={id:2,x:0,z:-15,v:6,h:0,kind:'car'}
const w={hour:14,season:'winter',snow:.5,rain:0,fog:.3}
test('Context reflects actual conditions and masks absent metadata',()=>{
 assert.equal(context(w,e).surface,'snow_ice')
 assert.equal(context({...w,rain:.6,snow:0},e).surface,'wet')
 assert.equal(context({},e).illumination,'unknown')
 assert.equal(context({...w,snow:0,fog:.8},e).weather,'fog')
 assert.equal(context(w,e).country,null)
 assert.equal(context(w,e).month,null)
})
test('Left positive vehicle frame, right-positive simulator heading and Q4 rear origin',()=>{
 const xyh=localPose(e,{...e,x:2,z:-4,h:Math.PI/2})
 assert.ok(Math.abs(xyh[0]-5.324)<1e-8&&Math.abs(xyh[1]+.676)<1e-8)
 assert.equal(xyh[2],-Math.PI/2)
})
test('Keep nearby crossing, separated opposing car and same-lane lead distinct',()=>{
 const f={ego:e,cars:[{...car,x:-3,id:1,z:-6,h:Math.PI},car,{...car,id:3,z:-101}],people:[person]}
 const a=actorsAt({},f)
 assert.equal(a.tracks.length,3);assert.equal(a.oncoming.id,1)
 assert.equal(a.lead.id,2);assert.equal(a.crossing.id,1001)
 assert.equal(a.lead.ttc_s,a.lead.gap_m/2)
 assert.equal(a.lead.headway_s,a.lead.gap_m/8)
})
test('Observed maneuver uses relative motion, preserves invalid bands and repeated lead ID',()=>{
 const band=Array.from({length:41},(_,k)=>({tick:k*6,h:k*.02,v:8,follow:0}))
 assert.equal(observed(band).lat,'TURN_R')
 assert.equal(observed(band).lon,'FOLLOW')
 assert.equal(observed(band.map(r=>({...r,v:0}))).lon,'HOLD')
 assert.equal(observed(band.slice(0,40)).valid,false)
 band[3]=null;assert.equal(observed(band).valid,false)
})
function timeline(){
 const rows=Array.from({length:307},(_,k)=>({...e,z:-k*.8,a:.1,tick:37+k*6,part:k<9?1:2,approachID:'60/east',station:60}))
 return {files:true,meta:{session:1,scheduleOrigin:37},rows,get(i){
  const r=rows[i]
  return {...r,ego:r,weather:w,signals:[{s:60,state:'green',side:'red'}],cars:[],people:[],nav:{command:'right'},paths:i%2?{}:{front:'front.jpg'}}
 }}
}
test('Export aligns to actual session tick across parts, keeps causal intent distinct and masks truncated and ambiguous labels',async()=>{
 const run=timeline(),data=await Array.fromAsync(labelRows(run))
 assert.equal(data.length,307)
 const a=data[0],last=data.at(-1)
 assert.equal(a.tactical.signal.colour,'red');assert.equal(a.tactical.intent,'TURN_R')
 assert.equal(a.tactical.observed_2_6s.lat_valid,false)
 assert.equal(a.tactical.observed_2_6s.lat,null)
 assert.ok(a.strategic.ck_valid.every(Boolean))
 assert.equal(a.strategic.ck_xyh[8][0],240)
 assert.equal(a.operational.path_0_2s.length,11)
 assert.equal(a.operational.jerk_ms3,null)
 assert.equal(data[9].part,2)
 assert.ok(data[0].context_5hz&&!data[1].context_5hz)
 assert.deepEqual(data[1].paths,{})
 assert.ok(last.strategic.ck_xyh.every(x=>x===null))
 assert.equal(last.tactical.observed_2_6s.valid,false)
 assert.equal(last.operational.path_valid,false)
 await assert.rejects(labelFile(run,{cancelled:()=>true}),/cancelled/)
})
test('Discontinuous future cannot supply valid checkpoints',async()=>{
 const run=timeline()
 run.rows.splice(10,12)
 const {value}=await labelRows(run).next()
 assert.equal(value.strategic.ck_valid[0],false)
 assert.equal(value.tactical.observed_2_6s.valid,false)
})
