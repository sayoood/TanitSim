import * as T from 'three'
import {hub,end,zc} from './round.js'
import {random} from './sim.js'

// A low clipped hedge with shoots and cupped flowers. The existing atlas
// supplies leaf colour inside each crown. It does not define the silhouette.
export function crown(kind){
 const rand=random(889+kind),bush=kind>2
 const {sin,cos,sqrt,PI}=Math,tau=2*PI
 const positions=[],colors=[],uv=[]
 const color=new T.Color(),origin=new T.Vector3()
 function tri(a,b,c,shade,base=false){
  for(const p of [a,b,c]){
   positions.push(p.x,p.y,p.z)
   const light=.56+.72*Math.min(1,p.y*1.63)
   colors.push(shade.r*light,shade.g*light,shade.b*light)
   if(base)uv.push(1,0)
   else uv.push(-1,0)
  }
 }
 function at(t,e,r=1){
  const k=.48*e*r*(1+.074*sin(t*5)+.063*sin(t*8))
  return new T.Vector3(k*cos(t),(.518-.365*e*e+.037*cos(6*t)*e+(bush?.066*sin(5*t)*e:0))*r,.916*k*sin(t))
 }
 const rings=[0,.48,.84,1,.76]
 const segments=15
 for(let i=0;i<segments;i++){
  const t=tau*i/segments,u=tau*(i+1)/segments
  for(let j=1;j<rings.length;j++){
   const a=at(t,rings[j-1]),b=at(u,rings[j-1]),c=at(t,rings[j]),d=at(u,rings[j])
   if(j===rings.length-1)c.y=d.y=-.095
   color.setRGB(.82,.93,.8)
   if(j>1)tri(a,b,c,color,true)
   tri(c,b,d,color,true)
  }
 }
 for(let i=0;i<(bush?142:92);i++){
  const t=i*2.39996323,e=sqrt(rand())*1.02
  const p=at(t,e),v=new T.Vector3(cos(t),0,sin(t)),w=new T.Vector3(-sin(t),0,cos(t))
  const peak=p.clone().addScaledVector(v,.035*e)
  peak.y+=(.02+rand()*.07)*(bush?.49:1)
  const base=p.clone().lerp(origin,bush?.086:.14)
  for(const side of [-1,1]){
   const tip=peak.clone().addScaledVector(w,side*(.033+rand()*.048))
   const m=base.clone().lerp(tip,.53)
   m.y+=.017
   color.set(kind?0x536829:0x64752d).multiplyScalar(.52+rand()*.71)
   const width=bush?.016:.024
   const left=m.clone().addScaledVector(v,width),right=m.clone().addScaledVector(v,-width)
   tri(base,left,tip,color);tri(base,tip,right,color)
  }
  if(!kind||kind>2||i%4)continue
  const scale=.017+rand()*.019
  color.set(kind===2?0xb42e39:0xe9dabc).multiplyScalar(.72+.62*rand())
  const cup=peak.clone()
  for(let j=0;j<6;j++){
   const a=t+tau*j/6,b=a+tau/6
   const petal=q=>new T.Vector3(cup.x+scale*cos(q),cup.y+scale*(.47-.43*cos(t-q)),cup.z+scale*sin(q))
   tri(cup,petal(b),petal(a),color)
  }
 }
 const g=new T.BufferGeometry()
 for(const [name,values,n] of [['position',positions,3],['color',colors,3],['uv',uv,2]])g.setAttribute(name,new T.Float32BufferAttribute(values,n))
 g.computeVertexNormals();g.computeBoundingBox()
 return g
}

// Allow space for the outermost leaf tip under every rotation. The
// planting side of the border is 1.704 m inside the drivable boundary.
export function plantPosition(cx,p,width){
 const dx=p.x-cx,dz=p.z-zc,r=Math.hypot(dx,dz)
 const limit=(cx?end:hub).inner-1.752-.352*width
 const scale=Math.min(1,limit/Math.max(r,.01))
 return {x:cx+scale*dx,z:zc+scale*dz}
}
export function beds(parent,A,illuminance){
 const batches=new Map(),hedges=[]
 function bush(p,w,h,a){
  // Two overlapping, asymmetric crowns with their roots under the field.
  for(const side of [-1,1]){
   const k=side>0?.69:.96,span=w*(side>0?.61:.75)
   const matrix=new T.Matrix4().makeRotationY(a+side*1.4)
   const dx=side*w*.186
   matrix.scale(new T.Vector3(span,h*k*1.21,span*.92))
   matrix.setPosition(p.x+dx*Math.sin(a),-.13,p.z+dx*Math.cos(a))
   hedges.push(matrix)
   const kind=side>0?3:4
   if(!batches.has(kind))batches.set(kind,{k:kind,items:[]})
   batches.get(kind).items.push(matrix)
  }
 }
 const m=new T.MeshLambertMaterial({vertexColors:true,map:A.planting,side:T.DoubleSide})
 m.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec3 crownPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ncrownPoint=position;')
  shader.fragmentShader='varying vec3 crownPoint;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   // Project across the three principal planes to keep texels square
   // along the vertical skirt of the crown as well as over its top.
   vec3 local=vec3(crownPoint.xz,crownPoint.y-.25)*.362;
   vec3 weights=abs(cross(dFdx(local),dFdy(local)));
   weights/=max(dot(weights,vec3(1.)),.0000001);
   vec2 tile=vec2(.244,.714);
   vec3 crownColor=texture2D(map,tile+local.yz).rgb*weights.x
                  +texture2D(map,tile+local.xz).rgb*weights.y
                  +texture2D(map,tile+local.xy).rgb*weights.z;
   diffuseColor.rgb*=mix(vec3(1.),.012+1.12*crownColor,step(0.,vMapUv.x));
  `).replace('#include <color_fragment>',`
   #include <color_fragment>
   float grain=clamp(.17+7.86*crownColor.g,.11,1.);
   float drift=smoothstep(.04,.82,settledSnow)*smoothstep(-.13,.37,crownPoint.y+grain*.19-.034);
   float tint=pickLight(cellXZ);
   diffuseColor.rgb*=mix(vec3(.82,.92,.78),vec3(1.34,1.18,1.11),tint);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.69,.76,.82)*(.53+.5*grain),drift*(.66+.34*grain));
  `)
 }
 illuminance.affect(m,'crown107')
 function plant(cx,p,y,w,h,k,a){
  const key=cx+'/'+k
  if(!batches.has(key))batches.set(key,{k,items:[]})
  const matrix=new T.Matrix4().makeRotationY(a)
  const spot=plantPosition(cx,p,w)
  matrix.scale(new T.Vector3(w*.54,h*1.14,w*.56)).setPosition(spot.x,y-.039,spot.z)
  batches.get(key).items.push(matrix)
 }
 function finish(contact){
  if(hedges.length)groundShade(hedges,parent,contact)
  const variants=[0,1,2,3,4].map(crown)
  for(const {k,items} of batches.values()){
   const bed=new T.InstancedMesh(variants[k],m,items.length)
   bed.name=k>2?'Orchard boundary shrubs':'Orchard flower bed'
   items.forEach((v,i)=>bed.setMatrixAt(i,v))
   bed.castShadow=bed.receiveShadow=true
   parent.add(bed)
  }
  batches.clear()
 }
 return {plant,bush,finish}
}


function groundShade(poses,parent,contact){
 const soft=contact.clone()
 soft.opacity=.24
 const shade=new T.InstancedMesh(new T.PlaneGeometry().rotateX(-Math.PI/2),soft,poses.length)
 shade.name='Orchard root shade'
 poses.forEach((v,i)=>{
  const matrix=v.clone().scale(new T.Vector3(1.53,1,1.46))
  matrix.elements[13]=-.114
  shade.setMatrixAt(i,matrix)
 })
 parent.add(shade)
}
