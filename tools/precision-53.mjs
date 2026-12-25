// Offline comparison on fixed Sportback camera frames. No new driving claims.
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const rows=[],cases={}
for(const name of ['follow','turn','signal','unmarked','bends','circle']){
 const native=await readFile('evidence/route-audit-52-'+name+'.json')
 const a=JSON.parse(native)
 const b=JSON.parse(await readFile('evidence/staggered-53-'+name+'.json','utf8'))
 assert.equal(createHash('sha256').update(native).digest('hex'),b.reference)
 assert.equal(a.model,b.model)
 const out=a.rows.map((v,i)=>{
  const {tick,delta:fresh,fp16}=v
  const get=key=>{
   const r=b.results[key].rows[i]
   assert.equal(tick,r.tick)
   assert.equal(r.first,i===0)
   return {...r.fp32,ms:r.ms,age:Math.max(...r.age_ticks)}
  }
  return {name,tick,fresh,margin:fp16.margin,front:get('front'),alternating:get('alternating')}
 })
 cases[name]=summarize(out)
 rows.push(...out)
}
function stats(v){
 const sorted=v.toSorted((a,b)=>a-b)
 const at=q=>{const x=(v.length-1)*q,i=Math.floor(x);return sorted[i]+(x-i)*(sorted[Math.ceil(x)]-sorted[i])}
 return {n:v.length,median:at(.5),p95:at(.95),p99:at(.99),max:sorted.at(-1)}
}
function summarize(rows){
 return Object.fromEntries(['fresh','front','alternating'].map(key=>{
  const r=rows.map(v=>v[key])
  const counts=Object.fromEntries(['index_same','controls_same','action_same','steer_same','threshold_same','raw_same'].map(flag=>[flag,r.filter(t=>t[flag]).length]))
  const warm=rows.filter(v=>v.tick>0).map(v=>v[key].ms)
  const timing=key==='fresh'?{}:{ms:stats(warm),below100:warm.filter(x=>x<100).length,maxAge_ticks:Math.max(...r.map(x=>x.age))}
  return [key,{...counts,...timing,xy:stats(r.map(t=>t.max_xy_m)),aboveHalf:r.filter(x=>x.max_xy_m>.5).length,control:stats(r.map(t=>t.max_control))}]
 }))
}
const overall=summarize(rows)
const reviews=[.00001,.00005,.0001,.0002,.0005,.001].map(limit=>{
 const keep=rows.filter(v=>v.margin>limit)
 const misses=keep.filter(v=>!v.fresh.index_same)
 return {limit,recompute:rows.length-keep.length,misses:misses.length,remainingMaxXY_m:Math.max(0,...keep.map(v=>v.fresh.max_xy_m))}
})
console.log(JSON.stringify({overall,reviews}))
await writeFile('evidence/q4-53-prior-precision.json',JSON.stringify({input:'Six prior Sportback drives, fixed inputs',overall,reviews,cases},null,2))

