// Offline retrospective check. No state labels are passed to the planner.
import {readFile,writeFile} from 'node:fs/promises'
import {unpack} from '../src/data.js'
import {forecast,parseComparison} from '../src/commands.js'
import {zc,hub} from '../src/round.js'
import {createHash} from 'node:crypto'
import {strict as assert} from 'node:assert'
const dir='evidence/',name='REFe-circle-calibrated-next'
const raw=await readFile(dir+name+'.zip')
const {meta}=await unpack(new Blob([raw]))
const [w,,l]=meta.boxes.concept
const contacts=meta.frames.flatMap(f=>f.impacts??[])
const first=contacts[0].tick
const comparison=process.argv.includes('--commands')?parseComparison(meta,
 JSON.parse(await readFile(dir+name+'.commands.json')),createHash('sha256').update(raw).digest('hex')):null
// Minimum distance from the center of the island to the oriented footprint.
function edge(e){
 const s=Math.sin(e.h),c=Math.cos(e.h),dx=-e.x,dz=zc-e.z
 return Math.hypot(Math.max(0,Math.abs(c*dx+s*dz)-w/2),Math.max(0,Math.abs(s*dx-c*dz)-l/2))-hub.inner
}
const rows=meta.frames.filter(f=>f.tick<first&&f.result).map(f=>{
 const {tick,result:r,ego:e}=f,triplet=comparison?.get(tick)
 const examine=p=>{
  const risk=forecast(e,p.plan.trajectory,meta.boxes.concept)
  return {index:p.plan.index,score:p.plan.predicted_score,steer:p.steer,brake:p.brake,risk:risk?.event??null,seconds:risk?.seconds??null}
 }
 const alts=triplet?Object.fromEntries(triplet.plans.map(p=>[p.command,examine(p)])):undefined
 const cmd=f.nav.command
 const selected=examine(r)
 if(triplet&&alts[cmd])assert.deepEqual(alts[cmd],selected)
 return {tick,remaining:(first-tick)/60,gap:edge(e),speed:e.v,cmd,selected,alts}
})
const info=list=>{
 const bad=list.filter(v=>v.risk==='Island')
 return {count:list.length,central:bad.length,first:bad[0]?.tick,last:bad.at(-1)?.tick,over90:bad.filter(v=>v.score>.9).length}
}
const summary={}
for(const key of (comparison?['selected','left','straight','right']:['selected'])){
 const k=rows.map(({tick,selected,alts})=>({tick,...(key==='selected'?selected:alts[key])}))
 summary[key]={all:info(k),finalFour:info(k.filter(p=>p.tick>=first-240))}
}
console.log(summary)
console.table(rows.filter(r=>r.tick%30===0&&r.remaining<5||r.tick===1866).map(r=>[r.tick,+r.gap.toFixed(3),+r.speed.toFixed(3),r.cmd,+r.selected.score.toFixed(3),r.selected.risk,r.selected.seconds]))
assert.ok(rows.every(r=>r.gap>0))
assert.ok(contacts.every(e=>edge(e)<0))
if(comparison)await writeFile(dir+'island-audit.json',JSON.stringify({summary,contacts,rows},null,2))

