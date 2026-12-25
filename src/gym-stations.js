// The driver places of TanitRLGym as one object for any three.js scene: robots, seats, wheels, pedals, monitors, reward lights, numbers.
// Used by the gym page (gym-hall.js) and by the hall in TaniWorld. All robots are instances; their body poses come from the physics
// engine through a small texture, so the processor never touches a vertex.
import * as T from 'three'
import {GLTFLoader} from '../vendor/GLTFLoader.js'
export const FILMS=8
import {PX,PZ,AISLE,CROSS,BLOCK,layout} from './gym-layout.js'
export {PX,PZ,AISLE,CROSS,BLOCK,layout}
// Vertex code shared by all parts: engine axes (x forward, y left, z up) to the hall, robots look to -z.
const chunk=(kind,G)=>`
uniform sampler2D poseA,poseB;uniform float poseT;attribute vec3 aStation;attribute float _body;attribute float _ao;varying float vAo;varying float vGlow;
int gRow(){return int(aStation.z+.5);}
vec4 px(int c){ivec2 k=ivec2(c,gRow());return mix(texelFetch(poseA,k,0),texelFetch(poseB,k,0),poseT);}
vec4 pq(int c){ivec2 k=ivec2(c,gRow());vec4 a=texelFetch(poseA,k,0),b=texelFetch(poseB,k,0);if(dot(a,b)<0.)b=-b;return normalize(mix(a,b,poseT)+vec4(0.,0.,0.,1e-6));}
vec3 qr(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
vec3 rotX(float a,vec3 v){float c=cos(a),s=sin(a);return vec3(v.x,c*v.y-s*v.z,s*v.y+c*v.z);}
vec3 rotY(float a,vec3 v){float c=cos(a),s=sin(a);return vec3(c*v.x+s*v.z,v.y,-s*v.x+c*v.z);}
vec3 world(vec3 p){return vec3(aStation.x-p.y,p.z,aStation.y-p.x);}vec3 worldN(vec3 p){return vec3(-p.y,p.z,-p.x);}
const int INFO=${G.nb*2};
vec3 placeP(vec3 p){
${kind==='robot'?'int b=int(_body+.5)*2;return world(qr(pq(b+1),p)+px(b).xyz);':
  kind==='wheel'?`float a=px(INFO).x;return world(rotY(${G.wheel.tilt.toFixed(6)},rotX(a,p))+vec3(${G.wheel.center.map(v=>v.toFixed(5))}));`:
  kind==='throttle'||kind==='brake'?`float a=px(INFO).${kind==='throttle'?'y':'z'}*.436332;return world(rotY(a,p)+vec3(${G.pivot[0].toFixed(5)},${G.pedalY[kind==='throttle'?0:1].toFixed(5)},${G.pivot[2].toFixed(5)}));`:'return world(p);'}
}
vec3 placeN(vec3 p){
${kind==='robot'?'return worldN(qr(pq(int(_body+.5)*2+1),p));':kind==='wheel'?`return worldN(rotY(${G.wheel.tilt.toFixed(6)},rotX(px(INFO).x,p)));`:
  kind==='throttle'||kind==='brake'?`return worldN(rotY(px(INFO).${kind==='throttle'?'y':'z'}*.436332,p));`:'return worldN(p);'}
}
`
const occlusion=`#include <aomap_fragment>
 {float ao=vAo;reflectedLight.indirectDiffuse*=ao;reflectedLight.directDiffuse*=mix(1.,ao,.55);reflectedLight.directSpecular*=ao;
  float nv=clamp(dot(geometryNormal,geometryViewDir),0.,1.);reflectedLight.indirectSpecular*=clamp(pow(nv+ao,exp2(-16.*material.roughness-1.))-1.+ao,0.,1.);}`
function patch(mat,kind,U,G,extra){
 mat.onBeforeCompile=s=>{Object.assign(s.uniforms,U)
  s.vertexShader=chunk(kind,G)+s.vertexShader.replace('#include <beginnormal_vertex>','vec3 objectNormal=placeN(normal);').replace('#include <begin_vertex>','vec3 transformed=placeP(position);vAo=_ao;vGlow=px(INFO+3).y;')
  s.fragmentShader='varying float vAo;varying float vGlow;\n'+s.fragmentShader.replace('#include <aomap_fragment>',occlusion);extra?.(s)}
 mat.customProgramCacheKey=()=>'gym-'+kind+(extra?'x':'');return mat
}
export async function loadStations(G,base='public/'){
 const L=new GLTFLoader(),[robot,place,shadow]=await Promise.all([L.loadAsync(base+'gym-g1.glb'),L.loadAsync(base+'gym-place.glb'),new T.TextureLoader().loadAsync(base+'gym-shadow.png')]),models={}
 shadow.colorSpace=T.NoColorSpace;shadow.anisotropy=8
 const take=(g,root)=>root.scene.traverse(o=>{if(o.isMesh){let n=o;while(n.parent&&n.parent!==root.scene)n=n.parent;(models[g+n.name]??=[]).push(o)}});take('g1-',robot);take('',place)
 // a blob can be searched on every web server
 const films=Array.from({length:FILMS},(_,i)=>{const v=document.createElement('video');Object.assign(v,{muted:true,playsInline:true,preload:'auto',loop:false});const ready=fetch(base+'gym-drive'+i+'.webm').then(r=>r.ok?r.blob():null).then(b=>{if(b)v.src=URL.createObjectURL(b)}).catch(()=>{});const t=new T.VideoTexture(v);t.colorSpace=T.SRGBColorSpace;t.minFilter=T.LinearFilter;t.generateMipmaps=false;return {video:v,texture:t,ready}})
 return {G,models,films,shadow}
}
export class Stations{
 // plan: result of layout(). mirror: also draw a light version on layer 1 for the reflection in the floor.
 constructor(assets,plan,{mirror=false}={}){
  Object.assign(this,assets);this.layout=plan;this.n=plan.st.length;this.withMirror=mirror;this.root=new T.Group();this.rowSize=this.G.nb*2+4;this.U={poseA:{value:null},poseB:{value:null},poseT:{value:0}}
  const tex=()=>{const t=new T.DataTexture(new Float32Array(this.rowSize*4*this.n),this.rowSize,this.n,T.RGBAFormat,T.FloatType);t.needsUpdate=true;return t};this.U.poseA.value=tex();this.U.poseB.value=tex();this.robots();this.shadows();this.signs()
 }
 dispose(){this.root.traverse(o=>{o.geometry?.dispose();o.material?.dispose?.();o.customDepthMaterial?.dispose?.()});this.root.removeFromParent();this.U.poseA.value.dispose();this.U.poseB.value.dispose()}
 robots(){
  this.sets=[];const {U,G,n}=this,flat=v=>new T.InstancedBufferAttribute(new Float32Array(n).fill(v),1)
  const mk=(name,lod,kind,mat,layer,extra)=>{if(layer===1&&!this.withMirror)return;for(const src of this.models[name]){
   const g=new T.InstancedBufferGeometry();g.index=src.geometry.index;for(const k in src.geometry.attributes)g.setAttribute(k,src.geometry.attributes[k]);if(!g.attributes._body)g.setAttribute('_body',flat(0));if(!g.attributes._ao)g.setAttribute('_ao',flat(1))
   const a=new T.InstancedBufferAttribute(new Float32Array(n*3),3);a.setUsage(T.DynamicDrawUsage);g.setAttribute('aStation',a);const o=new T.Mesh(g,patch(mat(src.material),kind,U,G,extra));o.frustumCulled=false;o.layers.set(layer);o.name=name
   if(layer===0){o.receiveShadow=true;if(lod==='r0'||lod==='r1'||lod==='p0'){o.castShadow=true;const d=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});d.onBeforeCompile=s=>{Object.assign(s.uniforms,U);s.vertexShader=chunk(kind,G)+s.vertexShader.replace('#include <begin_vertex>','vec3 transformed=placeP(position);')};d.customProgramCacheKey=()=>'gym-depth-'+kind;o.customDepthMaterial=d}}
   this.root.add(o);this.sets.push({o,a,lod,tris:g.index.count/3})}}
  const look={shell:{color:'#c9cbcc',roughness:.36,metalness:0,clearcoat:.35,clearcoatRoughness:.25},dark:{color:'#15171a',roughness:.48,metalness:.1},glass:{color:'#050607',roughness:.08,metalness:0,clearcoat:1,clearcoatRoughness:.04}}
  const robotM=low=>s=>{const q=look[s.name]??look.shell;return low?new T.MeshStandardMaterial({color:q.color,roughness:q.roughness,metalness:q.metalness}):new T.MeshPhysicalMaterial(q)}
  mk('g1-lod0','r0','robot',robotM(),0);mk('g1-lod1','r1','robot',robotM(1),0);mk('g1-lod2','r2','robot',robotM(1),0);mk('g1-lod2','m','robot',robotM(1),1)
  const placeM=s=>new T.MeshStandardMaterial({color:s.color,roughness:s.roughness,metalness:s.metalness})
  mk('static','p0','static',placeM,0);mk('static_low','p1','static',placeM,0);mk('static_low','m','static',placeM,1);mk('wheel','p0','wheel',placeM,0);mk('wheel_low','p1','wheel',placeM,0);mk('wheel_low','m','wheel',placeM,1);for(const k of ['throttle','brake'])mk(k,'p0',k,placeM,0)
  // reward light over the monitor
  const glow=s=>{s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>','{float g=clamp(vGlow,-1.,1.);outgoingLight=g<0.?vec3(1.,.03,.02)*5.:mix(vec3(1.,.09,.02)*2.2,vec3(.06,1.,.62)*3.4,smoothstep(.25,.85,g));}\n#include <opaque_fragment>')},black=()=>new T.MeshStandardMaterial({color:'#000'});mk('bar','all','static',black,0,glow);mk('bar','m','static',black,1,glow)
  // monitors: one draw call per film. The strip at the bottom shows the target and what the robot does.
  this.screens=[];const src=this.models.screen[0];for(const layer of this.withMirror?[0,1]:[0])for(let f=0;f<FILMS;f++){
   const g=new T.InstancedBufferGeometry();g.index=src.geometry.index;for(const k of ['position','normal','uv'])g.setAttribute(k,src.geometry.attributes[k]);const a=new T.InstancedBufferAttribute(new Float32Array(3*Math.ceil(n/FILMS+1)),3);a.setUsage(T.DynamicDrawUsage);g.setAttribute('aStation',a)
   const m=new T.ShaderMaterial({uniforms:{...U,map:{value:this.films[f].texture},on:{value:0}},vertexShader:chunk('static',G).replace('attribute float _body;attribute float _ao;','')+'varying vec2 vU;flat varying vec4 vA,vB;void main(){vU=vec2(uv.x,1.-uv.y);vA=px(INFO);vB=px(INFO+1);vAo=1.;vGlow=0.;gl_Position=projectionMatrix*modelViewMatrix*vec4(placeP(position),1.);}',
    fragmentShader:`uniform sampler2D map;uniform float on;varying vec2 vU;flat varying vec4 vA,vB;
    float bx(vec2 p,vec2 c,vec2 h){vec2 d=abs(p-c)-h;vec2 w=fwidth(p)*.7+1e-5;return (1.-smoothstep(-w.x,w.x,d.x))*(1.-smoothstep(-w.y,w.y,d.y));}
    void main(){vec3 c=on>.5?texture2D(map,vU).rgb:vec3(.05,.07,.08);c*=c*(c*.305306011+.682171111)+.012522878;vec2 p=vec2(vU.x*2.39,vU.y);float s=smoothstep(.2,.0,p.y);c*=1.-.78*s;
     vec3 mint=vec3(.12,.88,.62),red=vec3(1.,.12,.07),wh=vec3(.95);float ax=1.195;
     c=mix(c,vec3(.3),bx(p,vec2(ax,.085),vec2(.62,.004)));float a=clamp(vA.x/2.6,-1.,1.)*.62,r=clamp(vA.w/2.6,-1.,1.)*.62;c=mix(c,mint,bx(p,vec2(ax+a*.5,.085),vec2(abs(a)*.5,.013)));c=mix(c,wh,bx(p,vec2(ax+r,.085),vec2(.007,.036)));
     for(int i=0;i<2;i++){float x=i==0?2.24:.15,v=clamp(i==0?vA.y:vA.z,0.,1.),t=clamp(i==0?vB.x:vB.y,0.,1.);c=mix(c,vec3(.12),bx(p,vec2(x,.11),vec2(.02,.08)));c=mix(c,i==0?mint:red,bx(p,vec2(x,.03+v*.08),vec2(.02,v*.08)));c=mix(c,wh,bx(p,vec2(x,.03+t*.16),vec2(.034,.006)));}
     gl_FragColor=vec4(c*1.35,1.);}`});const o=new T.Mesh(g,m);o.frustumCulled=false;o.layers.set(layer);this.root.add(o);this.screens.push({o,a,f,layer,m})}
  this.lists={r0:[],r1:[],r2:[],p0:[],p1:[],all:[],m:[]}
 }
 shadows(){
  // soft shadow of each place, computed by ray tracing (gym/model/bake_ao.py)
  const q=new T.InstancedBufferGeometry(),p=[[-1,1,0,1],[-1,-1,0,0],[2,-1,1,0],[2,1,1,1]];q.setAttribute('position',new T.Float32BufferAttribute(p.flatMap(([x,y])=>[-y,.003,-x]),3));q.setAttribute('uv',new T.Float32BufferAttribute(p.flatMap(a=>a.slice(2)),2));q.setIndex([0,2,1,0,3,2]);q.setAttribute('aStation',new T.InstancedBufferAttribute(new Float32Array(this.layout.st.flatMap(s=>[s.x,s.z,s.i])),3));q.instanceCount=this.n
  const sm=new T.ShaderMaterial({uniforms:{map:{value:this.shadow}},vertexShader:'attribute vec3 aStation;varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position+vec3(aStation.x,0.,aStation.y),1.);}',fragmentShader:'uniform sampler2D map;varying vec2 u;void main(){gl_FragColor=vec4(vec3(texture2D(map,u).r),1.);}',blending:T.MultiplyBlending,premultipliedAlpha:true,depthWrite:false,transparent:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2});const sh=new T.Mesh(q,sm);sh.frustumCulled=false;sh.renderOrder=1;this.root.add(sh)
 }
 // station numbers on the floor and over the monitor
 signs(){
  const c=document.createElement('canvas');c.width=640;c.height=96;const g=c.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,640,96);g.fillStyle='#fff';g.font='600 84px "Segoe UI",Arial';g.textAlign='center';g.textBaseline='middle';for(let i=0;i<10;i++)g.fillText(String(i),i*64+32,52);const t=new T.CanvasTexture(c);t.anisotropy=8
  const q=new T.InstancedBufferGeometry(),p=[],u=[],k=[],ix=[],quad=(o,a,b,kind)=>{const i=p.length/3;for(const [s,r] of [[-1,-1],[1,-1],[1,1],[-1,1]]){p.push(...o.map((v,j)=>v+a[j]*s+b[j]*r));u.push((s+1)/2,(r+1)/2);k.push(kind)}ix.push(i,i+1,i+2,i,i+2,i+3)}
  // positions in the axes of the engine: x forward, y left, z up
  quad([1.236,0,1.015],[0,.085,0],[0,0,.036],0);quad([1.222,0,1.185],[0,-.075,0],[0,0,.032],0);quad([-.78,0,.006],[0,-.27,0],[.115,0,0],1)
  q.setAttribute('position',new T.Float32BufferAttribute(p,3));q.setAttribute('uv',new T.Float32BufferAttribute(u,2));q.setAttribute('kind',new T.Float32BufferAttribute(k,1));q.setIndex(ix);q.setAttribute('aStation',new T.InstancedBufferAttribute(new Float32Array(this.layout.st.flatMap(s=>[s.x,s.z,s.i])),3));q.instanceCount=this.n
  const m=new T.ShaderMaterial({uniforms:{map:{value:t}},transparent:true,polygonOffset:true,polygonOffsetFactor:-3,vertexShader:'attribute vec3 aStation;attribute float kind;varying vec2 u;flat varying vec2 k;void main(){u=uv;k=vec2(kind,aStation.z+1.);gl_Position=projectionMatrix*modelViewMatrix*vec4(aStation.x-position.y,position.z,aStation.y-position.x,1.);}',
   fragmentShader:'uniform sampler2D map;varying vec2 u;flat varying vec2 k;void main(){float x=u.x*3.4-.2,i=floor(x);vec2 gx=dFdx(vec2(u.x*.2448,u.y)),gy=dFdy(vec2(u.x*.2448,u.y));float a=0.;if(i>=0.&&i<3.){float d=mod(floor((k.y+.01)/pow(10.,2.-i)),10.);a=textureGrad(map,vec2((d+.14+.72*fract(x))/10.,u.y),gx,gy).r;}if(k.x<.5)gl_FragColor=vec4(mix(vec3(.012,.015,.017),vec3(.75,.8,.8),a),1.);else gl_FragColor=vec4(vec3(.62,.65,.64),a*.8);}'});const o=new T.Mesh(q,m);o.frustumCulled=false;o.renderOrder=2;this.root.add(o)
 }
 // one physics frame for all robots
 push(parts,first){const t=this.U.poseA.value,d=t.image.data,w=this.rowSize*4;parts.forEach((p,i)=>d.set(p.length<=d.length-first[i]*w?p:p.subarray(0,d.length-first[i]*w),first[i]*w));t.needsUpdate=true;[this.U.poseA.value,this.U.poseB.value]=[this.U.poseB.value,t]}
 info(i){const d=this.U.poseB.value.image.data,o=(i*this.rowSize+this.G.nb*2)*4;return d.subarray(o,o+16)}
 // For films: every monitor shows exactly the picture of time t (seconds).
 async filmsAt(t){await Promise.all(this.films.slice(0,this.n).map(({video:v,texture:x})=>v.readyState<1?0:new Promise(ok=>{v.pause();const at=Math.min(Math.max(0,t),v.duration-.06)+.001;if(Math.abs(v.currentTime-at)<.01)return ok();const end=setTimeout(ok,3000);v.addEventListener('seeked',()=>{clearTimeout(end);x.needsUpdate=true;ok()},{once:true});v.currentTime=at})))}
 // chooses the detail of each robot for this camera; returns the number of triangles
 select(c,Q){
  // everything in the axes of the hall, so the hall may stand anywhere
  this.root.updateWorldMatrix(true,false);const W=this.root.matrixWorld,at=(this.cp??=new T.Vector3()).setFromMatrixPosition(c.matrixWorld).applyMatrix4((this.im??=new T.Matrix4()).copy(W).invert())
  const L=this.lists,F=(this.fr??=new T.Frustum()).setFromProjectionMatrix((this.pm??=new T.Matrix4()).multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse).multiply(W)),s=(this.sp??=new T.Sphere(new T.Vector3(),1.5)),zoom=Math.tan(c.fov*Math.PI/360)/Math.tan(19*Math.PI/180);for(const q in L)L[q].length=0
  for(const p of this.layout.st){s.center.set(p.x,.6,p.z-.35);if(!F.intersectsSphere(s))continue;const d=s.center.distanceTo(at)*zoom;L[d<Q.near?'r0':d<Q.mid?'r1':'r2'].push(p);L[d<Q.place?'p0':'p1'].push(p);L.all.push(p);if(d<40)L.m.push(p)}
  let tris=0;const fill=(a,l,o)=>{const q=a.array;for(let i=0;i<l.length;i++){q[3*i]=l[i].x;q[3*i+1]=l[i].z;q[3*i+2]=l[i].i}a.needsUpdate=true;o.geometry.instanceCount=l.length;o.visible=l.length>0};for(const q of this.sets){fill(q.a,L[q.lod],q.o);if(q.lod!=='m')tris+=q.tris*L[q.lod].length}
  for(const q of this.screens){fill(q.a,(q.layer?L.m:L.all).filter(p=>p.i%FILMS===q.f),q.o);q.m.uniforms.on.value=this.films[q.f].video.readyState>=2?1:0}
  return tris
 }
}
