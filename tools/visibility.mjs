// Derive the first visible frame and the closest bicycle pass from an original ZIP.
import {readFile,writeFile} from 'node:fs/promises'
import {unpack} from '../src/data.js'
import {decodeMap} from '../src/raster.js'
import {measures,motionProbe} from '../src/analysis.js'
import assert from 'node:assert/strict'
const names=['TaniWorld-visibility','REFe-canal-calibrated-visibility']
const out={}
for(const name of names){
 const {meta,files}=await unpack(new Blob([await readFile('evidence/'+name+'.zip')]))
 const inspect=measures(meta),rows=[],stamps=[]
 const c=meta.rig[0]
 for(const f of meta.frames){
  const r=inspect(f)
  const bike=f.people.find(p=>p.id===1600)
  const gap=motionProbe(f.ego,meta.boxes.concept,bike,meta.boxes[meta.variants[1600]])
  const row={tick:f.tick,s:f.time,meters:r.meters,mps:r.v,brake:r.brake,requestedBrake:f.result?.brake??null,bike_mps:bike.v,bike_d:bike.d,bike_crossing:+bike.launched,bike_completed:+bike.complete,gap_m:gap.clearance,bike_ttc_s:gap.ttc,any_gap_m:r.clearance,nearest:r.nearest,center_margin_m:r.middle,pixels:null,zMin_m:null,zMax_m:null}
  const keys=f.rasters?.[c.name]
  if(keys){
   const Z=decodeMap(files[keys.depth],c.width,c.height),I=decodeMap(files[keys.instance],c.width,c.height)
   let n=0,lo=65535,hi=0
   for(let i=0;i<Z.length;i++)if(I[i]===1601){assert.ok(Z[i]);n++;lo=Math.min(lo,Z[i]);hi=Math.max(hi,Z[i])}
   row.pixels=n
   if(n){row.zMin_m=lo*.01;row.zMax_m=hi*.01}
   stamps.push(row)
  }
  rows.push(row)
 }
 const least=k=>rows.filter(r=>r[k]!=null).sort((a,b)=>a[k]-b[k])[0]
 const first=stamps.find(r=>r.pixels>0),stop=rows.find(r=>r.brake>.05)
 out[name]={frames:rows.length,images:stamps.length,contacts:meta.frames.at(-1).contacts,first,first100:stamps.find(r=>r.pixels>=100),last:stamps.findLast(r=>r.pixels>0),peak:stamps.reduce((a,b)=>a.pixels>b.pixels?a:b),closest:least('gap_m'),closestActor:least('any_gap_m'),tightest:least('center_margin_m'),firstBrake:stop,firstCommand:stamps.find(r=>r.requestedBrake>.05),firstLaunch:rows.find(r=>r.bike_crossing===1),end:rows.at(-1)}
 console.log(name)
 for(const [k,v] of Object.entries(out[name]))console.log(k,typeof v==='object'?[v.s,v.mps,v.pixels,v.gap_m,v.any_gap_m,v.center_margin_m].map(n=>n?.toFixed(3)).join(' '):v)
 const head=Object.keys(rows[0])
 await writeFile('evidence/'+name+'.visibility.csv',[head.join(','),...rows.map(r=>head.map(k=>r[k]??'').join(','))].join('\r\n')+'\r\n')
}
await writeFile('evidence/canal-visibility.json',JSON.stringify(out,null,2))

