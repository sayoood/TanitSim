// Offline geometry diagnostic only. linkBounds in sim.js continues to
// adjudicate contacts, including the recorded right turn.
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {unpack} from '../src/data.js'
import {slices} from '../src/contact.js'
import {halfWidth,localize,straight} from '../src/promenade.js'
import {digest} from './cases.mjs'
const turn=JSON.parse(await readFile('evidence/assist57-turn.json')).updated
const part=turn.files.at(-1),bytes=await readFile(part.path)
assert.equal(part.sha256,digest(bytes))
const {meta}=await unpack(new Blob([bytes]))
const impact=meta.route.end.impact
assert.equal(impact.event,'Promenade curb')
assert.equal(impact.tick,turn.result.tick)
assert.equal(meta.variants.ego,'a6')
// Only examine the rear axle. The local front steering angle does not
// affect the rear wheels. A vertex outside proves intrusion. A vertex
// test alone cannot prove clearance.
const pose={...impact,model:meta.variants.ego}
const vertices=slices(pose,0,'rim')[4].map(([x,z])=>{
 const {u,lateral}=localize(x,z)
 return {x,z,u,lateral,outside:lateral-halfWidth(u)}
})
const evidence=vertices.filter(p=>p.x>9.785&&p.u<straight).sort((a,b)=>b.outside-a.outside)[0]
assert.ok(evidence?.outside>0)
const out={part:part.path,sha256:part.sha256,impact,profile:'rear right rim',vertex:evidence}
console.log(out)
await writeFile('evidence/signal57-contact.json',JSON.stringify(out,null,2))

