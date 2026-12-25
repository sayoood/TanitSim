// Offline assessment only. Never feed projected reference edges back to a controller.
import {readFile,writeFile} from 'node:fs/promises'
import {unpack} from '../src/data.js'
import {at,width} from '../src/sim.js'
import assert from 'node:assert/strict'
function distance(e,x){
 const c=Math.cos(e.h),s=Math.sin(e.h)
 let t=e.s+x
 for(let k=0;k<8;k++){
  const p=at(t,width(t)),dx=p.x-e.x,dz=p.z-e.z
  const gap=x-dx*s+dz*c
  if(k===7){assert.ok(Math.abs(gap)<1e-4);return dx*c+dz*s}
  t+=gap
 }
}
for(const name of process.argv.slice(2)){
 assert.match(name,/^[a-z0-9-]+$/)
 const base='evidence/'+name
 const {files}=JSON.parse(await readFile(base+'.json'))
 const out=[]
 for(const file of files){
  const {meta}=await unpack(new Blob([await readFile(file.path)]))
  for(const f of meta.frames)if(f.paths?.CAM_F0){
   const e=f.ego
   const a=distance(e,4.5),b=distance(e,10.5)
   out.push({tick:f.tick,x:e.x,z:e.z,h:e.h,v:e.v,edge:distance(e,7.5),slope:(b-a)/6,near:a,far:b})
  }
 }
 await writeFile(name+'-truth80.json',JSON.stringify(out))
}
