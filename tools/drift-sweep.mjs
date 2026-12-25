// Deliberate steering-free intrusions. These inputs are hand specified, never submitted to REFe.
import {createSim,step,at} from '../src/sim.js'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
function encounter(x,h,d,v,oncoming){
 const s=createSim(0,{density:0,walkers:0,shopWalkers:0,sideTraffic:0,promenade:0,transit:0,overhead:0,circleCars:0,bike:0,oncoming})
 Object.assign(s.ego,at(100,x),{s:100,d:x,h,v})
 const c={...at(100+d,-1.85),s:100+d,d:-1.85,v:9,dir:-1,track:-2,id:9,kind:'car',h:Math.PI}
 s.cars=[c]
 let maxBrake=0,closing=null
 for(let i=0;i<1200;i++){
  const prior=c.v,e=s.ego
  const rel=Math.hypot(prior*Math.sin(c.h)-e.v*Math.sin(e.h),prior*Math.cos(c.h)-e.v*Math.cos(e.h))
  step(s,{steer:0,brake:0,throttle:.031})
  maxBrake=Math.max(maxBrake,(prior-c.v)*60)
  if(s.contact){closing=rel;break}
  if(c.s<s.ego.s-7)break
 }
 return {tick:s.tick,contacts:s.contacts,clamps:s.emergencyClamps,maxBrake,x:s.ego.x,endV:c.v,relativeSpeed:closing,unresolved:!s.contact&&c.s>=s.ego.s-7}
}
function sweep(speeds){
 const rows=[]
 for(const x of [1,1.4,1.8])for(const h of [-.04,-.10,-.15,-.20])for(const d of [16,24,32,42])for(const v of speeds){
  const legacy=encounter(x,h,d,v,'legacy'),candidate=encounter(x,h,d,v,'anticipate')
  rows.push({x,h,d,v,legacy,candidate})
 }
 const count=fn=>rows.filter(fn).length
 const stats={cases:rows.length,unresolved:count(r=>r.legacy.unresolved||r.candidate.unresolved),legacy:count(r=>r.legacy.contacts),revised:count(r=>r.candidate.contacts),
  legacyGuard:count(r=>r.legacy.clamps),revisedGuard:count(r=>r.candidate.clamps),
  introduced:count(r=>r.candidate.contacts&&!r.legacy.contacts),avoided:count(r=>!r.candidate.contacts&&r.legacy.contacts)}
 console.log(speeds,stats)
 return {stats,rows}
}
const result={ticks:1200,slow:sweep([.25,1,1.8,2.7]),fast:sweep([3,6,9,12])}
await writeFile('evidence/drift-sweep.json',JSON.stringify(result,null,2))
assert.equal(result.fast.stats.introduced,0)
assert.equal(result.slow.stats.unresolved+result.fast.stats.unresolved,0)
