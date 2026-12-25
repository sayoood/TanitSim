// Compare every retained observation. Only timing and pacing metadata may differ.
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {unpack} from '../src/data.js'
const native=process.argv.includes('--native-bytes')
const name=native?'evidence/REFe-nav-0-7-trt-graph-fast':'evidence/REFe-nav-2-11-trt-graph'
const part=async(suffix,index)=>unpack(new Blob([await readFile(name+suffix+'-'+index+'.zip')]))
const stats={frames:0,images:0,responses:0,plans:0,states:0}
const lat=[[],[]]
for(const id of (native?[1,2,3]:[1,2])){
 const [a,b]=await Promise.all([part('',id),part(native?'-32':'-fast-26',id)])
 assert.equal(a.meta.engine,'trt-graph')
 assert.equal(b.meta.engine,'trt-graph')
 assert.equal(b.meta.syncPace,'immediate')
 assert.equal(a.meta.frames.length,b.meta.frames.length)
 for(const [i,f] of a.meta.frames.entries()){
  const g=b.meta.frames[i]
  for(const key of ['tick','t_us','weather','ego','nav','cars','people','elevated','paths','request','signals','contacts','meters'])assert.deepEqual(f[key],g[key],key+' at '+f.tick)
  stats.frames++
  for(const path of Object.values(f.paths)){
   assert.ok(Buffer.from(a.files[path]).equals(Buffer.from(b.files[path])),path)
   stats.images++
  }
  if(f.result){
   const plans=[]
   for(const [n,r] of [f.result,g.result].entries()){
    lat[n].push(r.latencyMs)
    const {inference_ms,...plan}=r.plan
    plans.push(plan)
   }
   for(const k of ['steer','brake','throttle','tick','policy'])assert.equal(f.result[k],g.result[k])
   stats.responses++
   assert.deepEqual(plans[0],plans[1])
   stats.plans++
  }
  stats.states++
 }
}
for(const [i,row] of lat.entries()){
 row.sort((a,b)=>a-b)
 const pct=q=>{const t=(row.length-1)*q,k=Math.floor(t);return row[k]+(row[k+1]-row[k])*(t-k)}
 stats[native?(i?'typedArray':'legacy'):(i?'immediate':'paced')]={median:pct(.5),p95:pct(.95),under100:row.filter(x=>x<=100).length,under400:row.filter(x=>x<=400).length}
}
assert.equal(stats.images,native?988:444)
assert.equal(stats.responses,native?246:110)
console.log(stats)
await writeFile(native?'evidence/runtime-bytes.json':'evidence/runtime-pacing.json',JSON.stringify(stats,null,2))

