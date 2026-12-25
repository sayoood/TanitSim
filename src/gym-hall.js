// The hall of TanitRLGym for the page gym.html: building, light, floor with reflection, camera and picture. The robots are in gym-stations.js.
import * as T from 'three'
import {Dashboards} from './gym-board.js'
import {mergeGeometries} from '../vendor/BufferGeometryUtils.js'
import {FILMS,PX,PZ,AISLE,CROSS,BLOCK,layout,loadStations,Stations} from './gym-stations.js'
export {FILMS,layout}
export class Hall{
 constructor(canvas){
  const r=this.renderer=new T.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});r.toneMapping=T.NoToneMapping;r.info.autoReset=false;r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;r.shadowMap.autoUpdate=false
  this.scene=new T.Scene();this.camera=new T.PerspectiveCamera(38,1,.05,260);this.mirror=new T.PerspectiveCamera();this.mirror.layers.set(1)
  this.view={x:0,y:1,z:0,dist:20,az:.4,el:.35,fov:38};this.goal={...this.view};this.quality={mirror:true,shadow:true,near:4.6,mid:15,place:10,scale:1,bloom:true}
  this.films=[];this.frame=0;this.selected=-1;this.stats={}
 }
 async load(G,base='public/'){this.G=G;this.assets=await loadStations(G,base);this.films=this.assets.films}
 build(n){
  this.clear();const S=this.scene;this.layout=layout(n);this.n=n;this.root=new T.Group();S.add(this.root)
  this.stations=new Stations(this.assets,this.layout,{mirror:true});this.root.add(this.stations.root);this.U=this.stations.U
  this.lights();this.structure();this.floor();this.bake();this.home()
 }
 clear(){if(!this.root)return;this.stations.dispose();this.root.traverse(o=>{o.geometry?.dispose();for(const m of [o.material].flat())m?.dispose?.()});this.scene.remove(this.root);this.reflection?.dispose();this.wall?.dispose();this.root=null;this.w=0}
 lights(){const d=this.sun=new T.DirectionalLight('#fff6ea',1.5);d.castShadow=true;d.shadow.mapSize.set(2048,2048);Object.assign(d.shadow.camera,{left:-4.5,right:4.5,top:4.5,bottom:-4.5,near:1,far:14});d.shadow.bias=-.0004;d.shadow.normalBias=.012;d.shadow.radius=5;this.root.add(d,d.target);d.layers.enable(1)}
 // walls, roof, steel, lamps
 structure(){
  const {W,D,H,zMin,zMax,rowZ,cols}=this.layout,R=this.root,z0=-D/2-3,z1=D/2-3;this.box={x0:-W/2,x1:W/2,z0,z1,H}
  const add=(g,m,l=[0,1])=>{const o=new T.Mesh(g,m);o.layers.disableAll();l.forEach(k=>o.layers.enable(k));R.add(o);return o}
  const boxes=(list,m,l=[0,1])=>{const g=new T.BoxGeometry(1,1,1),o=new T.InstancedMesh(g,m,list.length),M=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler();list.forEach(([x,y,z,a,b,c,rx=0,ry=0,rz=0],i)=>o.setMatrixAt(i,M.compose(new T.Vector3(x,y,z),q.setFromEuler(e.set(rx,ry,rz)),new T.Vector3(a,b,c))));o.frustumCulled=false;o.layers.disableAll();l.forEach(k=>o.layers.enable(k));R.add(o);return o}
  const std=(c,r=.6,m=0)=>new T.MeshStandardMaterial({color:c,roughness:r,metalness:m})
  const panel=(c,dark)=>{const m=std(c,.55);m.onBeforeCompile=s=>{s.vertexShader='varying vec3 vW;varying vec3 vNN;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvW=position;vNN=normal;');s.fragmentShader='varying vec3 vW;varying vec3 vNN;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   {float u=abs(vNN.x)>.5?vW.z:vW.x;float f=abs(fract(u/1.2)-.5)*1.2,w=max(fwidth(u),.004);float seam=1.-smoothstep(.012,.012+w*1.5,.6-f);diffuseColor.rgb*=1.-.35*seam*smoothstep(.35,.02,w);
    float rib=.5+.5*cos(u*62.8);diffuseColor.rgb*=1.-.05*rib*smoothstep(.05,.0,w);
    diffuseColor.rgb*=mix(1.,.62,smoothstep(1.1,0.,vW.y)*${dark?'0.':'1.'});float p=1.-smoothstep(1.0-w,1.0+w,vW.y);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.055,.06,.068),p);
    float l=smoothstep(1.02,1.02+w,vW.y)*(1.-smoothstep(1.075,1.075+w,vW.y));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.02,.42,.34),l);}`)};m.customProgramCacheKey=()=>'gym-panel'+(dark?1:0);return m}
  const quad=(p,q,r,s)=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([...p,...q,...r,...p,...r,...s],3));g.computeVertexNormals();g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(12),2));return g}
  const [x0,x1]=[-W/2,W/2],light=panel('#d9dcdd'),dark=panel('#1b2126',1)
  add(mergeGeometries([quad([x0,0,z1],[x0,0,z0],[x0,H,z0],[x0,H,z1]),quad([x1,0,z0],[x1,0,z1],[x1,H,z1],[x1,H,z0]),quad([x1,0,z1],[x0,0,z1],[x0,H,z1],[x1,H,z1])]),light);add(quad([x0,0,z0],[x1,0,z0],[x1,H,z0],[x0,H,z0]),dark)
  // corrugated roof deck
  {const p=[],n=Math.round(W/.3),w=W/n;for(let i=0;i<n;i++){const a=x0+i*w;for(const [u,v,du,dv] of [[0,.09,.35,.09],[.35,.09,.5,0],[.5,0,.85,0],[.85,0,1,.09]])p.push(...quad([a+u*w,H+v,z0],[a+du*w,H+dv,z0],[a+du*w,H+dv,z1],[a+u*w,H+v,z1]).attributes.position.array)}const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.computeVertexNormals();add(g,std('#aeb4b8',.5,.3))}
  const steel=[],bay=6.6,nb=Math.round((z1-z0)/bay)
  for(let b=0;b<=nb;b++){const z=z0+.25+(z1-z0-.5)*b/nb,yt=H-.28,yb=H-1.35,m=Math.round(W/1.35);steel.push([0,yt,z,W,.16,.16],[0,yb,z,W,.14,.14]);for(let i=0;i<m;i++){const a=x0+i*W/m,w=W/m,l=Math.hypot(w,yt-yb),t=Math.atan2(yt-yb,w)*(i%2?1:-1);steel.push([a+w/2,(yt+yb)/2,z,l,.07,.07,0,0,-t])}
   for(const x of [x0+.18,x1-.18])steel.push([x,H/2,z,.3,H,.06],[x-.13,H/2,z,.03,H,.26],[x+.13,H/2,z,.03,H,.26])}
  for(let x=x0+2.2;x<x1;x+=2.4)steel.push([x,H-.1,(z0+z1)/2,.08,.16,z1-z0]);boxes(steel,std('#8d959b',.45,.55))
  // ducts, sprinkler pipes, cable trays
  const pipe=(x,y,r)=>{const g=new T.CylinderGeometry(r,r,z1-z0-1,20,1,true);g.rotateX(Math.PI/2);g.translate(x,y,(z0+z1)/2);return g};add(mergeGeometries([pipe(x0+2,H-2,.42),pipe(x1-2,H-2,.42)]),std('#b9c0c4',.35,.85));add(mergeGeometries([pipe(-W/4,H-1.55,.045),pipe(W/4,H-1.55,.045),pipe(0,H-1.55,.045)]),std('#8c1f1a',.4,.2))
  const tray=[];for(let i=2;i<cols/2;i+=4)for(const s of [-1,1]){const x=s*(AISLE/2+(i+1)*PX);tray.push([x,H-1.75,(z0+z1)/2,.4,.02,z1-z0-3],[x-.2,H-1.71,(z0+z1)/2,.012,.09,z1-z0-3],[x+.2,H-1.71,(z0+z1)/2,.012,.09,z1-z0-3])}if(tray.length)boxes(tray,std('#59626a',.5,.6))
  // lamps: long LED lines over the gaps between the places
  const lamp=[],shell=[],rods=[],yl=H-2.35,seg=2.44,xs=[];this.lamp=new T.MeshBasicMaterial({color:new T.Color(1,.965,.9).multiplyScalar(11)})
  for(let i=0;i<=cols/2;i+=2)for(const s of [-1,1])xs.push(s*(AISLE/2+i*PX+(i?0:-.35)))
  for(const x of xs)for(let z=zMin-1.5;z<zMax+3;z+=seg+.16){lamp.push([x,yl,z+seg/2,.075,.03,seg]);shell.push([x,yl+.045,z+seg/2,.09,.06,seg+.1]);rods.push([x,(yl+H-1.35)/2+.04,z+.3,.008,H-1.35-yl,.008])}
  boxes(lamp,this.lamp);boxes(shell,std('#c9ced1',.4,.3));boxes(rods,std('#777f85',.5,.5),[0])
  // light posts at the crossings of the main aisle
  const post=[],strip=[];rowZ.forEach((z,r)=>{if(r%BLOCK===0)for(const s of [-1,1]){const x=s*(AISLE/2-.42),q=z+1.55;post.push([x,1.35,q,.1,2.7,.1],[x,.01,q,.34,.02,.34]);strip.push([x-s*.056,1.4,q,.012,2.3,.05],[x,1.4,q+.056,.05,2.3,.012],[x,1.4,q-.056,.05,2.3,.012])}});boxes(post,std('#14181b',.4,.6));boxes(strip,new T.MeshBasicMaterial({color:new T.Color(.86,1,.96).multiplyScalar(7)}))
  // displays on the walls: video wall at the end, large displays along both sides, none in front of a gate
  this.wall=new Dashboards({glass:map=>new T.MeshBasicMaterial({map,color:new T.Color(1.75,1.75,1.75)}),frame:std('#0c0f11',.4,.4),glow:new T.MeshBasicMaterial({color:new T.Color(.25,2.6,2.05)})})
  this.wall.place(R,{x0,x1,z0,z1,layers:[0,1],gates:[.22,.78].map(f=>[z0+(z1-z0)*f,2.5])})
  // gates, doors, signs, extinguishers
  const g=[],t=[],ex=[],red=[];for(const s of [-1,1]){const x=s*(W/2-.04);for(const f of [.22,.78]){const z=z0+(z1-z0)*f;g.push([x,2.1,z,.06,4.2,4.4]);for(let y=.35;y<4.2;y+=.6)t.push([x-s*.035,y,z,.012,.025,4.3])}
   const z=(z0+z1)/2;g.push([x,1.1,z,.07,2.2,1.1]);ex.push([x-s*.05,2.42,z,.03,.18,.42]);for(const f of [.35,.65]){const q=z0+(z1-z0)*f;red.push([x-s*.1,1.15,q,.14,.5,.14],[x-s*.02,1.75,q,.02,.24,.24])}}
  boxes(g,std('#59636b',.5,.2));boxes(t,std('#3b4349',.6,.2));boxes(ex,new T.MeshBasicMaterial({color:new T.Color(.05,1.5,.55)}));boxes(red,std('#a3150f',.35))
 }
 // look: another hall can bring its own colour, markings and gloss
 floor(look={}){
  const {rowZ,cols,rows}=this.layout,b=this.box,g=new T.PlaneGeometry(b.x1-b.x0,b.z1-b.z0);g.rotateX(-Math.PI/2);g.translate(0,0,(b.z0+b.z1)/2)
  this.reflection=new T.WebGLRenderTarget(16,16,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});this.reflectionMatrix=new T.Matrix4()
  const m=new T.MeshStandardMaterial({color:look.color??'#8f9496',roughness:.42}),U=this.FU={mirror:{value:this.reflection.texture},mirrorM:{value:this.reflectionMatrix},mirrorOn:{value:1},rows:{value:rows},hcols:{value:cols/2}},f=v=>v.toFixed(4)
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,U);s.vertexShader='varying vec3 vW;varying vec4 vM;uniform mat4 mirrorM;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvW=position;vM=mirrorM*vec4(position,1.);')
   s.fragmentShader=`varying vec3 vW;varying vec4 vM;uniform sampler2D mirror;uniform float mirrorOn,rows,hcols;float gN;
   float h2(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
   float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
   float ln(float d,float w,float e){return 1.-smoothstep(w,w+e,abs(d));}
   `+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   {vec2 p=vW.xz;vec2 fw=fwidth(p);float e=max(fw.x,fw.y)*1.2+.002;gN=n2(p*.6)*.5+n2(p*2.3)*.3+n2(p*9.)*.2;float fine=n2(p*140.)*smoothstep(.02,.0,e);
    diffuseColor.rgb*=.86+.2*gN+.05*fine;diffuseColor.rgb*=1.-.4*max(ln(mod(p.x+3.3,6.6)-3.3,.004,e),ln(mod(p.y+3.3,6.6)-3.3,.004,e))*smoothstep(.12,.0,e);
${look.marks??`float ax=abs(p.x)-${f(AISLE/2)};float zz=${f(rowZ[0]+PZ*.5-.35)}-p.y;float blk=${f(BLOCK*PZ+CROSS)};float inb=mod(zz,blk),r=floor(zz/blk)*${BLOCK}.+floor(inb/${f(PZ)});
    if(ax>-.12&&ax<hcols*${f(PX)}+.12&&zz>-.1&&inb<${f(BLOCK*PZ+.05)}&&r<rows){
     float ux=mod(ax,${f(PX)}),uz=mod(inb,${f(PZ)});float cx=min(ux,${f(PX)}-ux),cz=min(uz,${f(PZ)}-uz);
     float corner=max(ln(cx,.025,e)*step(cz,.42),ln(cz,.025,e)*step(cx,.32));
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.74,.73),corner*.85);}
    float edge=ln(abs(p.x)-${f(AISLE/2-.12)},.04,e);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.02,.36,.30),edge*.9);
`}
   }`).replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>\nroughnessFactor=${look.rough??'mix(.34,.52,gN)'};`)
    .replace('#include <aomap_fragment>',`{float nv=clamp(dot(geometryNormal,geometryViewDir),0.,1.),F=${look.gloss??'.035+.6*pow(1.-nv,5.)'};
     if(mirrorOn>.5){vec2 u=vM.xy/vM.w;float away=smoothstep(2.,40.,length(vViewPosition));float l=mix(2.6,1.2,away)+gN*1.1;vec3 c=vec3(0.);vec2 o=vec2(.0035,.007)*mix(1.,.45,away);float j=h2(gl_FragCoord.xy)*6.2832;for(int i=0;i<9;i++){float a=j+float(i)*2.4,q=sqrt((float(i)+.5)/9.);c+=textureLod(mirror,u+o*2.2*q*vec2(cos(a)*.6,sin(a)),l-1.).rgb;}c/=9.;reflectedLight.indirectSpecular=min(c,vec3(9.))*F;reflectedLight.directSpecular*=0.;}}`)}
  const o=new T.Mesh(g,m);o.receiveShadow=true;o.layers.set(0);this.root.add(o)
  this.ring=new T.Mesh(new T.RingGeometry(1.42,1.47,64).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:new T.Color(.2,2.4,1.9),transparent:true,opacity:.9}));this.ring.position.y=.012;this.ring.visible=false;this.root.add(this.ring)
 }
 // light of the hall as an environment map, two bounces
 bake(){
  const r=this.renderer,P=new T.PMREMGenerator(r),S=this.scene,hide=[];this.root.traverse(o=>{if(o.isMesh&&o.geometry.isInstancedBufferGeometry){hide.push(o);o.visible=false}});const amb=new T.AmbientLight('#fff8ee',1.5),at={position:new T.Vector3(1.3,1.1,0)};S.add(amb);this.FU.mirrorOn.value=0;this.sun.visible=false;S.environment=null
  const first=P.fromScene(S,0,.1,250,at);S.remove(amb);S.environment=first.texture;const env=P.fromScene(S,0,.1,250,at);first.dispose();this.env?.dispose();this.env=env;S.environment=env.texture;P.dispose();for(const o of hide)o.visible=true;this.sun.visible=true
 }
 push(parts,first){this.stations.push(parts,first)}
 info(i){return this.stations.info(i)}
 pickFocus(){return this.layout.st[this.selected>=0?this.selected:Math.min(this.n-1,Math.floor(this.layout.rows*.35)*this.layout.cols+this.layout.cols/2)]}
 home(k='hall'){
  const L=this.layout,g=this.goal,p=this.pickFocus();this.preset=k
  if(k==='hall')Object.assign(g,{x:0,y:.6,z:L.zMax-Math.min(L.zMax-L.zMin,30)*.55,dist:Math.min(26,L.zMax-L.zMin),az:.26,el:.2,fov:42})
  else if(k==='wall')Object.assign(g,{x:0,y:1.6,z:L.zMin+8,dist:18,az:0,el:.09,fov:46})
  else if(k==='front')Object.assign(g,{x:p.x*.3,y:.7,z:p.z,dist:9,az:Math.PI-.5,el:.16,fov:40})
  else if(k==='robot')Object.assign(g,{x:p.x-.02,y:.62,z:p.z-.32,dist:1.62,az:Math.PI-.86,el:.3,fov:50})
  else if(k==='side')Object.assign(g,{x:p.x,y:.62,z:p.z-.45,dist:1.5,az:-1.2,el:.22,fov:62})
  else if(k==='eyes')Object.assign(g,{x:p.x,y:.86,z:p.z-.9,dist:.95,az:0,el:.2,fov:62})
  else if(k==='pedals')Object.assign(g,{x:p.x+.08,y:.2,z:p.z-.66,dist:.85,az:Math.PI*.72,el:.35,fov:38})
  else if(k==='hands')Object.assign(g,{x:p.x,y:.68,z:p.z-.36,dist:.8,az:.55,el:.55,fov:38})
 }
 pick(nx,ny){const o=this.camera.position,d=new T.Vector3(nx,ny,.5).unproject(this.camera).sub(o).normalize();let best=-1,t0=1e9;for(const s of this.layout.st){const c=[s.x-o.x,.65-o.y,s.z-.3-o.z],t=c[0]*d.x+c[1]*d.y+c[2]*d.z;if(t<0||t>t0)continue;const q=(c[0]-d.x*t)**2+(c[1]-d.y*t)**2+(c[2]-d.z*t)**2;if(q<.3){best=s.i;t0=t}}return best}
 sizeTo(w,h){const k=Math.min(devicePixelRatio||1,2)*this.quality.scale,W=Math.max(16,Math.round(w*k)),H=Math.max(16,Math.round(h*k));if(this.w===W&&this.h===H)return;this.w=W;this.h=H;this.renderer.setSize(W,H,false);this.camera.aspect=W/H
  for(const t of [this.hdr,...(this.mips??[]),...(this.ups??[])])t?.dispose();const rt=i=>new T.WebGLRenderTarget(Math.max(2,W>>i),Math.max(2,H>>i),{type:T.HalfFloatType,depthBuffer:false});this.hdr=new T.WebGLRenderTarget(W,H,{type:T.HalfFloatType,samples:4});this.mips=[1,2,3,4,5].map(rt);this.ups=[1,2,3,4].map(rt);this.reflection.setSize(W>>1,H>>1)}
 post(){
  if(!this.quad){const v='varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',mat=f=>new T.ShaderMaterial({uniforms:{a:{value:null},b:{value:null},px:{value:new T.Vector2()},k:{value:1},time:{value:0}},vertexShader:v,fragmentShader:f,depthTest:false,depthWrite:false});this.quad=new T.Mesh(new T.PlaneGeometry(2,2),null);this.quad.frustumCulled=false;this.qs=new T.Scene();this.qs.add(this.quad);this.qc=new T.Camera()
   this.down=mat('uniform sampler2D a;uniform vec2 px;uniform float k;varying vec2 u;void main(){vec3 c=vec3(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)c+=min(texture2D(a,u+px*vec2(x,y)*1.2).rgb,vec3(14.))*float((2-abs(x))*(2-abs(y)));c/=16.;if(k>.5){float l=max(c.r,max(c.g,c.b));c*=smoothstep(1.1,3.,l);}gl_FragColor=vec4(c,1.);}')
   this.up=mat('uniform sampler2D a,b;uniform vec2 px;varying vec2 u;void main(){vec3 c=vec3(0.);for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)c+=texture2D(b,u+px*vec2(x,y)).rgb*float((2-abs(x))*(2-abs(y)));gl_FragColor=vec4(texture2D(a,u).rgb+c/16.,1.);}')
   this.final=mat(`uniform sampler2D a,b;uniform float k,time;varying vec2 u;
    vec3 agx(vec3 v){const mat3 m=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);v=m*v;v=clamp((log2(max(v,1e-10))+12.47393)/16.5,0.,1.);vec3 x2=v*v,x4=x2*x2;v=15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232;
     float l=dot(v,vec3(.2126,.7152,.0722));v=pow(max(v,0.),vec3(1.26));v=l+(v-l)*1.2;const mat3 i=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);return clamp(i*v,0.,1.);}
    float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+time)*43758.5453);}
    void main(){vec3 c=texture2D(a,u).rgb+texture2D(b,u).rgb*.05*k;vec2 d=u-.5;c*=1.-.32*dot(d,d);c=agx(c*2.7);c+=(h(gl_FragCoord.xy)-.5)*.012;gl_FragColor=vec4(c,1.);}`)}
  const r=this.renderer,M=this.mips,go=(m,a,b,t,k=0)=>{m.uniforms.a.value=a.texture;m.uniforms.b.value=b?.texture??null;m.uniforms.px.value.set(1/(b??a).width,1/(b??a).height);m.uniforms.k.value=k;m.uniforms.time.value=this.frame%64;this.quad.material=m;r.setRenderTarget(t);r.render(this.qs,this.qc)}
  if(this.quality.bloom){go(this.down,this.hdr,null,M[0],1);for(let i=1;i<5;i++)go(this.down,M[i-1],null,M[i]);for(let i=3;i>=0;i--)go(this.up,M[i],i===3?M[4]:this.ups[i+1],this.ups[i])}
  go(this.final,this.hdr,this.quality.bloom?this.ups[0]:this.hdr,null,this.quality.bloom?1:0)
 }
 draw(alpha,dt=1/60){
  const r=this.renderer,c=this.camera,v=this.view,g=this.goal,k=1-Math.exp(-dt*5.5),Q=this.quality,b=this.box;this.frame++;r.info.reset()
  let da=(g.az-v.az)%(2*Math.PI);if(da>Math.PI)da-=2*Math.PI;if(da<-Math.PI)da+=2*Math.PI;v.az+=da*k;for(const q of ['x','y','z','el','fov'])v[q]+=(g[q]-v[q])*k;v.dist*=(g.dist/v.dist)**k
  c.position.set(v.x+Math.sin(v.az)*Math.cos(v.el)*v.dist,v.y+Math.sin(v.el)*v.dist,v.z+Math.cos(v.az)*Math.cos(v.el)*v.dist);const lim=(q,lo,hi)=>Math.max(lo,Math.min(hi,q));c.position.set(lim(c.position.x,b.x0+.4,b.x1-.4),lim(c.position.y,.12,b.H-1.6),lim(c.position.z,b.z0+.4,b.z1-.4));c.lookAt(v.x,v.y,v.z);c.fov=v.fov;c.updateProjectionMatrix();c.updateMatrixWorld()
  this.U.poseT.value=lim(alpha,0,1)
  const tris=this.stations.select(c,Q),L=this.stations.lists
  if(this.selected>=0){const p=this.layout.st[this.selected];this.ring.position.set(p.x+(this.ringX??0),.012,p.z+(this.ringZ??-.35))}this.ring.visible=this.selected>=0&&v.dist>4
  const near=v.dist<12&&Q.shadow;this.sun.castShadow=near;this.sun.position.set(v.x+1.4,8,v.z+1.9);this.sun.target.position.set(v.x,0,v.z-.2);this.sun.target.updateMatrixWorld()
  if(Q.mirror){const m=this.mirror;m.position.copy(c.position);m.position.y*=-1;m.up.set(0,1,0).applyQuaternion(c.quaternion);m.up.y*=-1;const t=new T.Vector3(0,0,-1).applyQuaternion(c.quaternion).add(c.position);t.y*=-1;m.lookAt(t);m.projectionMatrix.copy(c.projectionMatrix);m.projectionMatrixInverse.copy(c.projectionMatrixInverse);m.updateMatrixWorld();this.reflectionMatrix.set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);r.shadowMap.needsUpdate=false;r.setRenderTarget(this.reflection);r.clear();r.render(this.scene,m)}this.FU.mirrorOn.value=Q.mirror?1:0
  r.shadowMap.needsUpdate=near;r.setRenderTarget(this.hdr);r.clear();r.render(this.scene,c);this.post();this.stats={triangles:tris,calls:r.info.render.calls,seen:L.all.length,near:L.r0.length,mid:L.r1.length}
 }
}
