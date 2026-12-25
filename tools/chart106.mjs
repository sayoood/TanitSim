import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const data={}
const read=f=>JSON.parse(readFileSync('evidence/'+f+'.json'))
for(const light of ['day','night']){
 const key=light+'-new-branch'
 data[light]=['-continuous','-restart',''].map(suffix=>{
  const version=suffix?106:105
  const source='drive'+version+'-stage-'+key+suffix
  const d=read(source)
  const item=read('review'+version+suffix).find(e=>e.name===key)
  assert.equal(d.end.tick,item.end.tick)
  assert.ok(d.lateral&&d.branch&&!d.restored)
  const ticks=d.rows.map(r=>r.tick).concat(d.end.tick)
  const trajectory=[d.initial,...d.rows.map(r=>r.states.at(-1))]
  assert.deepEqual(ticks,trajectory.map(r=>r.tick))
  const changes=d.rows.flatMap((r,i)=>r.answer.temporal?.applied?[i]:[])
  assert.equal(changes.length,item.adjustments??0)
  return {source,changes,fps:10,count:d.rows.length,end:d.end.status,remaining:d.end.remaining,
   elapsed:ticks.map(t=>(t-d.start)/60),speed:trajectory.map(p=>p.v*3.6),distance:trajectory.map(p=>p.remaining),
   requested:d.rows.map(r=>r.answer.originalThrottle??r.answer.throttle),
   applied:d.rows.map(r=>r.answer.throttle),brake:d.rows.map(r=>r.answer.brake)}
 })
}
writeFileSync('docs/restart-data.js','const restartStudy='+JSON.stringify(data,(k,v)=>typeof v==='number'?+v.toFixed(5):v)+'\n')
