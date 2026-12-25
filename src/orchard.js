// Build each crown once in tree-local space. The woody skeleton, bent
// foliage clusters and individual foundations are instanced by road section.
import * as T from 'three'
import {random} from './sim.js'
import {streetPlane} from './plane-trees.js'
import {texture} from './models.js'
import {flora} from './arbor.js'
import {surfaceUniforms} from './photo-surface.js'
const {cos,sin,PI,hypot}=Math
const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
function buffer(){
 const v=[],uv=[],norm=[],ix=[],colors=[]
 return {
  vertex(p,n,u,t,r,g,b){
   v.push(p.x,p.y,p.z);norm.push(n.x,n.y,n.z);uv.push(u,t);colors.push(r,g,b)
   return v.length/3-1
  },
  face(...a){ix.push(...a)},
  finish(){
   const geo=new T.BufferGeometry()
   for(const [key,data,width] of [['position',v,3],['uv',uv,2],['normal',norm,3],['color',colors,3]])geo.setAttribute(key,new T.Float32BufferAttribute(data,width))
   geo.setIndex(ix);geo.computeBoundingSphere()
   return geo
  }
 }
}
function treeModel(kind,avenue=false){
 const randomize=random(18174+kind*113)
 const wood=buffer(),leaf=buffer(),fall=[]
 const fork=random(419+kind*7919+(avenue?273:0))
 // Reuse a single mesh per cultivar. City trees grow into the opening
 // above the carriageway, away from the adjacent building line.
 const leanIntoStreet=p=>{
  if(avenue){
   if(p.x<0)p.x=.112*Math.tanh(p.x/.112)
  }
  return p
 }
 function branch(points,radii,sides=5){
  const axis=points.at(-1).clone().sub(points[0]).normalize()
  const u=vec(1,0,0).cross(axis).normalize(),v=axis.clone().cross(u)
  let length=0
  points.forEach((point,i)=>{
   if(avenue){
    axis.subVectors(points[Math.min(i+1,points.length-1)],points[Math.max(0,i-1)]).normalize()
    v.crossVectors(axis,u).normalize()
    u.crossVectors(v,axis).normalize()
   }
   if(i)length+=point.distanceTo(points[i-1])
   for(let j=0;j<=sides;j++){
    const a=2*PI*j/sides,n=u.clone().multiplyScalar(cos(a)).addScaledVector(v,sin(a))
    const p=point.clone().addScaledVector(n,radii[i]*(1+.072*cos(a*3+point.y*13)))
    const tone=.31+.23*Math.min(.9,p.y*6)+.06*cos(a*3)
    const k=wood.vertex(leanIntoStreet(p),n,j/sides,length*6.13,tone,tone*.94,tone*.8)
    if(i&&j)wood.face(k-sides-2,k-sides-1,k,k-sides-2,k,k-1)
   }
  })
 }
 function spray(root,az,tilt,w,h,style){
  const right=vec(cos(az),0,-sin(az)),up=vec(sin(az)*sin(tilt),cos(tilt),cos(az)*sin(tilt)),out=right.clone().cross(up)
  const tone=(.635+randomize()*.33)*(.52+root.y*.66)
  const warm=kind===1?.93:kind===2?1.13:1
  const luminance=style===1?.7:style===2?1.05:1
  const tint=tone*luminance
  const flip=randomize()<.5,age=fork(),hue=fork()
  const directional=vec(root.x,root.y-.447,root.z).normalize()
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){
   const x=j*.5-.5,y=i*.5
   const p=root.clone().addScaledVector(up,h*y).addScaledVector(right,x*w)
   p.addScaledVector(out,w*(x*x*.435+.22*y*(1-y)))
   const N=directional.clone().addScaledVector(right,x*.86).addScaledVector(up,y*.67).normalize()
   const green=tint*(.73+.27*y)
   fall.push(avenue?age*.663:age,hue)
   const k=leaf.vertex(leanIntoStreet(p),N,((style%2)+.5+(flip?-x:x)*.974)/2,((style>>1)+.014+y*.97)/2,green*warm*.81,green*.92,green*1.12)
   if(i&&j)leaf.face(k-4,k-3,k,k-4,k,k-1)
  }
 }
 if(avenue){
  streetPlane(kind,(path,widths,n)=>branch(path.map(a=>vec(...a)),widths,n),
   (p,...v)=>spray(vec(...p),...v))
 }else{
 const lean=kind===0?.025:kind===1?-.039:.017
 const trunk=t=>vec(lean*t+.012*sin(t*16)*t,t,.019*sin(t*8)*t)
 branch([vec(0,-.013,0),trunk(.064),trunk(.21),trunk(.327),trunk(.51),trunk(.654),trunk(.83)],[.033,.021,.018,.016,.011,.008,.0018],9)
 const n=[18,16,19][kind]
 for(let j=0;j<n;j++){
  const t=(j+.15)/n,az=j*2.39996+.36*randomize(),root=trunk(.25+t*.46)
  const reach=(.22+randomize()*.069)*(.48+.65*sin(PI*(.132+t*.81)))
  const y=root.y+.138+.053*randomize(),dir=vec(sin(az),0,cos(az))
  const p=root.clone().addScaledVector(dir,.072+.019*randomize());p.y+=.083
  const q=root.clone().addScaledVector(dir,reach*.69);q.y=y-.046
  const tip=root.clone().addScaledVector(dir,reach);tip.y=y
  branch([root,p,q,tip],[.011-.0058*t,.008-.003*t,.0038,.0018])
  const style=[0,3,2,1][(j+kind)%4]
  for(let side of [-1,1]){
   const sideAz=az+side*(.57+randomize()*.4)
   const end=tip.clone().addScaledVector(vec(cos(az),0,-sin(az)),side*(.045+randomize()*.05))
   end.y+=randomize()*.057
   branch([q,end],[.0036,.001],3)
   // Fine woody forks remain when a spray sheds its leaves.
   const knuckle=end.clone().addScaledVector(dir,.034+fork()*.072)
   knuckle.y+=.036+fork()*.064
   const shoot=knuckle.clone().addScaledVector(vec(sin(sideAz),0,cos(sideAz)),.04+fork()*.052)
   shoot.y+=fork()*.093
   branch([end,knuckle,shoot],[.0024,.00145,.00037],3)
   const twig=knuckle.clone().addScaledVector(vec(sin(az-side),0,cos(az-side)),.035+fork()*.047)
   twig.y+=.015+fork()*.089
   branch([knuckle,twig],[.00127,.00031],3)
   const size=(.135+randomize()*.091)*.96
   spray(end,sideAz,randomize()*.82-.34,size*1.4,size,style)
   spray(q,sideAz+1.11,randomize()*.7-.25,size*1.62,size*1.22,style)
  }
  spray(p,az,.43,.28,.266,style)
 }
 }
 const crown=leaf.finish()
 crown.setAttribute('leafAge',new T.Float32BufferAttribute(fall,2))
 return [wood.finish(),crown]
}
export function grove(A,geom,put,illuminance){
 const bark=new T.MeshLambertMaterial({map:A.wood,vertexColors:true})
 const leaves=new T.MeshLambertMaterial({map:A.crown,vertexColors:true,alphaTest:.49,side:T.DoubleSide})
 const phase={value:0},gust={value:0},snow={value:0},cycle={value:0}
 bark.onBeforeCompile=shader=>{
  shader.uniforms.treeSnow=snow
  shader.fragmentShader='uniform float treeSnow;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   #include <map_fragment>
   vec3 shell=texture2D(map,vMapUv*vec2(2.23,.613)+.224).rgb;
   float mottling=smoothstep(.096,.227,shell.r);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.286,.232,.169),mottling*.58);
   float horizontal=clamp(inverseTransformDirection(normalize(vNormal),viewMatrix).y,0.,1.);
   float icing=treeSnow*smoothstep(.04,.44,horizontal+.48*shell.r);
   icing=max(icing,treeSnow*(1.-smoothstep(.07,.34+shell.r,worldP.y)));
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.846,.871,.871),min(1.,icing*1.28));
  `)
 }
 illuminance.affect(bark,'trunk')
 leaves.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{treePhase:phase,treeGust:gust,frost:snow,treeCycle:cycle})
  shader.vertexShader='uniform float treePhase,treeGust,treeCycle,frost; attribute vec2 leafAge; varying vec3 lifespan;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   #ifdef USE_INSTANCING
    vec3 loc=(instanceMatrix*vec4(position,1.)).xyz;
    vec2 base=instanceMatrix[3].xz;
    float shift=fract(sin(dot(base,vec2(.79,.237)))*17.223);
    lifespan=vec3(leafAge,shift);
    float bend=sin(treePhase+loc.x*.41+loc.z*.132)+.32*sin(treePhase*2.613+loc.z*.92);
    transformed.x+=treeGust*bend*max(position.y-.27,0.)*.0015;
    transformed.z+=treeGust*sin(bend+loc.y*.5)*position.y*.00072;
    // Cull shed clusters before rasterization, including in the depth pass.
    float keep=.113+.303*shift;
    if(treeCycle>1.5||(treeCycle>.5&&leafAge.x>keep))transformed=vec3(0.);
   #endif
  `)
  shader.fragmentShader='uniform float frost,treeCycle; varying vec3 lifespan;\n'+shader.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal*=faceDirection;').replace('#include <map_fragment>',`
   #include <map_fragment>
   vec2 bd=abs(fract(vMapUv*2.)*2.-1.);
   diffuseColor.a*=1.-smoothstep(.85,.962,max(bd.x,bd.y));
   if(treeCycle>.5){

    float gold=smoothstep(.13,.84,.64*lifespan.y+.36*lifespan.z);
    vec3 fall=mix(vec3(.672,.164,.022),vec3(.985,.716,.11),gold);
    float leafL=dot(diffuseColor.rgb,vec3(.21,.72,.07));
    diffuseColor.rgb=fall*clamp(3.63*leafL+.052,.054,.78);
   }
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.84,.83),frost*smoothstep(.01,.136,diffuseColor.g));
  `)
 }
 leaves.userData.shadowFoliage='grove'
 const under=new T.MeshBasicMaterial({map:texture((ctx,w,h)=>{
  const grad=ctx.createRadialGradient(w/2,h/2,.2,w/2,h/2,w/2)
  grad.addColorStop(0,'#000f');grad.addColorStop(.085,'#000a');grad.addColorStop(.28,'#0005');grad.addColorStop(.72,'#0002');grad.addColorStop(1,'#0000')
  ctx.fillStyle=grad;ctx.fillRect(0,0,w,h)
 },128,128),opacity:.78,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-.2})
 under.userData.noShadow=true
 for(let k=0;k<6;k++){
  const [stem,crown]=treeModel(k%3,k>2)
  geom['trunk'+k]=stem;geom['canopy'+k]=crown
 }
 const arbor=A.flora?flora(A,geom,put,illuminance):null
 const pick=(x,z)=>{const v=sin(x*12.9898+z*78.233)*43758.5453;return v-Math.floor(v)}
 const colors={summer:0xfffff0,spring:0xe5ffad,autumn:0xffffff,winter:0xc2b592}
 return {
  arbor,
  // Woodland behind the road margin and on the hills. The painted planes of
  // the original mode stay in place and only one of the two sets is drawn.
  wood:arbor&&((x,y,z,w,h,turn)=>{
   const q=pick(x,z),conifer=q<.36
   arbor.plant(conifer?6:q<.6?0:q<.8?1:2,x,y,z,conifer?h*.46:w,h,turn+q*6,'GF')
  }),
  hill:arbor&&((x,y,z,w,h,turn)=>{
   const q=pick(x,z),conifer=q<.45
   arbor.plant(conifer?6:q<.65?0:q<.85?1:2,x,y,z,conifer?h*.5:w,h*1.05,turn+q*6,'H')
  }),
  plant(k,x,y,z,w,h,turn,urban,avenue=false){
   const kind=k
   if(avenue){
    k+=3
    turn=(x>0?PI:0)+.119*sin(turn*5+.158*z)
    w=Math.min(18.9,11.4+w*.736+1.67*cos(.159*z+x))
    h=11.76+h*.398+sin(z*.37+x)*1.19
   }
   if(arbor){
    if(avenue)arbor.plant(k,x,y,z,h*.84,h*.95,turn)
    else{
     // Mixed stands outside the town, with a share of conifers.
     const q=pick(x,z),conifer=!urban&&q<.2,species=conifer?6:q<.5?0:q<.76?1:2
     arbor.plant(species,x,y,z,conifer?h*.5:w*1.06,h*(conifer?1.25:1.04),turn+q*6)
    }
   }
   put('trunk'+k,bark,x,y,z,w,h,w,turn)
   put('canopy'+k,leaves,x,y,z,w,h,w,turn)
   put('plane',under,x,urban?.19:-.043,z,w*(avenue?.336:.79),w*(avenue?.308:.72),1,turn,-PI/2)
  },
  update(sim,w){
   phase.value=sim.time*(.82+w.wind*.095)
   gust.value=w.wind
   snow.value=w.snow
   const photo=!!arbor&&surfaceUniforms.photoSurface.value>.5
   arbor?.update(sim,w,photo)
   bark.visible=!photo
   leaves.visible=!photo&&w.season!=='winter'
   cycle.value=w.season==='autumn'?1:w.season==='winter'?2:0
   leaves.color.set(colors[w.season])
  }
 }
}
