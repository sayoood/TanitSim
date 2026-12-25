import * as T from 'three'
import {mergeGeometries} from '../vendor/BufferGeometryUtils.js'
import {mesh,texture} from './models.js'

export const {PI,cos,sin,abs,pow,sqrt,min,max}=Math
export const mix=(a,b,u)=>a+(b-a)*u
export const sat=x=>max(0,min(1,x))
export const spow=(x,k)=>Math.sign(x)*pow(abs(x),k)
export const vec=a=>new T.Vector3(...a)
export const physical=(color,r=.4,m=.14,more={})=>new T.MeshStandardMaterial({color,roughness:r,metalness:m,side:T.DoubleSide,...more})
export const light=(color,s=1)=>physical(color,.28,.16,{emissive:color,emissiveIntensity:s})
export function grid(n,m,fn){
 const pos=[],uv=[],tri=[]
 for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
  const u=i/n,v=j/m
  pos.push(...fn(u,v));uv.push(u,v)
  if(i&&j){const k=j*(n+1)+i;tri.push(k-n-2,k-n-1,k,k-n-2,k,k-1)}
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setIndex(tri);g.computeVertexNormals()
 return g
}
export function patch(parent,material,n,m,fn){return mesh(parent,grid(n,m,fn),material)}
export function cord(parent,m,pts,r=.003,n=18,segments=6,loop=false){
 const path=new T.CatmullRomCurve3(pts.map(vec),loop,'centripetal')
 const g=new T.TubeGeometry(path,n,r,segments,loop)
 return mesh(parent,g,m)
}
export function bezel(parent,m,x,y,z,w,h,r=.008,d=.012,bevel=.002){
 const s=new T.Shape(),l=-w/2,t=h/2
 r=min(r,h/2,w/2)
 s.moveTo(l+r,-t);s.lineTo(-l-r,-t);s.quadraticCurveTo(-l,-t,-l,-t+r)
 s.lineTo(-l,t-r);s.quadraticCurveTo(-l,t,-l-r,t);s.lineTo(l+r,t);s.quadraticCurveTo(l,t,l,t-r)
 s.lineTo(l,-t+r);s.quadraticCurveTo(l,-t,l+r,-t)
 return solid(parent,m,s,d,bevel,x,y,z)
}
export function solid(parent,m,path,d,b=0,x=0,y=0,z=0){
 const s=Array.isArray(path)?new T.Shape(path.map(([x,y])=>new T.Vector2(x,y))):path
 const g=new T.ExtrudeGeometry(s,{depth:d,steps:1,bevelEnabled:b>0,bevelThickness:b,bevelSize:b,bevelSegments:3,curveSegments:8})
 return mesh(parent,g,m,x,y,z)
}
export function rings(parent,m,x,y,z,r,ry=0){
 for(let i=0;i<4;i++){
  let a=(i-1.5)*r*1.52
  mesh(parent,new T.TorusGeometry(r,r*.082,8,36),m,x+a*cos(ry),y,z-a*sin(ry)+(i%2)*r*.04,0,ry)
 }
}
export function tex(draw,w,h){
 const t=texture(draw,w,h)
 return new T.MeshBasicMaterial({map:t,side:T.DoubleSide,toneMapped:false})
}
// Bake the transforms of static details into material batches, relative to their
// assembly. Moving subassemblies remain separate. Only direct children are baked.
export function batch(parent){
 const sets=new Map()
 for(const o of parent.children){
  if(!o.isMesh||o.material.transparent||o.userData.dynamic)continue
  if(!sets.has(o.material))sets.set(o.material,[])
  sets.get(o.material).push(o)
 }
 for(const [m,objects] of sets){
  if(objects.length===1)continue
  const gs=objects.map(o=>{
   o.updateMatrix()
   const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone()
   g.applyMatrix4(o.matrix);parent.remove(o);return g
  })
  const g=mergeGeometries(gs,false)
  for(const g of gs)g.dispose()
  mesh(parent,g,m)
 }
 return parent
}
export const trimGrain=color=>physical(color,.68,.025)
