// Makes agent/calm.json: harmless twins of the NCAP cases. A twin is kept only when a car that never brakes passes
// without contact and with at least half a metre to everybody. Whoever brakes hard there raises a false alarm.
// Usage: node tools/agent-calm.mjs   (about half a minute)
import {writeFileSync} from 'node:fs'
import {runCase} from '../agent/engine.mjs'
import {ncapScenarios} from '../src/ncap.js'
const beside=/^(CCRs|CCRm|CCRb|CMRs|CMRb|CPLA|CBLA|CPMFC)$/,crossing=/^(CCFtap|CCCscp|CMFtap|CMCscp|CPNA-25|CPNA-75|CPFA-50|CPNCO-50|CPTA..|CBNA|CBNAO-50|CBFA-50|CBTA..|CBNAO-LS)$/
const out=[],spread=(a,n)=>a.length<=n?a:Array.from({length:n},(_,i)=>a[Math.round(i*(a.length-1)/(n-1))]);let tried=0
for(const d of ncapScenarios){
 const twins=beside.test(d.id)?[{impact:-120},{impact:250}]:crossing.test(d.id)?[{shift:-3},{shift:-2},{shift:2},{shift:3}]:[]
 if(!twins.length)continue
 const seen=new Set(),grid=d.grid().filter(p=>{const q={...p};if(twins[0].impact)delete q.impact;const k=JSON.stringify(q);return !seen.has(k)&&seen.add(k)})
 for(const params of spread(grid,3))for(const twin of twins){tried++;const r=await runCase({id:d.id,params,twin},{assist:'cruise'});if(r.hit===null&&!(r.gap<.5))out.push({id:d.id,params,twin})}
}
writeFileSync(new URL('../agent/calm.json',import.meta.url),'['+out.map(c=>JSON.stringify(c)).join(',\n')+']\n')
console.log(out.length,'of',tried,'twins kept from',new Set(out.map(c=>c.id)).size,'scenarios')
