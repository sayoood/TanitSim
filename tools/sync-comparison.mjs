// Check timing, content and response provenance across the two independent drives.
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {unpack} from '../src/data.js'
import {buildIndex} from '../src/timeline.js'
import assert from 'node:assert/strict'
const n=Number(process.argv[2]||6)
assert.ok([6,12,18,24].includes(n))
const sha=raw=>createHash('sha256').update(raw).digest('hex')
const percentile=(v,q)=>{
 const a=v.slice().sort((x,y)=>x-y),p=(a.length-1)*q
 return a[Math.floor(p)]+(a[Math.ceil(p)]-a[Math.floor(p)])*(p-Math.floor(p))
}
function summary(a){
 return {min:Math.min(...a),median:percentile(a,.5),p95:percentile(a,.95),max:Math.max(...a)}
}
async function audit(mode){
 const prefix='evidence/REFe-nav-'+mode+'42-0-7-trt-graph-fast-ticks'+n
 const report=JSON.parse(await readFile(prefix+'.json'))
 const files=[],parts=[],rows=[]
 assert.equal(report.syncJPEG,mode==='pool'?'workers':'serial')
 let rig,weather,config
 for(let k=1;k<=report.parts;k++){
  const path=prefix+'-'+k+'.zip',raw=await readFile(path)
  files.push({path,hash:sha(raw)})
  const blob=new Blob([raw]);parts.push(blob)
  const {meta,files:images}=await unpack(blob)
  rig=meta.rig;config=meta.config
  assert.equal(meta.engine,'trt-graph')
  assert.equal(meta.syncJPEG,report.syncJPEG)
  for(const f of meta.frames){
   weather??=f.weather
   assert.deepEqual(f.weather,weather)
   if(f.tick%6)continue
   assert.equal(f.tick,rows.length*6)
   const jpeg=meta.rig.map(c=>sha(images[f.paths[c.name]]))
   const r=f.result,p=r?.plan
   assert.equal(jpeg.length,4)
   const row={tick:f.tick,jpeg,ego:[f.ego.x,f.ego.z,f.ego.h,f.ego.v],command:f.nav.command}
   if(p){
    assert.equal(p.graph,true);assert.equal(p.t_us,f.t_us)
    Object.assign(row,{control:[r.steer,r.throttle,r.brake],index:p.index,reply:r.latencyMs,
       encodeWait:r.jpegWaitMs??0,engine:p.inference_ms,trajectory:sha(JSON.stringify(p.trajectory))})
   }
   rows.push(row)
  }
 }
 const index=await buildIndex(parts.reverse())
 assert.equal(index.rows.length,report.states)
 const decisions=rows.filter(v=>v.control)
 assert.equal(decisions.length,report.predictions)
 assert.equal(rows.length*4,report.samples)
 return {mode,report,files,config,rig,weather,rows,statistics:{
   reply:summary(decisions.map(x=>x.reply)),engine:summary(decisions.map(x=>x.engine)),
   encodeWait:summary(decisions.map(x=>x.encodeWait)),meanWallMsPerDecision:report.wallThroughSave_s*1000/report.predictions,
   over100:decisions.filter(x=>x.reply>100).length}}
}
const serial=await audit('serial'),pool=await audit('pool')
for(const key of ['config','rig','weather'])assert.deepEqual(serial[key],pool[key])
const a=serial.rows,b=pool.rows
const common=Math.min(a.length,b.length)
const comparison={common,wallSecondsSaved:serial.report.wallThroughSave_s-pool.report.wallThroughSave_s}
for(const key of ['jpeg','ego','command','control','index','trajectory']){
 const diff=[]
 let count=0
 for(let j=0;j<common;j++){
  if(a[j][key]===undefined||b[j][key]===undefined)continue
  count++
  if(JSON.stringify(a[j][key])!==JSON.stringify(b[j][key]))diff.push(a[j].tick)
 }
 comparison[key]={count,same:count-diff.length,firstDifferentTick:diff[0]??null}
}
comparison.identicalJPEGs=a.slice(0,common).reduce((sum,r,i)=>sum+r.jpeg.filter((h,j)=>h===b[i].jpeg[j]).length,0)
console.log(serial.statistics,pool.statistics,comparison)
await writeFile('evidence/sync-comparison-42-'+n+'.json',JSON.stringify({comparison,serial,pool}))
