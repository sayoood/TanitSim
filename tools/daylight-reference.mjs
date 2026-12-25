// Independent angular visibility integral. Intersect all segments with each
// horizontal ray and integrate the visible vertical extent in range order.
import {readFile,writeFile} from 'node:fs/promises'
import {strict as assert} from 'node:assert'
import {bakeField,fieldWidth as W,fieldDepth as H} from '../src/factors.js'
const {stats,walls}=JSON.parse(await readFile('evidence/daylight-walls.json'))
const field=bakeField(walls,stats.colors)
const rays=2048
const dirs=Array.from({length:rays},(_,i)=>{
 const a=2*Math.PI*(i+.5)/rays
 return [Math.sin(a),Math.cos(a)]
})
function reference(X,Z){
 const candidates=[]
 for(const {x,z,turn,h,w} of walls){
  const nx=Math.sin(turn),nz=Math.cos(turn)
  const dx=X-x,dz=Z-z
  const gap=nx*dx+nz*dz,tangent=nz*dx-nx*dz
  const distance=gap*gap+Math.max(0,Math.abs(tangent)-w*.5)**2
  if(gap>0&&distance<2025)candidates.push({gap,tangent,h,w,nx,nz,weight:Math.min(1,(2025-distance)/1184)})
 }
 let total=0
 const hits=[]
 for(const [a,b] of dirs){
  hits.length=0
  for(const s of candidates){
   const approach=-a*s.nx-b*s.nz
   if(approach<=0)continue
   const radius=s.gap/approach
   if(Math.abs(s.tangent+radius*(a*s.nz-b*s.nx))>s.w/2)continue
   const elevation=Math.atan2(s.h,radius)
   hits.push({radius,elevation,weight:s.weight})
  }
  hits.sort((a,b)=>a.radius-b.radius)
  let horizon=0
  for(const hit of hits){
   if(hit.elevation<=horizon)continue
   total+=(Math.sin(hit.elevation)**2-Math.sin(horizon)**2)*hit.weight
   horizon=hit.elevation
  }
 }
 return total/rays
}
const probes=[]
for(const center of [-60,-186,92])for(let x=14.5;x<(center===-60?94:122);x+=3){
 for(const dz of [-5.5,-1.5,1.5,5.5]){
  const z=center+dz,ref=reference(x,z)
  let baked=0
  for(let i=0;i<4;i++){
   const k=Math.floor(x)+W/2+(i%2)*W+2*W*(Math.floor(z)+H/2+(i>>1)*H)
   baked+=field[4*k+3]/(255*1.56)
  }
  probes.push({x,z,ref,baked,abs:Math.abs(ref-baked),relative:Math.abs(ref-baked)/ref})
 }
}
function summary(key){
 const a=probes.map(p=>p[key]).sort((a,b)=>a-b)
 return {mean:a.reduce((a,b)=>a+b)/a.length,p95:a[Math.floor(.95*a.length)],max:a.at(-1)}
}
const result={count:probes.length,rays,absolute:summary('abs'),relative:summary('relative')}
console.log(result)
await writeFile('evidence/daylight-coverage.json',JSON.stringify({...result,probes},null,2))
assert.equal(result.count,396)
assert.ok(result.absolute.max<.01&&result.relative.mean<.01)
