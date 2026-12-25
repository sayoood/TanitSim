import * as T from 'three'
import {HDRLoader} from '/vendor/HDRLoader.js'
import {crowd} from '/src/people.js'
import {rider,target,helmet} from '/src/riders.js'
import {cast,castFor} from '/src/people-cast.js'
import {advance,bodyFor,TAU,cycleLength} from '/src/gaits.js'
const W=innerWidth,H=innerHeight
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});renderer.setSize(W,H);renderer.setPixelRatio(1)
renderer.toneMapping=T.ACESFilmicToneMapping;renderer.outputColorSpace=T.SRGBColorSpace;renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
document.body.append(renderer.domElement)
const scene=new T.Scene(),cam=new T.PerspectiveCamera(40,W/H,.1,300)
const hdr=await new HDRLoader().setDataType(T.FloatType).loadAsync('/public/sky.hdr')
hdr.mapping=T.EquirectangularReflectionMapping
const pm=new T.PMREMGenerator(renderer);const env=pm.fromEquirectangular(hdr).texture
scene.environment=env;scene.background=env;scene.environmentIntensity=.9
const sun=new T.DirectionalLight(0xfff0dc,3.2);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048)
Object.assign(sun.shadow.camera,{left:-8,right:8,top:8,bottom:-8,near:1,far:60});sun.shadow.bias=-.0004;sun.shadow.normalBias=.02
scene.add(sun,sun.target)
const tex=new T.TextureLoader().load('/public/asphalt_02.jpg');tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(30,30);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8
const ground=new T.Mesh(new T.PlaneGeometry(200,200),new T.MeshStandardMaterial({map:tex,roughness:.9}));ground.rotation.x=-Math.PI/2;ground.receiveShadow=true;scene.add(ground)
const c=crowd();window.crowd=c
let people=[]
const clear=()=>{for(const p of people)scene.remove(p);people=[]}
const wait=async()=>{await Promise.all(people.map(p=>p.userData.ready));}
function light(o){
 const el=(o.sunEl??38)*Math.PI/180,az=(o.sunAz??-40)*Math.PI/180
 sun.position.set(Math.sin(az)*Math.cos(el)*30,Math.sin(el)*30,Math.cos(az)*Math.cos(el)*30);sun.intensity=o.night?0:3.2
 scene.environmentIntensity=o.night?.02:(o.env??.9);scene.background=o.night?new T.Color(0x04060a):env
 if(o.night){for(const l of nightLights)scene.remove(l);nightLights.length=0
  const h=new T.SpotLight(0xfff3d8,o.lamp??26,60,.5,.6,1.5);h.position.set(-.7,.7,6);h.target.position.set(0,.8,-6);scene.add(h,h.target);nightLights.push(h,h.target)
  const h2=h.clone();h2.position.x=.7;scene.add(h2);nightLights.push(h2)}
 else{for(const l of nightLights)scene.remove(l);nightLights.length=0}
}
const nightLights=[]
const png=()=>{renderer.render(scene,cam);return renderer.domElement.toDataURL('image/png')}
async function place(keys,spacing,face=Math.PI){
 clear()
 keys.forEach((k,i)=>{const p=c.person(100+i,cast.find(x=>x.key===k)??k);p.position.x=(i-(keys.length-1)/2)*spacing;p.rotation.y=face;scene.add(p);people.push(p)})
 await wait()
}
window.job=async(name,o)=>{
 light(o)
 if(name==='lineup'){
  const keys=o.keys??cast.map(x=>x.key);await place(keys,o.spacing??1.1,o.face??Math.PI)
  const dist=o.dist??8,span=(keys.length-1)*(o.spacing??1.1)
  const style=o.mode??'idle'
  people.forEach((p,i)=>{
   const a={id:100+i,v:o.v??0,t:o.t??i*1.3,mode:o.mode2??'walk',stride:(o.phase??0)+i*.7,gait:true,walk:o.v?1:0,style:o.style}
   p.userData.step(a,0);p.userData.lod(dist)
  })
  sun.target.position.set(0,0,0);cam.position.set(o.camx??0,o.camh??1.5,dist);cam.lookAt(o.camx??0,o.look??1.0,0)
  cam.fov=o.fov??2*Math.atan(Math.max(1.1,(span/2+.7)/(W/H))/dist)*180/Math.PI;cam.updateProjectionMatrix()
  return {png:png(),stats:c.stats}
 }
 if(name==='walk'){
  const key=o.key,v=o.v??1.4;await place([key],0,0)
  const p=people[0],ent=p.userData.entry,body=bodyFor(ent.height,ent.sex,ent.style)
  const n=o.n??8,cv=document.createElement('canvas');cv.width=W;cv.height=H/2*Math.ceil(1);const g=cv.getContext('2d')
  // side view; step through one cycle by distance
  const D=cycleLength(v,{...body,S:p.userData.entry?0.497*ent.height/.902:1})
  cam.fov=22;cam.updateProjectionMatrix();cam.position.set(7,1.0,0);cam.lookAt(0,.9,0)
  const tile=cv.width/n;const S=document.createElement('canvas');S.width=W;S.height=Math.round(H*.55);const sg=S.getContext('2d')
  for(let i=0;i<n;i++){
   const dist=D*i/n*(o.cycles??1);p.position.set(0,0,-dist+0);p.rotation.y=0
   cam.position.set(7,1.0,-dist);cam.lookAt(0,.9,-dist);sun.target.position.set(0,0,-dist);sun.position.set(-10,25,-dist+12)
   p.userData.step({id:o.id??100,v,t:i*.1,mode:'walk',stride:TAU*(i/n*(o.cycles??1)),gait:true,walk:1,style:o.style},0)
   renderer.render(scene,cam)
   sg.drawImage(renderer.domElement,W*0.3,0,W*0.4,H,i*S.width/n,0,S.width/n,S.height)
  }
  return {png:S.toDataURL('image/png')}
 }

 if(name==='fall'){
  await place([o.key],0,0);const p=people[0],n=o.n??8,dir=o.dir??1
  const S=document.createElement('canvas');S.width=W;S.height=Math.round(H*.5);const sg=S.getContext('2d')
  cam.fov=28;cam.updateProjectionMatrix();sun.position.set(-8,22,10)
  for(let i=0;i<n;i++){
   const ft=i/(n-1)*(o.dur??2.3);cam.position.set(8,.8,0);cam.lookAt(0,.6,0)
   p.userData.step({id:100,v:0,t:ft,fallT:ft,mode:ft>(o.dur??2.3)-.01&&o.lying?'lying':'fall',dir},0)
   renderer.render(scene,cam);sg.drawImage(renderer.domElement,W*.1,0,W*.8,H,i*S.width/n,0,S.width/n,S.height)
  }
  return {png:S.toDataURL('image/png')}
 }

 if(name==='perf'){
  const avail=[];for(const e of cast){const r=await fetch('/public/person-'+e.key+'.glb',{method:'HEAD'});if(r.ok)avail.push(e)}
  clear();const N=o.n??40
  for(let i=0;i<N;i++){const e=avail[i%avail.length],p=c.person(200+i,e);p.position.set(((i%10)-4.5)*1.3,0,-Math.floor(i/10)*2.5);p.rotation.y=Math.PI;scene.add(p);people.push(p)}
  await wait()
  cam.fov=40;cam.updateProjectionMatrix();cam.position.set(0,1.6,12);cam.lookAt(0,1,-3);sun.position.set(-10,25,10)
  const T0=[],T1=[],T2=[];let frames=o.frames??120
  for(let f=0;f<frames;f++){
   const a=performance.now()
   people.forEach((p,i)=>{p.userData.lod(10+Math.floor(i/10)*14);p.userData.step({id:200+i,v:1.2+(i%5)*.4,t:f/60,mode:'walk',stride:(f/60)*TAU*.7+i,gait:true,walk:1},0)})
   const b=performance.now();renderer.render(scene,cam);const e=performance.now()
   if(f>=20){T0.push(b-a);T1.push(e-b)}
  }
  const m=x=>x.reduce((a,b)=>a+b,0)/x.length
  const info=renderer.info.render
  return {people:N,avatars:avail.length,stepMsAll:+m(T0).toFixed(3),stepMsPerPerson:+(m(T0)/N).toFixed(4),renderCpuMs:+m(T1).toFixed(2),calls:info.calls,triangles:info.triangles,png:png()}
 }

 if(name==='check'){
  const res={}
  for(const e of cast){try{await c.ready(e.key);res[e.key]='ok'}catch(x){res[e.key]=String(x).slice(0,80)}}
  return res
 }

 if(name==='riders'){
  clear();const kinds=o.kinds??['bicycle','motorcycle','scooter','EPTa','EPTc','EBT','EMT'];const objs=[]
  kinds.forEach((k,i)=>{const r=/^E/.test(k)?target(k):rider(k,i+1);r.position.x=(i-(kinds.length-1)/2)*2.2;r.rotation.y=o.yaw??-0.6;scene.add(r);objs.push(r);people.push(r)})
  await Promise.all(objs.map(r=>r.userData.ready))
  objs.forEach((r,i)=>r.userData.step({id:i+1,v:o.v??3,pedal:o.pedal??0.8+i,lean:o.lean??0,t:1,steer:0},0))
  sun.position.set(-8,22,10);cam.fov=o.fov??34;cam.updateProjectionMatrix();cam.position.set(o.camx??0,1.4,o.dist??12);cam.lookAt(0,.8,0)
  return {png:png()}
 }
 if(name==='slide'){
  const key=o.key,v=o.v??1.4;await place([key],0,0);const p=people[0],ent=p.userData.entry
  const body=bodyFor(ent.height,ent.sex,o.style??ent.style),dt=1/60;let stride=0,z=0
  const rig=p,names=o.bone?[o.bone+'L',o.bone+'R']:['toeL','toeR'],res={};const trace=[[],[]]
  for(let f=0;f<60*8;f++){
   stride=advance(stride,v,dt,{...body,style:o.style??ent.style});z-=v*dt;p.position.set(0,0,z)
   p.userData.step({id:o.id??100,v,t:f*dt,mode:'walk',stride,gait:true,walk:1,style:o.style},0);p.updateMatrixWorld(true)
   if(f<90)continue
   const inst=p.userData
   names.forEach((n,i)=>{const b=p.getObjectByName(n);const w=new T.Vector3();b.getWorldPosition(w);trace[i].push([w.x,w.y,w.z])})
  }
  // stance = foot ankle within 3 cm of its minimum height; slide = spread of z (and x) in each stance window
  const out=[]
  trace.forEach((tr,i)=>{
   const ys=tr.map(t=>t[1]),lo=Math.min(...ys),th=lo+(o.th??.012)
   let s=null
   for(let k=0;k<=tr.length;k++){
    const on=k<tr.length&&ys[k]<th
    if(on&&!s)s=[k,k];else if(on)s[1]=k
    if(!on&&s){const seg=tr.slice(s[0],s[1]+1);if(seg.length>8){const zs=seg.map(t=>t[2]),xs=seg.map(t=>t[0]);out.push({foot:i,len:seg.length,slideZmm:Math.round((Math.max(...zs)-Math.min(...zs))*1000),slideXmm:Math.round((Math.max(...xs)-Math.min(...xs))*1000)})}s=null}
   }
  })
  const mean=out.reduce((a,b)=>a+b.slideZmm,0)/out.length
  return {key,v,style:o.style??ent.style,steps:out.length,meanSlideZmm:Math.round(mean),maxSlideZmm:Math.max(...out.map(x=>x.slideZmm)),cycle:cycleLength(v,body)}
 }

 if(name==='helm'){
  await place([o.key??'male-adult-08'],0,Math.PI/2);const p=people[0];helmet(p,0x15171b,true);await new Promise(r=>setTimeout(r,200))
  p.userData.step({id:1,v:0,t:1,mode:'wait'},0);sun.position.set(-8,22,10);cam.fov=12;cam.updateProjectionMatrix();cam.position.set(0,1.6,4);cam.lookAt(0,1.6,0)
  const hi=19,q=p.userData.info.restWQ[hi],hb=p.getObjectByName('head')
  return {png:png(),hi,q:q.toArray().map(x=>+x.toFixed(3)),local:hb.children.at(-1).position.toArray().map(x=>+x.toFixed(3)),bq:hb.quaternion.toArray().map(x=>+x.toFixed(3)),names:p.userData.info.sk.bones.map(b=>b.name).slice(0,8)}
 }
 if(name==='dbg')return await window.dbgHelmet()
 return {error:'unknown job'}
}
window.dbgHelmet=async()=>{
 const r=rider('bicycle',1);scene.add(r);await r.userData.ready;r.userData.step({pedal:0},0);r.updateMatrixWorld(true)
 const names=[];r.traverse(o=>{if(o.isBone)names.push(o.name)})
 const g=n=>{const o=r.getObjectByName(n);return o?o.getWorldPosition(new T.Vector3()).toArray().map(x=>+x.toFixed(3)):null}
 const hb=r.getObjectByName('head')
 return {names:names.length,head:g('head'),neck:g('neck'),pelvis:g('pelvis'),helmetKids:hb?hb.children.map(c=>c.type+':'+c.position.toArray().map(x=>+x.toFixed(3))):null}
}
window.studioReady=true
