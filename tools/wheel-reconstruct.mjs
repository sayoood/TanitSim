// Verify saved wheel inputs against the browser ZIP and the exported CSV.
import {readFile,writeFile} from 'node:fs/promises'
import {strict as assert} from 'node:assert'
import {createSim,step} from '../src/sim.js'
import {wheelCSV} from '../src/analysis.js'
import {openTimeline} from '../src/timeline.js'
const run=await openTimeline([new Blob([await readFile('evidence/TaniWorld-wheel.zip')])])
const commands=run.rows.flatMap(r=>r.wheelInputs??[])
const csv=await readFile('evidence/wheel-inputs.csv','utf8')
assert.equal(wheelCSV(run.rows),csv)
const stamps=new Map(run.meta.frames.map(f=>[f.tick,f]))
const start=commands[0],s=createSim(run.meta.zone,{shopWalkers:0,walkways:false,...run.meta.config})
assert.equal(start.tick,12)
for(let i=0;i<6;i++)step(s,{steer:0,throttle:0,brake:1})
for(let i=0;i<5;i++)step(s,start)
const report={maxDifference:0,positions:0,commands:commands.length,states:{},disconnect:null}
for(const input of commands){
 report.states[input.state]=(report.states[input.state]??0)+1
 if(input.state==='missing'&&!report.disconnect)report.disconnect={tick:input.tick,speed:s.ego.v,meters:s.meters}
 step(s,input)
 if(input.state==='missing'&&s.ego.v===0&&!report.disconnect.stopped){
  report.disconnect.stopped=s.tick
  report.disconnect.distance=s.meters-report.disconnect.meters
 }
 assert.equal(s.tick,input.tick)
 const f=stamps.get(input.tick)
 if(!f)continue
 for(const k of ['x','z','v','h','steer','wheelTravel','throttle','braking','yaw','acc']){
  const delta=Math.abs(s.ego[k]-f.ego[k])
  assert.ok(delta<1e-10,k+' mismatch at '+s.tick)
  report.maxDifference=Math.max(report.maxDifference,delta)
 }
 report.positions++
}
assert.equal(report.positions,run.rows.length)
await writeFile('evidence/wheel-reconstruction.json',JSON.stringify(report,null,2))
console.log(report)

