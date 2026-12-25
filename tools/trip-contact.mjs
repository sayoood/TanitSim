// Re-simulate the exact held controls, no inference or additional sensor data.
import {beginTrip} from '../src/navigator.js'
import {step} from '../src/sim.js'
import {unpack} from '../src/data.js'
import {tripEnd} from '../src/route-track.js'
import {checkTrip} from '../src/trip-check.js'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const s=beginTrip(2,11,'refe',{rolling:'smooth',oncoming:'legacy'})
let meta,matched=0,maxDelta=0
for(let n=1;n<3;n++){
 const data=await unpack(new Blob([await readFile('evidence/REFe-nav-2-11-smooth-'+n+'.zip')]))
 meta=data.meta
 for(const f of meta.frames){
  if(!f.result)continue
  assert.equal(s.tick,f.tick)
  for(const k of ['x','z','v','h'])maxDelta=Math.max(maxDelta,Math.abs(s.ego[k]-f.ego[k]))
  matched++
  for(let a=0;a<6;a++){
   step(s,f.result)
   if(s.contact)break
  }
 }
}
assert.ok(maxDelta<1e-9,String(maxDelta))
const end=tripEnd(s)
assert.equal(end.tick,meta.route.end.tick)
assert.equal(end.status,'impact')
checkTrip({...meta,route:{...meta.route,end}})
const {measures,summarize,metricsCSV}=await import('../src/analysis.js')
for(const [i,m] of [meta,{...meta,route:{...meta.route,end}}].entries()){
 const rows=m.frames.map(measures(m))
 const counts=summarize(rows)
 assert.equal(counts.contacts,1)
 assert.equal(counts.events.find(e=>e.code==='contact').tick,946)
 assert.equal(rows.at(-1).terminalActor,i?9:undefined)
 assert.equal(rows.at(-1).contacts,0)
 const csv=metricsCSV(rows)
 assert.ok(csv.trim().split('\r\n').at(-1).endsWith(i?',946,0.4550409,9':',946,,'))
}
const proof={source:'REFe-nav-2-11-smooth',method:'Held controls at 60 Hz, initial state and experimental physics recreated',matched,maxDelta,lastSample:meta.frames.at(-1).tick,end,guards:s.interventions}
console.log(proof)
await writeFile('evidence/smooth-contact.json',JSON.stringify(proof,null,2))

