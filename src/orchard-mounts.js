import * as T from 'three'
import {mergeGeometries} from '../vendor/BufferGeometryUtils.js'
import {galvanized} from './sign-mounts.js'
const {PI}=Math
const block=(x,y,z,w,h,d)=>new T.BoxGeometry(w,h,d).translate(x,y,z)
const drum=(x,y,z,r,h,n=12)=>new T.CylinderGeometry(r,r,h,n).translate(x,y,z)
function assembled(parts){
 const result=mergeGeometries(parts.map(p=>p.index?p.toNonIndexed():p))
 result.computeBoundingBox()
 return result
}

// The common enamel plane is 105 mm forward of the post axis. Back trays
// end at 60 mm. A pair of folded C rails grips each post with two bolts.
export function fitting(kind,w,h){
 const round=kind==='island',wide=kind==='map',arrow=kind==='exit',give=kind==='yield'
 const parts=[]
 const ribs=kind==='plaque'?[0]:wide?[-.385,-.132,.132,.325]:[-.228,.228]
 for(const r of ribs){
  const y=r*h,width=w*(give?(r<0?.218:.741):round?.74:arrow?.854:.926)
  const x=arrow?-.058*w:0
  const gap=wide?.037:.02
  parts.push(block(x,y,.055,width,.053,.012))
  for(const sign of [-1,1])parts.push(block(x,y+sign*.0265,(.06+gap)/2,width,.006,.06-gap))
  for(const u of wide?[-1.57,1.57]:[0]){
   parts.push(block(u,y,-gap-.005,.158,.041,.01))
   for(const side of [-1,1]){
    const boltX=u+side*.061
    for(const [z,radius,depth,n] of [[.021-gap/2,.0055,.072+gap,8],[-gap-.017,.011,.014,6]]){
     parts.push(new T.CylinderGeometry(radius,radius,depth,n).rotateX(PI/2).translate(boltX,y,z))
    }
   }
  }
 }
 if(round)parts.push(new T.TorusGeometry(w*.48,.009,5,44).translate(0,0,.057))
 else{
  const path=give?[[-.443,.322],[-.422,.358],[.422,.358],[.443,.322],[.024,-.425],[-.024,-.425]]:
   arrow?[[-.492,.467],[.374,.467],[.49,0],[.374,-.467],[-.492,-.467]]:
    [[-.49,-.47],[.49,-.47],[.49,.47],[-.49,.47]]
  path.forEach(([a,b],i)=>{
   const [c,d]=path[(i+1)%path.length],dx=(c-a)*w,dy=(d-b)*h
   parts.push(new T.BoxGeometry(Math.hypot(dx,dy)+.005,.014,.025).rotateZ(Math.atan2(dy,dx)).translate((a+c)*w/2,(b+d)*h/2,.051))
  })
 }
 return assembled(parts)
}

export function fittings(parent,A,illuminance){
 const zinc=galvanized(A.zinc),socket=new T.MeshStandardMaterial({map:A.forms,color:0xb8af9e,roughness:.88})
 const black=new T.MeshStandardMaterial({color:0x303331,roughness:.72})
 for(const m of [zinc,socket,black])illuminance.affect(m)
 const parts=new Map(),templates=new Map()
 function add(m,g,p,y,a){
  if(!parts.has(m))parts.set(m,[])
  const matrix=new T.Matrix4().makeRotationY(a).setPosition(p.x,y,p.z)
  parts.get(m).push(g.clone().applyMatrix4(matrix))
 }
 function plate(kind,p,y,w,h,a){
  if(!templates.has(kind))templates.set(kind,fitting(kind,w,h))
  add(zinc,templates.get(kind),p,y,a)
 }
 function mast(p,a,top,level,wide=false){
  const depth=wide?.074:.04,width=wide?.098:.08
  const foot=wide?.195:.147
  const post=block(0,(top+level)*.5,0,width,top-level,depth)
  add(socket,drum(0,-.106,0,foot,.212,20),p,level,a)
  add(black,drum(0,.002,0,.096,.008),p,level,a)
  add(black,block(0,0,0,width+.008,.016,depth+.008),p,top,a)
  const base=[block(0,.012,0,.176,.015,.143),block(0,.045,0,width+.012,.06,depth+.01)]
  for(const x of [-.067,.067])for(const z of [-.052,.052])base.push(drum(x,.024,z,.012,.017,6))
  add(zinc,post,p,0,a)
  add(zinc,assembled(base),p,level,a)
 }
 // One batch per finish. No extra per-frame work per bolt, rail or post.
 function finish(){
  for(const [material,batch] of parts){
   const o=new T.Mesh(mergeGeometries(batch.map(g=>g.index?g.toNonIndexed():g)),material)
   o.castShadow=o.receiveShadow=true
   o.name='Orchard sign fittings'
   parent.add(o)
  }
  templates.clear();parts.clear()
 }
 return {mast,plate,finish}
}
