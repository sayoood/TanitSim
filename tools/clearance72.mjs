// An independent geometric check of the short-arm tire result. Use
// public geometry and the recorded poses, without the collision routines.
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {hubs} from '../src/q4-profile.js'
import {market} from '../src/q4-market.js'
import {cornerMesh} from '../src/corner.js'
const load=async version=>JSON.parse(await readFile('evidence/standing72-'+version+'.json'))
const old=await load('old'),live=await load('installed')
const {pos}=cornerMesh(1,1)
const tile=[]
for(let j=28;j>=0;j--){
 const k=j*29*3
 tile.push([Math.fround(pos[k]),Math.fround(pos[k+2])-60])
}
tile.push([Math.fround(pos[28*3]),-52.5])
const outline=tile.concat([[Math.fround(pos[28*3]),Math.fround(pos[28*29*3+2])-60]])
const cross=(a,b,p)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])
const inside=q=>outline.every((p,i)=>cross(outline.at(i-1),p,q)>=0)
const {cos,sin,hypot,min,max}=Math
function transform(q,h,x,z){
 return [x+q[0]*cos(h)-q[1]*sin(h),z+q[0]*sin(h)+q[1]*cos(h)]
}
function toSegment([x,z],[a,b],[c,d]){
 const u=c-a,v=d-b,t=max(0,min(1,((x-a)*u+(z-b)*v)/(u*u+v*v)))
 return hypot(x-a-t*u,z-b-t*v)
}
function clearance(f){
 let mm=Infinity,part
 for(const [i,hub] of hubs.entries()){
  const [x,z]=transform(hub,f.h,f.x,f.z)
  const p=market[i+1].map(q=>transform(q,f.h+(i<2?f.steer:0),x,z))
  assert.ok(!p.some(inside),'Tire inside the paving tile')
  for(let k=0;k<p.length;k++)for(let j=1;j<tile.length;j++){
   const a=p[k],b=p.at(k-1),c=tile[j-1],d=tile[j]
   assert.ok(cross(a,b,c)*cross(a,b,d)>=0||cross(c,d,a)*cross(c,d,b)>=0,'Tire crossing tile boundary')
   const dist=1000*min(toSegment(a,c,d),toSegment(c,a,b),toSegment(d,a,b))
   if(dist<mm){mm=dist;part=['front left','front right','rear left','rear right'][i]}
  }
 }
 return {tick:f.tick,part,mm}
}
const hit=old.rows.find(a=>a.hit).hit
const box=transform([1.054,-2.294],hit.h,hit.x,hit.z)
const onPaving=inside(box)
const first=clearance({...hit,steer:0})
const samples=live.rows.filter(p=>p.tick>=8340&&p.x<=18.6)
const closest=samples.map(clearance).sort((a,b)=>a.mm-b.mm)[0]
assert.ok(onPaving&&first.mm>0&&closest.mm>0)
const results={box,onPaving,hit,first,closest,samples:samples.length,units:'metres except mm. Vertex-to-segment distances in the XZ plane at the first rejection and sampled poses at 30 Hz.'}
await writeFile('evidence/clearance72.json',JSON.stringify(results,null,2))
console.log(results)
