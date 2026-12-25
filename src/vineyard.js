import * as T from 'three'
import {parcels,rows,delineators} from './parcels.js'
import {at,width,random} from './sim.js'
import {mat,texture} from './models.js'
import {bed} from './verge.js'
const {abs,min,max,sin,cos,PI}=Math

function foliage(tile){
 const pos=[],uv=[],idx=[],col=[],nor=[]
 // Two non-planar leaf clusters. One follows the row and another
 // crosses it obliquely to retain depth at the ends of the rows.
 for(const k of [0,1]){
  const a=k?1.267:.031,r=.58-k*.243
  const t=(tile+3*k)%4
  for(let i=0;i<2;i++)for(let j=0;j<3;j++){
   const x=j-1,h=i*(1+.07*sin(tile*2+x*1.7)),bend=(1-x*x)*.163+.043*h-.052
   const m=pos.length/3,shade=(.44+.51*i)*(1-.13*k)
   pos.push(x*r*sin(a)+bend*cos(a),h,x*r*cos(a)-bend*sin(a))
   col.push(shade*.95,shade*.919,shade*1.042)
   nor.push(.63*cos(a)+.21*x*sin(a),.75,-.63*sin(a)+.21*x*cos(a))
   uv.push(.25+.5*(t%2)+x*.242,(t>>1)*.5+(i?.494:.031))
   if(i&&j)idx.push(m-4,m-1,m,m-4,m,m-3)
  }
 }
 const geo=new T.BufferGeometry()
 for(const [key,data,size] of [['position',pos,3],['uv',uv,2],['normal',nor,3],['color',col,3]]){
  geo.setAttribute(key,new T.Float32BufferAttribute(data,size))
 }
 geo.setIndex(idx);return geo
}
function plaque(text,sub){
 const map=texture((ctx,w,h)=>{
  ctx.fillStyle='#622e29';ctx.fillRect(0,0,w,h)
  ctx.strokeStyle='#e7d8ac';ctx.lineWidth=5;ctx.strokeRect(12,12,w-24,h-24)
  ctx.fillStyle='#fff4dc';ctx.font='bold 54px Georgia';ctx.textAlign='center'
  ctx.fillText(text,w/2,115,w-56)
  ctx.fillStyle='#dbc298';ctx.font='bold 32px Arial';ctx.fillText(sub,w/2,184,w-74)
 },512,240)
 return new T.MeshStandardMaterial({map,roughness:.71})
}
function curveSign(right){
 const map=texture((c,w,h)=>{
  c.fillStyle='#17498d';c.fillRect(0,0,w,h)
  c.fillStyle='#fffef4'
  if(!right){c.translate(w,0);c.scale(-1,1)}
  c.beginPath()
  for(const [x,y] of [[.08,.015],[.49,.015],[.925,.5],[.49,.985],[.08,.985],[.515,.5]])c.lineTo(w*x,h*y)
  c.closePath();c.fill()
 },256,256)
 return new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.041,roughness:.65})
}
function markers({geom,put,cellAt,metal}){
 const signs=[curveSign(false),curveSign(true)]
 const white=mat(0xe4e1d5),foil=mat(0xd0d5d4,.352,.29)
 const foot=mat(0x736a5b,.91)
 geom.postTip=new T.SphereGeometry(.1,10,5,0,2*PI,0,PI*.5)
 for(const {point:a,s,d,side,arrow} of delineators()){
  cellAt(s)
  const base=bed(s,d-width(s),side)
  if(arrow){
   const y=base+1.184
   put('box',metal,a.x,base+.56,a.z,.073,1.44,.069,-a.h)
   put('box',metal,a.x,y,a.z,.606,.606,.149,-a.h)
   for(const dir of [-1,1]){
    const yaw=-a.h+(dir===1?0:PI)-side*dir*.086
    put('plane',signs[Number(-side*dir>0)],a.x-dir*.106*sin(a.h),y,a.z+dir*.106*cos(a.h),.6,.6,1,yaw)
   }
  }else{
   put('cyl',white,a.x,base+.522,a.z,.1,1.356,.1,-a.h)
   put('postTip',white,a.x,base+1.2,a.z,1,1,1,-a.h)
   put('cyl',foil,a.x,base+.9,a.z,.102,.2,.102,-a.h)
   put('cyl',foot,a.x,base-.009,a.z,.128,.086,.128,-a.h)
  }
 }
 return signs
}
export function vignoble({A,geom,put,cellAt,beam}){
 const r=random(51331)
 const leaves=new T.MeshLambertMaterial({map:A.vines,side:T.DoubleSide,vertexColors:true,alphaTest:.49})
 const time={value:0},gust={value:0},snow={value:0}
 leaves.userData.shadowFoliage='grape'
 leaves.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{vineTime:time,vineWind:gust,vineSnow:snow})
  shader.vertexShader='uniform float vineTime,vineWind;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
   #include <begin_vertex>
   vec3 p=(instanceMatrix*vec4(position,1.)).xyz;
   float wobble=sin(vineTime+1.317*p.x+.437*p.z)+.37*cos(2.4*vineTime+2.2*p.z);
   transformed.x+=vineWind*.0037*wobble*position.y;
  `)
  shader.fragmentShader='uniform float vineSnow;\n'+shader.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal*=faceDirection;').replace('#include <map_fragment>',`
   #include <map_fragment>
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.67,.69),vineSnow*.82);
  `)
 }
 const vineWood=new T.MeshLambertMaterial({map:A.wood,color:0x9a8673})
 const stake=new T.MeshLambertMaterial({map:A.wood,color:0xb4a38c})
 const metal=mat(0x858782,.7,.53),wire=mat(0x39362f,.72,.44)
 wire.userData.noShadow=true
 const signs=markers({geom,put,cellAt,metal})
 const stone=new T.MeshStandardMaterial({map:A.stone,normalMap:A.stoneN,color:0xf1c38f,roughness:.87})
 const cap=new T.MeshStandardMaterial({map:A.forms,color:0xdfbe91,roughness:.89}),rust=mat(0x7d6853,.92)
 const board=[plaque('Les Vignes','CAVE   •   300 m'),plaque('Clos du Moulin','DOMAINE   •   1876')]
 const stats={parcels:parcels.length,rows:0,vines:0,posts:0,wireM:0,wallM:0}
 for(let i=0;i<4;i++)geom['vine'+i]=foliage(i)
 geom.cane=new T.CylinderGeometry(.019,.032,1,4,1,true)
 geom.cane.name='grape trunk'
 geom.trellis=new T.BoxGeometry()
 geom.trellis.name='grape stake'
 for(const {p,s,sites} of rows()){
  stats.rows++
  cellAt(s)
  let prev=null
  for(let i=0;i<sites.length;i++){
   const a=sites[i],y=bed(a.s,a.d,p.side),angle=a.heading
   const end=i===0||i===sites.length-1
   if(end||i%5===0){
    const high=1.316+r()*.077
    const radius=end?.089:.055
    const lean=end?(i===0?.092:-.092):.012
    const x0=a.x+(end?0:.18)*sin(angle),z0=a.z+(end?0:.18)*cos(angle)
    put('trellis',end||p.id%2===0?stake:metal,x0,y+high*.5-.14,z0,radius,high+.31,radius,angle,lean)
    stats.posts++
    const loc=h=>{
     const dz=(h-high*.5+.14)*Math.tan(lean)
     return {x:x0+dz*sin(angle),y:y+h,z:z0+dz*cos(angle)}
    }
    if(prev){
     for(const h of [.59,1.08]){
      const q=prev(h),p=loc(h)
      beam(wire,q,p,.009)
      stats.wireM+=Math.hypot(p.x-q.x,p.z-q.z,p.y-q.y)
     }
    }
    prev=loc
   }
   if(end||r()<.032)continue
   const h=.95+r()*.173+.054*cos(a.s*.23+a.d*.394)
   const tilt=(r()-.5)*.24
   put('cane',vineWood,a.x,y+.226,a.z,1,.828,1,angle,tilt,.092)
   put('box',vineWood,a.x,y+.53,a.z,.037,.039,.614,angle,.063+tilt)
   put('vine'+Math.floor(r()*4),leaves,a.x,y+.283,a.z,.92+.21*r(),h,1.14,angle+(r()-.5)*.156+(r()<.5?0:PI),-.035,.039)
   stats.vines++
  }
 }
 // The gap in each low wall aligns with the open headland beside the rows.
 for(const p of parcels){
  const pos=(s,d=p.side===1?2.15:2.66)=>at(s,p.side*(width(s)+d))
  const offset=p.side===1?0:PI
  if(p.wall){
   let s=p.a+6
   while(s<p.b-6){
    const len=min(p.b-6-s,1.88+r()*.38)
    const a=pos(s),b=pos(s+len),H=.586+.066*cos(s*.17)+r()*.012
    const l=Math.hypot(b.x-a.x,b.z-a.z),yaw=Math.atan2(a.x-b.x,a.z-b.z)
    cellAt(s)
    put('box',stone,(a.x+b.x)*.5,H*.5-.095,(a.z+b.z)*.5,.462,H+.192,l+.016,yaw)
    const n=4
    for(let i=0;i<n;i++){
     const m=pos(s+len*(i+.5)/n)
     put('box',r()<.16?rust:cap,m.x,H+.045+r()*.006,m.z,.501+r()*.017,.115+r()*.007,l/n-.006,-m.h,.011*r(),r()*.012-.006)
    }
    stats.wallM+=l;s+=len
   }
  }
  if(p.side===1){
   const s=p.a+5.25
   cellAt(s)
   for(const i of [-1,1]){
    const x=pos(s,2.38+i*.521)
    put('box',stake,x.x,.779,x.z,.096,1.98,.092,-x.h)
   }
   const x=pos(s,2.38),f=pos(s-.056,2.38)
   put('box',rust,x.x,1.431,x.z,1.57,.745,.083,-x.h)
   put('plane',board[p.id%2],f.x,1.431,f.z,1.54,.719,1,-f.h+offset)
  }
 }
 stats.wallM=+stats.wallM.toFixed(2);stats.wireM=+stats.wireM.toFixed(2)
 return {stats,update(sim,w){
  for(const m of signs)m.emissiveIntensity=Math.sin((w.hour-6)*PI/12)>.07?.041:.23
  time.value=sim.time*(1.145+.11*w.wind)
  gust.value=w.wind;snow.value=w.snow
  leaves.visible=w.season!=='winter'
  leaves.color.set(w.season==='autumn'?0xffa141:w.season==='spring'?0xd7fc95:0xdee5c9)
  cap.color.set(0xf6d8ad).lerp(new T.Color(0xe4e8e8),w.snow)
 }}
}
