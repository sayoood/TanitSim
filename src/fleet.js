import * as T from 'three'
import {orderPropMaterials} from './prop-order.js'
import {mountWheels} from './rolling-wheels.js'
import {GLTFLoader} from '../vendor/GLTFLoader.js'
import {contact,mesh,texture} from './models.js'

import {footPose,bindLegs} from './footfall.js'
import {vehicles,extras,kindIndex} from './catalog.js'
const siteModels={
 'land-surveyor':[.58,1.836,.5],'female-construction-worker':[.622,1.71,.32],
 'european-house':[10.38,9.81,10.33],'red-brick-cottage':[6.97,7.19,6.17],
 'old-farmhouse':[12.5,8.52,6.8],'italian-stone-farmhouse':[12.6,10.7,8.43],
 'mini-excavator':[1.81,2.52,3.8],'city-transit-bus':[2.53,3.18,10.83]
}
const props=['barrier','cabinet','fence','grass','hedge','hydrant','lamp','planter','power','rock']
const common=new Map()
// Photographic finish: linear reflectances and shares of European
// registrations. The light scans carry neutral paint and take any colour.
const finishes=[[20,.013,.013,.015],[15,.052,.055,.060],[8,.105,.108,.112],[7,.20,.205,.21],[9,.40,.41,.42],[19,.74,.74,.72],
 [7,.014,.026,.066],[4,.030,.085,.21],[5,.27,.014,.013],[2,.020,.045,.032],[2,.25,.205,.145],[1,.33,.40,.040]]
export function finish(id){
 const total=finishes.reduce((n,f)=>n+f[0],0)
 let k=((id*7919+104729)%9973)/9973*total
 return finishes.find(f=>(k-=f[0])<0)??finishes[0]
}
const tones=[0xffffff,0x8999a8,0xebd2bb,0xb7cbca,0xd95643,0x425d77,0xe4ddca,0x8c9295,0xaab5c2,0xffffff]
const {sin,cos,PI}=Math
function standardize(scene,width,height,depth,flip=true){
 scene.updateMatrixWorld(true)
 const box=new T.Box3().setFromObject(scene)
 const size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3())
 const group=new T.Group()
 const matrix=new T.Matrix4().makeScale(width?width/size.x:height/size.y,height/size.y,depth?depth/size.z:height/size.y)
 matrix.multiply(new T.Matrix4().makeRotationY(flip?PI:0))
 matrix.multiply(new T.Matrix4().makeTranslation(-center.x,-box.min.y,-center.z))
 scene.traverse(o=>{
  if(!o.isMesh)return
  const g=o.geometry.clone().applyMatrix4(o.matrixWorld).applyMatrix4(matrix)
  g.computeBoundingSphere();g.computeBoundingBox()
  const m=o.material
  if(m.map)m.map.anisotropy=6
  m.envMapIntensity=.75
  mesh(group,g,m)
 })
 return group
}
import {outfit} from './pedestrians.js'
import {casualGait} from './casual.js'
export async function fleetAssets(){
 const loader=new GLTFLoader()
 const names=['white-box-truck',...vehicles.map(v=>v[0]),...extras,...outfit.keys(),...Object.keys(siteModels).map(n=>'site_'+n),...props.map(k=>'prop_'+k)]
 const entries=await Promise.all(names.map(async n=>{
  const {scene}=await loader.loadAsync('public/'+n+'.glb')
  const spec=vehicles.find(([key])=>n===key)
  if(n.startsWith('site_')){
   const key=n.slice(5)
   const source=standardize(scene,...siteModels[key])
   return [key,source.children.map(m=>({geometry:m.geometry,material:m.material}))]
  }
  if(n==='white-box-truck')return [n,standardize(scene,2.45,3.18,6.25,false)]
  if(spec)return [n,standardize(scene,spec[1],spec[2],spec[3])]
  if(outfit.has(n))return [n,standardize(scene,null,outfit.get(n)[2],null)]
  if(extras.includes(n))return [n,standardize(scene,null,n===extras[1]?1.68:n===extras[2]?1.652:1.817,null)]
  const parts=[]
  scene.updateMatrixWorld(true)
  scene.traverse(o=>{
   if(!o.isMesh)return
   const geometry=o.geometry.clone().applyMatrix4(o.matrixWorld)
   if(o.material.map)o.material.map.anisotropy=4
   if(n==='prop_hedge'||n==='prop_grass'||n==='prop_fence'){
    o.material.side=T.DoubleSide;o.material.alphaTest=.46;o.material.transparent=false
   }
   if(n==='prop_grass')o.material.color.set(0xab986e)
   parts.push({geometry,material:o.material})
  })
  return [n.slice(5),parts]
 }))
 orderPropMaterials(entries)
 const data=Object.fromEntries(entries)
 data['white-box-truck'].userData={yp:.556,zp:3.124,frontPlate:-3.122,
  ends:[[-.879,.645,3.155],[.879,.645,3.155]],bulbs:[[-.718,.939,-3.116],[.718,.939,-3.116]]}
 for(const [name,w,h,d,yp,xl,yl] of vehicles){
  // Conform the decals to the actual bumper, rather than a guessed bounding plane.
  const body=data[name].children[0]
  const ray=new T.Raycaster()
  const depth=(x,y)=>{
   ray.set(new T.Vector3(x,y,4),new T.Vector3(0,0,-1))
   return ray.intersectObject(body,false)[0]?.point.z??(d/2-.078)
  }
  const ends=[-1,1].map(s=>[s*xl,yl,depth(s*xl,yl)])
  const front=(x,y)=>{
   ray.set(new T.Vector3(x,y,-4),new T.Vector3(0,0,1))
   return ray.intersectObject(body,false)[0]?.point.z??(-d/2+.102)
  }
  const lampHeight=h>2?.897:.69
  const bulbs=[-1,1].map(s=>[s*.661,lampHeight,front(s*.661,lampHeight)])
  data[name].userData={yp,zp:depth(0,yp),ends,bulbs,frontPlate:front(0,.437)}
 }
 return data
}
export function plate(code){
 if(common.has(code))return common.get(code)
 const id=String(code*173%900+100).padStart(3,'0')
 const suffix=String.fromCharCode(65+(code*7)%26,65+(code*11)%26)
 const tex=texture((c,w,h)=>{
  c.fillStyle='#484a4b';c.fillRect(0,0,w,h)
  c.fillStyle='#e6e3d8';c.fillRect(5,5,w-10,h-10)
  c.fillStyle='#1f4284';c.fillRect(5,5,39,h-10);c.fillRect(w-44,5,39,h-10)
  c.fillStyle='#f0f3f6';c.font='bold 27px Arial';c.fillText('F',17,79);c.fillText('75',w-40,83)
  c.fillStyle='#222226';c.font='bold 84px Arial';c.fillText('TN-'+id+'-'+suffix,56,85,w-110)
 },512,112)
 tex.anisotropy=4
 const m=new T.MeshStandardMaterial({map:tex,roughness:.5})
 common.set(code,m);return m
}
const rearLamp=new T.MeshBasicMaterial({color:0xff2612,toneMapped:false})
const glow=texture((ctx,w,h)=>{
 const grad=ctx.createRadialGradient(w/2,h/2,0,w/2,h/2,w/2)
 grad.addColorStop(0,'#fff');grad.addColorStop(.24,'#ffffffaa');grad.addColorStop(.56,'#ffffff44');grad.addColorStop(1,'#ffffff00')
 ctx.fillStyle=grad;ctx.fillRect(0,0,w,h)
},64,64)
const halo=new T.SpriteMaterial({map:glow,transparent:true,opacity:.71,color:0xff1a0b,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false})
const lens=new T.SphereGeometry(1,10,7)
const dipped=new T.MeshBasicMaterial({color:0xffffff,toneMapped:false})
const turnLens=new T.MeshBasicMaterial({color:0xffa420,toneMapped:false})
const turnHalo=halo.clone();turnHalo.color.set(0xff9d13);turnHalo.opacity=.93
const running=new T.MeshBasicMaterial({color:0xfc130b,toneMapped:false})
const bloom=texture((ctx,w,h)=>{
 const gradient=ctx.createRadialGradient(w/2,h/2,.01,w/2,h/2,w/2)
 for(const [radius,opacity] of [[0,1],[.064,.87],[.146,.453],[.37,.11],[.65,.042],[1,0]])gradient.addColorStop(radius,'rgba(255,255,255,'+opacity+')')
 ctx.fillStyle=gradient;ctx.fillRect(0,0,w,h)
},128,128)
const headHalo=new T.SpriteMaterial({map:bloom,opacity:.93,color:0xd9eaff,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false})
const tailHalo=headHalo.clone();tailHalo.color.set(0xfa160d);tailHalo.opacity=.68
export function vehicle(data,i=0,parked=false,index=kindIndex(i),paint=null){
 const [key,w,h,d]=index===-1?['white-box-truck',2.45,3.18,6.25]:vehicles[index]
 const obj=data[key].clone(),body=obj.children[0]
 const {yp,zp,ends,bulbs,frontPlate}=obj.userData
 obj.userData.box=[w,h,d];obj.userData.variant=key;obj.userData.finishId=i
 const tint=!paint&&(index===0||index===3)?tones[(i*7+1)%10]:0xffffff
 const light=index===0||index===3||index===5&&i%5<2,coat=paint?[0,...paint]:light?finish(i):null
 const materialKey=key+tint+(coat?'-'+(paint?paint.join('_'):finishes.indexOf(coat)):'')
 if(!common.has(materialKey)){
  const material=body.material.clone()
  material.color.set(tint);material.envMapIntensity=.48;material.roughness=.91
  // Ratio to the measured paint of the scan, for the photographic mode.
  material.userData.coat=coat?coat.slice(1).map((v,n)=>v/[[.552,.558,.571],0,0,[.655,.64,.57],0,[.76,.768,.776]][index][n]):null
  common.set(materialKey,material)
 }
 body.material=common.get(materialKey)
 const label=mesh(obj,new T.PlaneGeometry(.53,.116),plate(i),0,yp,zp+.024)
 label.castShadow=false
 const ao=contact(obj,0,0,w*1.82,d*1.44)
 ao.castShadow=false
 const front=mesh(obj,new T.PlaneGeometry(.486,.108),plate(i),0,.437,frontPlate-.019,0,PI)
 front.castShadow=false
 mountWheels(obj)
 if(parked)return obj
 const turns={}
 for(const side of [-1,1]){
  const blink=new T.Group()
  const i=side<0?0:1
  for(const [which,face] of [[ends,1],[bulbs,-1]]){
   const [x,y,z]=which[i]
   const x0=x+side*.047,y0=y-.042,z0=z+face*.042
   const l=mesh(blink,lens,turnLens,x0,y0,z0)
   l.scale.set(.078,.031,.044);l.castShadow=false
   const halo=new T.Sprite(turnHalo)
   halo.position.set(x0,y0,z0+face*.068);halo.scale.set(.91,.67,1)
   blink.add(halo)
  }
  blink.visible=false;turns[side]=blink;obj.add(blink)
 }
 obj.userData.turns=turns
 const lamps=new T.Group()
 lamps.name='running';lamps.visible=false;obj.add(lamps)
 for(const [x,y,z] of bulbs){
  const l=mesh(lamps,lens,dipped,x,y,z-.015,0,-Math.sign(x)*.47)
  l.scale.set(.133,.041,.046);l.castShadow=false
  const glow=new T.Sprite(headHalo)
  glow.position.set(x,y,z-.09);glow.scale.set(2.42,1.92,1)
  lamps.add(glow)
 }
 for(const [x,y,z] of ends){
  const l=mesh(lamps,lens,running,x,y,z+.01)
  l.scale.set(.119,.017,.041);l.castShadow=false
  const glow=new T.Sprite(tailHalo)
  glow.position.set(x,y,z+.07);glow.scale.set(1.6,1.36,1)
  lamps.add(glow)
 }
 const lights=new T.Group()
 lights.name='brake';lights.visible=false;obj.add(lights)
 for(const [x,y,z] of ends){
  const l=mesh(lights,lens,rearLamp,x,y,z+.012)
  l.scale.set(.108,.023,.055)
  const blink=new T.Sprite(halo);blink.position.set(x,y,z+.069);blink.scale.set(.68,.4,1)
  lights.add(blink)
 }
 return obj
}
// Each shoe has a rigid ankle frame. Blend into the shin above the boot.
// Share pose uniforms between the visible, shadow and sensor passes.
const coats=[0x304355,0x732f42,0x47604d,0xb55530,0x967555,0x3e6172,0xd3c0a3,0xcd962e,0x39464d,0x96383a,0x607a8d,0x336356]
function gait(material,uniforms,variant,identity){
 material.onBeforeCompile=shader=>{
  if(identity!=null){
   // Restrict wardrobe variation to the light and red coat fabrics, leaving
   // faces, shoes and hair in their original texture space.
   shader.uniforms.fabric={value:new T.Color(coats[identity%coats.length])}
   shader.vertexShader='varying float garment;\n'+shader.vertexShader.replace('#include <project_vertex>',`
    garment=(1.-abs(legID))*smoothstep(.235,.305,position.y)*(1.-smoothstep(${variant?'1.36,1.44':'1.458,1.555'},position.y));
    #include <project_vertex>`)
   shader.fragmentShader='varying float garment; uniform vec3 fabric;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
    #include <map_fragment>
    vec3 baseCoat=diffuseColor.rgb;
    ${variant?`
    float cloth=smoothstep(.021,.116,baseCoat.r-2.6*baseCoat.g);
    float shading=baseCoat.r*1.95;`:`
    float cloth=smoothstep(.119,.27,baseCoat.g)*smoothstep(.056,.136,baseCoat.b);
    float shading=baseCoat.g*1.88;`}
    diffuseColor.rgb=mix(baseCoat,fabric*shading,cloth*garment*.975);
   `)
  }
  Object.assign(shader.uniforms,uniforms)
  const setup=`
   attribute float legID;
   uniform vec4 bootA, bootB, feet, motion, plant;
   float leadingFoot(vec3 p){
    return step(0.,legID);
   }
   float shinWeight(vec3 p,float lead){
    return smoothstep(mix(${variant?'.175,.121':'.218,.141'},lead),${variant?'.291':'.38'},p.y);
   }
  `
  shader.vertexShader=setup+shader.vertexShader.replace('#include <beginnormal_vertex>',`
   #include <beginnormal_vertex>
   float shoeIndex=leadingFoot(position);
   vec2 cs=mix(bootB.xy,bootA.xy,shoeIndex);
   float toeYaw=mix(plant.w,plant.z,shoeIndex)*(1.-shinWeight(position,shoeIndex));
   objectNormal.yz=mat2(cs.x,cs.y,-cs.y,cs.x)*objectNormal.yz*(1.-shinWeight(position,shoeIndex))+objectNormal.yz*shinWeight(position,shoeIndex);
   objectNormal.xz=mat2(cos(toeYaw),sin(toeYaw),-sin(toeYaw),cos(toeYaw))*objectNormal.xz;
  `).replace('#include <begin_vertex>',`
   float lead=leadingFoot(position);
   float shin=shinWeight(position,lead);
   vec4 boot=mix(bootB,bootA,lead);
   vec3 ankle=position;
   ankle.x+=mix(feet.w,feet.z,lead);
   ankle.yz=mat2(boot.x,boot.y,-boot.y,boot.x)*position.yz+boot.zw;
   float forward=mix(feet.y,feet.x,lead);
   float yaw=mix(plant.w,plant.z,lead);
   vec2 footCentre=vec2(mix(plant.y,plant.x,lead),-forward);
   ankle.xz=footCentre+mat2(cos(yaw),sin(yaw),-sin(yaw),cos(yaw))*(ankle.xz-footCentre);
   float bend=mix(motion.w,motion.z,lead);
   float knee=abs(legID)*(1.-smoothstep(${variant?'.305,.475':'.395,.585'},position.y));
   float hip=${variant?'.825':'.93'};
   float arm=smoothstep(.132,.238,abs(position.x))*smoothstep(hip-.24,hip+.07,position.y)*(1.-smoothstep(hip+.08,hip+.51,position.y));
   float swing=feet.x-feet.y;
   float phaseLift=motion.z+motion.w;
   vec3 body=position;
   body.x+=.018*swing*smoothstep(.23,hip,position.y);
   body.y+=.023*(phaseLift-.54*motion.x);
   body.z+=arm*sign(position.x)*(.182*swing)-.023*motion.x*smoothstep(hip,hip+.68,position.y);
   float along=clamp((position.y-.13)/.37,0.,1.);
   float original=mix(${variant?'.26-.50*position.y,-.087+.031*smoothstep(.15,.35,position.y)':'.478-.793*position.y,-.154+.045*smoothstep(.1,.34,position.y)'},lead);
   float drive=forward*(1.-.52*along)+bend*(.008+.126*along);
   float cloth=(1.-abs(legID))*(1.-smoothstep(${variant?'.29,.67':'.515,.80'},position.y));
   body.z+=cloth*(position.z*abs(swing)*${variant?'1.18':'.75'}-.046*phaseLift);
   body.z-=knee*(original+drive);
   // Limit the back of the trouser at the coat hem and ease its blend
   // along the thigh. Retain the independent silhouette of the coat.
   ${variant?'':`body.z-=abs(legID)*smoothstep(.425,.535,position.y)*max(0.,body.z-.082);`}
   float chest=smoothstep(hip-.08,hip+.41,position.y);
   float twist=chest*(.148*swing+motion.y*.069);
   body.xz=mat2(cos(twist),sin(twist),-sin(twist),cos(twist))*body.xz;
   body.x+=knee*mix(feet.w,feet.z,lead)*.67;
   body.y+=knee*.04*bend;
   vec3 transformed=mix(ankle,body,shin);
  `)
 }
 material.customProgramCacheKey=()=>variant?'shoeB63':'shoeA63'
 return material
}
export function walker(data,i,appearance){
 const spec=outfit.get(appearance),variant=i%2,name=spec?.[0]??extras[variant],obj=data[name].clone()
 const uniform=(x=0)=>({value:new T.Vector4(x,0,0,0)})
 const pose={bootA:uniform(1),bootB:uniform(1),feet:uniform(),motion:uniform(),plant:uniform()}
 for(const body of obj.children){
  const g=body.geometry
  if(spec){
   body.material=casualGait(body.material.clone(),pose,spec)
   body.customDepthMaterial=casualGait(new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking}),pose,spec)
   continue
  }
  if(!g.hasAttribute('legID'))g.setAttribute('legID',new T.BufferAttribute(bindLegs(g.attributes.position.array,g.index.array,variant),1))
  body.material=gait(body.material.clone(),pose,variant,i)
  body.customDepthMaterial=gait(new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking}),pose,variant)
 }
 const shadows=[1,-1].map(side=>{
  const spot=contact(obj,side*(variant?.077:.094),0,.308,.512)
  spot.material=spot.material.clone()
  return spot
 })
 obj.userData.step=(p,ground)=>{
  const a=footPose(p,0,ground,spec?.[4][0]),b=footPose(p,1,ground,spec?.[4][1])
  pose.bootA.value.set(a.c,a.s,a.y,a.z)
  pose.bootB.value.set(b.c,b.s,b.y,b.z)
  pose.feet.value.set(a.forward,b.forward,a.x,b.x)
  pose.plant.value.set(a.center,b.center,a.yaw,b.yaw)
  pose.motion.value.set(p.walk??0,p.pivot??0,a.lift*8,b.lift*8)
  for(const [j,shoe] of [a,b].entries()){
   const spot=shadows[j]
   spot.position.x=shoe.center+.052*Math.sin(shoe.yaw)
   spot.position.z=-shoe.forward-.052*Math.cos(shoe.yaw)
   spot.position.y=shoe.surface+.011-.052*Math.sin(shoe.pitch)
   spot.rotation.set(-Math.PI/2-shoe.pitch,-shoe.yaw,0,'YXZ')
   spot.material.opacity=.56*Math.exp(-15*shoe.lift)
  }
 }
 obj.userData.variant=name
 const shade=contact(obj,0,0,1.14,1.26)
 shade.material=shade.material.clone();shade.material.opacity=.18
 return obj
}
export function cyclist(data){
 const obj=data[extras[2]].clone()
 contact(obj,0,0,.79,2.5)
 return obj
}



// Transit uses the same metre-scale model for display and recorded bounds.
export function bus(data,i){
 const obj=new T.Group()
 for(const {geometry,material} of data['city-transit-bus'])mesh(obj,geometry,material)
 contact(obj,0,0,4.52,13.13)
 const lights=new T.Group(),brakes=new T.Group()
 for(const edge of [-1,1]){
  const front=mesh(lights,lens,dipped,edge*.908,.556,-5.364)
  front.scale.set(.142,.061,.054)
  const rear=mesh(brakes,lens,rearLamp,edge*1.027,.952,5.429)
  rear.scale.set(.061,.154,.019)
  const ring=mesh(lights,lens,running,edge*1.027,.751,5.431);ring.scale.set(.059,.047,.016)
 }
 lights.name='running';brakes.name='brake';obj.add(lights,brakes)
 const destination=texture((c,w,h)=>{
  c.fillStyle='#101113';c.fillRect(0,0,w,h);c.fillStyle='#ffbd51';c.font='bold 61px Consolas'
  c.fillText(i%2?'07  MUSEE':'07  THEATRE',19,65,w-38)
  c.globalAlpha=.55;c.fillStyle='#140d10'
  for(let x=0;x<w;x+=5)c.fillRect(x,0,1.3,h)
  for(let y=0;y<h;y+=5)c.fillRect(0,y,w,1.3)
 },512,88)
 const sign=new T.MeshBasicMaterial({map:destination,toneMapped:false})
 mesh(obj,new T.PlaneGeometry(1.84,.32),sign,0,2.63,-5.206,.21,PI)
 mesh(obj,new T.PlaneGeometry(1.24,.218),sign,0,2.608,5.383,-.08)
 mesh(obj,new T.PlaneGeometry(.52,.111),plate(i),0,.543,5.441)
 const back=texture((c,w,h)=>{
  c.fillStyle='#175782';c.fillRect(0,0,w,h)
  c.fillStyle='#151a1d';c.fillRect(0,0,w,168);c.fillRect(0,626,w,16)
  c.fillStyle='#deded9';c.fillRect(0,h-164,w,164)
  const g=c.createLinearGradient(64,174,925,784)
  g.addColorStop(0,'#2c282d');g.addColorStop(.71,'#793e3a');g.addColorStop(1,'#b06944')
  c.fillStyle=g;c.fillRect(43,182,938,426)
  c.lineWidth=3.1;c.strokeStyle='#dca574'
  for(let n=0;n<27;n++){
   c.beginPath();c.ellipse(757,395,93+n*2.7,168,.19*n,0,PI*2);c.stroke()
  }
  c.fillStyle='#ebccaa';c.font='bold 34px Arial';c.fillText('THÉÂTRE   LUMIÈRE',81,273)
  c.fillStyle='#fff7e2';c.font='bold 99px Georgia';c.fillText('Les Nuits',81,393)
  c.fillText('du Jazz',81,492)
  c.font='27px Arial';c.fillText('14 — 31  JUILLET    •    PROMENADE',81,562)
  c.fillStyle='#f8eedc';c.font='bold 32px Arial';c.fillText('TANI     0'+i,382,706)
  c.fillStyle='#20262b';c.fillRect(105,733,813,179)
  for(let y=740;y<906;y+=17){
   c.fillStyle='#42484e';c.fillRect(113,y,797,9)
   c.fillStyle='#7d858b';c.fillRect(113,y,797,3)
  }
  for(const x of [13,940]){
   c.fillStyle='#23292b';c.fillRect(x,664,71,349)
   for(let j=0;j<4;j++){
    c.fillStyle=['#dfa852','#ab1815','#bd201a','#dad8ce'][j];c.fillRect(x+8,673+83*j,55,78)
   }
   c.fillStyle='#bf1418';c.fillRect(x,24,71,24)
   c.fillStyle='#ad2020';c.fillRect(x+15,h-56,51,17)
  }
  c.strokeStyle='#666965';c.strokeRect(101,925,823,143)
  c.fillStyle='#191f24';c.fillRect(0,h-21,w,21)
 },1024,1136)
 const skin=new T.MeshStandardMaterial({map:back,roughness:.48})
 const panel=new T.PlaneGeometry(2.303,2.517,8,12),points=panel.attributes.position
 for(let n=0;n<points.count;n++){
  const y=points.getY(n)+1.548
  const k=Math.max(0,y-1.356)
  points.setXYZ(n,points.getX(n)*(1-.043*k),y,5.424-.044*k*k)
 }
 panel.computeVertexNormals()
 mesh(obj,panel,skin)
 const windowMat=new T.MeshStandardMaterial({color:0x182b3a,metalness:.59,roughness:.24})
 const steel=new T.MeshStandardMaterial({color:0x2a2a27,roughness:.426})
 const rubber=new T.MeshStandardMaterial({color:0x272526,roughness:.92})
 const hub=new T.MeshStandardMaterial({color:0x999995,roughness:.44,metalness:.427})
 for(const side of [-1,1]){
  for(let k=0;k<8;k++){
   const l=-4.14+1.179*k
   mesh(obj,new T.PlaneGeometry(1.141,1.176),windowMat,side*1.192,2.006,l,-.068,side*PI/2)
   mesh(obj,new T.PlaneGeometry(.052,1.256),steel,side*1.198,2.009,l+.585,-.068,side*PI/2)
  }
  for(const l of [-3.141,2.845]){
   mesh(obj,new T.CylinderGeometry(.462,.462,.171,32),rubber,side*1.181,.472,l,0,0,PI/2)
   mesh(obj,new T.CylinderGeometry(.281,.281,.014,24),hub,side*1.272,.472,l,0,0,PI/2)
   mesh(obj,new T.CylinderGeometry(.116,.116,.024,12),steel,side*1.282,.472,l,0,0,PI/2)
  }
 }
 return obj
}

/** The material with a new paint on the bright, colourless parts of its picture. */
function painted(body,paint){
 const m=body.material
 const key='painted'+m.uuid+paint.join('_');if(common.has(key))return common.get(key)
 const c=m.clone(),img=m.map.image,k=Object.assign(document.createElement('canvas'),{width:img.width,height:img.height}),g=k.getContext('2d',{willReadFrequently:true});g.drawImage(img,0,0)
 const D=g.getImageData(0,0,k.width,k.height),d=D.data,lin=Float32Array.from({length:256},(_,i)=>i<=10?i/3294.6:((i/255+.055)/1.055)**2.4),srgb=v=>255*(v<=.0031308?12.92*v:1.055*Math.min(1,v)**(1/2.4)-.055),step=(a,b,x)=>{x=Math.min(1,Math.max(0,(x-a)/(b-a)));return x*x*(3-2*x)}
 // the rims are as bright as the sheet metal: they are left out by their place, in the picture of the model
 const {position:P,uv:U}=body.geometry.attributes,I=body.geometry.index,at=n=>I?I.getX(n):n;g.fillStyle='#000';g.fillRect(0,0,k.width,k.height);g.fillStyle=g.strokeStyle='#fff';g.lineWidth=2
 for(let n=0,N=I?I.count:P.count;n<N;n+=3){const v=[at(n),at(n+1),at(n+2)];if(v.some(j=>P.getY(j)>.76||P.getZ(j)<-2.5))continue;g.beginPath();for(const j of v)g.lineTo(U.getX(j)*k.width,(m.map.flipY?1-U.getY(j):U.getY(j))*k.height);g.closePath();g.fill();g.stroke()}
 const wheels=g.getImageData(0,0,k.width,k.height).data
 for(let i=0;i<d.length;i+=4){if(wheels[i]>99)continue;const q=[lin[d[i]],lin[d[i+1]],lin[d[i+2]]],hi=Math.max(...q),w=step(.34,.52,hi)*(1-step(.35,.6,(hi-Math.min(...q))/(hi+1e-4)));if(w)for(let j=0;j<3;j++)d[i+j]=srgb(q[j]*(1-w+w*paint[j]/.75))}
 g.putImageData(D,0,0);const t=new T.CanvasTexture(k);for(const p of ['flipY','colorSpace','wrapS','wrapT','anisotropy','channel'])t[p]=m.map[p];c.map=t;common.set(key,c);return c
}
// Sealed produce body or roll-up shutter. The source cab looks down −Z.
// Rigid panels use their own UVs so the body and tail-lift stay in 3D.
export function truck(data,id,atlas,paint){
 const obj=vehicle(data,id,false,-1)
 const produce=id%2===0&&!paint
 let art=common.get('livery')??new T.MeshStandardMaterial({map:atlas,roughness:.66,metalness:.093,color:0xe9e9ea})
 common.set('livery',art)
 if(paint){ // a filmed truck: the white model in the paint of the film, without the adverts of the game
  // only the sheet metal: wheels, lamps, plates, glass and the dark plastic keep their colour
  obj.children[0].material=painted(obj.children[0],paint);const c=art.clone();c.color.multiply(new T.Color().setRGB(...paint.map(v=>v/.75),T.LinearSRGBColorSpace));art=c
 }
 function decal(w,h,x,y,z,yaw,u,v,du,dv){
  const g=new T.PlaneGeometry(w,h),a=g.attributes.uv
  for(let k=0;k<a.count;k++)a.setXY(k,u+du*a.getX(k),1-v-dv*(1-a.getY(k)))
  const o=mesh(obj,g,art,x,y,z,0,yaw);o.castShadow=false
 }
 decal(2.166,2.185,0,1.996,3.109,0,produce?.002:.502,.455,.496,.542)
 for(const side of [-1,1])if(produce)decal(4.099,2.159,side*1.14,2.002,.979,side*PI/2,.006,.003,.988,.449)
 const specs=[]
 const part=(x,y,z,sx,sy,sz,color)=>specs.push([x,y,z,sx,sy,sz,color])
 const alloy=0xb6b8af,iron=0x32353a,rubber=0x171a20
 // Chassis, tail lift, side underrun rails and three independent light clusters.
 part(0,.554,3.096,2.174,.252,.077,iron)
 part(0,.397,3.106,2.213,.081,.065,alloy)
 part(0,.97,-3.102,.988,.437,.052,iron)
 for(let row=0;row<5;row++)part(0,.794+.086*row,-3.139,.972,.031,.023,alloy)
 for(const side of [-1,1]){
  const X=side*1.128
  for(const z of [-1.079,3.044])part(X,1.99,z,.046,2.276,.082,alloy)
  for(const y of [.862,3.114])part(X,y,.983,.049,.048,4.2,alloy)
  for(const z of [-.923,.747])part(side*.996,.654,z,.054,.448,.081,iron)
  for(const y of [.488,.669])part(side*1.022,y,-.066,.046,.084,1.858,alloy)
  for(const z of [-.977,.802,2.912])part(side*1.15,.975,z,.016,.047,.144,0xff8214)
  part(side*.894,.614,3.138,.29,.135,.028,rubber)
  part(side*.884,.617,3.154,.154,.095,.011,0xab1812)
  part(side*1.003,.617,3.154,.073,.095,.011,0xf58a18)
  part(side*.841,3.124,3.11,.184,.047,.025,0xd2291c)
  part(side*.689,.931,-3.057,.325,.21,.076,0xa9a89a)
  part(side*.695,.936,-3.104,.284,.174,.039,0xdbdddf)
  part(side*.867,.948,-3.056,.063,.133,.029,0xe68827)
  part(side*.826,.32,2.186,.439,.363,.026,rubber)
  if(produce)for(const x of [.144,.296]){
   part(side*x,1.99,3.125,.018,2.078,.025,alloy)
   part(side*x,1.903,3.142,.04,.176,.027,iron)
  }
 }
 const pieces=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial({roughness:.485,metalness:.43}),specs.length)
 const m=new T.Matrix4(),col=new T.Color()
 specs.forEach(([x,y,z,sx,sy,sz,color],i)=>{
  pieces.setMatrixAt(i,m.makeScale(sx,sy,sz).setPosition(x,y,z))
  pieces.setColorAt(i,col.setHex(color))
 })
 pieces.castShadow=pieces.receiveShadow=true
 obj.add(pieces)
 return obj
}
