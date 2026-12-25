// Things people carry: a school bag on the back, a protest board in both
// hands. The arms follow the pole through a two-bone solver after the walking
// clip has posed the body.
import * as T from 'three'
import {mesh,block,texture} from './models.js'
const {sin,cos,acos,min,max,abs}=Math
const cloth=(color,rough=.92)=>new T.MeshStandardMaterial({color,roughness:rough})
export function bag(person,color=0x2a4f86){
 person.userData.ready.then(()=>{
  const {info,S}=person.userData,bone=person.getObjectByName('spine2'),k=info.sk.bones.findIndex(b=>b.name==='spine2');if(!bone)return
  // Rays from the spine find the surface of the clothes in the rest pose, so
  // the bag and its straps lie on every body.
  const c=info.restWP[k],shell=info.lods.filter(l=>l.lod===0&&!l.hair).map(l=>new T.Mesh(l.geometry,new T.MeshBasicMaterial({side:T.DoubleSide}))),ray=new T.Raycaster()
  const skin=(x,y,dx,dy,dz,gap,far=.32)=>{const d=new T.Vector3(dx,dy,dz).normalize();ray.set(new T.Vector3(c.x+x,c.y+y,c.z),d);ray.far=far;const hit=ray.intersectObjects(shell,false).filter(h=>h.distance>.035)[0];return new T.Vector3(x,y,0).addScaledVector(d,(hit?.distance??.12)+gap)}
  const u=info.height/1.55,back=max(...[-.12,-.04,.05].map(y=>skin(0,y*u,0,0,1,.004).z)),g=new T.Group(),main=cloth(color),trim=cloth(0x1b1f26),pull=cloth(0xd97a2c,.6),B=(m,x,y,z,a,b,d,r)=>block(g,m,x*u,y*u,back+z*u,a*u,b*u,d*u,r*u)
  B(main,0,-.03,.065,.27,.37,.13,.05)
  B(main,0,-.10,.137,.22,.19,.05,.024)
  B(trim,0,.0,.142,.19,.010,.010,.003)
  B(pull,.08,-.02,.148,.012,.04,.006,.002)
  B(trim,0,.165,.03,.07,.018,.04,.007)
  for(const side of [-1,1]){
   const x=side*.082*u,path=new T.CatmullRomCurve3([new T.Vector3(x,.10*u,back+.012),...[60,95,130,165,195].map(a=>skin(x,-.02*u,0,sin(a*Math.PI/180),cos(a*Math.PI/180),.006)),skin(x*.4,-.13*u,side,0,-.9,.006),skin(x*.4,-.16*u,side,0,.1,.006),new T.Vector3(side*.115*u,-.17*u,back+.02)])
   const strap=new T.Mesh(new T.TubeGeometry(path,48,.0125*u,7),trim);g.add(strap)
  }
  for(const m of shell)m.material.dispose()
  g.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true})
  // Bone axes differ from the axes of the body.
  const q=info.restWQ[k].clone().invert();g.quaternion.copy(q);bone.add(g)
 })
 return person
}
const words=[['POUR NOS','ÉCOLES'],['UN AIR','PLUS PUR'],['LA VILLE','À PIED'],['DES RUES','POUR TOUS']]
function print(n){
 const [a,b]=words[(n-1)%4],inks=[['#23333f','#a8301f'],['#1d5a34','#1b1d1e'],['#20376f','#b3391f'],['#222','#7a2466']][(n-1)%4]
 const map=texture((c,w,h)=>{
  c.fillStyle='#e9e2cf';c.fillRect(0,0,w,h)
  // Paint by hand: uneven strokes and a little dirt.
  let s=n*7919;const r=()=>(s=(s*16807)%2147483647)/2147483647
  c.textAlign='center'
  for(const [i,t] of [a,b].entries()){
   c.font='bold 92px "Comic Sans MS","Segoe Print",sans-serif'
   for(let k=0;k<5;k++){c.globalAlpha=.42;c.fillStyle=inks[i];c.save();c.translate(w/2+(r()-.5)*5,112+i*102+(r()-.5)*5);c.rotate((r()-.5)*.018);c.fillText(t,0,0,w-46);c.restore()}
  }
  c.globalAlpha=.05;c.fillStyle='#4a3b28';for(let k=0;k<160;k++)c.fillRect(r()*w,r()*h,r()*26,r()*3)
  c.globalAlpha=1
 })
 return new T.MeshStandardMaterial({map,roughness:.9})
}
const X=new T.Vector3(1,0,0)
export function board(person,n,holder){
 const post=new T.Group();holder.add(post)
 mesh(post,new T.CylinderGeometry(.014,.015,1.5,8),new T.MeshStandardMaterial({color:0x9a7a4c,roughness:.8}),0,.62,0)
 block(post,new T.MeshStandardMaterial({color:0xb89d72,roughness:.95}),0,1.30,-.020,.74,.48,.012,.003)
 const face=print(n);for(const s of [1,-1])mesh(post,new T.PlaneGeometry(.735,.475),face,0,1.30,-.020+s*.0072,0,s===1?0:Math.PI)
 post.traverse(o=>{if(o.isMesh)o.castShadow=true})
 const tilt=((n*37)%10-5)*.012,q=new T.Quaternion(),a=new T.Vector3(),b=new T.Vector3(),t=new T.Vector3()
 let WQ=null,WP=null
 person.userData.ready.then(()=>{person.userData.post=({list,info,S,plan})=>{
  const N=list.length,par=info.parent,ix=name=>list.findIndex(o=>o.name===name)
  WQ??=list.map(()=>new T.Quaternion());WP??=list.map(()=>new T.Vector3())
  const fk=(from=0)=>{for(let i=from;i<N;i++){const o=list[i],p=par[i];if(p<0){WQ[i].copy(o.quaternion);WP[i].copy(o.position)}else{WQ[i].copy(WQ[p]).multiply(o.quaternion);WP[i].copy(o.position).applyQuaternion(WQ[p]).add(WP[p])}}}
  fk()
  const chest=WP[ix('spine2')],k=S??1,sway=.022*sin((person.userData.beat??0))
  post.position.set(chest.x+.02,chest.y-.30*k,chest.z-.33*k);post.rotation.set(-.05,0,tilt+sway)
  const aim=(i,c,P)=>{a.copy(WP[c]).sub(WP[i]).normalize();b.copy(P).sub(WP[i]).normalize();q.setFromUnitVectors(a,b).multiply(WQ[i]);list[i].quaternion.copy(WQ[par[i]]).invert().multiply(q);fk(i)}
  for(const [side,h,x] of [['R',.30,.012],['L',.09,-.012]]){
   const A=ix('arm'+side),F=ix('fore'+side),H=ix('hand'+side)
   t.set(x,h*k,.075).applyEuler(post.rotation).add(post.position)
   const l1=WP[A].distanceTo(WP[F]),l2=WP[F].distanceTo(WP[H]),d=t.clone().sub(WP[A]),D=min(max(d.length(),abs(l1-l2)+.01),l1+l2-.005);d.normalize()
   const pole=new T.Vector3(side==='R'?.7:-.7,-1,.25);pole.addScaledVector(d,-pole.dot(d)).normalize()
   const w=acos(max(-1,min(1,(l1*l1+D*D-l2*l2)/(2*l1*D)))),elbow=WP[A].clone().addScaledVector(d,cos(w)*l1).addScaledVector(pole,sin(w)*l1),end=WP[A].clone().addScaledVector(d,D)
   aim(A,F,elbow);aim(F,H,end)
  }
 }})
 return person
}
// High-visibility vest of a road crew: the torso of the body mesh, 1.4 cm
// larger, on the same skeleton. The bands follow the height of the rest pose.
let lime=null
function limeCloth(){
 if(lime)return lime
 const map=texture((c,w,h)=>{
  c.clearRect(0,0,w,h);c.fillStyle='#c9e01c';c.beginPath()
  // Neck opening and arm holes.
  c.moveTo(0,h);c.lineTo(0,h*.42);c.bezierCurveTo(w*.13,h*.36,w*.17,h*.20,w*.145,0);c.lineTo(w*.36,0);c.quadraticCurveTo(w*.41,h*.15,w*.5,h*.20);c.quadraticCurveTo(w*.59,h*.15,w*.64,0);c.lineTo(w*.855,0);c.bezierCurveTo(w*.83,h*.20,w*.87,h*.36,w,h*.42);c.lineTo(w,h);c.closePath();c.fill()
  c.globalCompositeOperation='source-atop'
  c.fillStyle='#d9dcdc';for(const y of [.50,.74])c.fillRect(0,h*y,w,h*.085);for(const x of [.215,.715])c.fillRect(w*x,0,w*.085,h*.5)
  c.fillStyle='rgba(60,70,10,.35)';c.fillRect(w*.496,h*.18,w*.008,h);for(const y of [.50,.585,.74,.825])c.fillRect(0,h*y-1,w,2)
  c.globalCompositeOperation='source-over'
 })
 lime=new T.MeshStandardMaterial({map,roughness:.78,alphaTest:.5,side:T.DoubleSide,emissive:0xc9e01c,emissiveIntensity:.045,emissiveMap:map});lime.name='vest';return lime
}
const cuts=new Map()
export function vest(person){
 person.userData.ready.then(()=>{
  const {info}=person.userData,ix=n=>info.sk.bones.findIndex(b=>b.name===n),P=n=>info.restWP[ix(n)],reach=abs(P('armL').x-P('armR').x)/2,low=P('pelvis').y+.075,high=(P('armL').y+P('neck').y)/2+.075,mid=(P('armL').x+P('armR').x)/2
  const arms=new Set(info.sk.bones.map((b,i)=>/^(fore|hand|head|thigh|calf|foot|toe)/i.test(b.name)?i:-1)),parts=[]
  person.traverse(m=>{if(m.isSkinnedMesh&&m.userData.person&&!m.userData.hair)parts.push(m)})
  // Half the width of the trunk between hip and chest, without the arms.
  let wide=reach;{const m=parts[0],a=m.geometry.attributes;for(let i=0;i<a.position.count;i++){const y=a.position.getY(i),x=abs(a.position.getX(i)-mid);if(y<low+.08||y>P('armL').y-.10||x>.34)continue;let f=0;for(let k=0;k<4;k++){const b=a.skinIndex.getComponent(i,k);if(arms.has(b)||/^(arm|clav)/i.test(info.sk.bones[b].name))f+=a.skinWeight.getComponent(i,k)}if(f<.12)wide=max(wide,x)}}
  wide+=.03
  for(const m of parts){
   let g=cuts.get(m.geometry)
   if(!g){
    const a=m.geometry.attributes,n=a.position.count,pos=new Float32Array(n*3),uv=new Float32Array(n*2),ok=new Uint8Array(n),p=new T.Vector3(),q=new T.Vector3(),index=[]
    for(let i=0;i<n;i++){
     p.fromBufferAttribute(a.position,i);q.fromBufferAttribute(a.normal,i);let far=0
     for(let k=0;k<4;k++)if(arms.has(a.skinIndex.getComponent(i,k)))far+=a.skinWeight.getComponent(i,k)
     ok[i]=far<.7&&p.y>low-.06&&p.y<high+.08&&abs(p.x-mid)<wide+.08
     uv[i*2]=.5+(p.x-mid)/wide/2;uv[i*2+1]=(p.y-low)/(high-low)
     p.addScaledVector(q,.014);pos.set([p.x,p.y,p.z],i*3)
    }
    const src=m.geometry.index;for(let t=0;t<src.count;t+=3){const x=src.getX(t),y=src.getX(t+1),z=src.getX(t+2);if(ok[x]&&ok[y]&&ok[z])index.push(x,y,z)}
    g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('uv',new T.BufferAttribute(uv,2));for(const k of ['normal','skinIndex','skinWeight'])g.setAttribute(k,a[k]);g.setIndex(index);g.boundingSphere=m.geometry.boundingSphere;cuts.set(m.geometry,g)
   }
   const v=new T.SkinnedMesh(g,limeCloth());v.bind(m.skeleton,m.bindMatrix);v.castShadow=false;v.receiveShadow=true;v.userData.lod=m.userData.lod;v.name='vest';m.parent.add(v)
   v.onBeforeRender=()=>{};Object.defineProperty(v,'visible',{get:()=>m.visible,set(){}})
  }
 })
 return person
}
