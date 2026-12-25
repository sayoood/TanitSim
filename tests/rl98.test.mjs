import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import trace from '../src/ramp-replay.js'
import {openTimeline} from '../src/timeline.js'
import {metricsCSV} from '../src/analysis.js'
import {episode} from '../src/tanitrl.js'
const open=doc=>openTimeline([new File([JSON.stringify(doc)],'policy.json')])
test('Gym trace recreates the response at its exact last tick with no fake camera channels',async()=>{
 assert.deepEqual(trace,JSON.parse(readFileSync(new URL('../evidence/rl96-ramp.json',import.meta.url))))
 const clip=await open(trace)
 assert.equal(clip.policyVerified,true)
 assert.equal(clip.rows.length,367)
 assert.equal(clip.get(366).tick,1097)
 assert.ok(Math.abs(clip.rows.at(-1).bayGap-2.78005)<1e-4)
 assert.ok(Math.abs(Math.min(...clip.rows.map(r=>r.bayGap))-1.156)<1e-4)
 assert.equal(clip.rows.at(-1).decision,92)
 assert.equal(clip.rows.at(-1).policyReturn,trace.result.total)
 assert.match(metricsCSV(clip.rows),/rl_decision,rl_return,rl_action_steer,rl_action_pedal,rl_action_gear/)
 assert.deepEqual(clip.meta.rig,[])
 assert.equal(clip.get(0).policy.score,0)
 assert.equal(clip.get(366).ego.parking.level,2)
 assert.equal(clip.get(366).policy.reason,'success')
 assert.ok(Math.abs(Object.values(clip.meta.policy.parts).reduce((a,b)=>a+b)-119.22039251)<1e-6)
})
test('tampering with actions, results or settings cannot silently alter a replay',async()=>{
 for(const change of [t=>t.actions[5][0]=.6,t=>t.result.pose[0]++,t=>t.result.tick--,t=>t.result.total+=50,
                      t=>t.result.contacts++,t=>t.options.unknown=true,t=>t.schema='other',t=>t.actions.push([1,1,1])]){
  const t=structuredClone(trace)
  change(t)
  await assert.rejects(open(t))
 }
})
test('partial and truncated road traces retain nonzero signal clock and the last subframe',async()=>{
 const options={scenario:'signal',seed:82,horizon:2,repeat:5},a=[0,-1,1]
 const e=episode(options),t={schema:'tanitrl/1',options:e.config,actions:[]}
 for(let i=1;i<=2;i++){
  t.actions.push(a)
  t.result=e.advance(a).info
  const clip=await open(t)
  assert.equal(clip.get(0).tick,990)
  assert.equal(clip.rows.at(-1).tick,990+i*5)
  assert.equal(clip.meta.policy.reason,i===1?'running':'time_limit')
 }
})
