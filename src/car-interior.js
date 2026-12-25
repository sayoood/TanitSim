import * as T from 'three'
import {mergeGeometries} from '../vendor/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from '../vendor/RoundedBoxGeometry.js'
// Shared cabin kit (0.112): dashboard, steering wheel, door panels, four seats with head restraints, headliner, floor, rear shelf
// and a seated driver (moving cars). One kit fitted from the catalogue numbers of each model (wheel base, roof, width).
// Everything lies in model space (nose -z, wheels on y=0) and is merged into one vertex-coloured mesh.
const {PI,sin,cos,max,min,floor}=Math
const h01=n=>{const s=sin(n*127.1+311.7)*43758.5453;return s-floor(s)}
const clamp=(v,a,b)=>max(a,min(b,v))
let mat=null
export function interiorMaterial(){
 return mat??=new T.MeshStandardMaterial({vertexColors:true,roughness:.82,metalness:0,envMapIntensity:.3,side:T.DoubleSide})
}
const HAIR=[[.03,.025,.02],[.09,.06,.035],[.2,.13,.07],[.34,.25,.12],[.5,.5,.5],[.015,.012,.01]]
const SKIN=[[.62,.42,.31],[.48,.31,.22],[.31,.19,.13],[.7,.52,.4],[.18,.1,.07]]
const SHIRT=[[.5,.52,.55],[.08,.1,.16],[.3,.1,.09],[.82,.82,.8],[.12,.28,.2],[.25,.3,.42],[.2,.2,.22]]
// the cabin numbers from the catalogue entry
export function cabinOf(e){
 const hubs=e.wheels,fz=(hubs.FL?.hub??hubs.FR?.hub??[0,0,-e.size[2]*.3])[2],rz=(hubs.RL?.hub??hubs.RR?.hub??[0,0,e.size[2]*.3])[2]
 const wb=rz-fz,len=e.size[2],roof=e.roof?.[1]??e.size[1],half=(e.side??e.size[0]*.45)*.93-.04
 const wagon=e.class===2||e.key==='bmw3'||e.kind==='van'||e.kind==='pickup'
 const hatch=e.class>=3||e.key==='eqe'||e.key==='model3'
 const zf=fz+wb*.16,zr=wagon?len/2-.18:hatch?len/2-.3:rz+.05
 const hipY=clamp(roof*.34,.45,.92),belt=clamp(roof*.66,.92,1.32),hipR=rz-.2,hipF=min(zf+1.28,hipR-.82)
 return {fz,rz,wb,len,roof,half,zf,zr,hipY,belt,hipF,hipR,wheelZ:hipF-.56,seatW:e.size[0]<1.95?.42:.47,wagon,tall:e.kind==='van'||e.kind==='pickup'}
}
// builder: list of transformed, coloured, non-indexed geometries
function builder(){
 const list=[]
 const push=(g,color,x,y,z,rx=0,ry=0,rz=0,ao=true)=>{
  g=g.index?g.toNonIndexed():g
  for(const k of Object.keys(g.attributes))if(!['position','normal','uv'].includes(k))g.deleteAttribute(k)
  g.rotateX(rx);g.rotateY(ry);g.rotateZ(rz);g.translate(x,y,z)
  const p=g.attributes.position,col=new Float32Array(p.count*3)
  for(let i=0;i<p.count;i++){const k=ao?.5+.5*clamp((p.getY(i)-.2)/1.0,0,1):1;col[i*3]=color[0]*k;col[i*3+1]=color[1]*k;col[i*3+2]=color[2]*k}
  g.setAttribute('color',new T.BufferAttribute(col,3));g.setAttribute('uv',new T.BufferAttribute(new Float32Array(p.count*2),2))
  list.push(g)
 }
 const box=(w,h,d,r,color,x,y,z,rx,ry,rz,ao)=>push(new RoundedBoxGeometry(w,h,d,1,min(r,w/2-.001,h/2-.001,d/2-.001)),color,x,y,z,rx,ry,rz,ao)
 return {push,box,list,merge:()=>list.length?mergeGeometries(list):null}
}
// kit: 'full' builds the whole cabin, 'driver' only the people (cars whose scan has its own interior)
export function buildInterior(e,id,{moving=true,kit='full'}={}){
 const C=cabinOf(e),b=builder()
 const lhd=1,dx=-C.half*.45*lhd
 const plastic=[.025,.026,.028],plastic2=[.045,.045,.048]
 const fabric=[[.07,.07,.075],[.2,.17,.14],[.16,.16,.17],[.05,.05,.055],[.26,.2,.14]][floor(h01(id*3.1)*5)]
 const roofCol=[.3,.29,.28],doorCol=[.07,.07,.075]
 const seatZ=C.hipF,backTilt=.2
 if(kit==='full'){
  // floor, headliner, rear shelf
  b.box(C.half*2-.1,.03,C.zr-C.zf-.2,.01,[.012,.012,.014],0,.26,(C.zf+C.zr)/2+.1)
  b.box(C.half*2-.3,.025,max(.4,C.hipR+.15-(C.hipF-.25)),.01,roofCol,0,C.roof-.2,(C.hipF-.25+C.hipR+.15)/2,0,0,0,false)
  b.box(C.half*2-.1,.04,.34,.01,plastic2,0,C.belt-.06,C.zr-.1)
  if(C.wagon)b.box(C.half*2-.12,.05,.8,.01,plastic2,0,C.hipY+.0,C.zr-.55)
  // door panels with armrest and window sill pad, four of them (front and rear on both sides)
  for(const sd of [-1,1]){
   const x=sd*(C.half-.02)
   const z0=C.zf+.55,z1=C.hipR+.35
   b.box(.05,C.belt-.28,z1-z0,.015,doorCol,sd*(C.half-.04),(C.belt+.3)/2-.03,(z0+z1)/2)
   b.box(.09,.07,z1-z0-.1,.02,plastic2,sd*(C.half-.08),C.belt-.14,(z0+z1)/2)
   b.box(.04,.07,.34,.012,[.1,.1,.11],sd*(C.half-.06),C.belt-.3,C.hipF-.05)
   b.box(.04,.07,.3,.012,[.1,.1,.11],sd*(C.half-.06),C.belt-.3,C.hipR-.06)
  }
  // dashboard
  b.box(C.half*2-.1,.2,.42,.05,plastic,0,C.belt-.2,C.zf+.3)
  b.box(C.half*2-.2,.12,.22,.05,plastic2,0,C.belt-.05,C.zf+.22)
  b.box(.55,.17,.3,.06,plastic,dx,C.belt-.0,C.wheelZ-.28)             // instrument hood
  b.box(.3,.2,.04,.012,[.01,.012,.016],-dx*.0,C.belt-.14,C.zf+.5)      // centre screen
  b.box(.14,.4,.34,.04,plastic2,0,C.hipY+.02,C.hipF-.52)               // tunnel and console
  b.box(.14,.1,.5,.03,plastic2,0,C.hipY+.19,C.hipF-.3)
  // steering wheel: rim torus, spokes, column
  const sw=new T.TorusGeometry(.18,.0135,8,32);b.push(sw,[.02,.02,.022],dx,C.belt-.14,C.wheelZ,-.42,0,0,false)
  b.push(new T.CylinderGeometry(.045,.05,.03,14),[.04,.04,.045],dx,C.belt-.14,C.wheelZ,PI/2-.42,0,0,false)
  b.box(.34,.02,.03,.008,[.03,.03,.035],dx,C.belt-.14,C.wheelZ,-.42,0,0,false)
  b.push(new T.CylinderGeometry(.03,.03,.34,10),[.03,.03,.035],dx,C.belt-.26,C.wheelZ-.17,PI/2-.55,0,0,false)
  // seats: cushion, backrest, head restraint, side bolsters; rear bench
  const seat=(x,z,tilt,rear)=>{
   const y=C.hipY
   b.box(C.seatW,.13,.5,.05,fabric,x,y,z)
   b.box(C.seatW,.62,.11,.05,fabric,x,y+.33,z+.27,-backTilt)
   b.box(C.seatW*.22,.5,.12,.03,fabric,x-C.seatW*.5+.02,y+.3,z+.2,-backTilt)
   b.box(C.seatW*.22,.5,.12,.03,fabric,x+C.seatW*.5-.02,y+.3,z+.2,-backTilt)
   b.box(.22,.16,.09,.04,fabric,x,y+.72,z+.33,-backTilt-.03)
   b.push(new T.CylinderGeometry(.006,.006,.12,6),[.5,.5,.52],x-.05,y+.62,z+.32,0,0,0,false)
   b.push(new T.CylinderGeometry(.006,.006,.12,6),[.5,.5,.52],x+.05,y+.62,z+.32,0,0,0,false)
  }
  seat(dx,seatZ)
  seat(-dx*.9,seatZ)
  for(const k of [-1,0,1]){const x=k*(C.half*.5),z=C.hipR-.1
   b.box(C.seatW*.95,.12,.5,.05,fabric,x,C.hipY+.0,z)
   b.box(C.seatW*.95,.55,.1,.05,fabric,x,C.hipY+.3,z+.26,-backTilt+.04)
   b.box(.2,.15,.08,.04,fabric,x,C.hipY+.67,z+.3,-backTilt)}
 }
 if(moving){
  // seated driver: pelvis, torso, shoulders, neck, head with hair, arms to the wheel, hands
  const rng=k=>h01(id*7.7+k*3.3),hair=HAIR[floor(rng(1)*HAIR.length)],skin=SKIN[floor(rng(2)*SKIN.length)],shirt=SHIRT[floor(rng(3)*SHIRT.length)]
  const x=dx,y=C.hipY,z=C.hipF+.02,k=.92+rng(4)*.14,u=.8
  const sph=(r,col,px,py,pz,sx=1,sy=1,sz=1)=>{const g=new T.SphereGeometry(r,14,10);g.scale(sx,sy,sz);b.push(g,col,px,py,pz,0,0,0,false)}
  const limb=(p0,p1,r0,r1,col)=>{
   const d=new T.Vector3(...p1).sub(new T.Vector3(...p0)),len=d.length(),g=new T.CylinderGeometry(r1,r0,len,9)
   const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize())
   g.applyMatrix4(new T.Matrix4().compose(new T.Vector3((p0[0]+p1[0])/2,(p0[1]+p1[1])/2,(p0[2]+p1[2])/2),q,new T.Vector3(1,1,1)))
   b.push(g,col,0,0,0,0,0,0,false)
  }
  const jeans=[[.07,.09,.16],[.02,.02,.025],[.12,.12,.13],[.2,.18,.14]][floor(rng(5)*4)]
  b.box(.36*k,.2*u,.3,.07,jeans,x,y+.13*u,z,0)                                   // pelvis
  b.box(.38*k,.28*u,.2,.08,shirt,x,y+.4*u,z+.12,-.17)                           // abdomen
  b.box(.44*k,.3*u,.22,.1,shirt,x,y+.66*u,z+.14,-.2)                            // chest and shoulders
  limb([x,y+.82*u,z+.16],[x,y+.9*u,z+.15],.045,.04,skin)
  sph(.094,skin,x,y+.97*u,z+.14,.92,1.08,1)
  sph(.1,hair,x,y+1.01*u,z+.16,.95,.8,1.0)
  const hy=C.belt-.14,hz=C.wheelZ
  for(const sd of [-1,1]){
   const sh=[x+sd*.21*k,y+.74*u,z+.12],hd=[x+sd*.17,hy+.06,hz+.02],el=[x+sd*.27,(sh[1]+hd[1])/2-.04,(sh[2]+hd[2])/2+.03]
   limb(sh,el,.036,.03,shirt);limb(el,hd,.03,.026,skin)
   sph(.038,skin,hd[0],hd[1],hd[2]-.0)
   // legs: thigh to knee, shin down to the pedals
   const hp=[x+sd*.09,y+.14,z-.02],kn=[x+sd*.1,y+.27,z-.42],ft=[x+sd*.09,.22,z-.78]
   limb(hp,kn,.075,.06,jeans);limb(kn,ft,.058,.045,jeans);b.box(.1,.07,.26,.03,[.03,.03,.035],ft[0],.12,ft[2]-.08,0)
  }
 }
 return b.merge()
}
