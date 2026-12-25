// Run from the project root with node review-triangles.mjs or node tools/review-triangles.mjs.
// Independent CPU check of the rejected body poses in evidence/curb-study.json.
// Test the four splitters and low surfaces of the main island.
 // This is a fixed-phase check, without time interpolation.
// No rendering, browser, model weights, network or file writes are needed.
import {readFileSync,existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import * as T from 'three'

const root=new URL(existsSync(new URL('./src/round.js',import.meta.url))?'./':'../',import.meta.url)
const local=path=>new URL(path,root)
const {GLTFLoader}=await import(local('vendor/GLTFLoader.js'))
const {splitterHulls,hub,zc}=await import(local('src/round.js'))
const studyBytes=readFileSync(local('evidence/curb-study.json'))
const study=JSON.parse(studyBytes)
const glb=readFileSync(local('public/concept.glb'))
const sha=bytes=>createHash('sha256').update(bytes).digest('hex')

// Work with the real geometry and production transformations. Only the
// embedded textures, canvas drawing and DOM elements need stand-ins.
globalThis.self=globalThis
globalThis.createImageBitmap=async()=>({width:1,height:1})
const drawing={save(){},restore(){},translate(){},scale(){},beginPath(){},moveTo(){},lineTo(){},fill(){},fillRect(){},fillText(){},createRadialGradient(){return {addColorStop(){}}}}
globalThis.document={createElement(type){
 assert.equal(type,'canvas')
 return {getContext(){return drawing}}
}}
const {makeEgo}=await import(local('src/ego.js'))
const {scene}=await new GLTFLoader().parseAsync(glb.buffer.slice(glb.byteOffset,glb.byteOffset+glb.byteLength),'')
const vehicle=makeEgo(scene)
vehicle.inside(false)
const {sin,cos,hypot,min,max,PI}=Math

// All points are in metres, with z translated to the island center.
// A solid is the intersection of vertical side planes, a bottom plane
// and a top plane y + sx*x + sz*z <= intercept. The top may be graded.
function solid(name,polygon,bottom,intercept,sx=0,sz=0){
 const X=polygon.map(p=>p[0]),Z=polygon.map(p=>p[1])
 const mean=v=>v.reduce((a,b)=>a+b)/v.length
 const cx=mean(X),cz=mean(Z)
 const planes=[[sx,1,sz,-intercept],[0,-1,0,bottom]]
 for(let j=0;j<polygon.length;j++){
  const [x,z]=polygon[j],[u,v]=polygon[(j+1)%polygon.length]
  const a=v-z,b=x-u,d=-a*x-b*z
  const side=a*cx+b*cz+d>0?-1:1
  planes.push([side*a,0,side*b,side*d])
 }
 return {name,planes,xmin:min(...X),xmax:max(...X),zmin:min(...Z),zmax:max(...Z)}
}
const solids=[0,1,2,3].flatMap(arm=>splitterHulls.map((polygon,i)=>{
 const a=arm*PI/2
 const rotated=polygon.map(([x,z])=>[x*cos(a)+z*sin(a),z*cos(a)-x*sin(a)])
 return solid(['south','east','north','west'][arm]+(i?' stem':' nose'),rotated,.011,.138+i*.001)
}))
// Rebuild the 164 independent curb blocks from plaza.js chord endpoints.
// The boxes extend 7.5 mm past each end of the chord.
for(let i=0;i<164;i++){
 const a=(i+.5)*2*PI/164,k=PI/164,r=hub.inner-.103
 const x=sin(a)*r*cos(k),z=cos(a)*r*cos(k)
 const u=r*sin(k)+.0075,v=.203/2
 const corners=[[-u,-v],[u,-v],[u,v],[-u,v]].map(([p,q])=>[x+p*cos(a)+q*sin(a),z+q*cos(a)-p*sin(a)])
 solids.push(solid('curb '+i,corners,.072-.151/2,.072+.151/2))
}
// Consecutive inner and outer chords of each 160-sided annulus are
// parallel. Their separation along the radial normal is dr*cos(pi/160).
// Treat the ground below each top surface as filled.
for(let i=0;i<160;i++){
 const a=(i+.5)*2*PI/160,k=PI/160
 const point=(r,j)=>[sin(j*2*PI/160)*r,cos(j*2*PI/160)*r]
 for(const [name,inner,outer,high,low] of [
  ['stone',hub.inner-1.6,hub.inner-.08,.184,.128],
  ['paving',hub.inner-1.62,hub.inner-.22,.190,.146]
 ]){
  const slope=(high-low)/(outer-inner)
  const corners=[point(inner,i),point(inner,i+1),point(outer,i+1),point(outer,i)]
  solids.push(solid(name+' '+i,corners,0,high+slope*inner,slope*sin(a)/cos(k),slope*cos(a)/cos(k)))
 }
}

// Sutherland-Hodgman in 3D. A triangle may cut a curb even if none of
// the triangle's original three vertices lies inside the obstacle.
function clipped(points,planes){
 for(const [a,b,c,d] of planes){
  const out=[]
  let last=points.at(-1),u=a*last[0]+b*last[1]+c*last[2]+d
  for(const p of points){
   const v=a*p[0]+b*p[1]+c*p[2]+d
   if((u<0)!==(v<0))out.push(p.map((q,i)=>q+(last[i]-q)*v/(v-u)))
   if(v<=0)out.push(p)
   last=p
   u=v
  }
  if(out.length===0)return []
  points=out
 }
 return points
}
function examine(hit){
 const {tick,x,z,h,steer,wheelTravel}=hit
 assert.ok([tick,x,z,h,steer,wheelTravel].every(Number.isFinite))
 vehicle.update({...hit,braking:0,indicator:0},wheelTravel,0,false)
 vehicle.car.position.set(x,.016,z)
 vehicle.car.rotation.y=-h
 vehicle.car.updateMatrixWorld(true)
 const nearby=solids.filter(o=>x>=o.xmin-2.7&&x<=o.xmax+2.7&&z-zc>=o.zmin-2.7&&z-zc<=o.zmax+2.7)
 const v=new T.Vector3(),surfaces={}
 let vertices=0,triangles=0,intersecting=0,ignored=0,maxRadius=0
 vehicle.car.traverseVisible(mesh=>{
  if(!mesh.isMesh)return
  const attr=mesh.geometry.attributes.position,index=mesh.geometry.index?.array
  // Only the artificial ambient contact shadow is excluded.
  if(mesh.material.isMeshBasicMaterial&&mesh.material.transparent&&attr.count===4){
   ignored+=attr.count
   return
  }
  const points=[]
  for(let i=0;i<attr.count;i++){
   v.fromBufferAttribute(attr,i).applyMatrix4(mesh.matrixWorld)
   points.push([v.x,v.y,v.z-zc])
   maxRadius=max(maxRadius,hypot(v.x-x,v.z-z))
   vertices++
  }
  for(let i=0;i<(index?.length??points.length);i+=3){
   triangles++
   const p=points[index?index[i]:i],q=points[index?index[i+1]:i+1],r=points[index?index[i+2]:i+2]
   if(min(p[1],q[1],r[1])>.190)continue
   let any=false
   for(const o of nearby){
    if(max(p[0],q[0],r[0])<o.xmin||min(p[0],q[0],r[0])>o.xmax||
       max(p[2],q[2],r[2])<o.zmin||min(p[2],q[2],r[2])>o.zmax)continue
    const cut=clipped([p,q,r],o.planes)
    if(!cut.length)continue
    const key=o.name+' / '+(mesh.material.name||'unlabelled')
    const result=surfaces[key]??={triangles:0,lowestY_m:Infinity}
    result.triangles++
    result.lowestY_m=min(result.lowestY_m,...cut.map(v=>v[1]))
    any=true
   }
   if(any)intersecting++
  }
 })
 assert.equal(ignored,4)
 assert.ok(maxRadius<2.7)
 return {tick,steer,wheelTravel,vertices,triangles,intersecting,surfaces}
}
if(process.argv.includes('--turns')){
 const {beginTrip}=await import(local('src/navigator.js'))
 const {step}=await import(local('src/sim.js'))
 const checks=[]
 const surfaces=process.argv.includes('--surfaces')
 const ids=surfaces?['2-11-24-original41','2-11-24-curve41']:process.argv.includes('--native37')?['2-11-24-native37']:process.argv.includes('--review')?['2-11-24-review37']:['2-11-6','2-11-24','2-11-6-island35','2-11-24-island35','2-11-24-route36']
 for(const id of ids){
  const input=JSON.parse(readFileSync(local('evidence/turn-'+id+'.json')))
  const s=beginTrip(2,11,'refe',{orbitPreview:surfaces}),ticks=Number(id.split('-')[2])
  const hit=input.route.end.impact
  if(surfaces&&!hit){checks.push({id,status:input.status});continue}
  while(s.tick<hit.tick-1)step(s,input.rows[Math.floor(s.tick/ticks)])
  const prior=examine({...s.ego,tick:s.tick})
  assert.equal(prior.intersecting,0)
  step(s,input.rows[Math.floor(s.tick/ticks)])
  const a=s.impacts[0]
  assert.equal(a.tick,hit.tick)
  assert.ok(Math.hypot(a.x-hit.x,a.z-hit.z,a.h-hit.h)<1e-8)
  // Only these forward runs. Recover the rear axle arc from the
  // attempted and accepted body poses. The logged v is pre-integration.
  const e=s.ego,u=(a.h-e.h)*.5
  const dx=a.x-e.x-1.4*(sin(a.h)-sin(e.h))
  const dz=a.z-e.z+1.4*(cos(a.h)-cos(e.h))
  const arc=hypot(dx,dz)*(Math.abs(u)<1e-8?1:u/sin(u))
  const rejected=examine({...a,wheelTravel:e.wheelTravel+arc})
  checks.push({id,prior,rejected})
 }
 console.log(JSON.stringify({glbSha256:sha(glb),checks},null,2))
}else{
const trials=study.map(({names,rectangle,profile})=>({names,rectangle:rectangle.map(examine),profile:profile.map(examine)}))
if(process.argv.includes('--native')){
 const fresh=JSON.parse(readFileSync(local('evidence/native-curb.json')))
 const hits=fresh.events.filter(p=>p.event==='Island'||p.event==='Splitter island')
 trials.push({names:['fresh native C1'],profile:hits.map(examine)})
}
console.log(JSON.stringify({studySha256:sha(studyBytes),glbSha256:sha(glb),trials},null,2))
}
