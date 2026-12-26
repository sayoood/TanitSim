// Hall 5 of TanitRLGym: one driver for every vehicle, from the car to a 40 t road train. Building, light, film look and eye camera are those of hall 4.
// New here: nine kinds of driver places in a row that grow from left to right, mirrors and eye height of each vehicle, trailers in the mirrors.
import * as T from 'three'
import {RigHall} from './rig-hall.js'
import {LookHall,EYE_HALF} from './look-hall.js'
import {TruckStations,loadTruck} from './truck-stations.js'
import {ROWPX,LOOKPX,NB,OPEN} from './truck-street.js'
import {DIMS,layout,fleetOf} from './truck-layout.js'
import {TruckBoards,counts} from './truck-board.js'
import {EYE_RIG,K,cabAt,cabOf,eyeOf,mirrorAt,styleOf} from './truck-geometry.js'
import {lookGLSL,lookUniforms,setLook} from './camera-look.js'
import {strangers} from './truck-core.js'
export {layout,fleetOf}
const NECK=new T.Vector3(0,0,.335),FACE=new T.Vector3(.075,0,.102),FAR=NB*8+24
export class TruckHall extends LookHall{
 constructor(canvas,o={}){super(canvas,o);this.dims=DIMS;this.title='Hall 5: From car to truck';this.ringX=.44;this.ringZ=-.10;this.fleet=null}
 async load(G,base='public/'){this.G=G;this.assets=await loadTruck(G,base);this.films=[]}
 plan(n){return layout(n)}
 places(){this.fleet=this.fleet?.length===Math.ceil(this.layout.st.length/4)?this.fleet:fleetOf(this.layout.st.length);const s=new TruckStations(this.assets,this.layout,{mirror:true,tile:this.tile,fleet:this.fleet});this.eyes?.dispose();this.eyes=null;this.share=s;return s}
 boards(o){return new TruckBoards(o,{eyeMap:this.eyePic.texture,stations:this.stations})}
 // fleet: vehicle of every group of four robots
 vehicles(fleet){this.fleet=fleet;this.stations.vehicles(fleet);this.counts=counts();this.before=[];this.line_()}
 cab(i){return cabAt(cabOf(this.fleet[i>>2])/8)}
 build(n){
  RigHall.prototype.build.call(this,n);this.ring.geometry.dispose();this.ring.geometry=new T.RingGeometry(2.36,2.40,128).rotateX(-Math.PI/2);this.counts=counts();this.before=[];this.eyeRow=Math.min(n-1,(Math.ceil(n/4)-1)*4)
  if(!this.eyeScene){const S=this.eyeScene=new T.Scene(),d=new T.DirectionalLight('#fff1dc',2.3);d.position.set(-.52,.74,-.42);S.add(d);this.eyeSun=d;const sky=new T.Scene();sky.add(new T.Mesh(new T.SphereGeometry(50,32,16),new T.ShaderMaterial({side:T.BackSide,vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 d;void main(){vec3 n=normalize(d);float e=n.y;vec3 c=e>0.?mix(vec3(.80,.90,1.05),vec3(.28,.46,.86),pow(e,.5)):mix(vec3(.42,.42,.41),vec3(.13,.13,.135),smoothstep(0.,-.3,e));c=mix(c,vec3(.155,.150,.140),smoothstep(.42,.62,e));gl_FragColor=vec4(c,1.);}'})));const P=new T.PMREMGenerator(this.renderer);S.environment=P.fromScene(sky,.02).texture;S.environmentIntensity=.62;P.dispose()}
  this.eyes=new TruckStations(this.assets,{st:[{x:0,z:0,i:0,group:0}]},{solo:true,share:this.share,fleet:[0]});this.eyes.root.traverse(o=>{if(o.isMesh)o.layers.set(0)});this.eyeScene.add(this.eyes.root);this.eyeStyle=null
  const E=this.eyes.ringU;E.eyeOnly.value=1;E.all.value=this.share.ringU.all.value;E.tiles.value=this.share.ringU.tiles.value;E.heroMap.value=this.share.ringU.heroMap.value;E.heroTiles.value=this.share.ringU.heroTiles.value;this.line_()
 }
 // light of the hall as in hall 1, but finer and softened by one pixel: on the large flat front of a truck the edges of the lamps were reflected as steps
 bake(){
  const r=this.renderer,P=new T.PMREMGenerator(r),S=this.scene,hide=[];this.root.traverse(o=>{if(o.isMesh&&o.geometry.isInstancedBufferGeometry){hide.push(o);o.visible=false}});const amb=new T.AmbientLight('#fff8ee',1.5),position=new T.Vector3(1.3,1.1,0);S.add(amb);this.FU.mirrorOn.value=0;this.sun.visible=false;S.environment=null
  const first=P.fromScene(S,0,.1,250,{position});S.remove(amb);S.environment=first.texture;const env=P.fromScene(S,.0045,.1,250,{position,size:512});first.dispose();this.env?.dispose();this.env=env;S.environment=env.texture;P.dispose();for(const o of hide)o.visible=true;this.sun.visible=true
 }
 // one line of light behind every row links the vehicles: the family is one task, not nine
 line_(){
  if(!this.lineMesh||this.lineMesh.parent!==this.root){const L=this.layout,x0=L.st[0].x-1.4,x1=L.st.at(-1).x+2.2,p=[],u=[],ix=[];for(const z of new Set(L.st.map(s=>s.z)))for(const [w,h] of [[.03,1],[.22,0]]){const k=p.length/3;p.push(x0,.011,z+1.62-w,x1,.011,z+1.62-w,x1,.011,z+1.62+w,x0,.011,z+1.62+w);u.push(0,-1,h,1,-1,h,1,1,h,0,1,h);ix.push(k,k+2,k+1,k,k+3,k+2)}
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('at',new T.Float32BufferAttribute(u,3));g.setIndex(ix);this.lineMesh=new T.Mesh(g,new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{clock:{value:0}},vertexShader:'attribute vec3 at;varying vec3 v;void main(){v=at;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform float clock;varying vec3 v;void main(){vec3 c=mix(vec3(.05,1.,.62),vec3(1.,.42,.06),smoothstep(.1,.95,v.x));float run=exp(-60.*abs(fract(v.x-clock*.06)-.5)),k=v.z>.5?2.0+3.*run:(1.-abs(v.y))*(1.-abs(v.y))*(.35+.5*run);gl_FragColor=vec4(c*k,1.);}'}));this.lineMesh.renderOrder=-2;this.lineMesh.layers.enable(1);this.root.add(this.lineMesh)}
 }
 eyePose(i,t){
  const A=this.U.poseA.value.image.data,B=this.U.poseB.value.image.data,o=i*ROWPX*4+15*8,m=i*ROWPX*4+FAR,cut=Math.abs(A[m+15]-B[m+15])>.5,l=k=>{const a=A[o+k],b=B[o+k];return cut?b:a+(b-a)*t},p=new T.Vector3(l(0),l(1),l(2)),q=new T.Quaternion(l(4),l(5),l(6),l(7)).normalize(),y=cut?B[m+4]:A[m+4]+(B[m+4]-A[m+4])*t
  return {yaw:y,at:NECK.clone().applyQuaternion(q).add(p).add(FACE.clone().applyAxisAngle(new T.Vector3(0,1,0),.03).applyAxisAngle(new T.Vector3(0,0,1),y))}
 }
 eye(alpha){
  const r=this.renderer,i=this.eyeRow,{yaw,at}=this.eyePose(i,alpha),c=this.eyeCam,E=this.eyes.ringU,S=this.stations.streetView,w=this.fleet[i>>2],style=styleOf(w),e=eyeOf(w);this.eyePoseNow={yaw,at};E.hero.value=this.share.ringU.hero.value=i;E.eye.value.copy(at)
  if(this.eyeStyle!==style){this.eyeStyle=style;for(const q of this.eyes.sets){const on=(q.lod==='r0'||q.lod==='p0'||q.lod==='all')&&(!q.style||q.style===style);q.o.visible=on;q.o.geometry.instanceCount=on?1:0}}
  // place of the eye in the real vehicle; the inside of the cab moves so that both pictures have the same eye
  const real=new T.Vector3((at.x-EYE_RIG[0])/K+e[0],(at.y-EYE_RIG[1])/K+e[1],(at.z-EYE_RIG[2])/K+e[2]);c.position.set(-real.y*K,real.z*K,-real.x*K);c.rotation.set(this.pitchFree??-.055-.05*Math.min(1,Math.abs(yaw)),yaw,0,'YXZ');c.updateMatrixWorld();this.eyes.soloLift.value=real.z*K-at.z;for(const q of this.eyes.sets){const a=q.a.array;a[0]=at.y-real.y*K;a[1]=at.x-real.x*K;a[2]=i;q.a.needsUpdate=true}
  const sky=this.skyAt(i),L=this.eyeLook(sky);c.fov=this.fovFree??2*Math.atan(L.source[1])*180/Math.PI;c.updateProjectionMatrix();this.inside(sky)
  const auto=r.autoClear,m=r.shadowMap.enabled;r.shadowMap.enabled=false;r.setRenderTarget(this.eyeRaw);r.setClearColor(0,1);r.clear();r.autoClear=false;S.eye(r,i,c,real,this.EH);r.render(this.eyeScene,c);r.autoClear=auto;r.shadowMap.enabled=m
  if(!this.eyeFilm){this.look=lookUniforms(T);const v='varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',o={depthTest:false,depthWrite:false};this.eyeFilm=new T.ShaderMaterial({uniforms:{a:{value:null},lift:{value:1},...this.look},vertexShader:v,fragmentShader:'uniform sampler2D a;uniform float lift;varying vec2 u;'+lookGLSL+'void main(){vec3 c=lkSensor(lkGather(a,u)*lift,gl_FragCoord.xy)*1.02;vec2 d=u-.5;if(lkLens.w<.5)c*=1.-.35*dot(d,d);c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);gl_FragColor=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.);}',...o});this.copy=new T.ShaderMaterial({uniforms:{a:{value:null}},vertexShader:v,fragmentShader:'uniform sampler2D a;varying vec2 u;void main(){gl_FragColor=vec4(texture2D(a,u).rgb,1.);}',...o});this.eq=new T.Mesh(new T.PlaneGeometry(2,2),this.eyeFilm);this.eq.frustumCulled=false;this.es=new T.Scene();this.es.add(this.eq);this.ec=new T.Camera()}
  this.eq.material=this.eyeFilm;this.eyeFilm.uniforms.a.value=this.eyeRaw.texture;this.eyeFilm.uniforms.lift.value=OPEN[sky]*(this.bright??1);setLook(this.look,L,this.frame??0);r.setRenderTarget(this.eyePic);r.render(this.es,this.ec)
 }
 // finished situations of every vehicle, for the wall (before the counting of hall 4 moves its marks on)
 watch(){for(let i=0;i<this.n;i++){const r=this.row(i),b=this.before[i];if(b&&b.s!==r[24+15]&&r[24+22]<.5){const q=this.counts.fam[this.fleet[i>>2]];q[0]++;if(r[24+21]>0)q[1]++}}super.watch()}
 draw(alpha,dt=1/60){if(this.lineMesh)this.lineMesh.material.uniforms.clock.value=this.time??performance.now()/1000;super.draw(alpha,dt)}
 pickFocus(){return this.layout.st[this.selected>=0?this.selected:Math.min(this.n-1,this.eyeRow??0)]}
 home(k='hall'){
  const L=this.layout,g=this.goal,p=this.pickFocus(),X=p.x,Z=p.z,h=this.cab(p.i).LIFT,big=h>.5?1:h>.2?.5:0;this.preset=k
  if(k==='hall')Object.assign(g,{x:1.5,y:1.0,z:-1.5,dist:Math.min(24,L.W*.36+5),az:2.62,el:.17,fov:50})
  else if(k==='family')Object.assign(g,{x:0,y:1.25,z:L.zMin+1.2,dist:Math.min(19,L.cols*2+4),az:Math.PI,el:.05,fov:74})
  else if(k==='wall')Object.assign(g,{x:0,y:3.2,z:L.zMin-2,dist:17,az:0,el:.06,fov:56})
  else if(k==='row')Object.assign(g,{x:X-3.2,y:.9+h*.6,z:Z-.9,dist:9.4,az:2.72,el:.15,fov:50})
  else if(k==='robot')Object.assign(g,{x:X+.12,y:.82+h,z:Z-.35,dist:4.3+big*.5,az:-.72,el:.22,fov:46})
  else if(k==='front')Object.assign(g,{x:X+.35,y:.55+h*.75,z:Z-.5,dist:5.0+big,az:2.55,el:.13,fov:46})
  else if(k==='side')Object.assign(g,{x:X+.1,y:.62+h*.7,z:Z-.25,dist:3.5,az:-1.45,el:.07,fov:46+14*big})
  else if(k==='seat')Object.assign(g,{x:X+.05,y:.93+h,z:Z-.25,dist:1.35,az:.62,el:.27,fov:62})
  else if(k==='face')Object.assign(g,{x:X+.03,y:.90+h,z:Z-.22,dist:1.75,az:2.72,el:.20,fov:44})
  else if(k==='mirror'){const m=mirrorAt(0,Math.max(.25,cabOf(this.fleet[p.i>>2])/8)).c;Object.assign(g,{x:X-m[1],y:m[2]+h-.05,z:Z-m[0],dist:.74,az:Math.atan2(m[1],m[0]+.035)+.05,el:.04,fov:46})}
  else if(k==='top')Object.assign(g,{x:X+.3,y:.4+h,z:Z-.6,dist:5.6,az:-.02,el:1.25,fov:46})
 }
 pick(nx,ny){const o=this.camera.position,d=new T.Vector3(nx,ny,.5).unproject(this.camera).sub(o).normalize();let best=-1,t0=1e9;for(const s of this.layout.st){const c=[s.x+.3-o.x,.65+this.cab(s.i).LIFT*.7-o.y,s.z-.3-o.z],t=c[0]*d.x+c[1]*d.y+c[2]*d.z;if(t<0||t>t0)continue;const q=(c[0]-d.x*t)**2+(c[1]-d.y*t)**2+(c[2]-d.z*t)**2;if(q<1.6){best=s.i;t0=t}}return best}
}
export {EYE_HALF,LOOKPX,strangers}
