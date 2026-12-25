import assert from 'node:assert/strict'
import {writeFile} from 'node:fs/promises'
import {launch} from './browser.mjs'
const {page,close}=await launch(1280,784,'?test')
try{
 const stats=await page.evaluate(async ()=>{
  const T=await import('three')
  const {at,width}=await import('./src/sim.js')
  const {delineators}=await import('./src/parcels.js')
  const {scene,world}=lab.view
  const p=new T.Vector3(),m=new T.Matrix4(),roots=[],buckets=new Map()
  scene.updateMatrixWorld(true)
  const cell=x=>Math.floor(x/4),hash=(x,z)=>x*4096+z
  const actual=o=>o.geometry?.name
  scene.traverse(o=>{
   if(actual(o)==='grape stake'||actual(o)==='grape trunk'){
    for(let i=0;i<o.count;i++){
     o.getMatrixAt(i,m)
     m.premultiply(o.matrixWorld)
     p.set(0,-.5,0).applyMatrix4(m)
     roots.push({x:p.x,y:p.y,z:p.z,type:actual(o),top:new T.Vector3(0,.5,0).applyMatrix4(m)})
    }
   }
   if(!o.geometry?.attributes.furrow)return
   const g=o.geometry,idx=g.index.array
   for(let i=0;i<idx.length;i+=3){
    const tri=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(g.attributes.position,idx[i+j]).applyMatrix4(o.matrixWorld))
    const x=tri.map(t=>t.x),z=tri.map(t=>t.z)
    if(Math.max(...x)<640||Math.min(...x)>1190||Math.max(...z)<-430||Math.min(...z)>646)continue
    for(let u=cell(Math.min(...x));u<=cell(Math.max(...x));u++)for(let v=cell(Math.min(...z));v<=cell(Math.max(...z));v++){
     const key=hash(u,v)
     if(!buckets.has(key))buckets.set(key,[])
     buckets.get(key).push(tri)
    }
   }
  })
  function elevation({x,z}){
   let value=-Infinity
   for(const [a,b,c] of buckets.get(hash(cell(x),cell(z)))||[]){
    const u=b.x-a.x,v=b.z-a.z,l=c.x-a.x,r=c.z-a.z
    const det=u*r-v*l
    const i=((x-a.x)*r-(z-a.z)*l)/det,j=((z-a.z)*u-(x-a.x)*v)/det
    if(i>=-1e-8&&j>=-1e-8&&i+j<1.00000001)value=Math.max(value,a.y+i*(b.y-a.y)+j*(c.y-a.y))
   }
   return value
  }
  const out={...world.vineStats}
  for(const name of ['grape stake','grape trunk']){
   const group=roots.filter(o=>o.type===name)
   const result={count:group.length,minEmbed:Infinity,minHeight:Infinity,missing:0,floating:0,buried:0,example:null}
   for(const o of group){
    const a=elevation(o),b=elevation(o.top)
    if(!Number.isFinite(a+b)){result.missing++;continue}
    const embed=a-o.y,H=o.top.y-b
    if(embed<0)result.floating++
    if(H<0)result.buried++
    if(embed<result.minEmbed)result.example=o
    result.minEmbed=Math.min(result.minEmbed,embed)
    result.minHeight=Math.min(result.minHeight,H)
   }
   out[name]=result
  }
  const bins=new Map()
  for(const a of roots.filter(o=>o.type==='grape trunk')){
   const key=hash(cell(a.x),cell(a.z))
   if(!bins.has(key))bins.set(key,[])
   bins.get(key).push(a)
  }
  let closest=Infinity
  for(const b of roots.filter(o=>o.type==='grape stake')){
   for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    for(const a of bins.get(hash(cell(b.x)+i,cell(b.z)+j))||[]){
     const mid=o=>[(o.x+o.top.x)/2,(o.z+o.top.z)/2]
     const [u,v]=mid(a),[x,z]=mid(b)
     closest=Math.min(closest,Math.hypot(u-x,v-z))
    }
   }
  }
  out.minimumCenterSeparation=closest
  const marks=delineators()
  out.signs=marks.filter(m=>m.arrow).length;out.bollards=marks.length-out.signs
  out.bad=marks.filter(({side,s})=>Math.sin(at(s+6).h-at(s-6).h)*side>=0)
  return out
 })
 console.log(JSON.stringify(stats))
 await writeFile('evidence/field-fit.json',JSON.stringify(stats,null,2))
 assert.equal(stats.bad.length,0);assert.ok(stats.minimumCenterSeparation>.16)
 for(const [name,n] of [['grape stake',stats.posts],['grape trunk',stats.vines]]){
  const g=stats[name]
  assert.equal(g.count,n);assert.equal(g.missing+g.floating+g.buried,0)
 }
}finally{await close()}
