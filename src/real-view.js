// The picture of a filmed street: world of Gaussians, sky, looks (weather, light, season), real road users, reflections for added cars.
// Everything is drawn with camera colours. Meshes of TaniWorld are lit by the filmed street itself: a small cube picture of it is taken while driving.
import * as T from 'three'
import {readWorld,realSplats} from './real-splats.js'
import {filmed} from './real-world.js'
import {realSolid} from './real-solid.js'
import {parseDetail,realDetail,realPlate} from './real-detail.js'
const {sin,cos,abs,min,max,hypot,exp,PI}=Math,clamp=(v,l,h)=>max(l,min(h,v))
// How much of the film's fine structure fits to a look (1 = all).
const FINE={filmed:1,sun:.85,evening:.85,night:.7,rain:.8,snow:.35,fog:1,autumn:.7}
// look: [colour set and sky, wet road, snow on ground, haze, haze colour, lamps on, falling rain, falling snow, sunlight]
export const LOOKS={
 filmed:{name:'As filmed'},sun:{name:'Sunny noon',style:'sun',sun:1},evening:{name:'Evening sun',style:'evening',sun:.55,warm:1},night:{name:'Night',style:'night',lamps:1,dark:1},
 rain:{name:'Heavy rain',style:'rain',wet:1,haze:.004,hazeHue:[.43,.46,.51],rain:.85,dim:.6},snow:{name:'Snow',style:'snow',haze:.006,hazeHue:[.88,.9,.93],snow:.7},
 fog:{name:'Dense fog',haze:.045,hazeHue:[.76,.78,.80]},autumn:{name:'Autumn',style:'autumn'}
}
const load=url=>new T.TextureLoader().loadAsync(url).then(t=>{t.colorSpace=T.NoColorSpace;t.wrapS=T.RepeatWrapping;t.minFilter=T.LinearFilter;t.generateMipmaps=false;return t})
const valueAt=({t,v},x)=>{let a=0,b=t.length-1;if(x<=t[0])return v[0];if(x>=t[b])return v[b];while(b-a>1){const m=(a+b)>>1;t[m]<=x?a=m:b=m}return v[a]+(v[b]-v[a])*(x-t[a])/((t[b]-t[a])||1)}
// Outside the filmed seconds the filmed movement goes on, forwards and backwards.
const again=(q,t)=>{const a=q[0],L=q[q.length-1]-a;if(L<.2)return a;const m=(((t-a)%(2*L))+2*L)%(2*L);return a+(m>L?2*L-m:m)}
export function realStage(renderer,scene){
 const root=new T.Group();root.name='real';root.visible=false;scene.add(root)
 const bones=realSolid(scene)
 let film=null,filming=false,detail=null
 let id=null,splat=null,data=null,loading=null,skies={},exact=false,shots=0
 const black=new T.DataTexture(new Uint8Array([140,150,160,255]),1,1);black.needsUpdate=true
 // ---- sky: two maps that can be mixed, always around the eye
 const dome=new T.Mesh(new T.SphereGeometry(1200,48,32),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,depthTest:false,toneMapped:false,fog:false,uniforms:{a:{value:black},b:{value:black},k:{value:0},gain:{value:new T.Vector3(1,1,1)},lift:{value:new T.Vector3},haze:{value:new T.Vector4(0,0,0,0)},linear:{value:0}},
  vertexShader:'varying vec3 d;void main(){d=position;vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);gl_Position=p.xyww;}',
  fragmentShader:`uniform sampler2D a,b;uniform float k,linear;uniform vec3 gain,lift;uniform vec4 haze;varying vec3 d;
void main(){vec3 e=normalize(d);float u=atan(e.x,-e.z)/6.2831853+.5,v=.5+asin(clamp(e.y,-1.,1.))/3.14159265;vec3 c=mix(textureLod(a,vec2(u,v),0.).rgb,textureLod(b,vec2(u,v),0.).rgb,k);c=max(c*gain+lift,0.);c=mix(c,haze.rgb,clamp(haze.w*exp(-max(e.y,0.)*2.2),0.,1.));if(linear>.5)c=mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));gl_FragColor=vec4(c,1.);}`}))
 dome.frustumCulled=false;dome.renderOrder=-10;root.add(dome);dome.onBeforeRender=r=>{dome.material.uniforms.linear.value=r.getRenderTarget()?1:0;dome.material.uniformsNeedUpdate=true}
 // ---- light for meshes: the street around the car, one side per picture
 const cube=new T.WebGLCubeRenderTarget(96,{type:T.HalfFloatType,generateMipmaps:false}),sides=new T.CubeCamera(.4,1500,cube),pmrem=new T.PMREMGenerator(renderer);let env=null,side=0,envAt=new T.Vector3(1e9,0,0),envLook=''
 const wetPlate=new T.WebGLRenderTarget(960,540,{type:T.HalfFloatType,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter}),mirrorCam=new T.PerspectiveCamera()
 function takeSide(p,all=false){
  sides.position.copy(p);sides.updateMatrixWorld(true)
  if(sides.coordinateSystem!==renderer.coordinateSystem){sides.coordinateSystem=renderer.coordinateSystem;sides.updateCoordinateSystem()}
  const old=renderer.getRenderTarget(),keep=splat.mesh.geometry.instanceCount,fine=detail?.group.visible;if(detail)detail.group.visible=false
  for(let i=all?0:side;i<(all?6:side+1);i++){renderer.setRenderTarget(cube,i);renderer.clear();renderer.render(root,sides.children[i])}
  renderer.setRenderTarget(old);splat.mesh.geometry.instanceCount=keep;if(detail)detail.group.visible=fine;side=all?0:(side+1)%6
  if(side===0){const next=pmrem.fromCubemap(cube.texture);env?.dispose();env=next;envAt.copy(p)}
 }
 /** Load the pictures of a drive. */
 function prepare(sim,progress){
  const real=sim.world.real;if(id===real.id&&splat)return Promise.resolve(true);if(loading?.id===real.id)return loading.task
  const base=new URL('../public/real/'+real.id+'/',import.meta.url).href
  const task=Promise.all([readWorld(base+'world.tsr',progress),load(base+'sky.jpg')]).then(async([world,sky])=>{
   if(detail){root.remove(detail.group);detail.dispose();detail=null}if(splat){root.remove(splat.mesh);splat.dispose()}for(const t of Object.values(skies))t.dispose();skies={filmed:sky};id=real.id;data=real;data.actorOf=new Map(real.scene.actors.filter(a=>a.n).map(a=>[a.n,a]));splat=realSplats(world,renderer);root.add(splat.mesh);film=null;Promise.all([fetch(base+'film.json').then(r=>r.json()),load(base+'glass.jpg'),load(base+'glass-dark.jpg')]).then(([a,g,d])=>{film={...a,glass:g,dark:d}},()=>{});api.detailReady=fetch(base+'detail.bin').then(r=>r.ok?r.arrayBuffer():null).then(b=>{if(!b||id!==real.id)return false;detail=realDetail(renderer,splat,data,parseDetail(b),sim.world.net.origin);root.add(detail.group);return true}).catch(e=>{console.warn('No fine detail',e);return false});fetch(base+'shell.bin').then(r=>r.ok?r.arrayBuffer():null).then(b=>{if(id===real.id)bones.load(real.id,b)},()=>{});envAt.set(1e9,0,0)
   await Promise.all(world.head.styles.map(s=>load(base+'sky-'+s+'.jpg').then(t=>{skies[s]=t},()=>{})));loading=null;return true
  }).catch(e=>{loading=null;throw e})
  loading={id:real.id,task};return task
 }
 const m=new T.Matrix4,q=new T.Quaternion,E=new T.Euler(0,0,0,'YXZ'),one=new T.Vector3(1,1,1),v=new T.Vector3,seen=new Set()
 /** True when this road user is drawn from the film and not as a model. */
 const natural=a=>(a.real>0||a.still&&a.realId!=null)&&!a.swap&&!a.loose&&!a.fall
 let now={...LOOKS.filmed,k:0}
 // ---- lamps in front of the filmed traffic lights; they show only while the user has chosen another state
 const heads=new T.Group();heads.visible=false;root.add(heads);let headsOf=null
 const glowing=[[1,.12,.08],[1,.62,.08],[.10,1,.55]],box=new T.MeshBasicMaterial({color:0x0b0c0d}),off=new T.MeshBasicMaterial({color:0x17191a}),lit=glowing.map(c=>new T.MeshBasicMaterial({color:new T.Color().setRGB(...c.map(v=>v*1.5),T.LinearSRGBColorSpace),toneMapped:false})),halo=glowing.map(c=>new T.SpriteMaterial({color:new T.Color().setRGB(...c,T.LinearSRGBColorSpace),map:(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),r=g.createRadialGradient(32,32,2,32,32,32);r.addColorStop(0,'rgba(255,255,255,.75)');r.addColorStop(.35,'rgba(255,255,255,.18)');r.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=r;g.fillRect(0,0,64,64);return new T.CanvasTexture(c)})(),transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}))
 function signals(sim){
  const S=data.scene.signals??[],pick=sim.site.real.edits.lights;heads.visible=!!pick&&pick!=='film'&&S.length>0;if(!heads.visible)return
  if(headsOf!==data){headsOf=data;heads.clear();for(const s of S)for(const h of s.heads??[]){const g=new T.Group(),k=h.size??1;g.position.set(h.x,h.y,h.z);g.rotation.y=-h.h;g.userData={s,arm:h.arm,lamps:[]}
   const back=new T.Mesh(new T.BoxGeometry(.33*k,.98*k,.05),box);g.add(back);for(let i=0;i<3;i++){const d=new T.Mesh(new T.CircleGeometry(.105*k,28),off);d.position.set(0,(.30-.30*i)*k,.032);g.add(d);const sp=new T.Sprite(halo[i]);sp.scale.setScalar(.95*k);sp.position.set(0,(.30-.30*i)*k,.08);g.add(sp);g.userData.lamps.push([d,sp])}heads.add(g)}}
  for(const g of heads.children){const j=sim.world.net.junctions.find(j=>j.name===g.userData.s.junction),st=j?.dark?null:j?.now?.[g.userData.arm],on=[st==='red'||st==='red-amber',st==='amber'||st==='red-amber',st==='green'];g.userData.lamps.forEach(([d,sp],i)=>{d.material=on[i]?lit[i]:off;sp.visible=on[i]})}
 }
 /** Places, looks, lights and shadows for one moment. */
 function update(sim,w,far){
  if(!splat||id!==sim.world.real.id)return null
  const U=splat.uniforms,R=w.real??{},L=LOOKS[R.look]??LOOKS.filmed,k=clamp(R.mix??1,0,1),e=sim.ego;now={...L,k};seen.clear();const actorsNow=new Map();for(const a of sim.cars)if(a.realId!=null)actorsNow.set(a.realId,a)
  for(const a of [...sim.cars,...sim.people]){if(!natural(a)||!(a.real>0))continue;E.set(a.pitch??0,-a.h,0);m.compose(v.set(a.x,a.ground,a.z),q.setFromEuler(E),one);splat.place(a.real,m);splat.paint(a.real,a.paint??null);const o=data.actorOf?.get(a.real),g=o?.lit,s=o?.swing,t=sim.site.real.t,x=s?again(s.t,t):0;splat.lit(a.real,g?valueAt(g,t):0,s?valueAt({t:s.t,v:s.a},x):0,s?valueAt({t:s.t,v:s.b},x):0);seen.add(a.real)}
  for(const a of data.scene.actors){if(a.n&&!seen.has(a.n))splat.place(a.n,null)
   // clean road where a parked vehicle stood
   if(a.patch){const c=actorsNow.get(a.id),gone=!c||c.swap||c.loose||c.fall||hypot(c.x-a.x,c.z-a.z)>.25;if(gone){E.set(a.p??0,-a.h,0);m.compose(v.set(a.x,a.y,a.z),q.setFromEuler(E),one);splat.place(a.patch,m)}else splat.place(a.patch,null)}}
  if(detail){const list=[];for(const a of [...sim.cars,...sim.people]){if(!natural(a)||!(a.real>0))continue;const actor=data.actorOf?.get(a.real);if(actor)list.push({n:a.real,x:a.x,y:a.ground,z:a.z,h:a.h,pitch:a.pitch??0,actor,painted:!!a.paint,soft:!!actor.swing})}
   detail.set({actors:list,t:min(sim.site.real.t,data.scene.duration),replay:!!sim.site.real.replay,style:L.style?k:0});detail.uniforms.amount.value=R.detail===false?0:1+((FINE[R.look]??1)-1)*k}
  bones.follow([...sim.cars,...sim.people].filter(natural));splat.style(L.style??null,k)
  const D=dome.material.uniforms;D.a.value=skies.filmed;D.b.value=skies[L.style]??skies.filmed;D.k.value=skies[L.style]?k:0
  // light of the camera: brighter or darker, warmer or cooler
  const ev=2**(R.light??0),warm=R.warm??0;for(const u of [U,D]){u.gain.value.set(ev*(1+.16*warm),ev,ev*(1-.18*warm));u.lift.value.set(0,0,0)}
  // exposure and white balance of the phone at this moment of the film; they fade out when somebody else drives, because the camera then looks at something else
  const F=sim.site.real,own=F.replay?1:max(0,1-(F.t-(F.taken??-9))/2);if(filming&&film&&!R.neutral&&own>0){const t=F.t,g=[0,1,2,3,4,5].map(i=>own*valueAt({t:film.t,v:film.look.map(r=>r[i])},t));for(const u of [U,D]){u.gain.value.multiply(v.set(exp(g[0]),exp(g[1]),exp(g[2])));u.lift.value.set(g[3],g[4],g[5])}}
  const haze=(L.haze??0)*k+(w.fog??0)*(R.follow?.05:0)+(R.haze??0)*.05,hue=L.hazeHue??(L.dark?[.06,.07,.09]:[.74,.77,.80]);U.haze.value.set(...hue,haze);D.haze.value.set(...hue,1-exp(-haze*160))
  U.wetness.value=clamp((L.wet??0)*k+(R.wet??0),0,1);U.snow.value=clamp((R.snow??0),0,1);U.ripple.value=(L.rain??0)*k+(R.rain??0)
  // dark places below everything that stands on the road
  let n=0;const shade=(L.sun?.62:L.dark?.35:.5),add=(a,wd,ln,y)=>{if(n>=32||hypot(a.x-e.x,a.z-e.z)>far)return;U.cars.value[n].set(a.x,a.z,sin(a.h),cos(a.h));U.carSize.value[n].set(wd/2+.05,ln/2+.05,y,shade);n++}
  add(e,1.85,4.6,e.body?.y??0);for(const a of sim.cars.filter(a=>!natural(a)).sort((a,b)=>hypot(a.x-e.x,a.z-e.z)-hypot(b.x-e.x,b.z-e.z)))add(a,a.w??1.8,a.l??4.5,a.ground??0);U.carCount.value=n
  // lamps: own head lights, head lights of the others, street lamps
  let l=0;const lamp=(x,y,z,reach,dx,dy,dz,cone,r,g,b)=>{if(l>=24)return;const s=1/(hypot(dx,dy,dz)||1);U.lights.value[l].set(x,y,z,reach);U.lightDir.value[l].set(dx*s,dy*s,dz*s,cone);U.lightHue.value[l].set(r,g,b);l++}
  if(R.lamps??(L.lamps?k>.4:false)){
   const front=(a,y,f,p)=>{for(const s of [-1,1]){const x=a.x+f*sin(a.h)+s*.62*cos(a.h),z=a.z-f*cos(a.h)+s*.62*sin(a.h);lamp(x,y+.68,z,62,sin(a.h)+s*.03*cos(a.h),-.075,-cos(a.h)+s*.03*sin(a.h),.86,p,p*.97,p*.9)}}
   front(e,e.body?.y??0,2.2,46);for(const s of data.scene.lamps.filter(s=>hypot(s.x-e.x,s.z-e.z)<75).slice(0,8))lamp(s.x,s.y,s.z,26,0,-1,0,.18,30,20,9)
   for(const a of sim.cars)if(a.kind!=='cyclist'&&!a.parked&&hypot(a.x-e.x,a.z-e.z)<70)front(a,a.ground??0,(a.l??4.5)/2-.1,30)
  }
  U.lightCount.value=l;signals(sim);return now
 }
 /** Just before a camera draws. keep: the picture is stored, so the order must be exact. */
 function before(cam,w,width,height,keep=false){
  if(!splat||!root.visible)return
  cam.updateMatrixWorld();v.setFromMatrixPosition(cam.matrixWorld);dome.position.set(0,0,0);if(keep||exact)splat.sortExact(v);else splat.sort(v)
  if(detail)detail.group.visible=false
  const wet=splat.uniforms.wetness.value
  if(wet>.02&&!keepOut){keepOut=true
   // the street upside down, for the wet road
   const y=splat.uniforms.carSize.value[0].z;mirrorCam.copy(cam);mirrorCam.position.y=2*y-v.y;const r=new T.Euler().setFromQuaternion(cam.quaternion,'YXZ');mirrorCam.position.x=v.x;mirrorCam.position.z=v.z;mirrorCam.rotation.set(-r.x,r.y,-r.z,'YXZ');mirrorCam.updateMatrixWorld()
   const old=renderer.getRenderTarget(),vp=renderer.getViewport(new T.Vector4),u=splat.uniforms;u.wetness.value=0;u.only.value=2;renderer.setRenderTarget(wetPlate);renderer.clear();renderer.render(scene,mirrorCam);renderer.setRenderTarget(old);renderer.setViewport(vp);u.wetness.value=wet;u.only.value=-1;u.mirror.value=wetPlate.texture;keepOut=false}
  if(detail&&!keepOut)detail.before(cam,width,height,keep||exact)
 }
 let keepOut=false
 /** Light for the meshes near the car. */
 function light(sim,look,keep=false){
  if(!splat||!root.visible)return null
  const e=sim.ego;v.set(e.x,(e.body?.y??0)+1.1,e.z);const far=envAt.distanceTo(v);if(!splat.ready&&!keep)return env?.texture??null
  if(!env||far>25||envLook!==look)splat.sortExact(v),takeSide(v,true);else if(far>1.5||side)takeSide(v);envLook=look;return env.texture
 }
 // ---- the eye of the phone: same place, same lens, same moment, and the reflections in the windscreen
 const pane=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({depthTest:false,depthWrite:false,transparent:true,toneMapped:false,uniforms:{glass:{value:black},dark:{value:black},add:{value:0}},vertexShader:'varying vec2 p;void main(){p=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:'uniform sampler2D glass,dark;uniform float add;varying vec2 p;void main(){gl_FragColor=add>.5?vec4(textureLod(glass,p,0.).rgb,1.):vec4(vec3(1.-textureLod(dark,p,0.).r*.25),1.);}'})),flat=new T.OrthographicCamera(-1,1,1,-1,0,1),front=new T.Scene();pane.frustumCulled=false;front.add(pane)
 /** Puts the camera where the phone was; after leaving the filmed way it stays fixed to the car. */
 function eye(cam,sim,aspect){
  const R=sim.site.real,f=filmed(data,min(R.t,data.scene.duration)),e=sim.ego,A=new T.Matrix4().fromArray(f.a),B=new T.Matrix4().fromArray(f.b),pa=new T.Vector3,pb=new T.Vector3,qa=new T.Quaternion,qb=new T.Quaternion;A.decompose(pa,qa,one.clone());B.decompose(pb,qb,one.clone())
  if(R.replay){cam.position.lerpVectors(pa,pb,f.u);cam.quaternion.slerpQuaternions(qa,qb,f.u)}
  else{const c=data.scene.camera;E.set(e.body?.pitch??0,-e.h,e.body?.roll??0);q.setFromEuler(E);cam.position.set(0,c.up,-c.forward).applyQuaternion(q).add(v.set(e.x,e.body?.y??0,e.z));cam.quaternion.copy(q).multiply(new T.Quaternion().setFromEuler(new T.Euler(c.pitch*PI/180,-c.yaw*PI/180,0,'YXZ')))}
  cam.fov=2*Math.atan(f.h/2/f.f)*180/PI;cam.aspect=aspect;cam.near=.05;cam.updateProjectionMatrix();cam.updateMatrixWorld()
 }
 function windscreen(){
  if(!film)return;const m=pane.material,auto=renderer.autoClear;renderer.autoClear=false;m.uniforms.glass.value=film.glass;m.uniforms.dark.value=film.dark
  m.blending=T.CustomBlending;m.blendEquation=T.AddEquation;m.blendSrc=T.ZeroFactor;m.blendDst=T.SrcColorFactor;m.uniforms.add.value=0;m.needsUpdate=true;renderer.render(front,flat);m.blendSrc=T.OneFactor;m.blendDst=T.OneFactor;m.uniforms.add.value=1;m.uniformsNeedUpdate=true;renderer.render(front,flat);renderer.autoClear=auto
 }
 /** Solid surfaces instead of the picture, for sensors that measure distances. */
 const solid=on=>{if(!splat||id===null)return;if(on&&!root.visible)return;bones.show(on)}
 let plates=null
 /** Filmed colour, distance and road user for an eye (used to make detail.bin). */
 const plateOf=(cam,W,H)=>(plates??=realPlate(renderer,splat)).draw(cam,W,H)
 const api={root,bones,solid,plateOf,get detail(){return detail},detailReady:Promise.resolve(false),eye,windscreen,get mirrored(){return cube},get filming(){return filming},set filming(x){filming=!!x},prepare,update,before,light,natural,get now(){return now},get splat(){return splat},get data(){return data},get ready(){return !!splat},set exact(x){exact=x;if(splat)splat.exact=x},filmed:t=>filmed(data,t)}
 return api
}
