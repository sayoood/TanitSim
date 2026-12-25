import * as T from 'three'
import {axles,steerAt} from './axles.js'
import {openArches} from './wheel-cut.js'

// Single indexed surface, vertex colours in linear light. Finish stores
// roughness and metalness independently of the vehicle finish shader.
function builder(){
 const pos=[],rgb=[],finish=[],index=[],colour=new T.Color()
 function point(x,y,z,[hex,rough,metal]){
  colour.setHex(hex)
  rgb.push(colour.r,colour.g,colour.b);finish.push(rough,metal)
  pos.push(x,y,z)
  return pos.length/3-1
 }
 function lathe(profile,surface,n,y=0,z=0,start=0,arc=2*Math.PI){
  const first=pos.length/3,full=arc===2*Math.PI
  for(let k=0;k<profile.length;k++){
   const [x,r,c=surface]=profile[k]
   for(let i=0;i<n;i++){
    const t=start+arc*i/(full?n:n-1)
    point(x,y+r*Math.cos(t),z+r*Math.sin(t),c)
    if(k>0&&(full||i<n-1)){
     const a=first+(k-1)*n+i,b=first+(k-1)*n+(i+1)%n
     index.push(a,b,a+n,b,b+n,a+n)
    }
   }
  }
 }
 function strip(rows,angle,mat){
  const first=pos.length/3
  for(const [x,r,offset,width] of rows){
   const t=angle+offset
   for(const side of [-1,1])point(x,r*Math.cos(t)-side*width*Math.sin(t),r*Math.sin(t)+side*width*Math.cos(t),mat)
  }
  for(let i=first;i<pos.length/3-2;i+=2)index.push(i,i+2,i+1,i+1,i+2,i+3)
 }
 function spoke(rows,angle,face,flank){
  strip(rows,angle,face)
  // Two bevels then recessed flanks. Separate normals retain machined edges.
  for(const side of [-1,1]){
   const first=pos.length/3
   for(const [x,r,t,width] of rows){
    const c=Math.cos(t+angle),s=Math.sin(t+angle)
    for(const [inset,extra,m] of [[0,0,face],[.005,.004,flank],[.025,.006,flank]]){
     const u=side*(width+extra)
     point(x-inset,r*c-u*s,r*s+u*c,m)
    }
   }
   for(let i=first;i<pos.length/3-3;i+=3)for(let k=i;k<i+2;k++){
    if(side===1)index.push(k,k+3,k+1,k+1,k+3,k+4)
    else index.push(k,k+1,k+3,k+3,k+1,k+4)
   }
  }
 }
 function build(){
  const out=new T.BufferGeometry()
  out.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  out.setAttribute('color',new T.Float32BufferAttribute(rgb,3))
  out.setAttribute('finish',new T.Float32BufferAttribute(finish,2))
  out.setIndex(index);out.computeVertexNormals();out.computeBoundingSphere()
  return out
 }
 return {lathe,spoke,strip,build}
}
const rubber=[0x272829,.84,.025],tread=[0x343434,.9,0],groove=[0x171719,.96,0]
const recess=[0x1d1e20,.7,.25],graphite=[0x53575d,.37,.57],disc=[0x69696a,.52,.65]
const polished=[0xd4d8da,.27,.68],dark=[0x101113,.96,0]
export function wheelGeometry(g,near){
 const {lathe,spoke,strip,build}=builder()
 const {r,rim:m,spokes,split}=g,w=g.width*.5,n=near?56:24
 const face=[g.alloy,.314,.64]
 const top=[]
 if(near)for(const d of [-.61,-.23,.23,.61]){
  const x=w*d
  top.push([x-.005,r,tread],[x-.003,r-.007,groove],[x+.003,r-.007,groove],[x+.005,r,tread])
 }
 lathe([[-w*.92,m],[-w,r-.046],[-w*.92,r-.013],[-w*.78,r,tread],...top,
  [w*.78,r,tread],[w*.93,r-.012],[w,r-.036],[w*.99,m+.018],[w*.92,m-.004]],rubber,n)
 if(near)for(const [x,y] of [[.995,m+.025],[1,r-.04]])
  lathe([[w*x-.003,y+.002],[w*x+.0015,y],[w*x-.003,y-.002]],rubber,n)
 if(near){
  // Raised shoulder blocks, with a small stagger between successive ribs.
  for(let i=0;i<80;i++){
   const a=2*Math.PI*i/80
   strip([[w*1.004,r-.036,.036,.003],[w*.934,r-.011,.016,.0045],[w*.796,r-.0005,0,.005]],a,[0x303133,.9,0])
  }
  for(const [x,radius] of [[.989,m+.015],[.996,m+.033]]){
   lathe([[w*x-.003,radius+.002],[w*x+.002,radius],[w*x-.003,radius-.002]],tread,n)
  }
 }
 const f=w*.925
 lathe([[-w*.94,m+.004],[f-.007,m+.004],[f,m,polished],[f,m-.009,face],
  [f-.008,m-.014,graphite],[-w*.94,m-.014,recess]],graphite,n)
 // Annular friction track, unswept lip, recessed rotor hat.
 if(near){
  const ring=[0x8c8a83,.42,.7],wear=[0x747573,.39,.66]
  lathe([[f-.073,m*.789],[f-.051,m*.789],[f-.05,m*.769,wear],[f-.05,m*.73,ring],
   [f-.05,m*.695,wear],[f-.05,m*.64,ring],[f-.05,m*.605,wear],[f-.05,m*.541,ring],
   [f-.05,m*.509,wear],[f-.05,m*.455,graphite],[f-.044,m*.439,graphite],[f-.044,.001,recess]],disc,n)
  lathe([[f-.044,.081],[f-.031,.081],[f-.031,.066,recess]],graphite,36)
 }else lathe([[f-.06,m*.782],[f-.048,m*.782],[f-.048,.005]],disc,n)
 lathe([[f-.041,.073],[f-.011,.071],[f-.008,.061,face],[f-.008,.001,face]],graphite,near?32:12)
 for(let i=0;i<spokes;i++){
  const t=2*Math.PI*i/spokes
  const blade=split?.009:.019
  for(const side of split?[-1,1]:[0]){
   const start=[f-.008,.051,side*.074,blade],end=[f-.005,m-.005,.048+side*.126,blade+.004]
   if(near)spoke([start,[f-.003,m*.54,.008+side*.105,blade-.001],[f,m*.86,.039+side*.115,blade],end],t,face,graphite)
   else strip([start,end],t,face)
  }
 }
 if(near){
  lathe([[f-.006,.023],[f-.001,.023],[f+.001,.021],[f+.001,.001,graphite]],graphite,24)
  lathe([[f-.009,.032],[f-.004,.031,polished],[f-.004,.027,recess],[f-.004,.0001,recess]],face,24)
  for(let i=0;i<5;i++){
   const a=2*Math.PI*(i+.45)/5,y=.044*Math.cos(a),z=.044*Math.sin(a)
   lathe([[f-.009,.009],[f-.006,.008],[f-.006,.003]],recess,10,y,z)
   lathe([[f-.006,.0058],[f-.002,.0056],[f-.002,.0001,polished]],graphite,6,y,z)
  }
 }
 return build()
}

function liner(g){
 const {lathe,build}=builder()
 const w=g.width*.5
 // The upper return between the tyre and the sheet metal and recessed
 // inner wall are fixed to the car, never spinning with the alloy.
 lathe([[-w*1.86,g.arch+.005],[w*.88,g.arch+.005],[w*.88,g.arch-.003],[-w*1.86,g.arch-.003],[-w*1.86,0]],dark,26,0,0,-1.96,3.92)
 return build()
}
function caliper(g){
 const {lathe,build}=builder()
 const x=g.width*.4625,m=g.rim
 const block=[0x494945,.81,.19],steel=[0x9d9790,.48,.48]
 // Cast body follows the knuckle through steering, not the spinning disc.
 lathe([[x-.084,m*.72],[x-.079,m*.843],[x-.046,m*.846],[x-.034,m*.796],
  [x-.033,m*.577],[x-.039,m*.514],[x-.046,m*.514]],block,14,0,0,1.165,.824)
 for(const a of [1.223,1.745])lathe([[x-.048,m*.833],[x-.035,m*.835],[x-.031,m*.793],[x-.031,m*.57],[x-.039,m*.54]],graphite,5,0,0,a,.177)
 lathe([[x-.032,m*.7],[x-.03,m*.69],[x-.03,m*.665],[x-.032,m*.651]],steel,8,0,0,1.27,.609)
 return build()
}
function finishMaterial(){
 const m=new T.MeshStandardMaterial({vertexColors:true,metalness:1,roughness:1,envMapIntensity:.7})
 m.customProgramCacheKey=()=>'alloys-1'
 m.onBeforeCompile=shader=>{
  shader.vertexShader='attribute vec2 finish; varying vec2 wheelPBR;\n'+shader.vertexShader
   .replace('#include <begin_vertex>','#include <begin_vertex>\nwheelPBR=finish;')
  shader.fragmentShader='varying vec2 wheelPBR;\n'+shader.fragmentShader
   .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=wheelPBR.x;')
   .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=wheelPBR.y;')
 }
 return m
}
const shared=new WeakMap(),states=new WeakMap()
const transform=new T.Matrix4(),spin=new T.Matrix4(),sideFlip=new T.Matrix4().makeRotationY(Math.PI)
export function mountWheels(obj){
 const g=axles[obj.userData.variant]
 if(!g)return
 const body=obj.children[0],source=body.geometry
 if(!shared.has(source))shared.set(source,{
  near:wheelGeometry(g,true),far:wheelGeometry(g,false),lining:liner(g),brake:caliper(g),
  cut:openArches(source,g),material:finishMaterial()
 })
 const a=shared.get(source)
 function add(geometry,name){
  const m=new T.InstancedMesh(geometry,a.material,4)
  m.castShadow=m.receiveShadow=true;m.visible=false;m.name=name
  m.boundingSphere=new T.Sphere(new T.Vector3(0,g.r,0),Math.hypot(g.right,Math.max(-g.front,g.rear))+g.arch+.12)
  obj.add(m)
  return m
 }
 const wells=add(a.lining,'Wheel wells'),wheels=add(a.far,'Rolling wheels'),brakes=add(a.brake,'Brake calipers')
 for(let i=0;i<4;i++){
  transform.makeRotationY(i%2?0:Math.PI).setPosition(i%2?g.right:g.left,g.r,i<2?g.front:g.rear)
  wells.setMatrixAt(i,transform)
 }
 states.set(obj,{body,source,g,a,wheels,wells,brakes})
}
export function poseWheels(obj,c,enabled,distance2,time){
 const state=states.get(obj)
 if(!state)return
 const {body,source,g,a,wheels,wells,brakes}=state
 brakes.visible=enabled&&distance2<22*22
 body.geometry=enabled?a.cut:source
 wheels.visible=wells.visible=enabled
 if(!enabled)return
 wheels.geometry=distance2<22*22?a.near:a.far
 if(!c&&state.parked)return
 const roll=c?.roll,angle=roll?.[4]??0
 for(let i=0;i<4;i++){
  const x=i%2?g.right:g.left
  const metres=roll?.[i]??(c?.elevated?c.v*time:0)
  const phase=-metres/g.r+((obj.userData.finishId*13+17*i)%43)*.127
  const toe=i<2?-steerAt(g,x,angle):0
  transform.makeRotationY(toe+(i%2?0:Math.PI)).setPosition(x,g.r,i<2?g.front:g.rear)
  if(i%2===0)transform.multiply(spin.makeRotationX(Math.PI))
  brakes.setMatrixAt(i,transform)
  transform.makeRotationY(toe).multiply(spin.makeRotationX(phase))
  if(i%2===0)transform.multiply(sideFlip)
  transform.setPosition(x,g.r,i<2?g.front:g.rear)
  wheels.setMatrixAt(i,transform)
 }
 wheels.instanceMatrix.needsUpdate=true
 brakes.instanceMatrix.needsUpdate=true
 if(!c)state.parked=true
}
