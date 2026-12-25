// The places of hall 4: a whole car front with both doors and both mirrors, a robot that turns its head, a ring of light with the street around it.
// Everything is instanced and moved in the vertex shader like in halls 2 and 3 (rig-stations.js); the street comes from look-street.js.
import * as T from 'three'
import {GLTFLoader} from '../vendor/GLTFLoader.js'
import {RigStations,chunk,head,state} from './rig-stations.js'
import {Street,loadStreet,ROWPX,LOOKPX,NB} from './look-street.js'
import {PLATE} from './look-layout.js'
import {situations,rules,places,INFO,ROW} from './look-core.js'
import {EYE_RIG,GLASS,NORMALS,CURVE} from './look-geometry.js'
import {cabinMaterial,loadGrain,icons,displays} from './look-cabin.js'
export {ROWPX,NB,EYE_RIG,GLASS,NORMALS}
const f5=v=>v.toFixed(5),V=a=>`vec3(${a.map(f5)})`
// GLSL: direction in which a point p of a mirror shows the street for the eye e, and the picture there
export const mirrorCode=`
int mirrorOf(vec3 p){return p.y>.1?0:p.y<-.7?1:2;}
vec3 mirrorRay(vec3 p,vec3 e){int k=mirrorOf(p);vec3 c=k==0?${V(GLASS[0])}:k==1?${V(GLASS[1])}:${V(GLASS[2])},n=normalize((k==0?${V(NORMALS[0])}:k==1?${V(NORMALS[1])}:${V(NORMALS[2])})+(k==2?vec3(0.):(p-c)*${f5(CURVE)}));return reflect(normalize(p-e),n);}
vec3 screenToLight(vec3 c){return c*(c*(c*.305306011+.682171111)+.012522878);}
`
export async function loadLook(G,base='public/'){
 const L=new GLTFLoader(),[robot,place,rig,shadow,street,grain,arms]=await Promise.all([L.loadAsync(base+'gym-g1.glb'),L.loadAsync(base+'gym-place.glb'),L.loadAsync(base+'look-rig.glb'),new T.TextureLoader().loadAsync(base+'look-rig-shadow.png'),loadStreet(base),loadGrain(base),L.loadAsync(base+'look-arms.glb')]),models={}
 shadow.colorSpace=T.NoColorSpace;shadow.anisotropy=8;const take=(g,root)=>root.scene.traverse(o=>{if(o.isMesh){let n=o;while(n.parent&&n.parent!==root.scene)n=n.parent;(models[g+n.name]??=[]).push(o)}});take('g1-',robot);take('place-',place);take('rig-',rig);take('arms-',arms);cabinMirror(models);return {G,models,shadow,films:[],street,grain,icons:icons()}
}
// The mirror in the cabin is not part of the scanned car: flat glass of 22 x 6.6 cm (real car) in a round housing, on a short arm from the windscreen
function cabinMirror(models){
 const C=new T.Vector3(...GLASS[2]),N=new T.Vector3(...NORMALS[2]),U=new T.Vector3(0,0,1).cross(N).normalize(),Vv=N.clone().cross(U),M=new T.Matrix4().makeBasis(U,Vv,N).setPosition(C)
 const shape=(w,h,r)=>{const s=new T.Shape(),x=w/2,y=h/2;s.moveTo(-x+r,-y);s.lineTo(x-r,-y);s.quadraticCurveTo(x,-y,x,-y+r);s.lineTo(x,y-r);s.quadraticCurveTo(x,y,x-r,y);s.lineTo(-x+r,y);s.quadraticCurveTo(-x,y,-x,y-r);s.lineTo(-x,-y+r);s.quadraticCurveTo(-x,-y,-x+r,-y);return s}
 const ready=g=>{const q=g.index?g:Object.assign(g,{index:new T.BufferAttribute(new Uint16Array(g.attributes.position.count).map((_,i)=>i),1)});return {geometry:q,material:{name:'cabin'}}},glass=new T.ShapeGeometry(shape(.1716,.0515,.016),6).translate(0,0,.0006).applyMatrix4(M)
 const box=new T.ExtrudeGeometry(shape(.1760,.0560,.018),{depth:.016,bevelEnabled:true,bevelThickness:.007,bevelSize:.0035,bevelSegments:4,curveSegments:6}).translate(0,0,-.0236).applyMatrix4(M),a=C.clone().addScaledVector(N,-.028).addScaledVector(Vv,.012),b=new T.Vector3(.372,-.362,1.176),d=b.clone().sub(a),arm=new T.CylinderGeometry(.0075,.0055,d.length(),12).applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.clone().normalize())).translate(...a.clone().addScaledVector(d,.5).toArray())
 for(const low of ['','low_']){(models['rig-'+low+'car-mirror']??=[]).push(ready(glass));(models['rig-'+low+'car-plastic']??=[]).push(ready(box),ready(arm))}
}
// rain on the windscreen and the side windows as the robot sees it: small round drops, dark above and bright below because they turn the picture around, and a few that run down
const dropCode=`
float dh(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
vec4 drops(vec3 l,float t){vec2 s=vec2(l.y+l.x*.6,l.z-l.x*.25);vec4 o=vec4(0.);for(int k=0;k<2;k++){float f=k==0?78.:150.;vec2 g=s*f,c=floor(g);float life=t*(k==0?.10:.16)+dh(c+7.)*9.,age=fract(life),id=dh(c+floor(life)*3.7+float(k)*11.);if(id<(k==0?.86:.80))continue;vec2 q=fract(g)-.5-(vec2(dh(c+1.3),dh(c+4.1))-.5)*.45;float r=(k==0?.27:.24)*(.5+.5*fract(id*17.))*(1.-.35*age),d=length(q*vec2(1.,.86))/r;if(d<1.){float up=q.y/r;o=vec4(mix(vec3(.62,.65,.68),vec3(.10,.11,.12),smoothstep(-.7,.8,up))+vec3(.35)*smoothstep(.35,.0,length(q/r-vec2(-.3,-.35))),(1.-smoothstep(.72,1.,d))*.50*(1.-smoothstep(.8,1.,age)));}}return o;}
`
const zoneCode='int zone(float a){a*=57.29578;return a>70.?0:a>28.?1:a>-16.?2:a>-46.?3:a>-81.?4:5;}\n'
export class LookStations extends RigStations{
 // solo: one place without ring and floor, for the eye camera. share: textures of the other places
 constructor(assets,plan,{mirror=false,solo=false,share=null,tile}={}){
  super(Object.assign({},assets,{solo,share}),plan,{mirror});this.reach=2.5;
  if(!solo){this.streetView=new Street(assets.street,this,{tile});const R=this.ringU,V=this.streetView;R.all.value=V.all.target.texture;R.heroMap.value=V.hero.target.texture;R.tiles.value=V.all.tex;R.heroTiles.value=V.hero.tex}
 }
 // eye camera: every material can also write numbers instead of light (see Street.numbers). Must be called before the first picture
 countable(){
  const u=this.ringU.idMode;this.root.traverse(o=>{const m=o.material;if(!m||m.userData.countable)return;m.userData.countable=true;const key=m.isShaderMaterial?'':m.customProgramCacheKey(),tail=/glass/.test(key)&&!/head|robot/.test(key)?'if(idMode>.5)discard;':`if(idMode>.5)gl_FragColor=vec4(${/mirror/.test(key)?'idHere':'0.'},0.,0.,1.);`,add=f=>'uniform float idMode;\n'+f.replace(/\}\s*$/,tail+'}')
   if(m.isShaderMaterial){m.uniforms.idMode=u;m.fragmentShader=add(m.fragmentShader)}else{const old=m.onBeforeCompile;m.onBeforeCompile=(s,r)=>{old?.(s,r);s.uniforms.idMode=u;s.fragmentShader=add(s.fragmentShader)};m.customProgramCacheKey=()=>key+'-id'}})
 }
 get rowPixels(){return ROWPX}
 get neck(){return true}
 // colours of the place: also used before the constructor of this class has run
 get ringU(){return this._ringU??={all:{value:null},heroMap:{value:null},tiles:{value:null},heroTiles:{value:null},hero:{value:-1},eye:{value:new T.Vector3(...EYE_RIG)},shine:{value:1},eyeOnly:{value:0},dim:{value:1},wet:{value:0},rainT:{value:0},idMode:{value:0},grainMap:{value:this.grain??null},iconMap:{value:this.icons??null},from:{value:new T.Vector3()},aim:{value:new T.Vector4()}}}
 special(name,low){
  const std=q=>new T.MeshStandardMaterial(q),glow=c=>s=>{s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`outgoingLight=${c};\n#include <opaque_fragment>`)}
  if(name==='lens')return [std({color:'#c8d2da',roughness:.05,metalness:.75}),null]
  if(name==='drl')return [std({color:'#000'}),glow('vec3(2.6,2.75,2.9)')]
  if(name==='mirror')return [std({color:'#000',roughness:.1}),s=>{Object.assign(s.uniforms,this.ringU);s.fragmentShader='float idHere=0.;uniform sampler2D all,heroMap,tiles,heroTiles;uniform float hero,dim;uniform vec3 eye;flat varying float vRow;\n'+mirrorCode+s.fragmentShader.replace('#include <opaque_fragment>',`{
   vec3 r=mirrorRay(vL,eye);float az=atan(r.y,r.x),el=r.z/length(r.xy);bool mine=abs(vRow-hero)<.5;int which=mirrorOf(vL),k=mine?which+1:int(vRow+.5);vec4 a=mine?texelFetch(heroTiles,ivec2(0,k),0):texelFetch(tiles,ivec2(0,k),0),b=mine?texelFetch(heroTiles,ivec2(1,k),0):texelFetch(tiles,ivec2(1,k),0);
   float u=mod(b.x-az,6.2831853)/b.y;vec2 q=a.xy+vec2(clamp(u,.002,.998),clamp((el-b.z)/b.w,.01,.99))*a.zw;idHere=texture2D(heroMap,q).r;idHere+=idHere>.0?float(which+1)*32./255.:0.;if(idHere>.9)idHere=0.;vec3 c=screenToLight(mine?texture2D(heroMap,q).rgb:textureLod(all,q,0.).rgb);
   // outside: the own car stands at the inner edge of the picture. In the cabin: the frame of the rear window, seats in front of it
   float back=mod(az,6.2831853)-3.14159265;if(which<2){float own=which==0?back:-back;float o=smoothstep(-.004,.006,own+.012-max(0.,-el)*.10);if(o>.5)idHere=0.;c=mix(c,vPaint*.30*dim*dim,o);}
   else{float w=abs(back),rest=max(abs(w-.078)-.034,el+.050),frame=max(max(w-.150-.25*(el+.03),el-.040),-.070-el);frame=max(frame,-max(rest,el+.052));float in_=smoothstep(.002,-.002,frame);if(in_<.5)idHere=0.;c=mix(vec3(.016,.017,.018)+.010*smoothstep(.02,.0,frame),c*.86,in_);}
   outgoingLight=c*1.15;}\n#include <opaque_fragment>`);s.vertexShader='flat varying float vRow;\n'+s.vertexShader.replace('#include <begin_vertex>','vRow=aStation.z;\n#include <begin_vertex>').replace('vec3 transformed=placeP(position);share();','vRow=aStation.z;vec3 transformed=placeP(position);share();')}]
  const own=cabinMaterial(this,name,low);if(own)return own
  // seen from inside, roof and pillars are covered with the cloth of the roof
  if(name==='paint'&&this.solo)return [new T.MeshPhysicalMaterial({roughness:.42,metalness:.55,clearcoat:1,clearcoatRoughness:.03}),s=>{s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\nbool cloth=vL.z>.878&&abs(vL.y+.300)<.665;diffuseColor.rgb=cloth?(vL.z>1.10?vec3(.38,.36,.34):vec3(.05,.051,.054)):vPaint;').replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nif(cloth){metalnessFactor=0.;roughnessFactor=.95;}').replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\nif(cloth)material.clearcoat=0.;')}]
  // the face: two small lights show where the robot looks
  if(name==='face')return {key:'face',extra:s=>{Object.assign(s.uniforms,{shine:this.ringU.shine,eyeOnly:this.ringU.eyeOnly});s.vertexShader='uniform float eyeOnly;\n'+s.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\nif(eyeOnly>.5)gl_Position=vec4(2.,2.,2.,1.);');s.fragmentShader='uniform float shine;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`{vec2 q=vec2(abs(vL.y)-.027,vL.z-.437);float e=smoothstep(.0125,.0085,length(q*vec2(1.,1.25)))*step(.03,vL.x);outgoingLight=mix(outgoingLight,vec3(.35,1.,.86)*3.2*shine,e);}\n#include <opaque_fragment>`)}}
  // glass: the pane through which the robot looks just now gets a mint shine
  if(name==='glass')return s=>{Object.assign(s.uniforms,this.ringU);s.vertexShader='flat varying float vLook;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>').replace('share();',`share();vLook=raw1(${LOOKPX+1}).x;`).replace('void main() {','vec4 raw1(int c){return texelFetch(poseB,ivec2(c,gRow()),0);}\nvoid main() {');s.fragmentShader='flat varying float vLook;uniform float eyeOnly,wet,rainT;\n'+dropCode+zoneCode+s.fragmentShader.replace('#include <opaque_fragment>','{float q=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));int z=zone(vLook);bool side=vL.x<.62&&(vL.y>.2||vL.y<-.8);bool on=side?(vL.y>-.3?z==0:z==5):false;diffuseColor.a=clamp(.10+q*.55,0.,.85);if(on&&eyeOnly<.5){outgoingLight+=vec3(.02,.42,.33);diffuseColor.a=max(diffuseColor.a,.42);}if(eyeOnly>.5){diffuseColor.a=.03+min(q*.10,.10);if(wet>.5){vec4 w=drops(vL,rainT);vec3 pn=normalize(cross(dFdx(vL),dFdy(vL)));if(abs(pn.y)<.6){float lim=.500+.19*(vL.x-.22);w.a*=1.-smoothstep(lim-.03,lim,abs(vL.y+.300));}outgoingLight=mix(outgoingLight,w.rgb,step(.01,w.a));diffuseColor.a=max(diffuseColor.a,w.a);}}}\n#include <opaque_fragment>')}
 }
 instanced(g0,list,mat,{layers=[0],order=0,lod='all'}={}){
  for(const l of this.withMirror?layers:layers.filter(l=>!l)){const g=new T.InstancedBufferGeometry();g.index=g0.index;for(const k in g0.attributes)g.setAttribute(k,g0.attributes[k]);g.setAttribute('_ao',new T.InstancedBufferAttribute(new Float32Array(4*this.n).fill(1),4));g.setAttribute('_body',new T.InstancedBufferAttribute(new Float32Array(this.n),1));const a=new T.InstancedBufferAttribute(new Float32Array(this.n*3),3);a.setUsage(T.DynamicDrawUsage);g.setAttribute('aStation',a);const o=new T.Mesh(g,mat);o.frustumCulled=false;o.layers.set(l);o.renderOrder=order;this.root.add(o);this.sets.push({o,a,lod:l?'m':lod,tris:(g.index?.count??0)/3})}
 }
 towers(){
  if(this.solo)return;const R=2.15,A=125*Math.PI/180,N=72,p=[],u=[],ix=[],lo=-.245,hi=.285;for(let i=0;i<=N;i++){const a=A-2*A*i/N;for(const e of [lo,hi]){p.push(EYE_RIG[0]+R*Math.cos(a),R*Math.sin(a),EYE_RIG[2]+R*e);u.push(a,e)}if(i<N){const k=2*i;ix.push(k,k+2,k+1,k+1,k+2,k+3)}}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setIndex(ix)
  // the ring: what the street looks like from the head of this robot. From inside it is a screen, from outside a thin veil, so that everybody sees the robot through it
  const m=new T.ShaderMaterial({uniforms:{...this.U,...this.ringU},transparent:true,depthWrite:false,side:T.DoubleSide,vertexShader:chunk('static',this.G)+'uniform vec3 from;uniform vec4 aim;varying vec2 vU;flat varying float vRow,vLook,vFade,vClear;void main(){share();vU=uv;vec2 c=vec2(aStation.x,aStation.y-.035),d=aim.xz-from.xz;float t=clamp(dot(c-from.xz,d)/max(dot(d,d),1e-3),0.,1.),q=length(c-from.xz-d*t);vClear=length(c-aim.xz)<1.6?1.:mix(1.,smoothstep(2.2,2.9,q),aim.w);vRow=aStation.z;vLook=px('+(LOOKPX+1)+').x;vFade=texelFetch(poseB,ivec2('+(LOOKPX+4)+',gRow()),0).w;gl_Position=projectionMatrix*modelViewMatrix*vec4(placeP(position),1.);}',
   fragmentShader:head+state+mirrorCode+`uniform sampler2D all,heroMap,tiles,heroTiles;uniform float hero;varying vec2 vU;flat varying float vRow,vLook,vFade,vClear;
   void main(){bool mine=abs(vRow-hero)<.5;int k=mine?0:int(vRow+.5);vec4 a=mine?texelFetch(heroTiles,ivec2(0,k),0):texelFetch(tiles,ivec2(0,k),0),b=mine?texelFetch(heroTiles,ivec2(1,k),0):texelFetch(tiles,ivec2(1,k),0);vec2 q=a.xy+vec2((b.x-vU.x)/b.y,(vU.y-b.z)/b.w)*a.zw;vec3 c=screenToLight(mine?texture2D(heroMap,q).rgb:texture2D(all,q).rgb);
    float e=min(vU.y-(${f5(lo)}),${f5(hi)}-vU.y),w=fwidth(vU.y),side=smoothstep(0.,.10,${f5(A)}-abs(vU.x)),line=1.-smoothstep(.0045,.0045+w,e);vec3 l=stateLight();
    // the part of the street that the robot sees now is brighter
    float d=abs(vU.x-vLook);float seen=1.-smoothstep(.55,.66,d),focus=1.-smoothstep(.10,.24,d);c*=mix(.42,1.,seen)*(1.+.22*focus);c*=mix(.25,1.,vFade);
    float in_=gl_FrontFacing?1.:0.;float al=mix(.20,.93,in_)*side;c*=mix(.75,1.25,in_);float mark=(1.-smoothstep(.008,.008+w*1.5,abs(d-.61)))*.55;c=mix(c,l*1.6,line*.9);al=max(al,line*side*.9);c+=l*mark*in_*.5;if(vClear<.01)discard;gl_FragColor=vec4(c,al*vClear);}`})
  this.instanced(g,null,m,{layers:[0,1],order:6})
  // direction of the eyes: a narrow fan of light
  const fan=new T.BufferGeometry();{const p=[],u=[],ix=[];for(let i=0;i<=8;i++){const a=(i/8-.5)*.34;p.push(0,0,0,Math.cos(a),Math.sin(a),0);u.push(i/8,0,i/8,1);if(i<8){const k=2*i;ix.push(k,k+1,k+3,k,k+3,k+2)}}fan.setAttribute('position',new T.Float32BufferAttribute(p,3));fan.setAttribute('uv',new T.Float32BufferAttribute(u,2));fan.setIndex(ix)}
  this.fan={value:1};const beam=new T.ShaderMaterial({uniforms:{...this.U,power:this.fan},transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,vertexShader:chunk('head',this.G)+`varying vec2 vU;void main(){share();vU=uv;float yaw=px(${LOOKPX+1}).x;vec3 e=headTurn(vec3(.075,0.,.102))+qr(pq(31),NECK)+px(30).xyz;float r=yaw>.95?.55:yaw>.6?.62:yaw<-1.0?1.05:1.0;vec3 q=rotZ(yaw,position*r);q.z-=.055*position.x*r;gl_Position=projectionMatrix*modelViewMatrix*vec4(world(e+q),1.);}`,
   fragmentShader:head+state+'uniform float power;varying vec2 vU;void main(){float s=1.-abs(vU.x*2.-1.);float a=smoothstep(0.,.5,s)*(1.-vU.y)*(1.-vU.y)*.75+.10*smoothstep(0.,.5,s)*(1.-vU.y);gl_FragColor=vec4(vec3(.25,1.,.82)*a*power,a);}'});this.instanced(fan,null,beam,{order:7})
 }
 // instruments behind the wheel and the display in the middle
 screen(){displays(this)}
 floorMarks(){
  if(this.solo)return;const c=document.createElement('canvas');c.width=1280;c.height=192;const g=c.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,1280,192);g.fillStyle='#fff';g.textAlign='center';g.textBaseline='middle';g.font='600 84px "Segoe UI",Arial';for(let i=0;i<10;i++)g.fillText(String(i),i*64+32,52);g.textAlign='left';g.font='600 62px "Segoe UI",Arial';g.fillText('right',10,145);g.fillText('wrong',200,145);const t=this.digits=new T.CanvasTexture(c);t.anisotropy=8
  const {x,z,w,d}=PLATE,cx=-z,cy=-x,q=this.quadGeometry([[[cx,cy,.004],[0,-w/2-.12,0],[d/2+.12,0,0],0]])
  const m=new T.ShaderMaterial({uniforms:{...this.U,digits:{value:t},shadow:{value:this.shadow}},transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,vertexShader:chunk('static',this.G)+'attribute float kind;varying vec2 u;varying vec2 vP;flat varying vec4 vW;flat varying float vN;void main(){share();u=uv;vP=position.xy;vW=px(INFO+5);vN=aStation.z+1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(placeP(position),1.);}',
   fragmentShader:head+state+`uniform sampler2D digits,shadow;varying vec2 u;varying vec2 vP;flat varying vec4 vW;flat varying float vN;
   float rb(vec2 p,vec2 h,float r){vec2 q=abs(p)-h+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
   float num(vec2 p,float v,float n){float x=p.x*n,i=floor(x);if(i<0.||i>=n||p.y<0.||p.y>1.)return 0.;float e=pow(10.,n-1.-i),k=mod(floor((v+.01)/e),10.);if(v<e&&i<n-1.)return 0.;vec2 s=vec2((k+.14+.72*fract(x))/20.,1.-(1.-p.y)*.5);return textureLod(digits,s,clamp(log2(max(length(dFdx(p)),length(dFdy(p)))*110.),0.,5.)).r;}
   float word(vec2 p,vec4 r){if(p.x<0.||p.x>1.||p.y<0.||p.y>1.)return 0.;return textureLod(digits,vec2(mix(r.x,r.z,p.x),mix(r.y,r.w,p.y)),clamp(log2(max(length(dFdx(p)),length(dFdy(p)))*90.),0.,5.)).r;}
   void main(){vec2 p=vec2(${f5(cy)}-vP.y,vP.x-${f5(cx)});float e=rb(p,vec2(${f5(w/2)},${f5(d/2)}),.20),w=fwidth(e);float in_=1.-smoothstep(-w,w,e),line=1.-smoothstep(.011,.011+w,abs(e+.03)),halo=exp(-max(e,0.)*18.)*step(0.,e)*.20+exp(-abs(e+.03)*24.)*.10;
    vec2 s=vec2((vP.x+1.)/3.4,1.-(1.4-vP.y)/3.4);float sh=(s.x<0.||s.x>1.||s.y<0.||s.y>1.)?1.:texture2D(shadow,s).r;vec3 l=stateLight();float grid=0.;vec2 gq=abs(fract(p*5.)-.5);float gw=fwidth(p.x)*5.;grid=(1.-smoothstep(.0,gw+.02,.5-max(gq.x,gq.y)))*(1.-smoothstep(.02,.25,gw));
    vec3 col=mix(vec3(.0125,.0135,.0145),vec3(.024,.026,.028),grid*.6);float a=0.;vec2 n=(p-vec2(${f5(-w/2+.12)},${f5(-d/2+.09)}));a+=num(vec2(n.x/.34,n.y/.19),vN,3.)*.9;vec2 r=n-vec2(.95,.0);for(int i=0;i<2;i++){vec4 k=i==0?vec4(0.,0.,.11,.48):vec4(.152,0.,.30,.48);float ww=(k.z-k.x)*1.6;a+=word(vec2((r.x-float(i)*.78)/ww,(r.y-.02)/.13),k)*.45;a+=num(vec2((r.x-float(i)*.78-ww-.03)/.36,(r.y-.01)/.15),i==0?vW.x:vW.y,4.)*.95;}
    float o=in_*.80;col+=vec3(.55,.60,.60)*a*in_;col*=sh;col+=l*(line*1.5+halo*.9);o=max(o,max(line,halo));o=max(o,(1.-sh)*.9);gl_FragColor=vec4(col,clamp(o,0.,1.));}`})
  const o=new T.Mesh(q,m);o.frustumCulled=false;o.layers.set(0);o.renderOrder=-1;this.root.add(o)
 }
 // all numbers of robot i after the poses of its body
 row(i){const d=this.U.poseB.value.image.data,o=i*ROWPX*4+NB*8;return d.subarray(o,o+ROW)}
 dispose(){this.streetView?.dispose();if(this.solo){this.root.traverse(o=>{o.geometry?.dispose();o.material?.dispose?.()});this.root.removeFromParent()}else super.dispose()}
}
