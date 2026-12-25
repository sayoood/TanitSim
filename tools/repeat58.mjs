// Check the full multipart recordings and independently re-integrate the drive at 60 Hz.
import {inspect,basename,scenarios} from './cases.mjs'
import {scanDrive,compareRuns} from './compare-drives.mjs'
import {writeFile,copyFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const c={...scenarios.find(s=>s.id==='turn'),version:58}
const a=basename(c).replace('REFe-nav-','Check58-')
const runs=[],logs=[]
for(const side of ['original','updated']){
 const path=side==='original'?a:a.replace('-trt-graph','-repeat-trt-graph')
 const run=await inspect(c,path)
 const scan=await scanDrive(run.files.map(f=>f.path))
 assert.ok(scan.launch&&scan.decisions.length===run.result.count)
 assert.equal(scan.engine.tracker,'arc-ddc-v2')
 assert.equal(scan.config.signalAssist,undefined)
 assert.equal(scan.stop.end?.tick,run.result.tick)
 assert.equal(scan.cameras.length*4,run.result.cameras)
 const file='comparison58/turn-'+side
 await copyFile('comparison58/turn-refe.mjpg',file+'.mjpg')
 await writeFile(file+'.json',JSON.stringify({...run,version:58}))
 runs.push(scan)
 logs.push(run)
}
const comparison=compareRuns(...runs)
console.log(comparison.metrics)
for(const {result:r} of logs)console.log(r.tick,r.event,r.meters,r.crossTick,r.crossColor,r.maxError,r.medianMs,r.p95Ms,r.rtf)
await writeFile('evidence/repeat58.json',JSON.stringify({comparison,logs},null,2))
