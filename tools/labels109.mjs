// Recorded future states and the true light phase belong only to offline labels.
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {localPose} from '../src/labels.js'
import {egoSize} from '../src/catalog.js'
import {signal,crosses} from '../src/sim.js'
import assert from 'node:assert/strict'
const hash=b=>createHash('sha256').update(b).digest('hex')
const read=key=>JSON.parse(readFileSync('evidence/'+key+'.json'))
const rows=[],episodes=[],events={}
const sets=process.argv.slice(2)
assert.ok(sets.length&&new Set(sets).size===sets.length)
const [width,,length]=egoSize({model:'q4'})
function market(s){
 const margin=s.z-92-12.69-(Math.abs(Math.cos(s.h))*length+Math.abs(Math.sin(s.h))*width)*.5
 return {phase:signal(crosses[2],s.tick/60),front_margin_m:margin}
}
for(const set of sets){
 assert.match(set,/^(entry|market|avenue|exit|approach|baseline)-(installed|stage)$/)
 const pair=read('review109-'+set)
 assert.equal(pair.length,2)
 for(const test of pair){
  assert.match(test.name,new RegExp('^drive109-'+set+'-(day|night)$'))
  const run=read(test.name),archive=test.name+'.zip'
  assert.equal(hash(readFileSync('evidence/'+archive)),test.hash)
  assert.equal(run.rows.length,test.count)
  const states=new Map([run.initial,...run.rows.flatMap(r=>r.states)].map(p=>[p.tick,{...p,model:'q4'}]))
  assert.equal(states.size,run.end.tick-run.start+1)
  let previous=null
  const logged=[]
  for(const r of run.rows){
   const {tick,sha,ego,navigation,probe,pedals,raw,answer,timing}=r
   const pos=states.get(tick),p=raw.plan,observed=run.end.tick-tick
   const future=Array.from({length:20},(_,i)=>{
    const step=states.get(tick+12*(i+1))
    return step?localPose(pos,step):null
   })
   const event=observed<=240?run.end.status==='driving'?'horizon':run.end.status:'observed'
   events[event]=(events[event]??0)+1
   const q=run.from===6?market(pos):null
   const seq=r.states.map(s=>({tick:s.tick,margin:q?market(s).front_margin_m:null}))
   const crossed=q&&q.front_margin_m>=0?seq.find(f=>f.margin<0):null
   const rawAxes={steer:raw.steer,throttle:raw.throttle,brake:raw.brake}
   const axes={steer:answer.steer,throttle:answer.throttle,brake:answer.brake}
   const id=hash(JSON.stringify([Object.values(sha),ego,navigation]))
   const line={episode:test.name,archive,tick,t_us:p.t_us,packetId:id,build:run.build,timing,engine:p.engine_sha256,checkpoint:p.checkpoint,
    cameras:Object.fromEntries(Object.entries(sha).map(([k,sha256])=>[k,{jpeg:tick+'-'+k+'.jpg',sha256}])),
    strategic:{from:run.from,to:run.to,command:navigation.command,instruction:navigation.instruction,remaining_m:pos.remaining},
    tactical:{choice:p.index,ddc:p.ddc,predicted_score:p.predicted_score,route_error_m:pos.error,front_observation:probe,
     steering_source:Math.abs(r.yaw-answer.steer)>1e-7?(probe.divider?'divider_blend':'camera_blend'):Math.abs(r.yaw-raw.steer)>1e-7?'yaw_blend':'model',
     preview_reason:pedals.reason,signal_action:pedals.trace.action,signal_state:pedals.trace.state},
    operational:{ego,raw_controls:rawAxes,before_lane_steer:r.yaw,controls:axes,
     throttle_source:pedals.applied?'preview':pedals.trace.state.active?'signal_brake':'model',
     throttle_delta:answer.throttle-raw.throttle,brake_delta:answer.brake-raw.brake,
     positive_requests_used:pedals.used,continuous_requests:pedals.burst,clear_streak:pedals.streak},
    labels:{market:q,crossing_at:crossed?{tick:crossed.tick,phase:signal(crosses[2],crossed.tick/60)}:null,
     actual_xyh_200ms:future,valid:future.map(Boolean),predicted_xyh_200ms:p.trajectory,
     forecast_residual_m:future.map((a,i)=>a?Math.hypot(a[0]-p.trajectory[i][0],a[1]-p.trajectory[i][1]):null),
     event_4s:event,observed_ticks:Math.min(240,observed),outcome:observed<=240?run.end.status:null}}
   assert.ok(future.every((v,i)=>!!v===((i+1)*12<=observed)))
   if(previous!==null)assert.equal(tick-previous,6)
   previous=tick
   if(line.labels.crossing_at)logged.push(line.labels.crossing_at)
   rows.push(JSON.stringify(line))
  }
  if(test.market)assert.equal(logged[0]?.tick,test.market.crossing?.tick)
  episodes.push({name:test.name,archive,sha256:test.hash,hour:run.hour,from:run.from,to:run.to,
   split_group:run.from===6?'market-approach':'orchard-mill',decisions:test.count,handoff:run.initial,terminal:run.end})
 }
}
const data=rows.join('\n')+'\n'
const index={schema:'taniworld/road-109',sets,episodes,rows:rows.length,events,sha256:hash(data)}
writeFileSync('evidence/labels109.jsonl',data)
writeFileSync('evidence/episodes109.json',JSON.stringify(index,null,2))
console.log(rows.length,events,index.sha256)
