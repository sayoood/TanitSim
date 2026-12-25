// Index complete C1 packets in the original drive. Do not mix in either
// continuation, which retains only images of the front stream for the film.
import {readFile,writeFile} from 'node:fs/promises'
import {unpack} from '../src/data.js'
import {rearOffset} from '../src/catalog.js'
import {startZ} from '../src/promenade.js'
import {approachBands} from '../src/promenade-paint.js'
import {digest} from './cases.mjs'
import assert from 'node:assert/strict'
const {archive:{result,detail}}=JSON.parse(await readFile('evidence/market-lanes60.json'))
const {updated}=JSON.parse(await readFile('evidence/tires59-turn.json'))
const output=[]
const {start,end}=approachBands()
const transform=(e,b,[x,y])=>[e.x+(x-b)*Math.sin(e.h)-y*Math.cos(e.h),e.z-(x-b)*Math.cos(e.h)-y*Math.sin(e.h)]
const rows=new Map(detail.map(d=>[d.tick,d]))
for(const file of updated.files){
 if(!detail.some(d=>d.capture.file===file.path))continue
 const payload=await readFile(file.path)
 assert.equal(digest(payload),file.sha256)
 const {meta,files}=await unpack(new Blob([payload]))
 for(const frame of meta.frames){
  const d=rows.get(frame.tick)
  if(!d)continue
  rows.delete(d.tick)
  const {ego:e,result:{plan:p}}=frame
  assert.equal(d.ddc,p.ddc)
  assert.equal(d.capture.file,file.path)
  assert.equal(frame.nav.command,'straight')
  const path=p.trajectory.map(xy=>transform(e,rearOffset(e),xy))
  const depth=base=>Math.max(0,...p.trajectory.map(xy=>transform(e,base,xy))
   .filter(([x])=>x>start&&x<end).map(([,z])=>startZ-z))
  const z1=depth(rearOffset(e)),z2=depth(1.4)
  assert.equal(z1>0,d.firstPredictedCrossing!==null)
  assert.equal(z2>0,d.baked)
  if(d.tick>=result.firstBodyCentreTick||z1<=0||z2<=0||p.ddc<.99)continue
  const sha256=Object.fromEntries(meta.rig.map(c=>[c.name,digest(files[frame.paths[c.name]])]))
  const robust=Math.min(z1,z2)
  output.push({tick:d.tick,t_us:frame.t_us,part:meta.part,source:file.path,paths:frame.paths,sha256,command:frame.nav.command,
   ddc:p.ddc,winner:p.index,ego:e,firstAcross_s:d.firstPredictedCrossing,depth_m:z1,bakedDepth_m:z2,
   atLeast1m:robust>=1,pathXZ:path,localXYH:p.trajectory})
 }
}
assert.equal(rows.size,0)
const deep=output.filter(x=>x.atLeast1m)
const index={sourceBuild:'TaniWorld 0.59.0',vehicle:'q4',measuredBodyCentreCrossingTick:result.firstBodyCentreTick,
 count:output.length,atLeast1m:deep.length,nonOverlapping:[],files:updated.files.filter(f=>output.some(r=>r.source===f.path)),samples:output}
for(const r of deep)if(!index.nonOverlapping.length||r.tick>=index.nonOverlapping.at(-1)+240)index.nonOverlapping.push(r.tick)
const csv=['tick,t_us,zip,part,command,winner,ddc,first_across_s,depth_m,baked_depth_m,at_least_1m,CAM_F0,CAM_L0,CAM_R0,CAM_B0']
for(const r of output)csv.push([r.tick,r.t_us,r.source,r.part,r.command,r.winner,r.ddc,r.firstAcross_s,r.depth_m,r.bakedDepth_m,r.atLeast1m,
 ...['CAM_F0','CAM_L0','CAM_R0','CAM_B0'].map(k=>r.paths[k])].join(','))
await writeFile('evidence/training60.json',JSON.stringify(index))
await writeFile('evidence/training60.csv',csv.join('\r\n')+'\r\n')
console.log(index.count,deep.length,index.nonOverlapping,'largest depth',Math.max(...output.map(r=>Math.min(r.depth_m,r.bakedDepth_m))))
for(const r of output.filter(r=>r.tick%60===0))console.log(r.tick,r.depth_m,r.bakedDepth_m,r.pathXZ.at(-1))
