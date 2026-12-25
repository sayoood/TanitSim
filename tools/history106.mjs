// Counterfactual commands on fixed recorded states. Never step the simulator.
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {unzipSync} from '../vendor/fflate.js'
import {previewController} from './preview106.mjs'
import {restartController} from './restart106.mjs'
import {verifyArc} from '../src/track-check.js'
import assert from 'node:assert/strict'
const digest=b=>createHash('sha256').update(b).digest('hex')
const results=[]
for(const key of ['quick54-signal','quick54-turn','quick54-follow','quick54-unmarked','quick54-bends','quick54-circle','quick54-q4','assist57-turn','assist57-signal','q4-58-turn','tires59-turn']){
 const run=JSON.parse(readFileSync('evidence/'+key+'.json')).updated
 const telemetry=new Map(run.frames.map(f=>[f.tick,f]))
 const direct=previewController(),guarded=previewController()
 const pulse=restartController(),cameraPulse=restartController()
 const metrics={key,pulses:0,pulseRed:0,pulseGuarded:0,pulseGuardedRed:0,decisions:0,redStopped:0,redAhead:0,leadValid:0,closeLead:0,rawPreview:0,appliedPreview:0,redPreview:0,redGuarded:0,closeLeadPreview:0}
 const changes=[]
 for(const file of run.files){
  const archive=readFileSync(file.path)
  assert.equal(digest(archive),file.sha256)
  const part=unzipSync(archive,{filter:f=>f.name==='manifest.json'})
  const {frames}=JSON.parse(new TextDecoder().decode(part['manifest.json']))
  for(const {result,ego,tick} of frames){
   if(!result)continue
   const frame=telemetry.get(tick),p=result.plan,v=ego.v
   assert.equal(tick,metrics.decisions++*6)
   assert.equal(frame.v,v)
   const ctrl=p.cameraBrake?.raw??result
   const arc=verifyArc(p.trajectory,v,p.wheelbase_m,p.tracker)
   for(const axis of ['brake','throttle'])assert.ok(Math.abs(arc[axis]-ctrl[axis])<1e-6,key+' '+axis+' '+tick)
   const raw=direct({...ctrl,plan:p},{vx:v},tick)
   const actual=guarded(result,{vx:v},tick)
   const red=frame.color==='red'&&frame.margin>=0&&frame.promenade==null
   const lead=frame.leadValid&&Number.isFinite(frame.gap)&&frame.gap<8
   const {cameraBrake:ignored,...modelPlan}=p
   const trial=pulse({...ctrl,plan:modelPlan},{vx:v},tick)
   const enhanced=cameraPulse(result,{vx:v},tick)
   if(trial.applied)metrics.pulses++
   if(enhanced.applied)metrics.pulseGuarded++
   if(red&&trial.applied)metrics.pulseRed++
   if(red&&enhanced.applied)metrics.pulseGuardedRed++
   if(red)metrics.redAhead++
   if(red&&v<.1)metrics.redStopped++
   if(frame.leadValid)metrics.leadValid++
   if(lead)metrics.closeLead++
   if(raw.applied)metrics.rawPreview++
   if(actual.applied)metrics.appliedPreview++
   if(raw.applied&&red)metrics.redPreview++
   if(actual.applied&&red)metrics.redGuarded++
   if(raw.applied&&lead)metrics.closeLeadPreview++
   if(raw.applied||actual.applied)changes.push({tick,v,red,pulse:trial.applied,pulseGuarded:enhanced.applied,margin:frame.margin,leadGap:frame.gap,
    throttleRaw:ctrl.throttle,throttleRecorded:result.throttle,rawPreview:raw.throttle,recordedPreview:actual.throttle})
  }
 }
 assert.equal(metrics.decisions,run.result.count)
 console.log(key,metrics.decisions,metrics.redStopped,metrics.closeLead,metrics.rawPreview,metrics.appliedPreview,metrics.redPreview,metrics.redGuarded)
 results.push({...metrics,changes})
}
const totals=Object.fromEntries(Object.keys(results[0]).filter(k=>typeof results[0][k]==='number').map(k=>[k,results.reduce((a,b)=>a+b[k],0)]))
console.log(totals)
writeFileSync('evidence/history106.json',JSON.stringify({results,totals},null,2)+'\n')
