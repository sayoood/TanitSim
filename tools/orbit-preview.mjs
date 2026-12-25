// Open-loop physics comparison. Both passes consume identical archived controls.
// No camera, neural inference, intervention, reset or added motor torque.
import {beginTrip} from '../src/navigator.js'
import {step,overlaps} from '../src/sim.js'
import {dimensions,variant} from '../src/catalog.js'
import {motionProbe} from '../src/analysis.js'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const rows=[]
for(const suffix of ['native37','review37','route36']){
 const source='turn-2-11-24-'+suffix+'.json'
 const drive=JSON.parse(await readFile('evidence/'+source,'utf8'))
 for(const orbitPreview of [false,true]){
  const sim=beginTrip(2,11,'refe',{orbitPreview}),e=sim.ego
  const side=sim.cars.filter(c=>c.orbit!=null)
  const report={source,orbitPreview,terminalTick:drive.route.end.tick,peakDecel:0,overlapTicks:0,otherOverlapTicks:0,maxDelta:0,
   closest:null,closestSlow:null,clearanceAt45s:null,trace:[]}
  const nearest=()=>{
   let item=null
   for(const c of side){
    if(Math.abs(e.x-c.x)>22||Math.abs(e.z-c.z)>22)continue
    const {clearance}=motionProbe(e,dimensions.concept,c,dimensions[variant(c.kind,c.id)])
    if(item===null||item.clearance>clearance)item={tick:sim.tick,actor:c.id,clearance,speed:c.v}
   }
   return item
  }
  for(let t=0;t<report.terminalTick;t++){
   const cmd=drive.rows[Math.floor(t/24)]
   if(t%24===0){
    assert.equal(cmd.tick,t)
    report.maxDelta=Math.max(report.maxDelta,Math.hypot(cmd.x-e.x,cmd.z-e.z),Math.abs(cmd.h-e.h))
   }
   const speeds=side.map(a=>a.v)
   step(sim,cmd)
   for(let j=0;j<side.length;j++){
    const c=side[j]
    report.peakDecel=Math.max(report.peakDecel,(speeds[j]-c.v)*60)
    if(overlaps(c,e))report.overlapTicks++
    if(sim.cars.some(a=>a!==c&&overlaps(a,c)))report.otherOverlapTicks++
   }
   const p=nearest()
   if(!p)continue
   if(!report.closest||p.clearance<report.closest.clearance)report.closest=p
   if(!sim.contact&&Math.abs(e.v)<.1&&(!report.closestSlow||p.clearance<report.closestSlow.clearance))report.closestSlow=p
   if(t===2699)report.clearanceAt45s=p
   if(t%24===23)report.trace.push({...p,egoSpeed:e.v})
  }
  Object.assign(report,{contacts:sim.contacts,clamps:sim.emergencyClamps,status:sim.trip.status,meters:sim.meters,interventions:sim.interventions??[]})
  const {trace,interventions,...summary}=report
  console.log(summary)
  rows.push(report)
  assert.ok(report.maxDelta<1e-7)
  assert.equal(report.status,drive.status)
  assert.equal(report.contacts,drive.contacts)
  if(!orbitPreview)assert.equal(report.clamps,drive.clamps)
  if(orbitPreview)assert.equal(report.overlapTicks+report.otherOverlapTicks+report.clamps,0)
 }
}
await writeFile('evidence/orbit-preview-39.json',JSON.stringify(rows,null,2))
