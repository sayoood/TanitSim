// The places of hall 5: the car front of hall 4, a van and a truck cab, all with the same robot. The van and the truck are models of our own (gym/tools/truck-rig.py) that bend in the vertex shader to the size of the vehicle:
// width, floor height, steering wheel, mirrors and eye height follow the formulas of truck-geometry.js, so the picture shows exactly the driver place that the physics uses.
import * as T from 'three'
import {RigStations,chunk as base,head,state,patch} from './rig-stations.js'
import {LookStations,loadLook} from './look-stations.js'
import {cabinMaterial} from './look-cabin.js'
import {Street,ROWPX,LOOKPX,NB} from './truck-street.js'
import {PLATE} from './truck-layout.js'
import {INFO,ROW,VEHICLES,unpack,nameOf} from './truck-core.js'
import {K,EYE_RIG,RADIUS,cabGLSL,cabAt,styleOf} from './truck-geometry.js'
import {displays} from './truck-cabin.js'
export {ROWPX,NB}
const f5=v=>v.toFixed(5),SEEN=['robot','head','throttle','brake']
// ---------------------------------------------------------------- vertex code
// ref: numbers of the model that is bent (info in truck-rig.bin). The driver sits at y = 0, so inside the cab his side and the other side are stretched separately; the front stays symmetric
const bend=q=>`const vec3 REF=vec3(${f5(q.W)},${f5(q.MID)},${f5(q.LIFT)});
vec3 bend(vec3 p){vec3 c=cabNow(cabL());float a=(c.y+c.x)/(REF.y+REF.x),b=(c.y-c.x)/(REF.y-REF.x);return vec3(p.x,mix(p.y>0.?p.y*a:p.y*b,c.y+(p.y-REF.y)*c.x/REF.x,smoothstep(.55,.80,p.x)),p.z<.18?.18+(p.z-.18)*(c.z+.18)/(REF.z+.18):p.z);}
vec3 bendN(vec3 n){vec3 c=cabNow(cabL());return normalize(vec3(n.x,n.y*REF.x/c.x,n.z*(position.z<.18?(REF.z+.18)/(c.z+.18):1.)));}
`
const wheelAt='vec3(mix(.345,.285,cabL()),0.,mix(.7881,.7681,cabL()))',tilt='radians(mix(14.,35.,cabL()))'
const tyre=s=>[`vec3 c=cabNow(cabL());float z=bend(vec3(ARCH.x,0.,ARCH.y)).z,h=px(INFO).x,d=sign(h)*-log(1.-min(abs(h),2.56)/2.6)/mix(5.,7.7,cabL());p*=z+c.z;return world(rotZ(d,vec3(${s>0?'-p.y,p.x':'p.y,-p.x'},p.z))+vec3(ARCH.x,c.y+${s>0?'':'-'}1.*(c.x-ARCH.z),z));`,`float h=px(INFO).x,d=sign(h)*-log(1.-min(abs(h),2.56)/2.6)/mix(5.,7.7,cabL());return worldN(rotZ(d,vec3(${s>0?'-p.y,p.x':'p.y,-p.x'},p.z)));`]
const mirror=(s,l)=>{const turn=`mirF(mirN(cabL(),${s}.,false))*transpose(mirF(mirN(${f5(l)},${s}.,false)))`;return [`return world(mirC(cabL(),${s}.,false)+${turn}*p);`,`return worldN(${turn}*p);`]}
export function chunk(kind,G,style='car',info){
 let s=base(kind,G);const swap=(a,b)=>{let found=false;s=s.replace(a,()=>{found=true;return b});if(!found)throw Error('The vertex code of hall 2 has changed: '+a)},q=info?.[style==='car'?'van':style]
 swap('vec3 world(vec3 p){return vec3(aStation.x-p.y,p.z,aStation.y-p.x);}',`uniform float soloLift;float cabL(){return texelFetch(poseB,ivec2(${LOOKPX+14},gRow()),0).w/8.;}float liftOf(){return soloLift>-90.?soloLift:${f5(K*1.17)}*cabL();}vec3 world(vec3 p){return vec3(aStation.x-p.y,p.z+liftOf(),aStation.y-p.x);}${cabGLSL}`)
 const own={wheel:()=>[`return world(rotY(${tilt},rotX(px(INFO).x,p*(mix(.135,.1605,cabL())/${style==='car'?'.135':'.1605'})))+${wheelAt}+EASY*px(INFO+1).x);`,`return worldN(rotY(${tilt},rotX(px(INFO).x,p)));`],stalk:()=>[`return world(rotY(${tilt},p)+${wheelAt});`,`return worldN(rotY(${tilt},p));`],cab:()=>['return world(bend(p));','return worldN(bendN(p));'],plinth:()=>['return world(vec3(p.xy,p.z*liftOf()));','return worldN(p);'],tyreL:()=>tyre(1),tyreR:()=>tyre(-1),mirL:()=>mirror(1,q.lam),mirR:()=>mirror(-1,q.lam),mirF:()=>[`return world(bend(vec3(${q.mirrors.mirF.map(f5)}))+p);`,'return worldN(p);']}[kind]
 if(own){const [P,N]=own();swap(/^vec3 placeP\(vec3 p\)\{.*\}$/m,(/bend|ARCH/.test(P+N)?bend(q)+`const vec3 ARCH=vec3(${f5(q.archX)},${f5(q.archZ)},${style==='truck'?'.17':'.13'});\n`:'')+`vec3 placeP(vec3 p){${P}}`);swap(/^vec3 placeN\(vec3 p\)\{.*\}$/m,`vec3 placeN(vec3 p){${N}}`)}
 return s
}
// ---------------------------------------------------------------- files
export async function loadTruck(G,base='public/'){
 const get=async()=>{const r=await fetch(base+'truck-rig.bin');if(!r.ok)throw Error('Cannot load the cabs');return r.arrayBuffer()},[look,buf]=await Promise.all([loadLook(G,base),get()]),[h,o]=unpack(buf)
 const rig={info:h.info,meshes:h.meshes.map(m=>{const v=m.v,g=new T.BufferGeometry(),p6=6*v+(-6*v&3),a=o+m.at,q=new Int16Array(buf,a,3*v),pos=new Float32Array(3*v);for(let i=0;i<3*v;i++)pos[i]=q[i]/h.scale;const f=m.fine?2:1,nn=new(m.fine?Int16Array:Int8Array)(buf,a+p6,4*v),light=new(m.fine?Uint16Array:Uint8Array)(buf,a+p6,4*v),ao=new Float32Array(4*v);for(let i=0;i<v;i++)ao.fill(light[4*i+3]/(m.fine?65535:255),4*i,4*i+4)
  g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(nn,4,true));g.setAttribute('_ao',new T.BufferAttribute(ao,4));g.setIndex(new T.BufferAttribute(m.big?new Uint32Array(buf,a+p6+4*v*f,3*m.t):new Uint16Array(buf,a+p6+4*v*f,3*m.t),1));return {...m,geometry:g}})}
 // screens: place of the four corners in the picture
 for(const m of rig.meshes)if(m.material==='cluster'||m.material==='centre')m.geometry.setAttribute('uv',new T.Float32BufferAttribute([1,1,0,1,0,0,1,0],2))
 return {...look,rig}
}
// ---------------------------------------------------------------- places
export class TruckStations extends RigStations{
 constructor(assets,plan,{mirror=false,solo=false,share=null,tile,fleet}={}){
  super(Object.assign({},assets,{solo,share}),plan,{mirror});this.reach=2.6;this.vehicles(fleet)
  if(!solo){this.streetView=new Street(assets.street,this,{tile});const R=this.ringU,V=this.streetView;R.all.value=V.all.target.texture;R.heroMap.value=V.hero.target.texture;R.tiles.value=V.all.tex;R.heroTiles.value=V.hero.tex}
 }
 vehicles(fleet){this.styles=this.layout.st.map(p=>styleOf(fleet?.[p.group]??0))}
 get rowPixels(){return ROWPX}
 get neck(){return true}
 get ringU(){return Object.getOwnPropertyDescriptor(LookStations.prototype,'ringU').get.call(this)}
 get soloLift(){return this._soloLift??={value:-99}}
 special(name,low){return LookStations.prototype.special.call(this,name,low)}
 code(kind,style){return chunk(kind,this.G,style??'car',this.rig.info)}
 // like RigStations.mesh, with the vertex code of this hall. style: only places with this kind of cab show it (null: all)
 mesh(src,lod,kind,mat,layer,{key='',extra,shadow=true,order=0,style=SEEN.includes(kind)?null:'car'}={}){
  if(layer===1&&!this.withMirror)return;const {G,n}=this,U={...this.U,soloLift:this.soloLift},g=new T.InstancedBufferGeometry(),s0=src.geometry;g.index=s0.index;for(const k in s0.attributes)g.setAttribute(k,s0.attributes[k])
  if(!g.attributes._body)g.setAttribute('_body',new T.InstancedBufferAttribute(new Float32Array(n),1));if(!g.attributes._ao)g.setAttribute('_ao',new T.InstancedBufferAttribute(new Float32Array(4*n).fill(1),4))
  const a=new T.InstancedBufferAttribute(new Float32Array(n*3),3);a.setUsage(T.DynamicDrawUsage);g.setAttribute('aStation',a);patch(mat,kind,U,G,key,extra);const first=mat.onBeforeCompile,was=base(kind,G),now=this.code(kind,style)
  mat.onBeforeCompile=(s,r)=>{first(s,r);if(!s.vertexShader.includes(was))throw Error('The vertex code of hall 2 has changed.');s.vertexShader=s.vertexShader.replace(was,()=>now)};mat.customProgramCacheKey=()=>'truck-'+kind+key+(style??'all')
  const o=new T.Mesh(g,mat);o.frustumCulled=false;o.layers.set(layer);o.renderOrder=order
  if(layer===0&&shadow&&!this.solo){o.receiveShadow=true;if(lod==='r0'||lod==='r1'||lod==='p0'){o.castShadow=true;const d=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});d.onBeforeCompile=s=>{Object.assign(s.uniforms,U);s.vertexShader=now+s.vertexShader.replace('#include <begin_vertex>','vec3 transformed=placeP(position);')};d.customProgramCacheKey=()=>'truck-depth-'+kind+(style??'all');o.customDepthMaterial=d}}
  this.root.add(o);this.sets.push({o,a,lod,style,tris:(g.index?.count??0)/3});return o
 }
 instanced(g0,mat,{layers=[0],order=0,lod='all',style=null}={}){
  for(const l of this.withMirror?layers:layers.filter(l=>!l)){const g=new T.InstancedBufferGeometry();g.index=g0.index;for(const k in g0.attributes)g.setAttribute(k,g0.attributes[k]);if(!g.attributes._ao)g.setAttribute('_ao',new T.InstancedBufferAttribute(new Float32Array(4*this.n).fill(1),4));g.setAttribute('_body',new T.InstancedBufferAttribute(new Float32Array(this.n),1));const a=new T.InstancedBufferAttribute(new Float32Array(this.n*3),3);a.setUsage(T.DynamicDrawUsage);g.setAttribute('aStation',a);const o=new T.Mesh(g,mat);o.frustumCulled=false;o.layers.set(l);o.renderOrder=order;this.root.add(o);this.sets.push({o,a,lod:l?'m':lod,style,tris:(g.index?.count??0)/3})}
 }
 parts(){super.parts();this.cabs();if(!this.solo){const g=new T.BoxGeometry(1.95,1.66,1).translate(.18,-.30,-.5);this.mesh({geometry:g},'all','plinth',new T.MeshStandardMaterial({color:'#0d0f11',roughness:.4}),0,{key:'plinth',style:'car'})}}
 // surfaces of the van and the truck
 surface(name,low){
  const std=q=>new T.MeshStandardMaterial(q),glow=c=>s=>{s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`outgoingLight=${c};\n#include <opaque_fragment>`)},grain=(kind,color,rough)=>{const [m,x]=cabinMaterial(this,kind,low);m.color.set(color);if(rough)m.roughness=rough;return [m,x]}
  const paint=s=>{s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb=vPaint;')}
  switch(name){
   case'paint':return low?[std({roughness:.32,metalness:.35}),paint]:[new T.MeshPhysicalMaterial({roughness:.40,metalness:.50,clearcoat:1,clearcoatRoughness:.03}),paint]
   case'plastic':return [std({color:'#1a1c1f',roughness:.60})]
   case'black':return [std({color:'#0a0b0c',roughness:.30})]
   case'soft':return grain('skin','#2b2e32',.78)
   case'lining':return cabinMaterial(this,'lining',low)
   case'carpet':return [std({color:'#141618',roughness:.97})]
   case'rubber':return [std({color:'#0b0b0c',roughness:.86})]
   case'steel':return [std({color:'#2b3035',roughness:.48,metalness:.55})]
   case'alu':return [std({color:'#a9adb1',roughness:.34,metalness:1})]
   case'chrome':return [std({color:'#c9cdd0',roughness:.16,metalness:1})]
   case'gap':return [std({color:'#020202',roughness:.9})]
   case'lens':return [std({color:'#c8d2da',roughness:.05,metalness:.75})]
   case'drl':return [std({color:'#000'}),glow('vec3(2.6,2.75,2.9)')]
   case'cut':return [std({color:'#000'}),glow('stateLight()*2.6*clamp(.012/length(fwidth(vL)),.12,1.)')]
   case'amber':return [std({color:'#b04a08',roughness:.25}),glow('outgoingLight+vec3(.85,.26,.02)')]
   case'white':return [std({color:'#d5d8d9',roughness:.5})]
   case'letter':return [std({color:'#d3d7da',roughness:.24,metalness:.9})]
   case'belt':return [std({color:'#101113',roughness:.7})]
   case'fabric':return grain('skin','#474c52',.88)
   case'leather':return grain('leather','#6b3a20')
   case'stitch':return [std({color:'#c8702c',roughness:.65})]
   case'red':return [std({color:'#a81a12',roughness:.35})]
   case'marks':return [std({color:'#9aa2a6',roughness:.5}),glow('outgoingLight+vec3(.10)')]
   case'piano':return [std({color:'#050608',roughness:.07})]
   case'skin':return grain('skin','#26282b',.62)
   case'rimskin':return grain('skin','#2c2e31',.66)
   case'marker':return grain('marker','#12705d')
   case'logo':return cabinMaterial(this,'logo',low)
   case'visor':return [std({color:'#06080a',roughness:.06,transparent:true,opacity:.80,depthWrite:false})]
  }
  throw Error('Unknown surface '+name)
 }
 cabs(){
  const kinds={cab:['cab'],glass:['cab'],fix:['static'],wheel:['wheel'],column:['stalk'],tyre:['tyreL','tyreR'],mirL:['mirL'],mirR:['mirR'],mirF:['mirF']}
  for(const q of this.rig.meshes){
   if(q.material==='centre'||q.material==='cluster'||q.low&&(this.solo||q.group==='glass'))continue
   for(const style of ['wheel','column','tyre'].includes(q.group)?['van','truck']:[q.style])for(const kind of kinds[q.group]){
    if(q.group==='glass'){const g=new T.MeshPhysicalMaterial({color:'#0a1210',roughness:.02,transparent:true,opacity:.17,depthWrite:false,side:T.DoubleSide,envMapIntensity:1.6}),eyeOnly=this.ringU.eyeOnly;this.mesh(q,'all',kind,g,0,{key:'pane'+q.material,shadow:false,order:5,style,extra:s=>{s.uniforms.eyeOnly=eyeOnly;s.fragmentShader='uniform float eyeOnly;\n'+s.fragmentShader.replace('#include <opaque_fragment>','{float q=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));diffuseColor.a=eyeOnly>.5?.03+min(q*.10,.10):clamp(.12+q*.55,0.,.85);}\n#include <opaque_fragment>')}});continue}
    for(const layer of q.low&&this.withMirror?[0,1]:[0]){const [mat,extra]=q.material==='mirror'?this.glass(kind):this.surface(q.material,!!q.low);mat.side=q.material==='paint'||q.material==='plastic'?T.DoubleSide:T.FrontSide;this.mesh(q,layer?'m':q.low?'p1':'p0',kind,mat,layer,{key:q.material+(q.low?'l':''),extra,style,shadow:q.material!=='cut'&&q.material!=='visor',order:q.material==='visor'?6:0})}
   }}
 }
 // Mirror glass: every point shows the street in the direction in which the curved glass sends the view of the driver. The chosen robot has a picture of its own for each mirror, taken from the place of the mirror
 glass(kind){
  const s=kind==='mirR'?-1:1,front=kind==='mirF',I=this.rig.info.truck.mirrors.f;return [new T.MeshStandardMaterial({color:'#000',roughness:.1}),q=>{Object.assign(q.uniforms,this.ringU)
   q.vertexShader='varying vec3 vP;flat varying vec3 vMc,vMn;flat varying float vMr,vTile5,vRow5;\n'+q.vertexShader.replace('vec3 transformed=placeP(position);share();',`vec3 transformed=placeP(position);share();vRow5=aStation.z;${front?`vMc=bend(vec3(${this.rig.info.truck.mirrors.mirF.map(f5)}));vMn=vec3(${I.slice(3,6).map(f5)});vMr=${f5(I[6])};vTile5=6.;vP=vMc+position;`:`{float l=cabL();bool wide=position.z<-.168;vec3 c=mirC(l,${s}.,false);vMc=mirC(l,${s}.,wide);vMn=mirN(l,${s}.,wide);vMr=wide?${f5(RADIUS[3]*K)}:${f5(RADIUS[0]*K)};vTile5=${s>0?'wide?4.:1.':'wide?5.:2.'};vP=c+mirF(mirN(l,${s}.,false))*transpose(mirF(mirN(REFL,${s}.,false)))*position;}`}`).replace('void main() {',`const float REFL=${f5(this.rig.info.truck.lam)};\nvoid main() {`)
   q.fragmentShader='uniform sampler2D all,heroMap,tiles,heroTiles;uniform float hero;uniform vec3 eye;varying vec3 vP;flat varying vec3 vMc,vMn;flat varying float vMr,vTile5,vRow5;\nvec3 lin5(vec3 c){return c*(c*(c*.305306011+.682171111)+.012522878);}\n'+q.fragmentShader.replace('#include <opaque_fragment>',`{bool mine=abs(vRow5-hero)<.5;vec3 r=reflect(normalize(vP-(mine?eye:vec3(${EYE_RIG.map(f5)}))),normalize(vMn+(vP-vMc)/vMr));float az=atan(r.y,r.x),el=r.z/max(length(r.xy),.02);int k=mine?int(vTile5+.5):int(vRow5+.5);vec4 a=mine?texelFetch(heroTiles,ivec2(0,k),0):texelFetch(tiles,ivec2(0,k),0),b=mine?texelFetch(heroTiles,ivec2(1,k),0):texelFetch(tiles,ivec2(1,k),0);
    vec2 u=a.xy+vec2(clamp(mod(b.x-az,6.2831853)/b.y,.002,.998),clamp((el-b.z)/b.w,.01,.99))*a.zw;outgoingLight=lin5(mine?texture2D(heroMap,u).rgb:textureLod(all,u,0.).rgb)*1.15;}\n#include <opaque_fragment>`)}]
 }
 // ring of light with the street of this driver at the height of its eyes, and the direction in which it looks
 towers(){
  if(this.solo)return;const R=2.15,A=125*Math.PI/180,N=72,p=[],u=[],ix=[],lo=-.245,hi=.285;for(let i=0;i<=N;i++){const a=A-2*A*i/N;for(const e of [lo,hi]){p.push(EYE_RIG[0]+R*Math.cos(a),R*Math.sin(a),EYE_RIG[2]+R*e);u.push(a,e)}if(i<N){const k=2*i;ix.push(k,k+2,k+1,k+1,k+2,k+3)}}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setIndex(ix);const U={...this.U,...this.ringU,soloLift:this.soloLift}
  const m=new T.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,side:T.DoubleSide,vertexShader:this.code('static')+'uniform vec3 from;uniform vec4 aim;varying vec2 vU;flat varying float vRow,vLook,vFade,vClear;void main(){share();vU=uv;vec2 c=vec2(aStation.x,aStation.y-.035),d=aim.xz-from.xz;float t=clamp(dot(c-from.xz,d)/max(dot(d,d),1e-3),0.,1.),q=length(c-from.xz-d*t);vClear=length(c-aim.xz)<1.6?1.:mix(1.,smoothstep(2.2,2.9,q),aim.w);vRow=aStation.z;vLook=px('+(LOOKPX+1)+').x;vFade=texelFetch(poseB,ivec2('+(LOOKPX+4)+',gRow()),0).w;gl_Position=projectionMatrix*modelViewMatrix*vec4(placeP(position),1.);}',
   fragmentShader:head+state+`uniform sampler2D all,heroMap,tiles,heroTiles;uniform float hero;varying vec2 vU;flat varying float vRow,vLook,vFade,vClear;vec3 lin5(vec3 c){return c*(c*(c*.305306011+.682171111)+.012522878);}
   void main(){bool mine=abs(vRow-hero)<.5;int k=mine?0:int(vRow+.5);vec4 a=mine?texelFetch(heroTiles,ivec2(0,k),0):texelFetch(tiles,ivec2(0,k),0),b=mine?texelFetch(heroTiles,ivec2(1,k),0):texelFetch(tiles,ivec2(1,k),0);vec2 q=a.xy+vec2((b.x-vU.x)/b.y,(vU.y-b.z)/b.w)*a.zw;vec3 c=lin5(mine?texture2D(heroMap,q).rgb:texture2D(all,q).rgb);
    float e=min(vU.y-(${f5(lo)}),${f5(hi)}-vU.y),w=fwidth(vU.y),side=smoothstep(0.,.10,${f5(A)}-abs(vU.x)),line=1.-smoothstep(.0045,.0045+w,e);vec3 l=stateLight();float d=abs(vU.x-vLook);float seen=1.-smoothstep(.55,.66,d),focus=1.-smoothstep(.10,.24,d);c*=mix(.42,1.,seen)*(1.+.22*focus);c*=mix(.25,1.,vFade);
    float in_=gl_FrontFacing?1.:0.;float al=mix(.16,.93,in_)*side;c*=mix(.75,1.25,in_);float mark=(1.-smoothstep(.008,.008+w*1.5,abs(d-.61)))*.55;c=mix(c,l*1.6,line*.9);al=max(al,line*side*.9);c+=l*mark*in_*.5;if(vClear<.01)discard;gl_FragColor=vec4(c,al*vClear);}`});this.instanced(g,m,{layers:[0,1],order:6})
  const fan=new T.BufferGeometry();{const p=[],u=[],ix=[];for(let i=0;i<=8;i++){const a=(i/8-.5)*.34;p.push(0,0,0,Math.cos(a),Math.sin(a),0);u.push(i/8,0,i/8,1);if(i<8){const k=2*i;ix.push(k,k+1,k+3,k,k+3,k+2)}}fan.setAttribute('position',new T.Float32BufferAttribute(p,3));fan.setAttribute('uv',new T.Float32BufferAttribute(u,2));fan.setIndex(ix)}
  this.fan={value:1};const beam=new T.ShaderMaterial({uniforms:{...U,power:this.fan},transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,vertexShader:this.code('head')+`varying vec2 vU;void main(){share();vU=uv;float yaw=px(${LOOKPX+1}).x;vec3 e=headTurn(vec3(.075,0.,.102))+qr(pq(31),NECK)+px(30).xyz;float r=yaw>.95?.55:yaw>.6?.70:yaw<-1.0?1.25:1.0;vec3 q=rotZ(yaw,position*r);q.z-=.055*position.x*r;gl_Position=projectionMatrix*modelViewMatrix*vec4(world(e+q),1.);}`,
   fragmentShader:head+state+'uniform float power;varying vec2 vU;void main(){float s=1.-abs(vU.x*2.-1.);float a=smoothstep(0.,.5,s)*(1.-vU.y)*(1.-vU.y)*.75+.10*smoothstep(0.,.5,s)*(1.-vU.y);gl_FragColor=vec4(vec3(.25,1.,.82)*a*power,a);}'});this.instanced(fan,beam,{order:7})
 }
 screen(){displays(this)}
 // plate of each place: light line in the colour of its state, number, counters, name of the vehicle, soft shadow
 floorMarks(){
  if(this.solo)return;const c=document.createElement('canvas');c.width=1280;c.height=192;const g=c.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,1280,192);g.fillStyle='#fff';g.textAlign='center';g.textBaseline='middle';g.font='600 84px "Segoe UI",Arial';for(let i=0;i<10;i++)g.fillText(String(i),i*64+32,52);g.textAlign='left';g.font='600 62px "Segoe UI",Arial';g.fillText('right',10,145);g.fillText('wrong',200,145);const t=this.digits=new T.CanvasTexture(c);t.anisotropy=8
  const c2=document.createElement('canvas');c2.width=1024;c2.height=64*VEHICLES;const h=c2.getContext('2d');h.fillStyle='#000';h.fillRect(0,0,1024,c2.height);h.fillStyle='#fff';h.textBaseline='middle';h.font='600 50px "Segoe UI",Arial';for(let i=0;i<VEHICLES;i++)h.fillText(nameOf(i),6,64*i+34);const names=new T.CanvasTexture(c2);names.anisotropy=8
  const {x,z,w,d}=PLATE,cx=-z,cy=-x,q=this.quadGeometry([[[cx,cy,.004],[0,-w/2-.12,0],[d/2+.12,0,0],0]])
  const m=new T.ShaderMaterial({uniforms:{...this.U,soloLift:{value:0},digits:{value:t},names:{value:names},shadow:{value:this.shadow}},transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,vertexShader:this.code('static')+`varying vec2 vP;flat varying vec4 vW;flat varying float vN,vK;flat varying vec4 vB;void main(){share();vP=position.xy;vW=px(INFO+5);vN=aStation.z+1.;vK=texelFetch(poseB,ivec2(${LOOKPX+11},gRow()),0).x;float l=cabL();vB=vec4(cabNow(l).yx,l<.2?0.:l<.55?1.:2.,liftNow(l));gl_Position=projectionMatrix*modelViewMatrix*vec4(placeP(position),1.);}`.replace('void main(){',`float liftNow(float l){return ${f5(K*1.17)}*l;}void main(){`),
   fragmentShader:head+state+`uniform sampler2D digits,shadow,names;varying vec2 vP;flat varying vec4 vW,vB;flat varying float vN,vK;
   float rb(vec2 p,vec2 h,float r){vec2 q=abs(p)-h+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
   float num(vec2 p,float v,float n){float x=p.x*n,i=floor(x);if(i<0.||i>=n||p.y<0.||p.y>1.)return 0.;float e=pow(10.,n-1.-i),k=mod(floor((v+.01)/e),10.);if(v<e&&i<n-1.)return 0.;vec2 s=vec2((k+.14+.72*fract(x))/20.,1.-(1.-p.y)*.5);return textureLod(digits,s,clamp(log2(max(length(dFdx(p)),length(dFdy(p)))*110.),0.,5.)).r;}
   float word(vec2 p,vec4 r){if(p.x<0.||p.x>1.||p.y<0.||p.y>1.)return 0.;return textureLod(digits,vec2(mix(r.x,r.z,p.x),mix(r.y,r.w,p.y)),clamp(log2(max(length(dFdx(p)),length(dFdy(p)))*90.),0.,5.)).r;}
   void main(){vec2 p=vec2(${f5(cy)}-vP.y,vP.x-${f5(cx)});float e=rb(p,vec2(${f5(w/2)},${f5(d/2)}),.20),w=fwidth(e);float in_=1.-smoothstep(-w,w,e),line=1.-smoothstep(.011,.011+w,abs(e+.03)),halo=exp(-max(e,0.)*18.)*step(0.,e)*.20+exp(-abs(e+.03)*24.)*.10;
    vec2 s=vec2((vP.x+1.)/3.4,1.-(1.4-vP.y)/3.4);float sh=1.;if(vB.z<.5&&vB.w<.01)sh=(s.x<0.||s.x>1.||s.y<0.||s.y>1.)?1.:texture2D(shadow,s).r;else{float front=vB.z<.5?1.12:vB.z<1.5?1.36:.94,back=-.75,b=rb(vP-vec2((front+back)*.5,vB.x),vec2((front-back)*.5,vB.y),.12);sh=mix(.10,1.,smoothstep(-.30,.34,b));}vec3 l=stateLight();float grid=0.;vec2 gq=abs(fract(p*5.)-.5);float gw=fwidth(p.x)*5.;grid=(1.-smoothstep(.0,gw+.02,.5-max(gq.x,gq.y)))*(1.-smoothstep(.02,.25,gw));
    vec3 col=mix(vec3(.0125,.0135,.0145),vec3(.024,.026,.028),grid*.6);float a=0.;vec2 n=(p-vec2(${f5(-w/2+.12)},${f5(-d/2+.09)}));a+=num(vec2(n.x/.34,n.y/.19),vN,3.)*.9;vec2 r=n-vec2(1.35,.0);for(int i=0;i<2;i++){vec4 k=i==0?vec4(0.,0.,.11,.48):vec4(.152,0.,.30,.48);float ww=(k.z-k.x)*1.6;a+=word(vec2((r.x-float(i)*.78)/ww,(r.y-.02)/.13),k)*.45;a+=num(vec2((r.x-float(i)*.78-ww-.03)/.36,(r.y-.01)/.15),i==0?vW.x:vW.y,4.)*.95;}
    vec2 q=vec2((n.x-.36)/2.72,(n.y+.005)/.17);if(q.x>0.&&q.x<.36&&q.y>0.&&q.y<1.)a+=textureGrad(names,vec2(q.x,1.-(vK+1.-q.y)/${VEHICLES}.),dFdx(q)*vec2(1.,${f5(1/VEHICLES)}),dFdy(q)*vec2(1.,${f5(1/VEHICLES)})).r*.95;
    float o=in_*.80;col+=vec3(.55,.60,.60)*a*in_;col*=sh;col+=l*(line*1.5+halo*.9);o=max(o,max(line,halo));o=max(o,(1.-sh)*.9);gl_FragColor=vec4(col,clamp(o,0.,1.));}`})
  const o=new T.Mesh(q,m);o.frustumCulled=false;o.layers.set(0);o.renderOrder=-1;this.root.add(o)
 }
 select(c,Q){
  this.root.updateWorldMatrix(true,false);const W=this.root.matrixWorld,at=(this.cp??=new T.Vector3()).setFromMatrixPosition(c.matrixWorld).applyMatrix4((this.im??=new T.Matrix4()).copy(W).invert())
  const L=this.lists,F=(this.fr??=new T.Frustum()).setFromProjectionMatrix((this.pm??=new T.Matrix4()).multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse).multiply(W)),s=(this.sp??=new T.Sphere(new T.Vector3(),this.reach)),zoom=Math.tan(c.fov*Math.PI/360)/Math.tan(19*Math.PI/180);for(const q in L)L[q].length=0
  for(const p of this.layout.st){s.center.set(p.x+.2,1.1,p.z-.2);if(!F.intersectsSphere(s))continue;const d=s.center.distanceTo(at)*zoom;L[d<Q.near?'r0':d<Q.mid?'r1':'r2'].push(p);L[d<Q.place?'p0':'p1'].push(p);L.all.push(p);if(d<40)L.m.push(p)}
  L.all.sort((a,b)=>(b.x-at.x)**2+(b.z-at.z)**2-(a.x-at.x)**2-(a.z-at.z)**2);let tris=0;for(const q of this.sets){const a=q.a.array;let k=0;for(const p of L[q.lod])if(!q.style||this.styles[p.i]===q.style){a[3*k]=p.x;a[3*k+1]=p.z;a[3*k+2]=p.i;k++}if(k)q.a.needsUpdate=true;q.o.geometry.instanceCount=k;q.o.visible=k>0;if(q.lod!=='m')tris+=q.tris*k}return tris
 }
 row(i){const d=this.U.poseB.value.image.data,o=i*ROWPX*4+NB*8;return d.subarray(o,o+ROW)}
 dispose(){this.streetView?.dispose();if(this.solo){this.root.traverse(o=>{o.geometry?.dispose();o.material?.dispose?.()});this.root.removeFromParent()}else super.dispose()}
}
export {cabAt}
