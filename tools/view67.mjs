// Standalone offline review with original JPEG bytes and measured responses.
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {unzipSync} from '../vendor/fflate.js'
import assert from 'node:assert/strict'
const lamps=process.argv.includes('--lamps'),rev=lamps?68:67
const archive=await readFile('evidence/surface-packets'+rev+'.zip')
const z=unzipSync(archive)
const response=await readFile('evidence/surface-inference'+rev+'.json')
const report=JSON.parse(response),pilot=JSON.parse(await readFile('evidence/pilot'+rev+'.json'))
assert.equal(createHash('sha256').update(response).digest('hex'),pilot.network)
assert.equal(createHash('sha256').update(archive).digest('hex'),report.fixture)
const {info,poses}=JSON.parse(Buffer.from(z['manifest.json']))
const rows=report.rows.map((r,i)=>{
 const p=poses[i]
 assert.equal(r.tick,p.tick)
 const front=name=>Buffer.from(z[p.views[name].CAM_F0]).toString('base64')
 assert.equal(r.tick,pilot.rows[i].tick)
 return {...r,signal:p.signal,lead:p.leadV,scan:front('scan'),revised:front('revised'),future:pilot.rows[i].future}
})
assert.equal(rows.length,24)
let html=await readFile('tools/view67.html','utf8')
if(lamps)html=html.replace(/<option value="(?:fp8|mlp8)">.*?<\/option>/g,'')
 .replaceAll('67.', '68.').replace('Vehicle surfaces','Night lighting').replace('Original scan','Previous lighting')
 .replace('Revised surfaces','Fitted optics').replace('Surface change','Lighting change')
await writeFile('evidence/TaniWorld-REFe'+rev+'.html',html.replace('/*PACKETS*/',()=>JSON.stringify(rows).replaceAll('<','\\u003c')))
console.log(info.build,rows.length,'comparisons')
