// The training places of the car halls: a slice of an Audi Q4 with one working door, and a robot. Everything is an instance; door angle,
// wheel, pedals and all 44 links of each robot come from the physics engine through a small texture, so the processor never touches a vertex.
import * as T from 'three'
import {GLTFLoader} from '../vendor/GLTFLoader.js'
import {PLATE} from './rig-layout.js'
import {stages,LENGTH,INFO} from './rig-core.js'
const NB=44
export const paints=['#0d5a52','#b9bdc0','#7d0f14','#12233f','#c8c2b4','#1b1d20','#3b4a2c','#7a4a16']
const f5=v=>v.toFixed(5)
// Vertex code shared by all parts: engine axes (x forward, y left, z up) to the hall; the cars look to -z.
export const chunk=(kind,G)=>`
uniform sampler2D poseA,poseB;uniform float poseT;attribute vec3 aStation;attribute float _body;attribute vec4 _ao;varying float vAo;varying vec4 vS;varying vec3 vL;varying vec3 vPaint;uniform vec3 paints[8];
int gRow(){return int(aStation.z+.5);}
vec4 px(int c){ivec2 k=ivec2(c,gRow());return mix(texelFetch(poseA,k,0),texelFetch(poseB,k,0),poseT);}
vec4 pq(int c){ivec2 k=ivec2(c,gRow());vec4 a=texelFetch(poseA,k,0),b=texelFetch(poseB,k,0);if(dot(a,b)<0.)b=-b;return normalize(mix(a,b,poseT)+vec4(0.,0.,0.,1e-6));}
vec3 qr(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
vec3 rotX(float a,vec3 v){float c=cos(a),s=sin(a);return vec3(v.x,c*v.y-s*v.z,s*v.y+c*v.z);}
vec3 rotY(float a,vec3 v){float c=cos(a),s=sin(a);return vec3(c*v.x+s*v.z,v.y,-s*v.x+c*v.z);}
vec3 rotZ(float a,vec3 v){float c=cos(a),s=sin(a);return vec3(c*v.x-s*v.y,s*v.x+c*v.y,v.z);}
vec3 world(vec3 p){return vec3(aStation.x-p.y,p.z,aStation.y-p.x);}vec3 worldN(vec3 p){return vec3(-p.y,p.z,-p.x);}
const int INFO=${NB*2};const vec3 HINGE=vec3(${f5(G.hinge[0])},${f5(G.hinge[1])},0.),EASY=vec3(${G.wheel.easy.map(f5)})${G.flap?`,HINGE2=vec3(${G.flap.point.map(f5)}),PIN=vec3(${G.flap.axis.map(f5)})`:''};
${G.flap?'vec3 rotA(float a,vec3 v){float c=cos(a);return v*c+cross(PIN,v)*sin(a)+PIN*dot(PIN,v)*(1.-c);}\n':''}// hall 4: the head turns on its neck and stays level (px ${NB*2+INFO/4+1}: direction of the head)
const vec3 NECK=vec3(0.,0.,.335);vec3 headTurn(vec3 v){return rotZ(px(${NB*2+INFO/4+1}).x,rotY(.03,v));}
// the car of halls 3 and 4 has both front doors in the same parts: only the one of the driver (y > 0) turns, the other one stays shut
vec3 placeP(vec3 p){${{robot:'int b=int(_body+.5)*2;return world(qr(pq(b+1),p)+px(b).xyz);',head:'return world(headTurn(p-NECK)+qr(pq(31),NECK)+px(30).xyz);',door:'return p.y<0.?world(p):world(rotZ(-px(INFO).w,p-HINGE)+HINGE);',flap:'return world(rotA(px(INFO+6).x,p-HINGE2)+HINGE2);',plug:'return world(qr(pq(INFO+7),p)+px(INFO+6).yzw);',column:'return world(p+EASY*px(INFO+1).x);',
 wheel:`return world(rotY(${f5(G.wheel.tilt)},rotX(px(INFO).x,p))+vec3(${G.wheel.center.map(f5)})+EASY*px(INFO+1).x);`,throttle:`return world(rotY(px(INFO).y*.436332,p)+vec3(${f5(G.pivot[0])},${f5(G.pedalY[0])},${f5(G.pivot[2])}));`,brake:`return world(rotY(px(INFO).z*.436332,p)+vec3(${f5(G.pivot[0])},${f5(G.pedalY[1])},${f5(G.pivot[2])}));`}[kind]??'return world(p);'}}
vec3 placeN(vec3 p){${{robot:'return worldN(qr(pq(int(_body+.5)*2+1),p));',head:'return worldN(headTurn(p));',door:'return position.y<0.?worldN(p):worldN(rotZ(-px(INFO).w,p));',flap:'return worldN(rotA(px(INFO+6).x,p));',plug:'return worldN(qr(pq(INFO+7),p));',wheel:`return worldN(rotY(${f5(G.wheel.tilt)},rotX(px(INFO).x,p)));`,throttle:'return worldN(rotY(px(INFO).y*.436332,p));',brake:'return worldN(rotY(px(INFO).z*.436332,p));'}[kind]??'return worldN(p);'}}
// state of the place: x progress 0..1 of this part, y direction, z fallen, w seconds since the last success (0: none)
void share(){float d=clamp(px(INFO).w/1.08,0.,1.);vAo=${kind==='robot'||kind==='head'||kind==='wheel'||kind==='throttle'||kind==='brake'?'_ao.x':kind==='flap'||kind==='recess'?'mix(_ao.x,_ao.y,smoothstep(0.,1.,px(INFO+6).x/1.92))':'mix(_ao.x,_ao.y,smoothstep(0.,1.,d))'};vec4 a=px(INFO+1),b=px(INFO+3);vS=vec4(a.z<0.?1.-a.y:a.y,a.z,b.y,b.z);vL=position;vPaint=paints[int(mod(aStation.z*5.+floor(aStation.z/8.),8.))];}
`
export const head='varying float vAo;varying vec4 vS;varying vec3 vL;varying vec3 vPaint;\n'
const occlusion=`#include <aomap_fragment>
 {float ao=vAo;reflectedLight.indirectDiffuse*=ao;reflectedLight.directDiffuse*=mix(1.,ao,.55);reflectedLight.directSpecular*=ao;
  float nv=clamp(dot(geometryNormal,geometryViewDir),0.,1.);float so=clamp(pow(nv+ao,exp2(-16.*material.roughness-1.))-1.+ao,0.,1.);reflectedLight.indirectSpecular*=so;
  #ifdef USE_CLEARCOAT
  clearcoatSpecularIndirect*=mix(ao,1.,.25);
  #endif
 }`
// colour of the light lines: mint while it works, white when a part is done, red after a fall
export const state=`vec3 stateLight(){vec3 c=mix(vec3(.05,1.,.62),vec3(1.,.93,.80),smoothstep(0.,.15,vS.w));return mix(c,vec3(1.,.05,.03),step(.5,vS.z));}\n`
export function patch(mat,kind,U,G,key,extra){
 mat.onBeforeCompile=s=>{Object.assign(s.uniforms,U)
  s.vertexShader=chunk(kind,G)+s.vertexShader.replace('#include <beginnormal_vertex>','vec3 objectNormal=placeN(normal);').replace('#include <begin_vertex>','vec3 transformed=placeP(position);share();')
  s.fragmentShader=head+state+s.fragmentShader.replace('#include <aomap_fragment>',occlusion);extra?.(s)}
 mat.customProgramCacheKey=()=>'rig-'+kind+key;return mat
}
// the recorded drives of TaniWorld, the same films as in hall 1
export const FILMS=8
export const loadFilms=base=>Array.from({length:FILMS},(_,i)=>{const v=document.createElement('video');Object.assign(v,{muted:true,playsInline:true,preload:'auto',loop:false});const ready=fetch(base+'gym-drive'+i+'.webm').then(r=>r.ok?r.blob():null).then(b=>{if(b)v.src=URL.createObjectURL(b)}).catch(()=>{}),t=new T.VideoTexture(v);t.colorSpace=T.SRGBColorSpace;t.minFilter=T.LinearFilter;t.generateMipmaps=false;return {video:v,texture:t,ready}})
export async function loadRig(G,base='public/',films=false){
 const L=new GLTFLoader(),[robot,place,rig,shadow]=await Promise.all([L.loadAsync(base+'gym-g1.glb'),L.loadAsync(base+'gym-place.glb'),L.loadAsync(base+'gym-rig.glb'),new T.TextureLoader().loadAsync(base+'gym-rig-shadow.png')]),models={}
 shadow.colorSpace=T.NoColorSpace;shadow.anisotropy=8
 const take=(g,root)=>root.scene.traverse(o=>{if(o.isMesh){let n=o;while(n.parent&&n.parent!==root.scene)n=n.parent;(models[g+n.name]??=[]).push(o)}});take('g1-',robot);take('place-',place);take('rig-',rig)
 return {G,models,shadow,films:films?loadFilms(base):[]}
}
export class RigStations{
 constructor(assets,plan,{mirror=false}={}){
  Object.assign(this,assets);this.layout=plan;this.n=plan.st.length;this.withMirror=mirror;this.root=new T.Group();this.rowSize=this.rowPixels;this.U={poseA:{value:null},poseB:{value:null},poseT:{value:0},paints:{value:paints.map(c=>new T.Color(c))}}
  const tex=()=>{const t=new T.DataTexture(new Float32Array(this.rowSize*4*this.n),this.rowSize,this.n,T.RGBAFormat,T.FloatType);t.needsUpdate=true;return t};if(this.share)this.U=this.share.U;else{this.U.poseA.value=tex();this.U.poseB.value=tex()}this.sets=[];this.lists={r0:[],r1:[],r2:[],p0:[],p1:[],all:[],m:[]};this.parts();this.screens=[];if(this.films.length)this.cinema();this.floorMarks();this.towers()
 }
  // hall 4 sends more numbers for each place and brings its own materials
 get rowPixels(){return NB*2+INFO/4}
 special(){}
 dispose(){this.root.traverse(o=>{o.geometry?.dispose();o.material?.dispose?.();o.customDepthMaterial?.dispose?.()});this.root.removeFromParent();this.U.poseA.value.dispose();this.U.poseB.value.dispose()}
 mesh(src,lod,kind,mat,layer,{key='',extra,shadow=true,order=0}={}){
  if(layer===1&&!this.withMirror)return;const {U,G,n}=this,g=new T.InstancedBufferGeometry();g.index=src.geometry.index;for(const k in src.geometry.attributes)g.setAttribute(k==='_ao'?'_ao':k,src.geometry.attributes[k])
  if(!g.attributes._body)g.setAttribute('_body',new T.InstancedBufferAttribute(new Float32Array(n),1));if(!g.attributes._ao)g.setAttribute('_ao',new T.InstancedBufferAttribute(new Float32Array(4*n).fill(1),4))
  const a=new T.InstancedBufferAttribute(new Float32Array(n*3),3);a.setUsage(T.DynamicDrawUsage);g.setAttribute('aStation',a);const o=new T.Mesh(g,patch(mat,kind,U,G,key,extra));o.frustumCulled=false;o.layers.set(layer);o.renderOrder=order
  if(layer===0&&shadow){o.receiveShadow=true;if(lod==='r0'||lod==='r1'||lod==='p0'){o.castShadow=true;const d=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});d.onBeforeCompile=s=>{Object.assign(s.uniforms,U);s.vertexShader=chunk(kind,G)+s.vertexShader.replace('#include <begin_vertex>','vec3 transformed=placeP(position);')};d.customProgramCacheKey=()=>'rig-depth-'+kind;o.customDepthMaterial=d}}
  this.root.add(o);this.sets.push({o,a,lod,tris:g.index.count/3});return o
 }
 parts(){
  const {models:M}=this,std=q=>new T.MeshStandardMaterial(q),look={shell:{color:'#cfd1d2',roughness:.34,clearcoat:.35,clearcoatRoughness:.22},dark:{color:'#15171a',roughness:.46,metalness:.1},glass:{color:'#050607',roughness:.07,clearcoat:1,clearcoatRoughness:.03}}
  const robot=(name,lod,layer,low)=>{for(const s of M[name]){const q=look[s.material.name]??look.shell,turns=this.neck&&s.material.name==='glass';this.mesh(s,lod,turns?'head':'robot',low?std({color:q.color,roughness:q.roughness,metalness:q.metalness??0}):new T.MeshPhysicalMaterial(q),layer,turns?this.special('face',low):undefined)}}
  robot(this.solo&&M['arms-lod0']?'arms-lod0':'g1-lod0','r0',0);robot('g1-lod1','r1',0,1);robot('g1-lod2','r2',0,1);robot('g1-lod2','m',1,1)
  // materials of the car
  const glow=k=>s=>{s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`outgoingLight=stateLight()*${k};\n#include <opaque_fragment>`)},warm=s=>{s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=mix(vec3(.55,1.,.88)*2.2,stateLight()*2.6,step(.5,vS.z)+smoothstep(0.,.15,vS.w));\n#include <opaque_fragment>')}
  // leather and fabric get a fine grain, so close views do not look like plastic
  const grain=(f,k)=>s=>{s.fragmentShader=s.fragmentShader.replace('void main() {',`float rh(vec3 p){p=fract(p*vec3(127.1,311.7,74.7));p+=dot(p,p.yzx+19.19);return fract((p.x+p.y)*p.z);}\nfloat rn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(rh(i),rh(i+vec3(1,0,0)),f.x),mix(rh(i+vec3(0,1,0)),rh(i+vec3(1,1,0)),f.x),f.y),mix(mix(rh(i+vec3(0,0,1)),rh(i+vec3(1,0,1)),f.x),mix(rh(i+vec3(0,1,1)),rh(i+vec3(1,1,1)),f.x),f.y),f.z);}\nvoid main() {`)
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>\n{vec3 q=vL*${f};float w=length(fwidth(q)),h=rn(q)+.5*rn(q*2.3);vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);float fade=1.-smoothstep(.35,1.1,w);vec3 r1=cross(dy,normal),r2=cross(normal,dx);float det=dot(dx,r1);vec3 gr=sign(det)*(dFdx(h)*r1+dFdy(h)*r2);normal=normalize(abs(det)*normal-gr*${k}*fade);}`)}
  const paint=s=>{s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb=vPaint;')}
  const mats={paint:low=>low?[std({roughness:.32,metalness:.35}),paint]:[new T.MeshPhysicalMaterial({roughness:.42,metalness:.55,clearcoat:1,clearcoatRoughness:.03}),paint],black:()=>[std({color:'#0a0b0c',roughness:.26})],plastic:low=>[std({color:'#1a1c1f',roughness:.62}),low?null:grain('900.','.00022')],chrome:()=>[std({color:'#c9cdd0',roughness:.16,metalness:1})],rubber:()=>[std({color:'#0a0a0b',roughness:.85})],fabric:low=>[std({color:'#777a7c',roughness:.86}),low?null:grain('700.','.0004')],leather:low=>[std({color:'#8a4722',roughness:.5}),low?null:grain('420.','.00035')],stitch:()=>[std({color:'#d9d4c8',roughness:.7})],steel:()=>[std({color:'#8f959b',roughness:.32,metalness:1})],mirror:()=>[std({color:'#dfe6ea',roughness:.03,metalness:1})],cut:()=>[std({color:'#000'}),glow('2.6*clamp(.009/length(fwidth(vL)),.10,1.)')],glow:()=>[std({color:'#000'}),warm],cell:()=>[std({color:'#a8743a',roughness:.32,metalness:.9})],carpet:()=>[std({color:'#15171a',roughness:.96})],belt:()=>[std({color:'#101113',roughness:.7})]}
  for(const name in M){const m=/^rig-(low_)?(car|door|column|wheel|eye)-(\w+?)$/.exec(name);if(!m||m[2]==='eye'&&!this.solo)continue;const low=!!m[1],kind=m[2]==='car'||m[2]==='eye'?'static':m[2];for(const s of M[name]){const [mat,extra]=this.special(m[3],low)??mats[m[3]](low);mat.side=m[3]==='paint'||m[3]==='black'?T.DoubleSide:T.FrontSide;this.mesh(s,low?'p1':'p0',kind,mat,0,{key:m[3]+(low?'l':''),extra});if(low){const [b,x]=this.special(m[3],true)??mats[m[3]](true);b.side=mat.side;this.mesh(s,'m',kind,b,1,{key:m[3]+'m',extra:x})}}}
  // wheel and pedals are those of hall 1
  const placeM=s=>std({color:s.material.color,roughness:s.material.roughness,metalness:s.material.metalness})
  if(!M['rig-wheel-rimskin']){for(const s of M['place-wheel'])this.mesh(s,'p0','wheel',placeM(s),0);for(const s of M['place-wheel_low']){this.mesh(s,'p1','wheel',placeM(s),0);this.mesh(s,'m','wheel',placeM(s),1)}}for(const k of ['throttle','brake'])for(const s of M['place-'+k])this.mesh(s,'p0',k,placeM(s),0)
  // glass: thin, with the picture of the hall in it
  for(const [name,kind] of [['rig-glassCar-glass','static'],['rig-glassDoor-glass','door']])for(const s of M[name]){const g=new T.MeshPhysicalMaterial({color:'#0a1210',roughness:.02,metalness:0,transparent:true,opacity:.17,depthWrite:false,side:T.DoubleSide,envMapIntensity:1.6});const o=this.mesh(s,'all',kind,g,0,{key:'glass',shadow:false,order:5,extra:this.special('glass')??(s=>{s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>','{float q=max(outgoingLight.r,max(outgoingLight.g,outgoingLight.b));diffuseColor.a=clamp(.13+q*.55,0.,.85);}\n#include <opaque_fragment>')})});o.castShadow=false}
  this.screen()
 }
 // what the robot does now, as rows of one picture. rowOf finds the row from direction, progress and state
 get phrases(){return [...stages.map(s=>s[2]),...stages.map(s=>s[3]),'Drive','Done','Fallen','Try again']}
 get rowCode(){const S=stages.length;return `float rowOf(vec4 b,vec4 s){float t=b.y*${LENGTH.toFixed(1)},k=0.;const float E[${S}]=float[${S}](${stages.map(s=>s[1].toFixed(2))});for(int i=0;i<${S-1};i++)if(t>E[i])k=float(i+1);float row=b.z>.5?k:b.z<-.5?k+${S}.:${2*S}.;if(s.w>.05)row=${2*S+1}.;if(s.z>.5)row=${2*S+2}.;return row;}\n`}
 write(){
  const rows=this.phrases,c=document.createElement('canvas');c.width=1024;c.height=64*rows.length;const g=c.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,c.width,c.height);g.fillStyle='#fff';g.font='600 46px "Segoe UI",Arial';g.textBaseline='middle';rows.forEach((t,i)=>g.fillText(t,8,i*64+33));const t=new T.CanvasTexture(c);t.anisotropy=8;t.generateMipmaps=true;return this.words=t
 }
 // display in the car: what the robot does now, door angle, progress
 screen(){
  const t=this.write(),N=this.phrases.length,S=stages.length
  const q=new T.ShaderMaterial({uniforms:{...this.U,words:{value:t}},vertexShader:chunk('static',this.G)+'varying vec2 vU;flat varying vec4 vA,vB;void main(){share();vU=uv;vA=px(INFO);vB=px(INFO+1);gl_Position=projectionMatrix*modelViewMatrix*vec4(placeP(position),1.);}',
   fragmentShader:head+state+`uniform sampler2D words;varying vec2 vU;flat varying vec4 vA,vB;
   float bx(vec2 p,vec2 c,vec2 h){vec2 d=abs(p-c)-h,w=fwidth(p)*.7+1e-5;return (1.-smoothstep(-w.x,w.x,d.x))*(1.-smoothstep(-w.y,w.y,d.y));}
   void main(){vec2 p=vec2(vU.x*4.98,vU.y);vec3 l=stateLight(),c=mix(vec3(.006,.011,.013),vec3(.012,.026,.026),vU.y);float t=vB.y*${LENGTH.toFixed(1)},k=0.;const float E[${S}]=float[${S}](${stages.map(s=>s[1].toFixed(2))});for(int i=0;i<${S-1};i++)if(t>E[i])k=float(i+1);
    float row=vB.z>.5?k:vB.z<-.5?k+${S}.:${2*S}.;if(vS.w>.05)row=${2*S+1}.;if(vS.z>.5)row=${2*S+2}.;vec2 w=vec2((p.x-.22)/3.6,(p.y-.44)/.42);vec2 gx=dFdx(vec2(w.x,w.y/${N}.)),gy=dFdy(vec2(w.x,w.y/${N}.));if(w.x>0.&&w.x<1.&&w.y>0.&&w.y<1.)c=mix(c,vec3(.95),textureGrad(words,vec2(w.x,1.-(row+1.-w.y)/${N}.),gx,gy).r);
    for(int i=0;i<${S};i++){float x=.24+float(i)*.40,o=vB.z>.5?1.:-1.,q=o>0.?float(i):${S-1}.-float(i);float on=(o*(k-q)>0.||abs(vB.z)<.5)?1.:abs(k-q)<.5?.55+.45*step(.5,fract(vB.y*60.)):.12;c=mix(c,l*on,bx(p,vec2(x+.16,.22),vec2(.165,.045)));}
    vec2 d=p-vec2(4.42,.24);float r=length(d),a=atan(d.y,-d.x),w2=fwidth(r)*.8;float ring=1.-smoothstep(.03,.03+w2,abs(r-.42));if(a>0.&&a<1.187)c=mix(c,mix(vec3(.10),l,step(a,vA.w)),ring);vec2 e=vec2(-cos(vA.w),sin(vA.w));float s=dot(d,e),u=abs(dot(d,vec2(e.y,-e.x)));c=mix(c,vec3(.95),(1.-smoothstep(.014,.014+w2,u))*step(0.,s)*step(s,.46));
    gl_FragColor=vec4(c*1.9,1.);}`}),src=this.models['rig-screen-screen'][0]
  for(const l of [0]){const g2=new T.InstancedBufferGeometry();g2.index=src.geometry.index;for(const k of ['position','normal','uv'])g2.setAttribute(k,src.geometry.attributes[k]);g2.setAttribute('_ao',new T.InstancedBufferAttribute(new Float32Array(4*this.n).fill(1),4));g2.setAttribute('_body',new T.InstancedBufferAttribute(new Float32Array(this.n),1));const a=new T.InstancedBufferAttribute(new Float32Array(this.n*3),3);a.setUsage(T.DynamicDrawUsage);g2.setAttribute('aStation',a);const o=new T.Mesh(g2,q);o.frustumCulled=false;o.layers.set(l);this.root.add(o);this.sets.push({o,a,lod:'all',tris:2})}
 }
 get wall(){return {R:1.42,X:-.14,H:.70,W:1.68,z0:.80}}
 get missionBar(){return ''}
 // hall 3: a curved screen in front of the car. While the robot drives it shows the recorded drive, with what the wheel should do (white) and does (mint)
 cinema(){
  const N=28,{R,X,H,W,z0}=this.wall,A=W/R,arc=(r,a0,a1,lo,hi,back)=>{const p=[],n=[],u=[],ix=[];for(let i=0;i<=N;i++){const a=a0+(a1-a0)*i/N;for(const v of [0,1]){p.push(X+r*Math.cos(a),r*Math.sin(a),v?hi:lo);n.push((back?1:-1)*Math.cos(a),(back?1:-1)*Math.sin(a),0);u.push(i/N,v)}if(i<N){const k=2*i;back?ix.push(k,k+1,k+2,k+1,k+3,k+2):ix.push(k,k+2,k+1,k+1,k+2,k+3)}}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(n,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setIndex(ix);return g}
  const src=arc(R,A/2,-A/2,z0,z0+H,false),rows=this.phrases.length;for(const layer of this.withMirror?[0,1]:[0])for(let f=0;f<FILMS;f++){
   const g=new T.InstancedBufferGeometry();g.index=src.index;for(const k of ['position','normal','uv'])g.setAttribute(k,src.attributes[k]);g.setAttribute('_ao',new T.InstancedBufferAttribute(new Float32Array(4*this.n).fill(1),4));g.setAttribute('_body',new T.InstancedBufferAttribute(new Float32Array(this.n),1));const a=new T.InstancedBufferAttribute(new Float32Array(3*Math.ceil(this.n/FILMS+1)),3);a.setUsage(T.DynamicDrawUsage);g.setAttribute('aStation',a)
   const m=new T.ShaderMaterial({uniforms:{...this.U,map:{value:this.films[f].texture},words:{value:this.words},on:{value:0}},vertexShader:chunk('static',this.G)+'varying vec2 vU;flat varying vec4 vA,vB,vC;void main(){share();vU=uv;vA=px(INFO);vB=px(INFO+1);vC=px(INFO+4);gl_Position=projectionMatrix*modelViewMatrix*vec4(placeP(position),1.);}',
    fragmentShader:head+state+this.rowCode+`uniform sampler2D map,words;uniform float on;varying vec2 vU;flat varying vec4 vA,vB,vC;
    float bx(vec2 p,vec2 c,vec2 h){vec2 d=abs(p-c)-h,w=fwidth(p)*.7+1e-5;return (1.-smoothstep(-w.x,w.x,d.x))*(1.-smoothstep(-w.y,w.y,d.y));}
    void main(){vec2 p=vec2(vU.x*2.4,vU.y);vec3 film=on>.5?texture2D(map,vU).rgb:vec3(.05,.07,.08);film*=film*(film*.305306011+.682171111)+.012522878;vec3 mint=vec3(.12,.88,.62),wh=vec3(.95),l=stateLight();float dr=1.-step(.5,abs(vB.z));
     vec3 c=film;float s=smoothstep(.24,.0,p.y);c*=1.-.80*s;c=mix(c,vec3(.3),bx(p,vec2(1.2,.09),vec2(.62,.004)));float a=clamp(vA.x/2.6,-1.,1.)*.62,r=clamp(vC.x/2.6,-1.,1.)*.62;c=mix(c,mint,bx(p,vec2(1.2-a*.5,.09),vec2(abs(a)*.5,.014)));c=mix(c,wh,bx(p,vec2(1.2-r,.09),vec2(.007,.038)));
     for(int i=0;i<2;i++){float x=i==0?2.25:.15,v=clamp(i==0?vA.y:vA.z,0.,1.),t=clamp(i==0?vC.y:vC.z,0.,1.);c=mix(c,vec3(.12),bx(p,vec2(x,.115),vec2(.02,.085)));c=mix(c,i==0?mint:vec3(1.,.12,.07),bx(p,vec2(x,.03+v*.085),vec2(.02,v*.085)));c=mix(c,wh,bx(p,vec2(x,.03+t*.17),vec2(.034,.006)));}
     float row=rowOf(vB,vS);
     vec2 w=vec2((p.x-.16)/2.0,(p.y-.44)/.135),gx=dFdx(vec2(w.x,w.y/${rows}.)),gy=dFdy(vec2(w.x,w.y/${rows}.));vec3 idle=mix(vec3(.004,.010,.012),vec3(.010,.030,.030),p.y)+film*.035;if(w.x>0.&&w.x<1.&&w.y>0.&&w.y<1.)idle=mix(idle,vec3(.9),textureGrad(words,vec2(w.x,1.-(row+1.-w.y)/${rows}.),gx,gy).r);${this.missionBar}
     c=mix(idle,c,dr);gl_FragColor=vec4(c*1.45,1.);}`});const o=new T.Mesh(g,m);o.frustumCulled=false;o.layers.set(layer);this.root.add(o);this.screens.push({o,a,f,layer,m})}
  // housing and stand
  const dark=()=>new T.MeshStandardMaterial({color:'#0c0e10',roughness:.38,metalness:.3}),frame=(g,layer)=>this.mesh({geometry:g},'all','static',dark(),layer,{key:'frame'});const e=.018,parts=[arc(R+.035,A/2+e,-A/2-e,z0-.025,z0+H+.025,true),arc(R-.002,A/2+e,-A/2-e,z0+H,z0+H+.025,false),arc(R-.002,A/2+e,-A/2-e,z0-.025,z0,false)]
  const post=y=>{const g=new T.BoxGeometry(.05,.035,z0+.1);g.translate(X+Math.sqrt((R+.06)**2-y*y),y,(z0+.1)/2);return g},foot=y=>{const g=new T.BoxGeometry(.30,.05,.018);g.translate(X+Math.sqrt((R+.06)**2-y*y)-.04,y,.012);return g};for(const g of [...parts,post(.5),post(-.5),foot(.5),foot(-.5)]){frame(g,0);frame(g,1)}
 }
 // For films of this hall: every screen shows exactly the picture of time t (seconds).
 async filmsAt(t){await Promise.all(this.films.map(({video:v,texture:x})=>v.readyState<1?0:new Promise(ok=>{v.pause();const at=Math.min(Math.max(0,t),v.duration-.06)+.001;if(Math.abs(v.currentTime-at)<.01)return ok();const end=setTimeout(ok,3000);v.addEventListener('seeked',()=>{clearTimeout(end);x.needsUpdate=true;ok()},{once:true});v.currentTime=at})))}
 quadGeometry(quads){const p=[],u=[],k=[],ix=[];for(const [o,a,b,kind,uv] of quads){const i=p.length/3;for(const [s,r] of [[-1,-1],[1,-1],[1,1],[-1,1]]){p.push(...o.map((v,j)=>v+a[j]*s+b[j]*r));const x=(s+1)/2,y=(r+1)/2;u.push(uv?uv[0]+(uv[2]-uv[0])*x:x,uv?uv[1]+(uv[3]-uv[1])*y:y);k.push(kind)}ix.push(i,i+1,i+2,i,i+2,i+3)}
  const g=new T.InstancedBufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(u,2));g.setAttribute('kind',new T.Float32BufferAttribute(k,1));g.setIndex(ix);g.setAttribute('_ao',new T.InstancedBufferAttribute(new Float32Array(4*this.n).fill(1),4));g.setAttribute('_body',new T.InstancedBufferAttribute(new Float32Array(this.n),1));g.setAttribute('aStation',new T.InstancedBufferAttribute(new Float32Array(this.layout.st.flatMap(s=>[s.x,s.z,s.i])),3));g.instanceCount=this.n;return g}
 get plate(){return PLATE}
 // shadow of the car on the plate at vP: sh1, 1 is light
 get floorShadow(){return 'vec2 s=vec2((vP.x+1.)/2.4,1.-(1.6-vP.y)/2.6);vec3 sh=texture2D(shadow,s).rgb;float sh1=(s.x<0.||s.x>1.||s.y<0.||s.y>1.)?1.:mix(sh.r,sh.g,smoothstep(0.,1.,da));'}
 // plate of each place with its light line, number, counters; and the soft shadow of the car, mixed from closed and open door
 floorMarks(){
  const c=document.createElement('canvas');c.width=1280;c.height=192;const g=c.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,1280,192);g.fillStyle='#fff';g.textAlign='center';g.textBaseline='middle';g.font='600 84px "Segoe UI",Arial';for(let i=0;i<10;i++)g.fillText(String(i),i*64+32,52);g.textAlign='left';g.font='600 62px "Segoe UI",Arial';g.fillText('in',10,145);g.fillText('out',160,145);g.fillText('falls',330,145);g.fillText('drives',520,145);const t=this.digits=new T.CanvasTexture(c);t.anisotropy=8
  const {x,z,w,d}=this.plate,cx=-z,cy=-x,q=this.quadGeometry([[[cx,cy,.004],[0,-w/2-.12,0],[d/2+.12,0,0],0]])
  const m=new T.ShaderMaterial({uniforms:{...this.U,digits:{value:t},shadow:{value:this.shadow},shadow2:{value:this.shadow2??null}},transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,vertexShader:chunk('static',this.G)+'attribute float kind;varying vec2 u;varying vec2 vP;flat varying vec4 vI,vW,vF,vG;flat varying vec2 vZ;flat varying float vN;void main(){share();{vec3 a=px(12).xyz,b=px(24).xyz,x=qr(pq(13),vec3(1.,0.,0.)),y=qr(pq(25),vec3(1.,0.,0.));vF=vec4(a.xy+x.xy*.035,b.xy+y.xy*.035);vG=vec4(x.xy,y.xy);vZ=vec2(a.z,b.z);}u=uv;vP=position.xy;vI=px(INFO);vW=px(INFO+5);vN=aStation.z+1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(placeP(position),1.);}',
   fragmentShader:head+state+`uniform sampler2D digits,shadow,shadow2;varying vec2 u;varying vec2 vP;flat varying vec4 vI,vW,vF,vG;flat varying vec2 vZ;flat varying float vN;
   float foot(vec2 d,vec2 x,float h){vec2 q=vec2(dot(d,x),dot(d,vec2(-x.y,x.x)))/vec2(.115+h*.4,.050+h*.4);return .85*exp(-dot(q,q)*1.1)*exp(-max(h,0.)*9.);}
   float rb(vec2 p,vec2 h,float r){vec2 q=abs(p)-h+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
   float num(vec2 p,float v,float n){float x=p.x*n,i=floor(x);if(i<0.||i>=n||p.y<0.||p.y>1.)return 0.;float e=pow(10.,n-1.-i),k=mod(floor((v+.01)/e),10.);if(v<e&&i<n-1.)return 0.;vec2 s=vec2((k+.14+.72*fract(x))/20.,1.-(1.-p.y)*.5);return textureLod(digits,s,clamp(log2(max(length(dFdx(p)),length(dFdy(p)))*110.),0.,5.)).r;}
   float word(vec2 p,vec4 r){if(p.x<0.||p.x>1.||p.y<0.||p.y>1.)return 0.;return textureLod(digits,vec2(mix(r.x,r.z,p.x),mix(r.y,r.w,p.y)),clamp(log2(max(length(dFdx(p)),length(dFdy(p)))*90.),0.,5.)).r;}
   void main(){vec2 p=vec2(${f5(cy)}-vP.y,vP.x-${f5(cx)});float e=rb(p,vec2(${f5(w/2)},${f5(d/2)}),.16),w=fwidth(e);float in_=1.-smoothstep(-w,w,e),line=1.-smoothstep(.011,.011+w,abs(e+.03)),halo=exp(-max(e,0.)*18.)*step(0.,e)*.20+exp(-abs(e+.03)*24.)*.10;
    float da=clamp(vI.w/1.08,0.,1.);${this.floorShadow}sh1*=(1.-foot(vP-vF.xy,vG.xy,vZ.x-.05))*(1.-foot(vP-vF.zw,vG.zw,vZ.y-.05));
    vec3 l=stateLight();float grid=0.;vec2 gq=abs(fract(p*5.)-.5);float gw=fwidth(p.x)*5.;grid=(1.-smoothstep(.0,gw+.02,.5-max(gq.x,gq.y)))*(1.-smoothstep(.02,.25,gw));
    vec3 col=mix(vec3(.0125,.0135,.0145),vec3(.024,.026,.028),grid*.6);float a=0.;vec2 n=(p-vec2(${f5(-w/2+.10)},${f5(-d/2+.10)}));
    a+=num(vec2(n.x/.30,n.y/.17),vN,3.)*.9;vec2 r=n-vec2(.55,.0);for(int i=0;i<3;i++){float v=i==0?vW.x:i==1?vW.y:vW.w;vec4 k=i==0?vec4(0.,0.,.047,.48):i==1?vec4(.117,0.,.207,.48):vec4(.25,0.,.367,.48);float ww=(k.z-k.x)*1.25;a+=word(vec2((r.x-float(i)*.52)/ww,(r.y-.01)/.105),k)*.45;a+=num(vec2((r.x-float(i)*.52-ww-.02)/.21,(r.y-.005)/.115),v,3.)*.95;}
    float o=in_*.80;col+=vec3(.55,.60,.60)*a*in_;col*=sh1;col+=l*(line*1.5+halo*.9);o=max(o,max(line,halo));o=max(o,(1.-sh1)*.9);gl_FragColor=vec4(col,clamp(o,0.,1.));}`})
  const o=new T.Mesh(q,m);o.frustumCulled=false;o.layers.set(0);o.renderOrder=-1;this.root.add(o)
 }
 // light tower of each place: fills with the progress, white when a part is done, red after a fall
 towers(){
  const h=1.62,r=.021,g0=new T.CylinderGeometry(r,r,h,12,1,true).rotateX(Math.PI/2),at=[-.86,-.60],g=new T.InstancedBufferGeometry();g.index=g0.index;for(const k in g0.attributes)g.setAttribute(k,g0.attributes[k]);g.setAttribute('_ao',new T.InstancedBufferAttribute(new Float32Array(4*this.n).fill(1),4));g.setAttribute('_body',new T.InstancedBufferAttribute(new Float32Array(this.n),1));g.setAttribute('aStation',new T.InstancedBufferAttribute(new Float32Array(this.layout.st.flatMap(s=>[s.x,s.z,s.i])),3));g.instanceCount=this.n
  this.hide={value:2.1};const m=new T.ShaderMaterial({uniforms:{...this.U,uHide:this.hide},vertexShader:chunk('static',this.G)+`uniform float uHide;varying float vH;varying vec3 vNn;
// a tower right in front of the camera would hide the robot
bool near(vec3 s){return distance(cameraPosition.xz,vec2(s.x-(${at[1]}),s.y-(${at[0]})))<uHide;}
void main(){share();vH=position.z/${h}+.5;vNn=normalMatrix*worldN(normal);gl_Position=projectionMatrix*modelViewMatrix*vec4(placeP(position+vec3(${at[0]},${at[1]},${h/2+.02})),1.);if(near(aStation))gl_Position=vec4(2.,2.,2.,1.);}`,fragmentShader:head+state+'varying float vH;varying vec3 vNn;void main(){float w=fwidth(vH);float p=abs(vS.y)<.5?1.:vS.x;if(vS.z>.5)p=1.;float on=1.-smoothstep(p-w,p+w,vH),f=.35+.65*abs(normalize(vNn).z);vec3 c=mix(vec3(.030,.036,.038)*f,stateLight()*(1.7+.9*f),on);c=mix(c,vec3(.01),1.-smoothstep(.012,.02,abs(vH-.0)));gl_FragColor=vec4(c,1.);}'})
  for(const l of this.withMirror?[0,1]:[0]){const o=new T.Mesh(g,m);o.frustumCulled=false;o.layers.set(l);this.root.add(o)}
 }
 push(parts,first){const t=this.U.poseA.value,d=t.image.data,w=this.rowSize*4;parts.forEach((p,i)=>d.set(p.length<=d.length-first[i]*w?p:p.subarray(0,d.length-first[i]*w),first[i]*w));t.needsUpdate=true;[this.U.poseA.value,this.U.poseB.value]=[this.U.poseB.value,t]}
 // numbers of robot i: wheel, throttle, brake, door | easy, phase, direction, reward | hands, feet, seat | latched, fallen, hold, power | targets, speed | in, out, drives, falls
 info(i){const d=this.U.poseB.value.image.data,o=(i*this.rowSize+NB*2)*4;return d.subarray(o,o+INFO)}
 body(i,b){const d=this.U.poseB.value.image.data,o=(i*this.rowSize+b*2)*4;return d.subarray(o,o+3)}
 select(c,Q){
  this.root.updateWorldMatrix(true,false);const W=this.root.matrixWorld,at=(this.cp??=new T.Vector3()).setFromMatrixPosition(c.matrixWorld).applyMatrix4((this.im??=new T.Matrix4()).copy(W).invert())
  const L=this.lists,F=(this.fr??=new T.Frustum()).setFromProjectionMatrix((this.pm??=new T.Matrix4()).multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse).multiply(W)),s=(this.sp??=new T.Sphere(new T.Vector3(),this.reach??1.75)),zoom=Math.tan(c.fov*Math.PI/360)/Math.tan(19*Math.PI/180);for(const q in L)L[q].length=0
  for(const p of this.layout.st){s.center.set(p.x-.3,.7,p.z);if(!F.intersectsSphere(s))continue;const d=s.center.distanceTo(at)*zoom;L[d<Q.near?'r0':d<Q.mid?'r1':'r2'].push(p);L[d<Q.place?'p0':'p1'].push(p);L.all.push(p);if(d<34)L.m.push(p)}
  L.all.sort((a,b)=>(b.x-at.x)**2+(b.z-at.z)**2-(a.x-at.x)**2-(a.z-at.z)**2)// glass: far places first
  let tris=0;const fill=(a,l,o)=>{const q=a.array;for(let i=0;i<l.length;i++){q[3*i]=l[i].x;q[3*i+1]=l[i].z;q[3*i+2]=l[i].i}a.needsUpdate=true;o.geometry.instanceCount=l.length;o.visible=l.length>0};for(const q of this.sets){fill(q.a,L[q.lod],q.o);if(q.lod!=='m')tris+=q.tris*L[q.lod].length}for(const q of this.screens){fill(q.a,(q.layer?L.m:L.all).filter(p=>p.i%FILMS===q.f),q.o);q.m.uniforms.on.value=this.films[q.f].video.readyState>=2?1:0}return tris
 }
}
