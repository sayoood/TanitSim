// Hall 4 of TanitRLGym: robots learn to drive and, at the same time, where to look. The room is the light studio of halls 2 and 3, only larger.
// New here: a ring of light around every car with the street of its driver, and a camera in the eyes of one robot.
import * as T from 'three'
import {RigHall} from './rig-hall.js'
import {LookStations,loadLook,EYE_RIG} from './look-stations.js'
import {ROWPX,K,RIG,LOOKPX,OPEN} from './look-street.js'
import {DIMS,layout} from './look-layout.js'
import {LookBoards,counts,caseOf} from './look-board.js'
import {view,zone,PLACES,NAVS} from './look-core.js'
import {lookGLSL,lookUniforms,lookOf,setLook,readLook} from './camera-look.js'
export {layout}
export const EYE_HALF=.61
const NECK=new T.Vector3(0,0,.335),FACE=new T.Vector3(.075,0,.102)
export class LookHall extends RigHall{
 // eye: size of the eye picture. tile: size of the panorama of one robot. Films use larger ones
 constructor(canvas,{eye:[W,H]=[1280,800],tile=[1024,96]}={}){super(canvas,4);this.EH=H;this.EW=W;this.camera2=readLook({preset:'robot'});this.tile=tile;this.dims=DIMS;this.title='Hall 4: Eyes on the road';this.ringX=0;this.ringZ=.035;this.eyeOn=true;this.eyeRow=0;this.eyeFixed=-1;this.counts=counts();this.before=[];this.ringEvery=2;this.eyeEvery=1
  const f=(o={})=>new T.WebGLRenderTarget(W,H,o);this.eyeRaw=f({type:T.HalfFloatType,samples:4});this.eyePic=f({generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});this.eyePic.texture.anisotropy=8;this.eyeCam=new T.PerspectiveCamera(2*Math.atan(Math.tan(EYE_HALF)*H/W)*180/Math.PI,W/H,.03,720)}
 async load(G,base='public/'){this.G=G;this.assets=await loadLook(G,base);this.films=[]}
 plan(n){return layout(n)}
 places(){const s=new LookStations(this.assets,this.layout,{mirror:true,tile:this.tile});this.eyes?.dispose();this.eyes=null;this.share=s;return s}
 boards(o){return new LookBoards(o,{eyeMap:this.eyePic.texture,stations:this.stations})}
 build(n){super.build(n);this.ring.geometry.dispose();this.ring.geometry=new T.RingGeometry(2.21,2.25,128).rotateX(-Math.PI/2);this.counts=counts();this.before=[];this.eyeRow=Math.min(n-1,Math.floor(n/2))
  // the inside of the car for the eye camera, with the light of an open street
  if(!this.eyeScene){const S=this.eyeScene=new T.Scene(),d=new T.DirectionalLight('#fff1dc',2.3);d.position.set(-.52,.74,-.42);S.add(d);this.eyeSun=d;const sky=new T.Scene();sky.add(new T.Mesh(new T.SphereGeometry(50,32,16),new T.ShaderMaterial({side:T.BackSide,vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 d;void main(){vec3 n=normalize(d);float e=n.y;vec3 c=e>0.?mix(vec3(.80,.90,1.05),vec3(.28,.46,.86),pow(e,.5)):mix(vec3(.42,.42,.41),vec3(.13,.13,.135),smoothstep(0.,-.3,e));c=mix(c,vec3(.155,.150,.140),smoothstep(.42,.62,e));gl_FragColor=vec4(c,1.);}'})));const P=new T.PMREMGenerator(this.renderer);S.environment=P.fromScene(sky,.02).texture;S.environmentIntensity=.62;P.dispose()}
  this.eyes=new LookStations(this.assets,{st:[{x:RIG[1],z:RIG[0],i:0}]},{solo:true,share:this.share});this.eyes.root.traverse(o=>{if(o.isMesh)o.layers.set(0)});this.eyeScene.add(this.eyes.root);for(const q of this.eyes.sets){const on=q.lod==='r0'||q.lod==='p0'||q.lod==='all';q.o.visible=on;q.o.geometry.instanceCount=on?1:0}
  const E=this.eyes.ringU;E.eyeOnly.value=1;E.all.value=this.share.ringU.all.value;E.tiles.value=this.share.ringU.tiles.value;E.heroMap.value=this.share.ringU.heroMap.value;E.heroTiles.value=this.share.ringU.heroTiles.value}
 row(i){return this.stations.row(i)}
 // Every picture: count what the robots have done, and choose whose eyes are shown
 watch(){
  const C=this.counts,n=this.n;for(let i=0;i<n;i++){const r=this.row(i);C.time++;if(zone(r[24+4])!==2)C.off++;const s=r[24+15],b=this.before[i];if(b&&b.s!==s&&r[24+22]<.5){const k=r[24+20]|0,ok=r[24+21]>0;C.nav[k][0]++;if(ok){C.nav[k][1]++;C.right++}else{C.wrong++;C.why[view(r).lastWhy|0]++}const c=caseOf(k,b.rule);if(c>=0&&b.go){C.n[c]++;for(let j=0;j<PLACES;j++)if(b.mask>>j&1)C.at[c][j]++}}
   if(b){b.s=s;b.rule=r[24+7]|0;b.go=r[24+8]>.5;if(b.go)b.mask=r[24+30]|0}else this.before[i]={s,rule:r[24+7]|0,go:false,mask:0}}
  if(this.eyeFixed>=0)this.eyeRow=this.eyeFixed;else if(this.selected>=0)this.eyeRow=this.selected
  else{const r=this.row(this.eyeRow),v=view(r),now=performance.now();if(this.eyeScn!==v.scene){this.eyeScn=v.scene;this.eyeTimes=(this.eyeTimes??0)+1;if(now-(this.eyeAt??0)>7000){
    // next one: a robot that just begins a situation which was not shown for the longest time
    const seen=this.eyeSeen??=Array(NAVS).fill(-1);let best=-1,b=1e18;for(let j=0;j<n;j++){const i=(this.eyeRow+1+j*7)%n,q=this.row(i),t=q[24+14],nav=q[24+6]|0;if(t>.7||q[13]>1.5)continue;const w=seen[nav]+(nav?0:20000);if(w<b){b=w;best=i}}if(best>=0){this.eyeRow=best;seen[view(this.row(best)).nav]=now;this.eyeAt=now;this.eyeScn=view(this.row(best)).scene}}}}
 }
 // Place and direction of the eyes in the rig, between the two last physics steps like everything else
 eyePose(i,t){
  const A=this.U.poseA.value.image.data,B=this.U.poseB.value.image.data,o=i*ROWPX*4+15*8,l=(k,j=0)=>{const a=A[o+k+j],b=B[o+k+j];return cut?b:a+(b-a)*t},cut=Math.abs(A[i*ROWPX*4+44*8+24+15]-B[i*ROWPX*4+44*8+24+15])>.5,p=new T.Vector3(l(0),l(1),l(2)),q=new T.Quaternion(l(4),l(5),l(6),l(7)).normalize(),y=l(44*8-15*8+24+4)
  return {yaw:y,at:NECK.clone().applyQuaternion(q).add(p).add(FACE.clone().applyAxisAngle(new T.Vector3(0,1,0),.03).applyAxisAngle(new T.Vector3(0,0,1),y))}
 }
 // weather around robot i, the camera of its eyes in this weather, and the light inside its car
 skyAt(i){return this.row(i)[24+40]|0}
 eyeLook(sky){return lookOf(this.camera2,{width:this.EW,height:this.EH,fov:2*EYE_HALF,dark:[0,.5,1,.25,.1][sky]})}
 setCamera(c){this.camera2=readLook(c)}
 inside(sky){const [sun,env,col]=[[2.3,.95,'#fff1dc'],[1.5,.46,'#ffa860'],[.05,.050,'#9fb4d8'],[.12,.62,'#dfe6ee'],[.25,.85,'#eef1f2']][sky]??[2.3,.95,'#fff1dc'];this.eyeSun.intensity=sun;this.eyeSun.color.set(col);this.eyeScene.environmentIntensity=env;const E=this.eyes.ringU;E.dim.value=[1,.62,.20,.70,.85][sky]??1;E.wet.value=sky===3?1:0;E.rainT.value=this.stations.streetView.uniforms.clock.value}
 eye(alpha){
  const r=this.renderer,i=this.eyeRow,{yaw,at}=this.eyePose(i,alpha),c=this.eyeCam,E=this.eyes.ringU,S=this.stations.streetView;this.eyePoseNow={yaw,at};E.hero.value=this.share.ringU.hero.value=i;E.eye.value.copy(at)
  const real=new T.Vector3((at.x-RIG[0])/K,(at.y-RIG[1])/K,at.z/K);c.position.set(-real.y*K,real.z*K,-real.x*K);c.rotation.set(this.pitchFree??-.055-.05*Math.min(1,Math.abs(yaw)),yaw,0,'YXZ');c.updateMatrixWorld();for(const q of this.eyes.sets){const a=q.a.array;a[0]=RIG[1];a[1]=RIG[0];a[2]=i;q.a.needsUpdate=true}
  const sky=this.skyAt(i),L=this.eyeLook(sky);c.fov=this.fovFree??2*Math.atan(L.source[1])*180/Math.PI;c.updateProjectionMatrix();this.inside(sky)
  if(this.numbers)return this.eyeNumbers(S,r,i,c,real,L)
  const auto=r.autoClear,m=r.shadowMap.enabled;r.shadowMap.enabled=false;r.setRenderTarget(this.eyeRaw);r.setClearColor(0,1);r.clear();r.autoClear=false;S.eye(r,i,c,real,this.EH);r.render(this.eyeScene,c);r.autoClear=auto;r.shadowMap.enabled=m
  // lens and sensor, then the film curve: from light to the picture on a screen. In rain some drops stay on the windscreen
  if(!this.eyeFilm){this.look=lookUniforms(T);this.eyeFilm=new T.ShaderMaterial({uniforms:{a:{value:null},lift:{value:1},...this.look},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'uniform sampler2D a;uniform float lift;varying vec2 u;'+lookGLSL+'void main(){vec3 c=lkSensor(lkGather(a,u)*lift,gl_FragCoord.xy)*1.02;vec2 d=u-.5;if(lkLens.w<.5)c*=1.-.35*dot(d,d);c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);gl_FragColor=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),1.);}',depthTest:false,depthWrite:false});this.copy=new T.ShaderMaterial({uniforms:{a:{value:null}},vertexShader:this.eyeFilm.vertexShader,fragmentShader:'uniform sampler2D a;varying vec2 u;void main(){gl_FragColor=vec4(texture2D(a,u).rgb,1.);}',depthTest:false,depthWrite:false});this.eq=new T.Mesh(new T.PlaneGeometry(2,2),this.eyeFilm);this.eq.frustumCulled=false;this.es=new T.Scene();this.es.add(this.eq);this.ec=new T.Camera()}
  this.eq.material=this.eyeFilm;this.eyeFilm.uniforms.a.value=this.eyeRaw.texture;this.eyeFilm.uniforms.lift.value=OPEN[sky]*(this.bright??1);setLook(this.look,L,this.frame??0);r.setRenderTarget(this.eyePic);r.render(this.es,this.ec)
 }
 // the picture with numbers instead of light (labels for the detector), through the same lens
 eyeNumbers(S,r,i,c,real,L){
  const E=this.eyes.ringU,o={minFilter:T.NearestFilter,magFilter:T.NearestFilter};this.idRaw??=new T.WebGLRenderTarget(this.EW*2,this.EH*2,{...o,depthBuffer:true});this.idPic??=new T.WebGLRenderTarget(this.EW,this.EH,o);const at=S.numbers(true),map=E.heroMap.value,auto=r.autoClear,m=r.shadowMap.enabled;r.shadowMap.enabled=false;S.pass(r,at,at.list.map((_,k)=>k),true);E.heroMap.value=at.target.texture;E.idMode.value=1
  r.setRenderTarget(this.idRaw);r.setClearColor(0,1);r.clear();r.autoClear=false;S.eye(r,i,c,real,this.EH);r.render(this.eyeScene,c);r.autoClear=auto;r.shadowMap.enabled=m;E.idMode.value=0;E.heroMap.value=map;S.numbers(false)
  this.idFilm??=new T.ShaderMaterial({uniforms:{a:{value:null},...this.look},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'uniform sampler2D a;varying vec2 u;'+lookGLSL+'void main(){gl_FragColor=vec4(texture2D(a,lkLens.w<.5?u:lkUndo(u)).rgb,1.);}',depthTest:false,depthWrite:false});setLook(this.look,L,0);this.idFilm.uniforms.a.value=this.idRaw.texture;this.eq.material=this.idFilm;r.setRenderTarget(this.idPic);r.render(this.es,this.ec);r.setRenderTarget(null)
 }
 // puts the finished eye picture on the page: x, y, w, h in pixels of the canvas, y from above
 overlay(target=null){const q=this.eyeRect,r=this.renderer;if(!q||!this.copy)return;this.eq.material=this.copy;this.copy.uniforms.a.value=this.eyePic.texture;const auto=r.autoClear;r.autoClear=false;r.setRenderTarget(target);r.setViewport(q.x,q.H-q.y-q.h,q.w,q.h);r.render(this.es,this.ec);r.setViewport(0,0,q.W,q.H);r.autoClear=auto}
 draw(alpha,dt=1/60){
  // rings between the camera and its goal become clear, so that nothing hides the robot
  {const R=this.stations.ringU,g=this.goal,v=this.view;R.from.value.copy(this.camera.position);R.aim.value.set(v.x,v.y,v.z-.35,1-Math.max(0,Math.min(1,(v.dist-10)/3)))}
  this.watch();const S=this.stations.streetView,r=this.renderer,k=Math.max(0,Math.min(1,alpha));this.U.poseT.value=k;const v=r.getPixelRatio();S.draw(r,{hero:this.eyeRow,every:this.ringEvery,time:this.time??performance.now()/1000});if(this.eyeOn&&this.frame%this.eyeEvery===0){this.eye(k);this.sight?.look_(k,this.show)}r.setRenderTarget(null);super.draw(alpha,dt);this.overlay()
 }
 // for tests and films: only the eye picture on the whole canvas
 eyeOnly(W,H){const q=this.eyeRect;this.eyeRect={x:0,y:0,w:W,h:H,W,H};this.overlay();this.eyeRect=q}
 pickFocus(){const L=this.layout,k=this.selected>=0?this.selected:Math.min(this.n-1,Math.floor(L.rows*.5)*L.cols+L.cols/2);return L.st[k]}
 home(k='hall'){
  const L=this.layout,g=this.goal,p=this.pickFocus(),X=p.x,Z=p.z;this.preset=k
  if(k==='hall')Object.assign(g,{x:0,y:.9,z:(L.zMax+L.zMin)/2-2,dist:Math.min(21,(L.zMax-L.zMin)*.58+4),az:-.42,el:.19,fov:46})
  else if(k==='wall')Object.assign(g,{x:0,y:3.0,z:L.zMin-2,dist:15,az:0,el:.0,fov:54})
  else if(k==='row')Object.assign(g,{x:X+.3,y:.75,z:Z-.6,dist:8.6,az:-1.0,el:.20,fov:42})
  else if(k==='robot')Object.assign(g,{x:X+.12,y:.82,z:Z-.35,dist:4.1,az:-.62,el:.26,fov:44})
  else if(k==='front')Object.assign(g,{x:X+.25,y:.72,z:Z-.6,dist:4.6,az:2.55,el:.24,fov:44})
  else if(k==='seat')Object.assign(g,{x:X+.05,y:.93,z:Z-.25,dist:1.35,az:.62,el:.27,fov:62})
  else if(k==='face')Object.assign(g,{x:X+.03,y:.90,z:Z-.22,dist:1.75,az:2.72,el:.20,fov:44})
  else if(k==='top')Object.assign(g,{x:X+.3,y:.4,z:Z-.6,dist:5.4,az:-.02,el:1.25,fov:44})
 }
 pick(nx,ny){const o=this.camera.position,d=new T.Vector3(nx,ny,.5).unproject(this.camera).sub(o).normalize();let best=-1,t0=1e9;for(const s of this.layout.st){const c=[s.x+.2-o.x,.65-o.y,s.z-.5-o.z],t=c[0]*d.x+c[1]*d.y+c[2]*d.z;if(t<0||t>t0)continue;const q=(c[0]-d.x*t)**2+(c[1]-d.y*t)**2+(c[2]-d.z*t)**2;if(q<1.4){best=s.i;t0=t}}return best}
 clear(){this.eyes?.dispose();this.eyes=null;super.clear()}
}
