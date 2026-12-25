// Per-decision index. Future observations are labels only. They are never
// input to the worker or the live controller.
import {readFileSync,writeFileSync} from 'node:fs'
import {localPose} from '../src/labels.js'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const index=[],episodes=[],counts={}
const study=process.argv.includes('--curve108')
const orchard=study||process.argv.includes('--orchard-107'),priorPreview=process.argv.includes('--continuous-106')
const version=study?108:orchard?107:priorPreview?106:105
const load=name=>JSON.parse(readFileSync('evidence/'+name+'.json'))
const trials=['both-stage','preview-stage','paint-stage','paint-installed','vision-installed','yaw-installed','cue-installed','mill-installed']
const checked=study?trials.flatMap(group=>load('review108-'+group).map(v=>({...v,group}))):orchard?[...load('review107-raw'),...load('review107-assisted')]:load(priorPreview?'review106-continuous':'review105')
for(const test of checked){
 const preview=orchard?test.adjustments!==undefined:priorPreview
 const {name,digest}=test
 const source=study?'drive108-'+test.group+'-'+name:'drive'+version+(orchard?'-installed-':'-stage-')+name+(preview?'-continuous':'')
 const run=JSON.parse(readFileSync('evidence/'+source+'.json'))
 if(orchard){
  assert.equal(run.build,test.group==='mill-installed'?'TaniWorld 0.108.0':'TaniWorld 0.107.0')
  assert.equal(run.temporal,preview)
  assert.equal(run.rows.length,test.count)
  assert.equal(createHash('sha256').update(readFileSync('evidence/'+source+'.zip')).digest('hex'),digest)
 }
 const states=new Map([run.initial,...run.rows.flatMap(r=>r.states)].map(p=>[p.tick,{...p,model:'q4'}]))
 if(preview&&!study)assert.ok(run.temporal&&run.branch&&run.lateral&&!run.restored)
 const variant=study?run.experiment.variant:preview?'route_steers_exit_cue_preview':run.branch?'route_steers_exit_cue':run.lateral?'route_steers':run.assisted?'route_selects':run.exit?'exit_cue':run.heading?'heading_blend':'standard'
 const episode=study?test.group+'-'+name:preview?name+'-preview':name
 if(study){
  assert.ok(!run.assisted&&!run.lateral&&!run.restored)
  assert.equal(variant,test.group.split('-')[0])
 }
 const end=run.end
 const keys=[]
 for(const {tick,navigation,ego,sha,answer,timing} of run.rows){
  const pos=states.get(tick),p=answer.plan,chosen=answer.route_selection
  const xyh=Array.from({length:20},(_,i)=>{
   const next=states.get(tick+(i+1)*12)
   return next?localPose(pos,next):null
  })
  const observed=end.tick-tick
  const interval=Array.from({length:Math.min(240,observed)},(_,i)=>states.get(tick+1+i))
  assert.ok(interval.every(Boolean))
  const tag=observed<=240&&end.status==='impact'?'contact':observed<=240&&end.status==='offRoute'?'off_route':
   observed<240?'censored':'observed'
  counts[tag]=(counts[tag]??0)+1
  const packetId=createHash('sha256').update(JSON.stringify([Object.values(sha),ego,navigation])).digest('hex')
  keys.push(packetId)
  const controls={steer:answer.steer,throttle:answer.throttle,brake:answer.brake}
  const assist=preview?{throttle_source:answer.temporal.applied?'preview':'model',
   preview_streak:answer.temporal.run,extra_throttle:answer.throttle-answer.originalThrottle}:{} 
  const record={...(orchard?{build:run.build,timing,engine:p.engine_sha256,checkpoint:p.checkpoint}:{}),episode,archive:source+'.zip',tick,t_us:p.t_us,packetId,variant,
   cameras:Object.fromEntries(Object.entries(sha).map(([k,hash])=>[k,{jpeg:tick+'-'+k+'.jpg',sha256:hash}])),
   strategic:{from:run.from,to:run.to,command:navigation.command,instruction:navigation.instruction,remaining_m:pos.remaining},
   tactical:{...(orchard?{exit_cue_enabled:!!run.branch,controller_preview_enabled:!!preview}:{}),raw_index:p.index,applied_index:chosen?.selected??p.index,route_error_m:pos.error,ddc:p.ddc,
    predicted_score:p.predicted_score,steering_source:run.lateral?'route':run.heading?'heading_blend':chosen?'reranked':'model'},
   operational:{ego,controls,raw_controls:answer.original??{...controls,steer:answer.arcSteer??answer.steer,throttle:answer.originalThrottle??controls.throttle},...assist},
   labels:{event_4s:tag,observed_ticks:interval.length,peak_error_m:Math.max(...interval.map(s=>s.error)),
    actual_xyh_200ms:xyh,valid:xyh.map(Boolean),terminal:observed<=240?end.status:null,...(orchard?{predicted_xyh_200ms:p.trajectory,
     forecast_residual_m:xyh.map((pose,i)=>pose?Math.hypot(pose[0]-p.trajectory[i][0],pose[1]-p.trajectory[i][1]):null)}:{})}}
  if(study){
   const initial=record.operational.raw_controls.steer
   const middle=answer.prePaintSteer??answer.steer
   const heading=Math.abs(middle-initial)>1e-7
   const painted=Math.abs(middle-answer.steer)>1e-7
   Object.assign(record.tactical,{
    exit_cue_enabled:run.experiment.cue>0,exit_cue_active:navigation.command==='right',
    steering_source:painted?'camera_blend':heading?'yaw_blend':'model',
    yaw_adjusted:heading,lane_adjusted:painted,lane_sensor_enabled:'lane' in answer,
    lane_observation:answer.lane??null
   })
   record.operational.before_lane_steer=middle
   if(!preview)record.operational.throttle_source='model'
  }
  if(tag==='contact')record.labels.impact=end.impact
  assert.ok(xyh.every((v,i)=>!!v===((i+1)*12<=observed)))
  index.push(JSON.stringify(record))
 }
 episodes.push({name:episode,variant,sha256:digest,hour:run.hour,current:run.current,decisions:keys.length,
  handoff:run.initial,terminal:end})
}
if(orchard)assert.equal(episodes.length,study?trials.length*2:4)
const body=index.join('\n')+'\n'
const hash=createHash('sha256').update(body).digest('hex')
writeFileSync('evidence/labels'+version+'.jsonl',body)
writeFileSync('evidence/episodes'+version+'.json',JSON.stringify({schema:'taniworld/orchard-'+version,episodes,counts,rows:index.length,sha256:hash},null,2))
console.log(index.length,'observations',counts)
