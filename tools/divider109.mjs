import {decoder109,inputs} from './probes109.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const decoder=await decoder109()
try{
 const results=[]
 for(const light of process.argv.slice(2).filter(t=>t==='day'||t==='night')){
  const name='drive109-market-stage-'+light
  const {cam,rear,hashes,jpegs,rows}=inputs(name)
  const probes=await decoder.scan(cam,rear,jpegs,true)
  const record={name,hashes,samples:[]}
  for(const [i,{probe}] of probes.entries()){
   const {divider,...prev}=probe
   assert.deepEqual(prev,rows[i].probe)
   const {h,x}=i?rows[i-1].states.at(-1):{h:0,x:1.85}
   const dev=y=>y?x+(8-rear)*Math.sin(h)-(y.left_m+y.slope*8)*Math.cos(h)-1.85:null
   record.samples.push({tick:rows[i].tick,x,h,divider,error:dev(divider),paired:dev(probe.lane)})
  }
  for(const field of ['error','paired']){
   const errors=record.samples.flatMap(s=>s[field]===null?[]:[Math.abs(s[field])]).sort((a,b)=>a-b)
   console.log(light,field,errors.length,rows.length,errors[errors.length>>1],errors.at(-1))
  }
  results.push(record)
 }
 if(results.length===2)writeFileSync('evidence/divider109.json',JSON.stringify(results))
}finally{await decoder.close()}
