// Extract contact profiles from the same assembled car used for rendering.
// Coordinates are metres right and back relative to the body center.
import {studio} from './q4-studio.mjs'
import {writeFile} from 'node:fs/promises'
import {strict as assert} from 'node:assert'
const market=process.argv.includes('--market')
const {page,close}=await studio()
try{
 const capture=await page.evaluate(async market=>{
  const T=await import('three')
  const {makeA6}=await import('./src/a6.js')
  const {car}=lab.view.driver
  car.position.y=.016;car.updateMatrixWorld(true)
  function hull(points){
   points=points.map(p=>p.map(x=>Math.round(x*1e7)/1e7))
   points.sort((a,b)=>a[0]-b[0]||a[1]-b[1])
   const chain=(ps)=>{
    const v=[]
    for(const c of ps){
     while(v.length>=2){
      const a=v.at(-2),b=v.at(-1)
      if((b[0]-a[0])*(c[1]-a[1])>(b[1]-a[1])*(c[0]-a[0]))break
      v.pop()
     }
     v.push(c)
    }
    return v.slice(0,-1)
   }
   if(points.length<3)return []
   const poly=[...chain(points),...chain(points.reverse())]
   return poly
  }
  const wheels=car.children.filter(o=>o.isGroup&&Math.abs(o.position.x)>.55)
  const tip=(o)=>o.isMesh&&o.material.isMeshBasicMaterial&&o.material.transparent&&o.geometry.attributes.position.count===4
  const p=new T.Vector3(),meshes=[]
  const surfaces=market?[.151001]:[.138,.139,.1475,1.65]
  let ignored=0,n=0
  car.traverse(o=>{
   if(!o.isMesh||o.name==='A6 windshield blade')return
   if(tip(o)){ignored+=o.geometry.attributes.position.count;return}
   const group=wheels.findIndex(wheel=>o.parent===wheel||o.parent.parent===wheel)
   const {position:a}=o.geometry.attributes,points=[]
   for(let i=0;i<a.count;i++){
    p.fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld)
    points.push([p.x,p.y,p.z]);n++
   }
   meshes.push({points,index:o.geometry.index?.array,group,material:o.material.name})
  })
  // Clip every intersecting triangle edge at the top face, keeping even
  // a slender front lip or a hub with no vertices on the cut plane.
  function body(ceiling,skin=false){
   const cloud=[],parts={}
   for(const {points,index,group,material} of meshes){
    if(group!==-1)continue
    for(const a of points)if(a[1]<=ceiling){
     cloud.push([a[0],a[2],a[1]]);parts[material]=(parts[material]||0)+1
    }
    for(let i=0;i<(index?.length??points.length);i+=3){
     for(let j=0;j<3;j++){
      const s=i+j,t=i+(j+1)%3,a=points[index?index[s]:s],b=points[index?index[t]:t]
      if((a[1]<ceiling)===(b[1]<ceiling))continue
      const k=(ceiling-a[1])/(b[1]-a[1])
      cloud.push([a[0]+(b[0]-a[0])*k,a[2]+(b[2]-a[2])*k,ceiling])
     }
    }
   }
   if(skin)return cloud
   return {cloud:cloud.length,materials:parts,poly:hull(cloud.map(([x,z])=>[x,z]))}
  }
  // The actual 160-sided paving apron rises from .146 to .190 over
  // 1.4 metres. Add the horizontal reach of the slope to each low
  // point. Intersect adjacent support lines to bound the expanded hull.
  function apron(){
   const low=body(.19,true),flat=body(.146,true)
   const points=[...flat,...low].map(([x,z,y])=>[x,z,Math.max(0,Math.min(1,(.19-y)/.044))*1.4])
   const N=1024,step=2*Math.PI/N,k=Math.sin(step)
   function support(a){
    const c=Math.cos(a),s=Math.sin(a)
    let d=-Infinity
    for(const [x,z,r] of points)d=Math.max(d,x*c+z*s+r)
    return {c,s,d}
   }
   const shell=[]
   let last=support(-step)
   let maxSurplus=0
   for(let j=0;j<N;j++){
    const u=support(j*step)
    const x=(last.d*u.s-u.d*last.s)/k,z=(u.d*last.c-last.d*u.c)/k
    shell.push([x,z])
    const v=support((j-.5)*step)
    maxSurplus=Math.max(maxSurplus,x*v.c+z*v.s-v.d)
    last=u
   }
   return {poly:hull(shell),maxSurplus,points:points.length}
  }
  // Sweep the wheel in its unscaled local rotation plane. At a given
  // lateral x, the furthest fore/aft reach below the curb is a circle chord.
  function wheel(ceiling,i){
   const joint=wheels[i],c=joint.getWorldPosition(new T.Vector3())
   const cloud=[],sy=joint.scale.y
   const dy=Math.max(0,c.y-ceiling)/sy
   const span=[]
   let minX=Infinity,maxX=-Infinity,radius=0
   for(const {group,points} of meshes){
    if(group!==i)continue
    for(const a of points){
     const r=Math.hypot((a[1]-c.y)/sy,a[2]-c.z)
     minX=Math.min(minX,a[0]-c.x);maxX=Math.max(maxX,a[0]-c.x);radius=Math.max(radius,r)
     span.push([a[0]-c.x,r])
    }
   }
   // Bound every triangle interior by the upper convex hull in (x,r).
   // The chord reach sqrt(r^2-dy^2) is concave in r, so subdivide
   // along each edge before projecting, including its intersection at dy.
   const envelope=hull(span)
   for(let t=0;t<envelope.length;t++){
    let [x,r]=envelope[t],[X,R]=envelope[(t+1)%envelope.length]
    if(r>R){[x,X]=[X,x];[r,R]=[R,r]}
    if(R<dy)continue
    const a=dy>0?Math.acosh(Math.max(1,r/dy)):0
    const b=dy>0?Math.acosh(R/dy):0
    const count=Math.max(1,Math.ceil((b-a)/.021))
    for(let j=0;j<=count;j++){
     const rho=dy===0||r===R?r+(R-r)*j/count:dy*Math.cosh(a+(b-a)*j/count)
     const u=x+(X-x)*(r===R?j/count:Math.min(1,Math.max(0,(rho-r)/(R-r))))
     const z=Math.sqrt(Math.max(0,rho*rho-dy*dy))
     cloud.push([u,z],[u,-z])
    }
   }
   return {center:c.toArray(),radius,sy,minX,maxX,poly:hull(cloud)}
  }
  return {ignored,n,apron:apron(),geometry:surfaces.map(h=>({h,body:body(h),wheels:wheels.map((_,i)=>wheel(h,i))}))}
 },market)
 const extent=points=>!points.length?[]:[0,1].flatMap(k=>[Math.min(...points.map(p=>p[k])),Math.max(...points.map(p=>p[k]))])
 assert.equal(capture.ignored,4)
 console.log('vertices',capture.n)
 for(const row of capture.geometry){
  assert.equal(row.wheels.length,4)
  console.log(row.h,row.body.poly.length,extent(row.body.poly),row.wheels.map(w=>w.poly.length))
  if(row.h===.1475)for(const w of row.wheels)console.log(w.center,extent(w.poly))
 }
 console.log('apron',capture.apron.poly.length,capture.apron.maxSurplus,capture.apron.points)
 if(market){
  const [cut]=capture.geometry
  const parts=[cut.body.poly,...cut.wheels.map(w=>w.poly)]
  await writeFile('src/q4-market.js','// Generated from the assembled Q4 using node tools/q4-profile.mjs --market\nexport const market='+JSON.stringify(parts)+'\n')
  await writeFile('evidence/q4-market.json',JSON.stringify(cut))
 }else{
 const data={apron:capture.apron.poly}
 for(const [i,p] of capture.geometry.entries()){
  const key=['nose','stem','rim','full'][i]
  data[key]=[p.body.poly,...p.wheels.map(w=>w.poly)]
 }
 data.hubs=capture.geometry[0].wheels.map(w=>[w.center[0],w.center[2]].map(n=>Number(n.toFixed(7))))
 assert.deepEqual(data.hubs,[[-.7935,-1.44],[.7935,-1.44],[-.7825,1.324],[.7825,1.324]])
 const source='// Generated from Q4 USDZ geometry by tools/q4-profile.mjs.\n// Positions in metres right and back from body or wheel center. See docs/assets.md.\n'+Object.entries(data).map(([k,v])=>'export const '+k+'='+JSON.stringify(v)+'\n').join('')
 await writeFile('src/q4-profile.js',source)
 await writeFile('evidence/q4-53-profile.json',JSON.stringify(capture,null,2))
 }
}finally{await close()}
