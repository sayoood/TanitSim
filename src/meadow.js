import * as T from 'three'
import {random} from './sim.js'

const {sin,cos,PI}=Math
// Two additive layers. Tuft centres are shared so that distant seed stalks stay put
// while smaller folded leaves emerge as the car approaches.
export function meadowGeometry(fine){
 const rng=random(8869),r=random(fine?8048:9278)
 const pos=[],tint=[],norm=[],ix=[],flex=[]
 function vertex(x,y,z,c,f,a){
  pos.push(x,y,z)
  tint.push(c[0]*f,c[1]*f,c[2]*f)
  norm.push(.48*cos(a),.88,.48*sin(a))
  flex.push(Math.max(0,y),Math.max(0,y)**2)
 }
 function leaf(x,y,z,a,h,w,reach,color,stem=false){
  const u=cos(a),v=sin(a),i=pos.length/3
  const curl=stem?.17:.32+r()*.26
  for(const [t,breadth] of [[0,stem?.84:.68],[.56,1],[1,stem?.68:0]]){
   const b=reach*t*t
   const dy=h*t*(1+(1-t)*curl)
   const light=(.32+.68*t)*(.52+.48*Math.min(1,Math.max(0,y)*3))
   const l=stem?.34+.66*t:y>.09?.61+.39*t:light
   vertex(x+u*b-v*w*breadth,y+dy,z+v*b+u*w*breadth,color,l,a)
   if(breadth)vertex(x+u*b+v*w*breadth,y+dy,z+v*b-u*w*breadth,color,l*.86,a+.66)
  }
  ix.push(i,i+1,i+2,i+1,i+3,i+2,i+2,i+3,i+4)
  if(stem)ix.push(i+3,i+5,i+4)
 }
 function oat(x,z,a,h){
  const c=[.41,.335,.106],l=.046+r()*.114,dx=l*cos(a),dz=l*sin(a)
  leaf(x,-.035,z,a,h,.0038,l,c,true)
  const base=h-.038
  for(let k=0;k<6;k++){
   const t=k/6,b=a+2.4*k
   leaf(x+dx+t*dx*.35,base+t*.174,z+dz+t*dz*.35,b,.057,.007,.033*(1-.85*t),[.441,.345,.138])
  }
 }
 for(let n=0;n<27;n++){
  const phi=n*2.39996,rad=Math.sqrt(rng())*.52
  const x=cos(phi)*rad,z=sin(phi)*rad,h=.16+.36*rng()
  const color=rng()<.13?[.283,.208,.061]:rng()<.34?[.081,.148,.023]:[.154,.218,.048]
  if(!fine&&n%3!==0)continue
  const count=fine?7:2
  for(let k=0;k<count;k++){
   const a=phi+k*2.39996+r()*.56,d=r()*.069
   const high=h*(.55+.53*r()),w=(.006+.007*r())*(fine?1:1.75)
   leaf(x+d*cos(a),-.064,z+d*sin(a),a,high,w,.036+.093*r(),r()<.08?[.341,.27,.078]:color)
  }
  if(n===(fine?11:18))oat(x,z,phi,.61+.28*r())
  if(fine&&n%4===0){
   const c=[.092,.17,.032]
   for(let j=0;j<5;j++)leaf(x,-.033,z,phi+j*2.4,.136+r()*.157,.022+r()*.015,.086+r()*.114,c)
  }
 }
 const g=new T.BufferGeometry()
 for(const [name,values,size] of [['position',pos,3],['normal',norm,3],['color',tint,3],['uv',flex,2]]){
  g.setAttribute(name,new T.Float32BufferAttribute(values,size))
 }
 g.setIndex(ix)
 g.computeBoundingSphere()
 g.boundingSphere.radius+=.34
 return g
}

// The camera and label passes use the same deformation. Distance is measured
// from the ego origin for all simultaneous views, including the rear mirror.
export function meadow(scene){
 const batches=new Map(),layers=[],origin={value:new T.Vector2()},wind={value:0},time={value:0},frost={value:0}
 const stats={clumps:0,triangles:[],batches:0}
 function add(s,x,y,z,w,h,angle,gate,campus,grade){
  const key=Math.floor(s/18)*4+(gate?1:0)+(campus?2:0)
  if(!batches.has(key))batches.set(key,{gate,campus,matrices:[]})
  const m=new T.Matrix4().makeRotationY(angle).scale(new T.Vector3(w,h,w*.72))
  // Use the local terrain tangent for root height, including sloped cuttings.
  const e=m.elements
  e[1]=grade.x*e[0]+grade.z*e[2]
  e[9]=grade.x*e[8]+grade.z*e[10]
  m.setPosition(x,y,z)
  batches.get(key).matrices.push(m)
  stats.clumps++
 }
 function finish(){
  for(const fine of [false,true]){
   const g=meadowGeometry(fine),m=new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true})
   const depth=new T.MeshDepthMaterial({side:T.DoubleSide,depthPacking:T.RGBADepthPacking})
   const far=fine?21:63
   const uniforms={plantOrigin:origin,plantWind:wind,plantClock:time,plantSnow:frost,plantFar:{value:far}}
   function bend(shader){
    Object.assign(shader.uniforms,uniforms)
    shader.vertexShader='uniform vec2 plantOrigin; uniform float plantClock,plantWind,plantSnow,plantFar;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
     #include <begin_vertex>
     vec2 q=instanceMatrix[3].xz;
     float dist=length(q-plantOrigin);
     float fade=(1.-smoothstep(.56*plantFar,plantFar,dist))*(1.-.84*plantSnow);
     // Keep occasional flowering stems tall without rows of identical ears.
     float seeds=smoothstep(.15,.83,fract(dot(q,vec2(.237,.663))));
     fade*=mix(1.,.51+.7*seeds,smoothstep(.48,.84,uv.x));
     float phase=plantClock+.37*q.x-.913*q.y;
     float gust=plantWind*(.65*sin(phase)+.35*sin(phase*1.78+position.x*5.2));
     vec2 offset=vec2(1.,.34)*gust*fade*uv.y;
     // Rotate a common world-space wind back into each instance.
     transformed.x+=dot(normalize(instanceMatrix[0].xz),offset);
     transformed.z+=dot(normalize(instanceMatrix[2].xz),offset)/.72;
     transformed.y-=uv.x*(1.-fade)+.034*max(0.,1.-fade);
    `)
   }
   m.onBeforeCompile=shader=>{
    bend(shader)
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal*=faceDirection;')
   }
   depth.onBeforeCompile=bend
   depth.customProgramCacheKey=()=> 'meadow-depth-90'
   const groups=[]
   for(const {matrices,gate,campus} of batches.values()){
    const inst=new T.InstancedMesh(g,m,matrices.length)
    for(let i=0;i<matrices.length;i++)inst.setMatrixAt(i,matrices[i])
    inst.name=fine?'Verge · undergrowth':'Verge · tussocks'
    inst.receiveShadow=true
    inst.customDepthMaterial=depth
    inst.computeBoundingSphere()
    const {center,radius}=inst.boundingSphere
    groups.push({inst,gate,campus,x:center.x,z:center.z,d2:(far+radius)**2})
    scene.add(inst)
   }
   stats.triangles.push(g.index.count/3)
   stats.batches+=groups.length
   layers.push({m,groups})
  }
  batches.clear()
 }
 const white=new T.Color(.85,.89,.93)
 function update(sim,w,campus){
  origin.value.set(sim.ego.x,sim.ego.z)
  wind.value=Math.min(.21,.009*w.wind)
  time.value=sim.time*(1.71+.102*w.wind)
  frost.value=w.snow
  for(const {m,groups} of layers){
   m.color.set(w.season==='autumn'?0xffc478:w.season==='winter'?0xceae8d:0xffffff)
   m.color.multiplyScalar(1-.27*w.rain).lerp(white,w.snow*.58)
   m.emissive.setRGB(.214,.245,.268).multiplyScalar(w.snow*w.snow*Math.max(0,sin((w.hour-6)*PI/12)))
   for(const a of groups){
    a.inst.visible=!(a.gate&&sim.courtyards===true||a.campus&&campus)&&(a.x-sim.ego.x)**2+(a.z-sim.ego.z)**2<a.d2
   }
  }
 }
 return {add,finish,update,stats}
}
