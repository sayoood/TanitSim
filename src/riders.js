// Riders and Euro NCAP targets on top of people.js. rider(kind,id) and target(kind) return Groups with the same
// userData.step(actor,foot) contract. Actor: v, lean (rad, + leans right), pedal (crank angle, rad), steer (rad),
// h/d/s are placed by the caller as for walkers. Vehicles are the files of docs/notes-111/nature-assets.md.
import * as T from 'three'
import {GLTFLoader} from '../vendor/GLTFLoader.js'
import {contact} from './models.js'
import {crowd,castFor} from './people.js'
import {byKey,cast} from './people-cast.js'
import {bones as BONES} from './people-clips.js'
const {PI,sin,cos,atan2,sqrt,max,min,acos}=Math
const frames=[0xb3202a,0x1d4f91,0x14161a,0xe7e7e1,0x2f7d4f,0xe6a21a]
// Photographic two-wheelers (docs/notes-111/moto-assets.md). The files hold named nodes for the wheels, the steering head,
// the crank and the pedals, and the empties seat, grip_l, grip_r, peg_l, peg_r that place the rider.
const FILES={city:'bike-city',race:'bike-race',moto:'moto-naked',sport:'moto-sport',scooter:'moto-scooter',escooter:'moto-escooter'}
const files=new Map()
// The scans stand on their stands. Nobody rides like that: the parts of the stand are left out. [materials, box in metres: x, height, z]
const STAND={moto:[/chrome|black_plastic/,[-.145,.145],[-.02,.262],[.155,.335]],sport:[/^frame$/,[-.36,-.066],[-.02,.228],[-.036,.086]]}
function noStand(k,scene){
 const s=STAND[k];if(!s)return scene
 scene.updateMatrixWorld(true);const v=new T.Vector3()
 scene.traverse(o=>{
  if(!o.isMesh||!s[0].test(o.material.name)||/wheel|steering/.test(o.name+o.parent?.name))return
  const p=o.geometry.attributes.position,ix=o.geometry.index;if(!ix)return
  const inside=i=>{v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);return [v.x,v.y,v.z].every((c,j)=>c>s[j+1][0]&&c<s[j+1][1])},keep=[]
  for(let i=0;i<ix.count;i+=3){const t=[ix.getX(i),ix.getX(i+1),ix.getX(i+2)];if(!t.every(inside))keep.push(...t)}
  if(keep.length<ix.count){o.geometry=o.geometry.clone();o.geometry.setIndex(keep)}
 })
 return scene
}
const vehicle=k=>{let p=files.get(k);if(!p)files.set(k,p=new GLTFLoader().loadAsync('public/'+FILES[k]+'.glb').then(g=>noStand(k,g.scene)));return p}
// Another colour for the painted parts of a scanned motorcycle: strong colours change, metal, rubber and lamps stay.
const coats=[null,[.02,.09,.42],[.030,.031,.034],[.56,.56,.54],[.03,.20,.07],[.62,.20,.015]],coated=new Map()
function coat(m,i){
 const c=coats[i];if(!c||/light|glass|chrome|tire|tyre|rotor|brake/i.test(m.name))return m
 const key=m.uuid+i;if(!coated.has(key)){
  // The hook of the original is not taken over: once such a motorcycle has been drawn it holds the lamp light, and the copy gets that itself.
  const o=m.clone();o.onBeforeCompile=s=>{s.fragmentShader=s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
   {float hi=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)),lo=min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(${c.map(v=>v.toFixed(3))})*(.35+1.3*hi),smoothstep(.62,.86,(hi-lo)/max(hi,.02))*smoothstep(.05,.14,hi));}`)}
  o.customProgramCacheKey=()=>'coat'+i;coated.set(key,o)
 }
 return coated.get(key)
}
const tints=new Map()
function paint(material,color){
 const key=material.uuid+color;let m=tints.get(key);if(!m){m=material.clone();m.color.setHex(color);tints.set(key,m)}
 return m
}
async function build(k,color,look=0){
 const g=(await vehicle(k)).clone(true),n=x=>g.getObjectByName(x)
 g.traverse(o=>{if(!o.isMesh)return;o.castShadow=true;if(o.material.name==='frame'&&color!=null)o.material=paint(o.material,color);if(look)o.material=coat(o.material,look)})
 g.updateMatrixWorld(true)
 // rider anchors straight from the empties, in vehicle metres (rear +Z, front -Z)
 const at=x=>{const e=n(x);return e?e.getWorldPosition(new T.Vector3()).toArray():null}
 return {g,wr:n('wheel_rear'),wf:n('wheel_front'),steer:n('steering'),crank:n('crank'),pedals:['pedal_l','pedal_r'].map(n).filter(Boolean),
  pts:{seat:at('seat'),L:at('grip_l'),R:at('grip_r'),pl:at('peg_l'),pr:at('peg_r')}}
}
// Seat, grips and foot rests of each vehicle in metres. Motorised forms carry a fallback that is replaced by the empties
// of the file once it has arrived (seat: pelvis target = seat point + pelvis offset, feet: peg + sole offset).
const SEAT={
 city:{BB:[0,.29,.12],r:.17,lean:.30,headUp:.18,pelvis:()=>[0,.98,.30],hands:s=>[s*.3,1.07,-.10]},
 race:{BB:[0,.27,.11],r:.1725,lean:.80,headUp:.5,pelvis:()=>[0,.84,.225],hands:s=>[s*.21,.72,-.32]},
 moto:{lean:.42,headUp:.3,pelvis:[0,-.03,0],sole:.09,pitch:-.1,at:{seat:[0,.93,.38],L:[-.30,1.05,-.26],R:[.30,1.05,-.26],pl:[-.23,.30,.18],pr:[.23,.30,.18]}},
 sport:{lean:.75,headUp:.55,pelvis:[0,-.03,0],sole:.09,pitch:-.1,at:{seat:[0,.80,.30],L:[-.355,.83,-.365],R:[.225,.83,-.355],pl:[-.22,.38,.28],pr:[.22,.38,.28]}},
 scooter:{lean:.10,headUp:.05,pelvis:[0,-.03,0],sole:.09,pitch:0,at:{seat:[0,.83,.30],L:[-.30,.955,-.18],R:[.30,.955,-.18],pl:[-.17,.27,-.12],pr:[.17,.27,-.12]}},
 escooter:{lean:.08,headUp:.04,pelvis:[0,-.03,0],sole:.09,pitch:0,at:{seat:[0,.80,.20],L:[-.30,.98,-.40],R:[.30,.98,-.40],pl:[-.16,.25,-.15],pr:[.16,.25,-.15]}}
}
// ---- IK on the 28-bone skeleton in rig space
const v1=new T.Vector3(),v2=new T.Vector3(),q1=new T.Quaternion(),q2=new T.Quaternion(),qa=new T.Quaternion()
function fkAll(list,parent,WQ,WP,pelvisPos){
 for(let b=0;b<list.length;b++){
  const bn=list[b],p=parent[b]
  if(p<0){WQ[b].copy(bn.quaternion);WP[b].copy(bn.position)}
  else{WQ[b].copy(WQ[p]).multiply(bn.quaternion);WP[b].copy(bn.position).applyQuaternion(WQ[p]).add(WP[p])}
 }
}
function fkFrom(list,parent,WQ,WP,from){
 for(let b=from;b<list.length;b++){const p=parent[b];if(p<0)continue
  WQ[b].copy(WQ[p]).multiply(list[b].quaternion);WP[b].copy(list[b].position).applyQuaternion(WQ[p]).add(WP[p])}
}
// aim bone a so that its child c lies at point P (keeps bone twist from the current pose)
function aim(list,parent,WQ,WP,a,c,P){
 v1.copy(WP[c]).sub(WP[a]).normalize();v2.copy(P).sub(WP[a]).normalize()
 q1.setFromUnitVectors(v1,v2);qa.copy(q1).multiply(WQ[a])
 const p=parent[a];q2.copy(p<0?new T.Quaternion():WQ[p]).invert().multiply(qa);list[a].quaternion.copy(q2)
 WQ[a].copy(qa)
}
function twoBone(list,parent,WQ,WP,a,b,c,target,pole,len1,len2){
 const A=WP[a],d=v1.copy(target).sub(A),dist=min(max(d.length(),Math.abs(len1-len2)+1e-3),len1+len2-1e-3)
 d.normalize()
 const cosA=(len1*len1+dist*dist-len2*len2)/(2*len1*dist),ang=acos(max(-1,min(1,cosA)))
 // knee: in the plane of d and the pole
 const side=new T.Vector3().copy(pole).addScaledVector(d,-pole.dot(d)).normalize()
 const knee=new T.Vector3().copy(A).addScaledVector(d,cos(ang)*len1).addScaledVector(side,sin(ang)*len1)
 aim(list,parent,WQ,WP,a,b,knee);fkFrom(list,parent,WQ,WP,a)
 const T2=new T.Vector3().copy(A).addScaledVector(d,dist)
 aim(list,parent,WQ,WP,b,c,target.clone().sub(WP[b]).normalize().multiplyScalar(len2).add(WP[b]));fkFrom(list,parent,WQ,WP,b)
}
const cr=crowd()
export const people=cr
function rigger(p,tmpl){
 // returns an object that poses the person on a vehicle in vehicle-local metres
 const ud=p.userData,I=()=>ud.info,idxOf=n=>I().sk.bones.findIndex(b=>b.name===n)
 const WQ=Array.from({length:28},()=>new T.Quaternion()),WP=Array.from({length:28},()=>new T.Vector3())
 return {WQ,WP,idxOf}
}
const NAMES=['pelvis','spine','spine1','spine2','neck','head','clavL','armL','foreL','handL','thumbL','idxL','fingL','clavR','armR','foreR','handR','thumbR','idxR','fingR','thighL','calfL','footL','toeL','thighR','calfR','footR','toeR']
export {pose as ride}
/** A walking person goes under something low: a.duckTo is the free height above the feet (0: nothing there). Hips and knees bend only as much as needed; the feet stay where the walk puts them. */
export function duck(p,a){
 const ud=p.userData;ud.duckFor=a;if(ud.duckPost)return
 const X=new T.Vector3(1,0,0),turn=new T.Quaternion(),was=[],feet={L:new T.Vector3(),R:new T.Vector3()},flat={L:new T.Quaternion(),R:new T.Quaternion()},WQ=[],WP=[],arms={L:new T.Quaternion(),R:new T.Quaternion()},from=new T.Vector3();let ix=null
 ud.post=ud.duckPost=({list,info,S})=>{
  const low=ud.duckFor.duckTo;if(!low)return
  if(!ix){ix={};list.forEach((b,i)=>{ix[b.name]=i;WQ.push(new T.Quaternion());WP.push(new T.Vector3());was.push(new T.Quaternion())})}
  const par=info.parent,pel=list[ix.pelvis],TOP=.215;fkAll(list,par,WQ,WP);if(WP[ix.head].y+TOP<=low)return
  list.forEach((b,i)=>was[i].copy(b.quaternion));from.copy(pel.position);for(const s of ['L','R']){feet[s].copy(WP[ix['foot'+s]]);flat[s].copy(WQ[ix['foot'+s]]);arms[s].copy(WQ[ix['arm'+s]])}
  const local=(b,q)=>{list[b].quaternion.copy(WQ[par[b]]).invert().multiply(q);fkFrom(list,par,WQ,WP,b)},tilt=(n,x)=>{const b=ix[n];turn.setFromAxisAngle(X,x);local(b,turn.multiply(WQ[b]).clone())}
  const bend=q=>{const lean=1.12*q;list.forEach((b,i)=>b.quaternion.copy(was[i]));pel.position.set(from.x,from.y-.30*S*q,from.z+.20*sin(lean));pel.quaternion.premultiply(turn.setFromAxisAngle(X,-lean*.62));fkAll(list,par,WQ,WP);tilt('spine1',-lean*.38);tilt('neck',lean*.5);return WP[ix.head].y+TOP}
  let lo=0,hi=1;if(bend(1)<low){for(let i=0;i<7;i++){const q=(lo+hi)/2;if(bend(q)>low)lo=q;else hi=q}bend(hi)}
  for(const s of ['L','R']){
   turn.setFromAxisAngle(X,-.25*hi);local(ix['arm'+s],turn.multiply(arms[s]).clone())
   const th=ix['thigh'+s],ca=ix['calf'+s],fo=ix['foot'+s];twoBone(list,par,WQ,WP,th,ca,fo,feet[s],new T.Vector3(s==='L'?-.12:.12,0,-1),WP[th].distanceTo(WP[ca]),WP[ca].distanceTo(WP[fo]));local(fo,flat[s])
  }
 }
}
function pose(p,spec){
 // spec: {pelvis:[x,y,z], lean, hands:[L,R], feet:[L,R], kneeOut, headUp}
 const ud=p.userData
 ud.post=({list,info,S})=>{
  const a=spec._a??{}
  const idx=n=>info.sk.bones.findIndex(b=>b.name===n)
  const par=info.parent,N=list.length
  const names=list.map(b=>b.name)
  const ix=n=>names.indexOf(n)
  const WQ=ud._WQ??(ud._WQ=list.map(()=>new T.Quaternion())),WP=ud._WP??(ud._WP=list.map(()=>new T.Vector3()))
  list[ix('pelvis')].position.set(spec.pelvis[0]*1,spec.pelvis[1],spec.pelvis[2])
  // pitch the trunk forward about world x (rig x is right)
  const lean=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-spec.lean)
  const pel=list[ix('pelvis')];pel.quaternion.copy(info.rest[ix('pelvis')])
  // world rest of pelvis then rotate in world: local = parentRot^-1(identity) * lean * restWorld
  pel.quaternion.premultiply(lean)
  const sp=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),spec.spineBend??0)
  for(const n of['spine','spine1','spine2']){const b=list[ix(n)];b.quaternion.copy(info.rest[ix(n)]);}
  const tilt=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),a.lean??0)
  fkAll(list,par,WQ,WP)
  if(spec.headUp){const b=ix('spine2'),r=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),spec.headUp);qa.copy(r).multiply(WQ[b]);list[b].quaternion.copy(WQ[par[b]].clone().invert().multiply(qa));fkFrom(list,par,WQ,WP,b)}
  {const b=ix('neck'),r=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),spec.lean*.55);qa.copy(r).multiply(WQ[b]);list[b].quaternion.copy(WQ[par[b]].clone().invert().multiply(qa));fkFrom(list,par,WQ,WP,b)}
  const L=(n1,n2)=>info.restWP[ix(n1)].distanceTo(info.restWP[ix(n2)])*1
  const lenOf=(n1,n2)=>WP[ix(n1)].distanceTo(WP[ix(n2)])
  for(const side of['L','R']){
   const s=side==='L'?0:1
   const th=ix('thigh'+side),ca=ix('calf'+side),fo=ix('foot'+side)
   const l1=lenOf('thigh'+side,'calf'+side),l2=lenOf('calf'+side,'foot'+side)
   const tgt=new T.Vector3(...(spec.feet(side,a,S)))
   twoBone(list,par,WQ,WP,th,ca,fo,tgt,new T.Vector3(side==='L'?-.15:.15,0,-1),l1,l2)
   // flat foot
   const fq=info.restWQ[fo].clone().premultiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),spec.footPitch?.(side,a)??0))
   list[fo].quaternion.copy(WQ[ca].clone().invert().multiply(fq));WQ[fo].copy(fq);fkFrom(list,par,WQ,WP,fo)
   const sh=ix('arm'+side),el=ix('fore'+side),ha=ix('hand'+side)
   const a1=lenOf('arm'+side,'fore'+side),a2=lenOf('fore'+side,'hand'+side)
   // The palm lies on the grip: wrist behind it, fingers closed around it.
   const way=new T.Vector3(0,...(spec.reach??[-.36,-.93])).normalize(),htgt=new T.Vector3(...(spec.hands(side,a,S))).addScaledVector(way,-.082);htgt.y+=.022
   twoBone(list,par,WQ,WP,sh,el,ha,htgt,new T.Vector3(side==='L'?-.8:.8,-.5,.6),a1,a2)
   const fi=ix('fing'+side),tb=ix('thumb'+side),set=(b,q)=>{list[b].quaternion.copy(WQ[par[b]].clone().invert().multiply(q));fkFrom(list,par,WQ,WP,b)}
   if(fi>=0&&tb>=0){
    set(ha,new T.Quaternion().setFromUnitVectors(WP[fi].clone().sub(WP[ha]).normalize(),way).multiply(WQ[ha]))
    const flat=v=>v.addScaledVector(way,-v.dot(way)).normalize(),t=flat(WP[tb].clone().sub(WP[ha])),want=flat(new T.Vector3(side==='L'?1:-1,-.25,0))
    set(ha,new T.Quaternion().setFromAxisAngle(way,Math.atan2(t.clone().cross(want).dot(way),t.dot(want))).multiply(WQ[ha]))
    for(const n of ['idx','fing']){const b=ix(n+side);if(b>=0)set(b,new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-1.15).multiply(WQ[b]))}
   }
  }
 }
}
// Helmets: helmet-bike.glb (road helmet) and helmet-moto.glb (full face, dark visor), origin at the centre of the head, front -Z.
// Loaded once, the shell material 'frame' is tinted per helmet. The person's hair meshes are switched off by a hidden material
// (people.js owns their visibility), otherwise the hair pokes through the shell.
const hfiles=new Map(),hidden=new T.MeshBasicMaterial({visible:false})
const helmetFile=full=>{const k=full?'helmet-moto':'helmet-bike';let p=hfiles.get(k);if(!p)hfiles.set(k,p=new GLTFLoader().loadAsync('public/'+k+'.glb').then(g=>g.scene));return p}
const HEAD=[0,.075,-.005]
// Hair and caps that belong to the body scan are pressed into the shell.
const tucked=new Map()
function tuck(m,hi,full){
 const key=m.geometry.uuid+full;let g=tucked.get(key)
 if(!g){
  const at=new T.Matrix4().multiplyMatrices(new T.Matrix4().copy(m.skeleton.boneInverses[hi]),m.bindMatrix).invert(),c=new T.Vector3().setFromMatrixPosition(at).add(new T.Vector3(...HEAD))
  const src=m.geometry.getAttribute('position'),out=new Float32Array(src.count*3),v=new T.Vector3(),R=full?[.080,.120,.098]:[.082,.100,.100],low=full?-.12:.02
  for(let i=0;i<src.count;i++){
   v.fromBufferAttribute(src,i);const x=v.x-c.x,y=v.y-c.y,z=v.z-c.z
   if(y>low&&Math.abs(x)<.4){const r=Math.hypot(x/R[0],Math.max(0,y)/R[1],z/R[2]),k=r>1?1+(1/r-1)*Math.min(1,(y-low)/.03):1;v.set(c.x+x*k,c.y+(y>0?y*k:y),c.z+z*k)}
   v.toArray(out,i*3)
  }
  g=new T.BufferGeometry();for(const [n,a] of Object.entries(m.geometry.attributes))g.setAttribute(n,a);g.setAttribute('position',new T.BufferAttribute(out,3));g.setIndex(m.geometry.index);for(const p of m.geometry.groups)g.addGroup(p.start,p.count,p.materialIndex);g.boundingBox=m.geometry.boundingBox;g.boundingSphere=m.geometry.boundingSphere;tucked.set(key,g)
 }
 m.geometry=g
}
export function helmet(p,color=0x16181c,full=true){
 const ud=p.userData
 return Promise.all([ud.ready,helmetFile(full)]).then(([,src])=>{
  const info=ud.info,hi=BONES.indexOf('head')
  const headBone=p.getObjectByName('head'),g=src.clone(true)
  g.traverse(o=>{if(!o.isMesh)return;o.castShadow=true;if(o.material.name==='frame')o.material=paint(o.material,color)})
  // hair off under a helmet
  ud.rig.traverse(m=>{if(!m.isSkinnedMesh)return;if(m.userData.hair){m.userData.hairMat??=m.material;m.material=hidden}else{const b=m.skeleton.bones.findIndex(b=>b.name==='head');if(b>=0)tuck(m,b,full)}})
  const holder=new T.Group(),rq=info.restWQ[hi].clone().invert()
  holder.quaternion.copy(rq)
  // the head bone's rest frame is rotated against the rig: the offset lives in rig axes
  holder.position.set(...HEAD).applyQuaternion(rq)
  const S=min(1.04,max(.92,ud.S??1));g.scale.setScalar(S)
  holder.add(g);headBone.add(holder)
 }).catch(e=>console.error('helmet',e))
}
export function rider(kind,id=0,opts={}){
 const motor=kind==='motorcycle'||kind==='scooter'
 const form=kind==='bicycle'?id%5===3&&!opts.dummy?'race':'city':kind==='motorcycle'?(opts.dummy?'moto':['moto','sport','moto','moto'][id%4]):(opts.region==='cn'&&id%4!==3?'escooter':'scooter')
 const seat=SEAT[form]
 const root=new T.Group(),veh=new T.Group();root.add(veh)
 const e=opts.person??castFor(id,0,opts.region??'eu')
 const pe=kind==='motorcycle'?cast.find(c=>c.key==='male-adult-08'):e.age<14?cast.find(c=>c.key==='male-adult-01'):e
 const person=cr.person(id,opts.dummy?cast.find(c=>c.key==='male-adult-01'):pe,{dummy:!!opts.dummy})
 root.add(person)
 let u=null
 const sign=side=>side==='R'?1:-1
 // anchors: fallback until the file has arrived, then the empties
 const pts=motor?{...seat.at}:null
 const off=(a,d)=>a?[a[0]+d[0],a[1]+d[1],a[2]+d[2]]:a
 const spec=motor?{pelvis:null,lean:seat.lean,headUp:seat.headUp,hands:side=>pts[side],
  feet:side=>off(pts[side==='L'?'pl':'pr'],[0,seat.sole,0]),footPitch:()=>seat.pitch}
  :{pelvis:null,lean:seat.lean,headUp:seat.headUp,hands:side=>seat.hands(sign(side)),
  feet:(side,a)=>{const s=sign(side),ph=a.pedal??0;return [s*.1,seat.BB[1]+sin(ph)*seat.r*s+.095,seat.BB[2]-cos(ph)*seat.r*s+.03]},
  footPitch:(side,a)=>-.15+.2*sin((a.pedal??0)+(side==='R'?0:PI))}
 const colour=kind==='bicycle'||form==='scooter'||form==='escooter'?frames[id%frames.length]:null
 const mounted=build(form,colour,kind==='motorcycle'&&!opts.dummy?(id*7+(id>>3))%coats.length:0).catch(()=>build(motor?'moto':'city',colour)).then(v=>{veh.add(v.g);u=v;if(motor)for(const k of Object.keys(pts))if(v.pts[k])pts[k]=v.pts[k]})
 const seated=Promise.all([person.userData.ready,mounted.catch(()=>0)]).then(()=>{
  const S=person.userData.S;spec.pelvis=motor?off(pts.seat,[seat.pelvis[0],seat.pelvis[1]-.1+.1*S,seat.pelvis[2]]):seat.pelvis(S);pose(person,spec)
  if(motor)return helmet(person,[0x15171b,0xd9d9d6,0x7d1a1c,0x1d4f91][id%4],true)
  if(id%3!==2)return helmet(person,[0xd9d9d6,0xd23a2a,0x1d4f91][id%3],false)
 })
 const ready=Promise.all([mounted,seated])
 const sh=contact(root,0,0,.9,2.1);sh.material=sh.material.clone();sh.material.opacity=.4
 root.userData={kind,form,person,vehicle:veh,ready,
  step(a,foot=0){
   const ph=a.pedal??0,wheelAng=(a.wheel??(kind==='bicycle'?ph*2.6:0))
   if(u){
    if(u.crank){u.crank.rotation.x=-ph;for(const p of u.pedals)p.rotation.x=ph}
    if(u.wr)u.wr.rotation.x=-wheelAng;if(u.wf)u.wf.rotation.x=-wheelAng;if(u.steer)u.steer.rotation.y=(a.steer??0)
   }
   veh.rotation.z=a.lean??0;person.rotation.z=a.lean??0
   // the person only needs a neutral clip pose; the post hook overrides the limbs
   if(person.userData.step)person.userData.step({id,v:0,t:0,mode:'wait',pedal:ph,lean:a.lean},0)
   return true
  },
  lod(d){person.userData.lod(d)}}
 // feed pedal into hook through actor: the hook reads from the last step argument
 const prev=person.userData.step
 person.userData.step=(act,f)=>{ if(person.userData.post)spec._a=act;return prev(act,f)}
 return root
}
// ---- Euro NCAP targets: articulated dummies on a flat black platform
export function target(kind){
 const root=new T.Group()
 const plat=new T.Mesh(new T.BoxGeometry(kind==='EPTc'?.5:.6,.04,kind==='EPTc'?1.4:1.9),new T.MeshStandardMaterial({color:0x08090a,roughness:.7}))
 plat.position.y=.02;plat.castShadow=plat.receiveShadow=true
 if(kind==='EBT'||kind==='EMT'){
  const r=rider(kind==='EBT'?'bicycle':'motorcycle',7,{dummy:true})
  root.add(r);root.userData={kind,rider:r,ready:r.userData.ready,step:(a,f)=>r.userData.step(a,f),lod:d=>r.userData.lod(d)}
  return root
 }
 const child=kind==='EPTc',e=cast.find(c=>c.key===(child?'male-child-01':'male-adult-01'))
 const p=cr.person(900,e,{dummy:true})
 const sc=child?1.15/e.height:1.78/e.height;p.scale.setScalar(sc)
 p.position.y=.04;root.add(plat,p)
 root.userData={kind,person:p,ready:p.userData.ready,
  step(a,foot=0){return p.userData.step({...a,mode:'walk',style:'dummy',id:900,walk:a.v>.05?1:0},foot)},lod:d=>p.userData.lod(d)}
 return root
}
