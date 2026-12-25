// The places of hall 3, the integration hall: the whole front of the Audi Q4 with a working door, a charging flap that opens, a charging station with plug, holder, cable and live display, a parking bay, and a robot.
// One physics engine moves all of it: door, wheel, pedals, flap (one angle) and plug (free body) come from it, 50 times per second. The cable is drawn between the plug and the arm of the station.
import * as T from 'three'
import {GLTFLoader} from '../vendor/GLTFLoader.js'
import {RigStations,chunk,head,state,FILMS,loadFilms} from './rig-stations.js'
import {cabinMaterial,loadGrain,icons} from './look-cabin.js'
import {INFO,LENGTH,stages,service} from './rig-core.js'
import {PLATE} from './charge-layout.js'
import parts from '../public/charge-parts.js'
const f5=v=>v.toFixed(5),v3=a=>`vec3(${a.map(f5)})`
export async function loadCharge(G,base='public/',films=true){
 const L=new GLTFLoader(),[robot,place,rig,shadow,shadow2,flap,station,grain]=await Promise.all([L.loadAsync(base+'gym-g1.glb'),L.loadAsync(base+'gym-place.glb'),L.loadAsync(base+'look-rig.glb'),new T.TextureLoader().loadAsync(base+'look-rig-shadow.png'),new T.TextureLoader().loadAsync(base+'charge-shadow.png'),L.loadAsync(base+'charge-flap.glb'),L.loadAsync(base+'charge-station.glb'),loadGrain(base)]),models={}
 for(const s of [shadow,shadow2]){s.colorSpace=T.NoColorSpace;s.anisotropy=8}
 const take=(g,root)=>root.scene.traverse(o=>{if(o.isMesh){let n=o;while(n.parent&&n.parent!==root.scene)n=n.parent;(models[g+n.name]??=[]).push(o)}});take('g1-',robot);take('place-',place);take('rig-',rig);take('e-',flap);take('e-',station)
 // the fender gets a hole where the flap is: a new piece of the same skin comes with the flap
 const [x0,x1,z0,z1]=parts.remove;for(const n of ['rig-car-paint','rig-low_car-paint'])for(const o of models[n]??[]){const g=o.geometry,p=g.attributes.position,ix=g.index.array,keep=[];for(let i=0;i<ix.length;i+=3){const c=[0,0,0];for(let k=0;k<3;k++){c[0]+=p.getX(ix[i+k])/3;c[1]+=p.getY(ix[i+k])/3;c[2]+=p.getZ(ix[i+k])/3}if(!(c[1]>.38&&c[0]>x0&&c[0]<x1&&c[2]>z0&&c[2]<z1))keep.push(ix[i],ix[i+1],ix[i+2])}g.setIndex(new T.BufferAttribute(new ix.constructor(keep),1))}
 return {G:{...G,flap:parts.hinge},models,shadow,shadow2,charge:parts,grain,icons:icons(),films:films?loadFilms(base):[]}
}
// ---------------------------------------------------------------- state of the charging, the same words for display, light ring and wall
export const chargeWords=['Hello. Take the plug','Plug it into the car','Charging','Full. Tap stop','Stopped. Unplug','Put the plug back','Thank you']
// q: numbers of one robot (RigStations.info)
export const chargeState=q=>{const where=q[32],soc=q[35];return where>1.5?q[36]>.5?4:q[33]<.5?1:soc<1?2:3:where<.5?q[6]>2.5||q[36]>.5?5:1:q[6]>2.5?6:0}
const stateGLSL=`int chargeOf(vec4 a,vec4 b,float dir){return a.x>1.5?(b.x>.5?4:a.y<.5?1:a.w<1.?2:3):a.x<.5?(dir>2.5||b.x>.5?5:1):dir>2.5?6:0;}
vec3 chargeLight(int s,float t){return s==2?vec3(.05,1.,.30)*(.45+.55*sin(t*4.)*sin(t*4.)):s==3?vec3(.05,1.,.30):s==1||s==5?vec3(.12,.35,1.):vec3(.95);}
`
export class ChargeStations extends RigStations{
 constructor(assets,plan,{mirror=false}={}){super(assets,plan,{mirror});this.reach=2.9}
 get plate(){return PLATE}
 get floorShadow(){const [x0,x1,y0,y1]=this.charge.shadow;return `vec2 s=vec2((vP.x+1.)/3.4,1.-(1.4-vP.y)/3.4),s2=vec2((vP.x-${f5(x0)})/${f5(x1-x0)},(vP.y-${f5(y0)})/${f5(y1-y0)});float sh1=((s.x<0.||s.x>1.||s.y<0.||s.y>1.)?1.:texture2D(shadow,s).r)*((s2.x<0.||s2.x>1.||s2.y<0.||s2.y>1.)?1.:texture2D(shadow2,s2).r);`}
 get wall(){return {R:2.45,X:-.14,H:1.02,W:2.45,z0:.92}}
 get ringU(){return this._ringU??={dim:{value:1},eyeOnly:{value:0},rainT:{value:0},grainMap:{value:this.grain??null},iconMap:{value:this.icons??null},clock:{value:0}}}
 special(name,low){
  const std=q=>new T.MeshStandardMaterial(q),glow=c=>s=>{s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>',`outgoingLight=${c};\n#include <opaque_fragment>`)}
  if(name==='lens')return [std({color:'#c8d2da',roughness:.05,metalness:.75}),null]
  if(name==='drl')return [std({color:'#000'}),glow('vec3(2.6,2.75,2.9)')]
  return cabinMaterial(this,name,low)
 }
 // words of the displays: door and driving as in hall 2, then the two parts of the service
 get phrases(){return [...super.phrases,...service[0].map(s=>s[1]),...service[1].map(s=>s[1])]}
 get rowCode(){
  const S=stages.length,[a,b]=service,arr=(n,l)=>`const float ${n}[${l.length}]=float[${l.length}](${l.map(s=>f5(s[0]))});`
  return arr('EA',stages.map(s=>[s[1]/LENGTH]))+arr('EB',a)+arr('EC',b)+`
float rowOf(vec4 b,vec4 s){float k=0.,row;if(b.z>2.5){for(int i=0;i<${b.length-1};i++)if(b.y>EC[i])k=float(i+1);row=k+${2*S+4+a.length}.;}else if(b.z>1.5){for(int i=0;i<${a.length-1};i++)if(b.y>EB[i])k=float(i+1);row=k+${2*S+4}.;}else{for(int i=0;i<${S-1};i++)if(b.y>EA[i])k=float(i+1);row=b.z>.5?k:b.z<-.5?k+${S}.:${2*S}.;}
 if(s.w>.05)row=${2*S+1}.;if(s.z>.5)row=${2*S+2}.;return row;}
// place in the whole mission, 0 to 5: in, drive, out, plug in, charge, finish. The part behind the point: progress of this step
float missionOf(vec4 b){float full=EC[0];if(b.z>2.5)return b.y<full?4.+min(.99,b.y/full):5.+min(.99,(b.y-full)/(1.-full));if(b.z>1.5)return 3.+min(.99,b.y);return b.z>.5?min(.99,b.y):b.z<-.5?2.+min(.99,1.-b.y):1.5;}
`}
 get missionBar(){return `{float m=missionOf(vB);for(int i=0;i<6;i++){float x=.17+float(i)*.348,f=clamp(m-float(i),0.,1.);idle=mix(idle,vec3(.05),bx(p,vec2(x+.155,.33),vec2(.160,.022)));idle=mix(idle,l*(f>=.99?1.:.8),bx(p,vec2(x-.005+.160*f,.33),vec2(.160*f,.022)));}}`}
 parts(){super.parts();this.equipment()}
 // flap, recess, socket, station, plug and bay: names "group-material", light versions "low_..."
 equipment(){
  const std=q=>new T.MeshStandardMaterial(q),kindOf={flap:'flap',plug:'plug',recess:'recess',socket:'recess'},light=k=>s=>{Object.assign(s.uniforms,{clock:this.ringU.clock});s.vertexShader='flat varying vec4 vC1,vC2;flat varying float vDir;\n'+s.vertexShader.replace('share();','share();vC1=px(INFO+8);vC2=px(INFO+9);vDir=px(INFO+1).z;');s.fragmentShader='uniform float clock;flat varying vec4 vC1,vC2;flat varying float vDir;\n'+stateGLSL+s.fragmentShader.replace('#include <opaque_fragment>',`outgoingLight=chargeLight(chargeOf(vC1,vC2,vDir),clock)*${k};\n#include <opaque_fragment>`)}
  const paint=s=>{s.fragmentShader=s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.rgb=vPaint;')}
  for(const name in this.models){const m=/^e-(low_)?(\w+?)-(\w+)$/.exec(name);if(!m)continue;const low=!!m[1],[,,group,look]=m;if(look==='display'){if(!low)this.panel(this.models[name][0]);continue}
   for(const s of this.models[name]){const c=s.material,make=lo=>{
     if(look==='paint'&&(group==='flap'||group==='fender'))return [lo?std({roughness:.32,metalness:.35}):new T.MeshPhysicalMaterial({roughness:.42,metalness:.55,clearcoat:1,clearcoatRoughness:.03}),paint]
     if(look==='status_led'||look==='light')return [std({color:'#000'}),light(look==='light'?'2.4':'3.0')]
     const q={color:c.color,roughness:c.roughness,metalness:c.metalness};return [!lo&&/paint$/.test(look)&&group==='station'||look==='glass'&&!lo?new T.MeshPhysicalMaterial({...q,clearcoat:look==='glass'?1:.5,clearcoatRoughness:.05}):std(q),null]}
    const kind=kindOf[group]??'static',[mat,extra]=make(low);mat.side=look==='paint'?T.DoubleSide:T.FrontSide;this.mesh(s,low?'p1':'p0',kind,mat,0,{key:'e-'+look+(low?'l':'')+(extra?'x':''),extra});if(low){const [b,x]=make(true);b.side=mat.side;this.mesh(s,'m',kind,b,1,{key:'e-'+look+'m'+(x?'x':''),extra:x})}}}
  this.cable()
 }
 // the cable: a tube along a curve from the back of the plug to the tip of the arm. It hangs lower when the two are close to each other
 cable(){
  const {cable:c}=this.charge,make=(n,m,layer,lod)=>{const p=[],nn=[],ix=[];for(let i=0;i<=n;i++)for(let k=0;k<m;k++){const a=k/m*2*Math.PI;p.push(i/n,Math.cos(a),Math.sin(a));nn.push(0,Math.cos(a),Math.sin(a));if(i<n){const q=i*m+k,r=i*m+(k+1)%m;ix.push(q,r,q+m,r,r+m,q+m)}}
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('normal',new T.Float32BufferAttribute(nn,3));g.setIndex(ix)
   const code=`vec3 cabN;vec3 cab(vec3 p){vec4 q=pq(INFO+7);vec3 a=px(INFO+6).yzw+qr(q,vec3(${f5(c.back)},0.,0.)),d=qr(q,vec3(-1.,0.,0.)),e=${v3(c.tip)};float gap=distance(a,e),slack=max(${f5(c.length)}-gap,0.);vec3 b1=a+d*(.10+.22*slack)+vec3(0.,0.,-.42*slack),b2=e+vec3(0.,0.,-(.12+.62*slack));float t=p.x,s=1.-t;vec3 o=s*s*s*a+3.*s*s*t*b1+3.*s*t*t*b2+t*t*t*e,w=normalize(3.*s*s*(b1-a)+6.*s*t*(b2-b1)+3.*t*t*(e-b2)),u=normalize(cross(w,vec3(.31,.93,.17))),v=cross(w,u);cabN=u*p.y+v*p.z;o.z=max(o.z,${f5(c.radius+.004)});return o+cabN*${f5(c.radius)};}\n`
   const o=this.mesh({geometry:g},lod,'static',new T.MeshStandardMaterial({color:'#0b0b0c',roughness:.62}),layer,{key:'cable'+n,extra:null});for(const mat of [o?.material,o?.customDepthMaterial])if(mat){const old=mat.onBeforeCompile;mat.onBeforeCompile=s=>{old(s);s.vertexShader=s.vertexShader.replace('void main() {',code+'void main() {').replace('vec3 objectNormal=placeN(normal);','cab(position);vec3 objectNormal=worldN(cabN);').replace('placeP(position)','world(cab(position))')};mat.customProgramCacheKey=()=>'cable-'+(mat===o.material)}}
  make(40,14,0,'p0');make(18,7,0,'p1');if(this.withMirror)make(12,5,1,'m')
 }
 // live display of the station: what to do now, charge of the battery, button "Stop"
 panel(src){
  const c=document.createElement('canvas');c.width=1024;c.height=1024;const g=c.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,1024,1024);g.fillStyle='#fff';g.textBaseline='middle';const F=(w,s)=>g.font=`${w} ${s}px "Segoe UI Variable Display","Segoe UI",Arial`;F(600,84);chargeWords.forEach((t,i)=>g.fillText(t,10,i*112+58));F(600,72);g.fillText('Stop',10,842);F(500,60);g.fillText('Time-lapse: 10 % per second',240,842);F(640,120);g.textAlign='center';for(let i=0;i<10;i++)g.fillText(String(i),i*84+42,960);g.fillText('%',892,960)
  const t=new T.CanvasTexture(c);t.anisotropy=8;const q=new T.ShaderMaterial({uniforms:{...this.U,words:{value:t},clock:this.ringU.clock},vertexShader:chunk('static',this.G)+'varying vec2 vU;flat varying vec4 vC1,vC2;flat varying float vDir;void main(){share();vU=vec2(uv.x,1.-uv.y);vC1=px(INFO+8);vC2=px(INFO+9);vDir=px(INFO+1).z;gl_Position=projectionMatrix*modelViewMatrix*vec4(placeP(position),1.);}',
   fragmentShader:head+state+stateGLSL+`uniform sampler2D words;uniform float clock;varying vec2 vU;flat varying vec4 vC1,vC2;flat varying float vDir;
   float bx(vec2 p,vec2 c,vec2 h,float r){vec2 d=abs(p-c)-h+r;float e=length(max(d,0.))+min(max(d.x,d.y),0.)-r,w=fwidth(e)*.7+1e-5;return 1.-smoothstep(-w,w,e);}
   float tx(vec2 p,vec4 r,vec2 gx,vec2 gy){return p.x>0.&&p.x<1.&&p.y>0.&&p.y<1.?textureGrad(words,vec2(mix(r.x,r.z,p.x),1.-mix(r.w,r.y,p.y)),gx*vec2(r.z-r.x,r.w-r.y),gy*vec2(r.z-r.x,r.w-r.y)).r:0.;}
   #define TX(P,R) tx(P,(R)/1024.,dFdx(P),dFdy(P))
   void main(){vec2 p=vec2(vU.x*1.6,vU.y);int s=chargeOf(vC1,vC2,vDir);vec3 l=chargeLight(s,0.),c=mix(vec3(.006,.013,.018),vec3(.014,.034,.044),p.y);float soc=clamp(vC1.w,0.,1.),v=floor(soc*100.+.5);
    vec2 w=(p-vec2(.09,.80))/vec2(1.42,.155);c=mix(c,vec3(.96),TX(w,vec4(0.,float(s)*112.,1024.,float(s)*112.+112.)));
    for(int i=0;i<4;i++){float d=i==0?floor(v/100.):i==1?mod(floor(v/10.),10.):i==2?mod(v,10.):10.;if(i==0&&v<100.||i==1&&v<10.)continue;vec2 q=(p-vec2(.09+float(i)*.205,.44))/vec2(.20,.30);c=mix(c,i==3?vec3(.45,.55,.58):vec3(.96),TX(q,i==3?vec4(842.,890.,942.,1024.):vec4(d*84.,890.,d*84.+84.,1024.)));}
    // battery
    vec2 b=vec2(1.225,.585);c=mix(c,vec3(.30,.38,.40),bx(p,b,vec2(.255,.115),.035));c=mix(c,vec3(.010,.022,.028),bx(p,b,vec2(.243,.103),.028));c=mix(c,vec3(.30,.38,.40),bx(p,b+vec2(.272,0.),vec2(.014,.040),.01));float f=.232*soc;c=mix(c,(s==2?mix(vec3(.05,.80,.30),vec3(.35,1.,.55),exp(-40.*pow(fract(clock*.5)*1.2-.1-(p.x-b.x+.232)/.464,2.))):vec3(.05,.80,.30)),bx(p,vec2(b.x-.232+f,b.y),vec2(max(f,.001),.092),.02));
    float hot=s==3?.65+.35*sin(clock*6.):s==2?.35:.10;hot=vC2.w>.8?1.2:hot;vec2 k=vec2(1.04,.22);c=mix(c,vec3(1.,.16,.10)*hot,bx(p,k,vec2(.24,.10),.05));c=mix(c,vec3(1.)*min(1.,hot+.25),TX((p-vec2(.945,.155))/vec2(.20,.13),vec4(4.,786.,150.,898.)));
    c=mix(c,vec3(.40,.48,.50),TX((p-vec2(.09,.055))/vec2(.62,.075),vec4(236.,790.,1016.,894.)));gl_FragColor=vec4(c*1.7,1.);}`})
  this.sheet(src.geometry,q)
 }
 // one flat picture per place
 sheet(g0,mat){for(const layer of this.withMirror?[0,1]:[0]){const g=new T.InstancedBufferGeometry();g.index=g0.index;for(const k of ['position','normal','uv'])g.setAttribute(k,g0.attributes[k]);g.setAttribute('_ao',new T.InstancedBufferAttribute(new Float32Array(4*this.n).fill(1),4));g.setAttribute('_body',new T.InstancedBufferAttribute(new Float32Array(this.n),1));const a=new T.InstancedBufferAttribute(new Float32Array(this.n*3),3);a.setUsage(T.DynamicDrawUsage);g.setAttribute('aStation',a);const o=new T.Mesh(g,mat);o.frustumCulled=false;o.layers.set(layer);this.root.add(o);this.sets.push({o,a,lod:layer?'m':'all',tris:g0.index.count/3})}}
 // displays in the car: speed behind the wheel; in the middle the step of the mission and the battery
 screen(){
  const words=this.write(),N=this.phrases.length,uniforms={...this.U,words:{value:words},iconMap:this.ringU.iconMap},vertexShader=chunk('static',this.G)+'varying vec2 vU;flat varying vec4 vA,vB,vC,vD;void main(){share();vU=vec2(uv.x,1.-uv.y);vA=px(INFO);vB=px(INFO+1);vC=px(INFO+4);vD=px(INFO+8);gl_Position=projectionMatrix*modelViewMatrix*vec4(placeP(position),1.);}'
  const lib=head+state+this.rowCode+`uniform sampler2D words,iconMap;varying vec2 vU;flat varying vec4 vA,vB,vC,vD;const vec3 MINT=vec3(.10,.86,.62),INK=vec3(.90,.94,.95);
   float bx(vec2 p,vec2 c,vec2 h,float r){vec2 d=abs(p-c)-h+r;float e=length(max(d,0.))+min(max(d.x,d.y),0.)-r,w=fwidth(e)*.7+1e-5;return 1.-smoothstep(-w,w,e);}
   float word(vec2 p,vec2 at,float h,float row){vec2 w=vec2((p.x-at.x)/(h*8.8),(p.y-at.y)/h);vec2 gx=dFdx(vec2(w.x*.55,w.y/${N}.)),gy=dFdy(vec2(w.x*.55,w.y/${N}.));return w.x>0.&&w.x<1.&&w.y>0.&&w.y<1.?textureGrad(words,vec2(w.x*.55,1.-(row+1.-w.y)/${N}.),gx,gy).r:0.;}
   float arc(vec2 p,vec2 c,float r,float w,float a0,float a1){vec2 d=p-c;float l=length(d),a=atan(d.x,-d.y);a=a<0.?a+6.2831853:a;float e=abs(l-r)-w,f=fwidth(l);return (1.-smoothstep(-f,f,e))*step(a0,a)*step(a,a1);}
`
  const mk=(name,body)=>this.sheet(this.models['rig-'+name+'-screen'][0].geometry,new T.ShaderMaterial({uniforms,vertexShader,fragmentShader:lib+'void main(){'+body+'gl_FragColor=vec4(c*1.75,1.);}'}))
  mk('cluster',`vec2 p=vec2(vU.x*3.19,vU.y);vec3 c=mix(vec3(.004,.008,.011),vec3(.010,.022,.027),p.y);vec2 L=vec2(.55,.50),Q=vec2(2.64,.50);float a0=.79,a1=5.49;for(int i=0;i<2;i++){vec2 o=i==0?L:Q;float v=clamp(i==0?vA.z:vA.y,0.,1.);c=mix(c,vec3(.05,.065,.07),arc(p,o,.36,.032,a0,a1));if(v>.02)c=mix(c,i==0?vec3(.85,.12,.03):MINT,arc(p,o,.36,.032,a0,a0+(a1-a0)*v));}
   float a=vA.x;vec2 q=p-vec2(1.595,.52);float co=cos(a),si=sin(a);q=vec2(q.x*co-q.y*si,q.x*si+q.y*co);float r=length(q),w=fwidth(r);c=mix(c,INK,1.-smoothstep(.022,.022+w,abs(r-.32)));c=mix(c,INK,(bx(q,vec2(0.),vec2(.31,.018),0.)+bx(q,vec2(0.,-.16),vec2(.018,.15),0.))*step(r,.31));c=mix(c,MINT,bx(q,vec2(0.,.32),vec2(.03,.028),.005));`)
  mk('center',`vec2 p=vec2(vU.x*1.747,vU.y);vec3 c=mix(vec3(.004,.008,.011),vec3(.009,.019,.024),p.y),l=stateLight();c=mix(c,INK,word(p,vec2(.09,.70),.155,rowOf(vB,vS)));float m=missionOf(vB);for(int i=0;i<6;i++){float x=.10+float(i)*.262,f=clamp(m-float(i),0.,1.);c=mix(c,vec3(.05,.065,.07),bx(p,vec2(x+.118,.56),vec2(.118,.030),.012));if(f>0.)c=mix(c,l,bx(p,vec2(x+.118*f,.56),vec2(max(.012,.118*f),.030),.012));}
   vec2 b=vec2(.42,.29);float soc=vD.w;c=mix(c,vec3(.22,.28,.30),bx(p,b,vec2(.32,.10),.03));c=mix(c,vec3(.006,.012,.015),bx(p,b,vec2(.308,.088),.024));c=mix(c,vec3(.05,.80,.30),bx(p,vec2(b.x-.296+.296*soc,b.y),vec2(max(.004,.296*soc),.076),.018));float dr=1.-step(.5,abs(vB.z));`)
 }
}
export {FILMS}
