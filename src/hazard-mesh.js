import {beacon} from './matrix-view.js'
import * as T from 'three'
import {mesh,block,mat,texture,contact} from './models.js'
import {walker} from './fleet.js'
import {eventMesh} from './event-mesh.js'

function placard(n){
 const words=[['POUR NOS','ÉCOLES'],['UN AIR','PLUS PUR'],['LA VILLE','À PIED'],['DES RUES','POUR TOUS']][n-1]
 const art=texture((c,w,h)=>{
  c.fillStyle='#efe5c8';c.fillRect(0,0,w,h)
  c.textAlign='center'
  for(const [i,t] of words.entries()){
   c.fillStyle=i?'#ac3223':'#243846';c.font='bold 86px sans-serif';c.fillText(t,w/2,104+i*99,w-40)
  }
  c.fillRect(30,221,w-60,7)
 })
 return new T.MeshStandardMaterial({map:art,roughness:.88})
}
export function marchWalker(A,p){
 const obj=walker(A.fleet,p.id)
 if(p.role==='child'){
  obj.scale.setScalar(.72)
  const bag=mat(0x28598e),zip=mat(0xd67a34)
  block(obj,bag,0,1.14,.186,.388,.473,.187,.066)
  block(obj,zip,0,1.061,.288,.336,.208,.063,.029)
  for(const x of [-.143,.143])block(obj,bag,x,1.38,.054,.047,.048,.317,.016)
  return obj
 }
 if(!p.placard)return obj
 const post=new T.Group()
 post.position.set(.248,.838,-.118)
 mesh(post,new T.CylinderGeometry(.017,.018,1.42,8),mat(0x987044),0,.579,0)
 const face=placard(p.placard)
 block(post,mat(0xcfbc91),-.21,1.344,0,.68,.358,.019,.005)
 for(const sign of [-1,1])mesh(post,new T.PlaneGeometry(.678,.355),face,-.21,1.344,sign*.011,0,sign===1?0:Math.PI)
 obj.add(post)
 const step=obj.userData.step
 obj.userData.step=(p,ground)=>{
  step(p,ground)
  post.rotation.z=.049*Math.sin(p.stride)*p.walk
  post.rotation.y=.96+.062*Math.cos(p.stride*.5)
 }
 return obj
}
export function hazardMesh(A,a){
 if(a.kind==='beacon')return beacon(a)
 if(a.kind==='fox'||a.kind==='carton'||a.kind==='triangle')return eventMesh(A,a)
 const obj=new T.Group(),body=new T.Group()
 obj.add(body)
 const cylinder=(r,len,color,x=0,z=0,axis=false)=>{
  const part=mesh(body,new T.CylinderGeometry(r,r,len,36),mat(color,.7),x,0,z)
  if(axis)part.rotation.z=Math.PI/2
  else part.rotation.x=Math.PI/2
  return part
 }
 if(a.kind==='cone'){
  // Traffic cone after EN 13422: rubber foot, orange body, two white sleeves.
  const orange=mat(0xd9531a,.62),white=mat(0xe9e8e2,.45),foot=mat(0x1d1d1f,.92),r=y=>.142-.118*(y-.05)/.70
  block(body,foot,0,.024,0,.40,.048,.40,.012)
  for(const [lo,hi,m] of [[.05,.24,orange],[.24,.38,white],[.38,.50,orange],[.50,.61,white],[.61,.75,orange]])mesh(body,new T.CylinderGeometry(r(hi),r(lo),hi-lo,28,1,m!==orange||hi<.75),m,0,(lo+hi)/2,0)
  return obj
 }
 if(a.kind==='chicane'){
  for(const {geometry,material} of A.fleet.barrier)mesh(body,geometry,material.clone(),0,0,0,0,Math.PI/2)
  if(a.id%10===0||a.id%10===9){
   block(body,mat(0x2a2926),0,1.105,0,.105,1.36,.097)
   block(body,mat(0xfbefe0),0,1.382,0,.406,1.107,.046,.017)
   for(let j=0;j<3;j++)block(body,mat(0xb42610),0,1.048+.34*j,0,.402,.17,.055,.003,0,0,-Math.sign(a.d)*.43)
   mesh(body,new T.CylinderGeometry(.097,.107,.194,16),mat(0xf39c19),0,2.025,0)
  }
  return obj
 }
 if(a.kind==='football'){
  body.position.y=.109
  mesh(body,new T.SphereGeometry(.109,32,22),mat(0xece6d4))
  const panel=new T.CircleGeometry(.032,5)
  for(const x of [-1,1])for(const y of [-1,1])for(let i=0;i<3;i++){
   const vec=new T.Vector3(...[0,x,y*1.618,0,x].slice(i,i+3)).normalize()
   const o=mesh(body,panel,mat(0x253148))
   o.position.copy(vec).multiplyScalar(.1094);o.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),vec)
  }
 }else if(a.kind==='roll'){
  body.position.y=.345
  cylinder(.345,1.66,0xe39729)
  for(const side of [-1,1]){
   cylinder(.35,.087,0x353330,0,side*.588)
   cylinder(.338,.012,0xc0ad83,0,side*.832)
   cylinder(.091,.018,0x3c3028,0,side*.835)
   for(let i=1;i<=6;i++)mesh(body,new T.TorusGeometry(.098+.037*i,.006,5,40),mat(0xa29271),0,0,.84*side)
  }
 }else{
  body.position.y=.393
  cylinder(.37,.239,0x1c1c1d,0,0,true)
  for(let i=-2;i<=2;i++)cylinder(.393,.042,0x2c2927,i*.048,0,true)
  cylinder(.256,.245,0x97918a,0,0,true)
  cylinder(.094,.255,0x484441,0,0,true)
  for(let j=0;j<8;j++)cylinder(.042,.251,0x20201f,0,.171*Math.sin(j*Math.PI/4),true).position.y=.171*Math.cos(j*Math.PI/4)
 }
 const shade=contact(obj,0,0,a.kind==='football'?.45:1.04,a.kind==='roll'?2.16:.92)
 shade.material=shade.material.clone()
 obj.userData.update=a=>{
  if(a.kind==='wheel')body.rotation.x=a.spin
  else body.rotation.z=-a.spin
  shade.material.opacity=.6*Math.exp(-4*a.ground)
  shade.position.y=.017-a.ground
 }
 return obj
}
