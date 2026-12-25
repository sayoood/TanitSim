import {readFile,writeFile} from 'node:fs/promises'
import {openTimeline} from '../src/timeline.js'
import {parseComparison} from '../src/commands.js'
import {unpack} from '../src/data.js'
import {digest} from './cases.mjs'
import assert from 'node:assert/strict'
const evidence='evidence/',result={historic:[],versions:[]}
for(const name of ['REFe-circle-support','REFe-circle-support-next']){
 const timeline=await openTimeline([new Blob([await readFile(evidence+name+'.zip')])])
 assert.equal(timeline.meta.build,'TaniWorld 0.9')
 assert.ok(timeline.rows.length)
 result.historic.push({name,rows:timeline.rows.length})
}
for(const version of [54,56]){
 const record=JSON.parse(await readFile(evidence+'archive56-v'+version+'.json'))
 const raw=await readFile(evidence+record.summary.source)
 const {meta}=await unpack(new Blob([raw]))
 const h=digest(raw)
 assert.equal(parseComparison(meta,record,h).size,1)
 const plans=record.rows[0].plans
 const expected=version===54?'arc-ddc-v1':'arc-ddc-v2'
 assert.ok(plans.every(p=>p.plan.tracker===expected))
 result.versions.push({version,tracker:expected,command:plans[1].command,throttle:plans[1].throttle,hash:plans[1].sha256})
 const other=version===54?'arc-ddc-v2':'arc-ddc-v1'
 plans[1].plan.tracker=other
 assert.throws(()=>parseComparison(meta,record,h),/tracker/)
 for(const p of plans)p.plan.tracker=other
 assert.throws(()=>parseComparison(meta,record,h),/tracker/)
}
assert.equal(result.versions[0].hash,result.versions[1].hash)
assert.ok(result.versions[0].throttle>.066)
assert.equal(result.versions[1].throttle,0)
console.log(result)
await writeFile('evidence/archive56.json',JSON.stringify(result))
