// Hall 4 without the hall: the engine moves the robots, and this page takes pictures through their eyes. Used for tests, documents and the training pictures of the detector.
// Runs inside Chrome, started by eyes.mjs.
import * as T from 'three'
import {engine,readPolicy,readBody,actor,bodyActor,view,ROW,CARS,INFO,LOOK} from '../../src/look-core.js'
import {LookHall} from '../../src/look-hall.js'
import {EYE_HALF} from '../../src/look-hall.js'
import {RIG,K,SEATS,bearing,pitchOf,wrap} from '../../src/look-geometry.js'
import {meshOf,halfOf} from '../../src/look-street.js'
import model from '../../public/rig-model.js'
class Plain extends LookHall{lights(){super.lights()}structure(){this.box={x0:-9,x1:9,z0:-9,z1:9,H:5};this.displays={place(){},update(){},dispose(){}}}bake(){}}
const get=async p=>{const r=await fetch(p);if(!r.ok)throw Error('Cannot load '+p);return r.arrayBuffer()}
export class Eyes{
 async start({W=1280,H=800,n=24,seed=77,policy,base='../../public/'}={}){
  const c=document.createElement('canvas');c.width=W;c.height=H;document.body.append(c);const [w,m,p,b]=await Promise.all(['look-engine.wasm','rig-model.bin','rig-plans.bin','look-body.bin'].map(f=>get(base+f)));const module=await WebAssembly.compile(w),body=readBody(b),brain=policy?readPolicy(await get(policy)):null
  this.W=W;this.H=H;this.n=n;this.hall=new Plain(c,{eye:[W,H],tile:[64,16]});await this.hall.load(model,base);this.hall.build(n);this.hall.eyes.countable();const e=this.e=await engine(module,{model:m,plans:p}),x=this.x=e.x;this.nb=x.tg_show_init(e.model,e.plans,n/4,body.h1,body.h2,brain?.h1??256,brain?.h2??160,seed)
  const set=(a,b,c,q,act)=>{const v=act(q);e.f32(a,v.length).set(v);e.f32(b,q.mean.length).set(q.mean);e.f32(c,q.scale.length).set(q.scale)};set(x.tg_show_params(),x.tg_show_mean(),x.tg_show_scale(),body,bodyActor);if(brain)set(x.tl_show_params(),x.tl_show_mean(),x.tl_show_scale(),brain,actor);this.time=0;this.buf=new Uint8Array(W*H*4)
 }
 only(i,nav=-1,rule=-1,sky=-1){this.x.tl_only(i,nav,rule,sky,1)}
 step(explore=0){this.x.tg_show_step(explore);this.time+=.02}
 row(i){return this.e.f32(this.x.tg_info(),this.n*ROW).subarray(i*ROW,(i+1)*ROW)}
 view(i){return view(this.row(i))}
 // numbers of the engine to the textures of the picture
 sync(){const U=this.hall.stations.U,p8=this.nb*8,k=p8+ROW,a=U.poseA.value.image.data,b=U.poseB.value.image.data,pose=this.e.f32(this.x.tg_pose(),this.n*p8),info=this.e.f32(this.x.tg_info(),this.n*ROW);for(let i=0;i<this.n;i++){b.set(pose.subarray(i*p8,(i+1)*p8),i*k);b.set(info.subarray(i*ROW,(i+1)*ROW),i*k+p8)}a.set(b);U.poseA.value.needsUpdate=U.poseB.value.needsUpdate=true;U.poseT.value=1}
 // one picture through the eyes of robot i; yaw: other direction of the head than the present one
 // free: {at (place in the rig), yaw, pitch, fov (degrees)} puts the camera anywhere in the cabin
 shoot(i,{camera,yaw,free}={}){
  const h_=this.hall;if(free){h_.pitchFree=free.pitch;h_.fovFree=free.fov;const o=h_.eyePose;h_.eyePose=()=>({yaw:free.yaw,at:new T.Vector3(...free.at)});try{return this.shoot(i,{camera:camera??{preset:'off'}})}finally{h_.eyePose=o;h_.pitchFree=h_.fovFree=undefined}}
  const h=this.hall,S=h.stations.streetView;if(camera)h.setCamera(camera);h.eyeRow=i;S.uniforms.clock.value=this.time;for(const t of S.hero.list)t.row=i;S.table(S.hero);if(yaw!=null){const U=h.stations.U,o=i*(this.nb*8+ROW)+this.nb*8+INFO+4;U.poseA.value.image.data[o]=U.poseB.value.image.data[o]=yaw;U.poseA.value.needsUpdate=U.poseB.value.needsUpdate=true}
  S.pass(h.renderer,S.hero,this.quick?[1,2,3]:S.hero.list.map((_,k)=>k),true);h.frame=(h.frame??0)+1;h.bright=this.bright?.[i]??1;h.eye(1)
 }
 // which road user is seen in which pixel, for the picture taken last
 numbers(){const h=this.hall;h.numbers=true;h.eye(1);h.numbers=false;const b=this.ids??=new Uint8Array(this.W*this.H*4);h.renderer.readRenderTargetPixels(h.idPic,0,0,this.W,this.H,b);return b}
 pixels(){const r=this.hall.renderer;r.readRenderTargetPixels(this.hall.eyePic,0,0,this.W,this.H,this.buf);return this.buf}
 // Everything that can be seen in the picture taken last, with the truth about it. One line per road user and way of seeing it:
 // [view (0 direct, 1..3 left, right, cabin mirror), kind, box x0, y0, x1, y1 in pixels, visible pixels, distance from the eye or the mirror, true bearing, bearing of the middle of the box, velocity forward and left (own car's axes), flags, number of the road user]
 truth(i){
  const h=this.hall,b=this.numbers(),W=this.W,H=this.H,seen=new Map();for(let y=0;y<H;y++)for(let x=0;x<W;x++){const v=b[4*(y*W+x)];if(!v)continue;const q=seen.get(v)??seen.set(v,[W,H,0,0,0]).get(v),Y=H-1-y;if(x<q[0])q[0]=x;if(x>q[2])q[2]=x;if(Y<q[1])q[1]=Y;if(Y>q[3])q[3]=Y;q[4]++}
  const r=this.row(i),v=view(r),L=h.eyeLook(v.sky),at=[h.eyePoseNow.at.x,h.eyePoseNow.at.y,h.eyePoseNow.at.z],yaw=h.eyePoseNow.yaw,cs=Math.cos(v.psi),sn=Math.sin(v.psi),out=[];
  for(const [id,[x0,y0,x1,y1,n]] of seen){const cx=(x0+x1+1)/W-1,cy=1-(y0+y1+1)/H;if(id>=250){out.push([0,10+v.rule,x0,y0,x1+1,y1+1,n,0,0,bearing(L,cx,cy,yaw,EYE_HALF,0,at),0,0,0,id]);continue}
   const w=id>>5,k=(id&31)-1,o=INFO+LOOK+8*k;if(k<0||k>=CARS||w>3||!r[o+4])continue;const s=w?SEATS[w-1]:[(at[0]-RIG[0])/K,(at[1]-RIG[1])/K],dx=r[o]-v.x,dy=r[o+1]-v.y,X=dx*cs+dy*sn-s[0],Y=-dx*sn+dy*cs-s[1],a=r[o+2]-v.psi;out.push([w,r[o+4],x0,y0,x1+1,y1+1,n,Math.hypot(X,Y),Math.atan2(Y,X),bearing(L,cx,cy,yaw,EYE_HALF,w,at),r[o+7]*Math.cos(a),r[o+7]*Math.sin(a),r[o+6],k])}
  return {seen:out,yaw,pitch:pitchOf(yaw),v:v.v,yawv:v.yawv,sky:v.sky,nav:v.nav,rule:v.rule,t:v.t,line:v.line-v.x,lens:L.a,out:L.out,source:L.source,cover:L.cover,at}
 }
 // Training pictures: all robots drive; every 0.2 s a picture of each. Older pictures are kept small and grey. save(list of [json, picture, older pictures])
 async collect(count,save,{every=2,rnd=Math.random}={}){
  const n=this.n,W=this.W,H=this.H,w=W/2,hh=H/2,old=Array.from({length:n},()=>[]),scene=Array(n).fill(-1),skip=Array.from({length:n},()=>Math.floor(rnd()*every)),jpg=async(d,a,b,q)=>{const c=new OffscreenCanvas(a,b);c.getContext('2d').putImageData(new ImageData(d,a,b),0,0);return new Uint8Array(await(await c.convertToBlob({type:'image/jpeg',quality:q})).arrayBuffer())};this.quick=true;this.bright=Array(n).fill(1);this.cams=[];let done=0
  while(done<count){
   for(let k=0;k<10;k++)this.step(1);this.sync();const jobs=[]
   for(let i=0;i<n&&done+jobs.length<count;i++){const v=this.view(i);if(v.scene!==scene[i]){scene[i]=v.scene;old[i]=[];this.cams[i]={preset:'robot',amounts:{noise:.3+2.2*rnd(),lens:.4+rnd(),fringe:2*rnd(),corner:1.6*rnd(),blur:2*rnd(),sharp:2*rnd()}};this.bright[i]=2**((rnd()-.5)*1.1)}
    if(v.fallen)continue;this.shoot(i,{camera:this.cams[i]});const px=this.pixels(),small=new Uint8Array(w*hh);for(let y=0;y<hh;y++){const o=(H-1-2*y)*W*4,o2=o-W*4;for(let x=0;x<w;x++){const a=8*x;small[y*w+x]=(77*(px[o+a]+px[o+a+4]+px[o2+a]+px[o2+a+4])+150*(px[o+a+1]+px[o+a+5]+px[o2+a+1]+px[o2+a+5])+29*(px[o+a+2]+px[o+a+6]+px[o2+a+2]+px[o2+a+6]))>>10}}
    const yaw=this.hall.eyePoseNow.yaw;if(old[i].length===2&&skip[i]++%every===0){const m=this.truth(i),d=new Uint8ClampedArray(W*H*4),g=new Uint8ClampedArray(w*hh*2*4);for(let y=0;y<H;y++)d.set(px.subarray((H-1-y)*W*4,(H-y)*W*4),y*W*4);old[i].forEach((o,k)=>{for(let j=0;j<w*hh;j++){const q=4*(k*w*hh+j);g[q]=g[q+1]=g[q+2]=o.small[j];g[q+3]=255}});m.old=old[i].map(o=>[o.yaw,o.x,o.y,o.psi]);m.me=[v.x,v.y,v.psi];jobs.push(Promise.all([m,jpg(d,W,H,.9),jpg(g,w,hh*2,.85)]))}
    old[i].unshift({small,yaw,x:v.x,y:v.y,psi:v.psi});old[i].length=Math.min(2,old[i].length)}
   if(jobs.length){const l=await Promise.all(jobs);done+=l.length;await save(l,done)}}
  return done
 }
 // All robots drive with hands and feet until count situations are over. see: 'detector' (ten pictures per second and robot go through the real network, its answer comes 0.1 s later), 'model' (errors as measured, look_eye.h), 'exact' (no errors).
 // Answer: [situation, right, cause, seconds, seconds with the eyes off the road, weather] for each
 async drive(count,{see='detector',workers=6,camera={preset:'robot'},base='../../public/',log=()=>{}}={}){
  const n=this.n,real=see==='detector',out=[],W=[],last=Array(n).fill(null);this.quick=true;this.x.tl_errors(see==='exact'?0:1);for(let i=0;i<n;i++)this.x.tl_own(i,real?1:0)
  if(real)for(let k=0;k<workers;k++){const w=new Worker(new URL('../../src/look-eye-worker.js',import.meta.url),{type:'module'});await new Promise((ok,no)=>{w.onmessage=({data:m})=>m.op==='ready'?ok():no(Error(m.text));w.postMessage({op:'load',base:new URL(base,document.baseURI).href})});w.wait=new Map();w.onmessage=({data:m})=>{if(m.op==='error')throw Error(m.text);w.wait.get(m.s.i)(m)};W.push(w)}
  const t0=performance.now();let old=[],ms=0,pics=0
  while(out.length<count){
   const jobs=[];if(real){this.sync();for(let i=0;i<n;i++){const v=this.view(i);if(v.fallen)continue;this.shoot(i,{camera});const p=this.hall.eyePoseNow,buf=new Uint8Array(this.pixels()),s={t:v.t,scene:v.scene,i,yaw:p.yaw,psi:v.psi,v:v.v,x:v.x,y:v.y,half:EYE_HALF,L:this.hall.eyeLook(v.sky),at:[p.at.x,p.at.y,p.at.z]},w=W[i%workers];jobs.push(new Promise(ok=>{w.wait.set(i,ok);w.postMessage({op:'see',s,buf},[buf.buffer])}))}}
   for(let k=0;k<5;k++){this.step(0);for(let i=0;i<n;i++){const v=this.view(i),q=last[i];if(q&&q.scene!==v.scene)out.push([v.lastNav,v.last>0?1:0,v.lastWhy,q.t,q.off,q.sky]);last[i]={scene:v.scene,t:v.t,off:v.off,sky:v.sky}}}
   for(const m of await Promise.all(jobs)){ms+=m.ms;pics++;const l=m.rows.slice(0,24),d=this.e.f32(this.x.tl_det(),24*8);l.forEach((q,k)=>d.set([q.x,q.y,q.vx,q.vy,q.sp,q.sv,q.kind,q.flag],k*8));this.x.tl_sense(m.s.i,l.length,m.sign,m.s.t,m.s.scene)}
   if(out.length-old.length>=50){old=[...out];log(out.length+' situations, '+(100*out.reduce((a,q)=>a+q[1],0)/out.length).toFixed(1)+' % right, '+((performance.now()-t0)/1000).toFixed(0)+' s'+(pics?', '+(ms/pics).toFixed(0)+' ms per picture':''))}
  }
  W.forEach(w=>w.terminate());return out
 }
 // what the detector answers and what was really there, picture by picture, while the robots drive with it: for the errors that last from one picture to the next (gym/eye/lasting.py)
 async follow(steps,save,{workers=6,camera={preset:'robot'},base='../../public/'}={}){
  const n=this.n,W=[];this.quick=false;this.x.tl_errors(1);for(let i=0;i<n;i++)this.x.tl_own(i,1)
  for(let k=0;k<workers;k++){const w=new Worker(new URL('../../src/look-eye-worker.js',import.meta.url),{type:'module'});await new Promise((ok,no)=>{w.onmessage=({data:m})=>m.op==='ready'?ok():no(Error(m.text));w.postMessage({op:'load',base:new URL(base,document.baseURI).href})});w.wait=new Map();w.onmessage=({data:m})=>{if(m.op==='error')throw Error(m.text);w.wait.get(m.s.i)(m)};W.push(w)}
  for(let z=0;z<steps;z++){
   const jobs=[],real=[];this.sync();for(let i=0;i<n;i++){const v=this.view(i);if(v.fallen)continue;this.shoot(i,{camera});const p=this.hall.eyePoseNow,buf=new Uint8Array(this.pixels()),s={t:v.t,scene:v.scene,i,yaw:p.yaw,psi:v.psi,v:v.v,x:v.x,y:v.y,half:EYE_HALF,L:this.hall.eyeLook(v.sky),at:[p.at.x,p.at.y,p.at.z]},w=W[i%workers];real[i]=this.truth(i);jobs.push(new Promise(ok=>{w.wait.set(i,ok);w.postMessage({op:'see',s,buf},[buf.buffer])}))}
   for(let k=0;k<5;k++)this.step(0)
   const out=[],r=(x,k=100)=>Math.round(x*k)/k;for(const m of await Promise.all(jobs)){const l=m.rows.slice(0,24),d=this.e.f32(this.x.tl_det(),24*8);l.forEach((q,k)=>d.set([q.x,q.y,q.vx,q.vy,q.sp,q.sv,q.kind,q.flag],k*8));this.x.tl_sense(m.s.i,l.length,m.sign,m.s.t,m.s.scene);const T=real[m.s.i],c=Math.cos(m.s.psi),e=Math.sin(m.s.psi);out.push({i:m.s.i,scene:m.s.scene,t:r(m.s.t),sky:T.sky,nav:T.nav,seen:T.seen.map(q=>q.map(v=>r(v))),rows:l.map(q=>[q.view,q.kind,...q.box.map(v=>r(v,10)),r(q.chance),r(q.dist),r(q.b,1000),r(q.vx*c+q.vy*e),r(-q.vx*e+q.vy*c),r(q.sv)])})}
   await save(JSON.stringify(out))}
  W.forEach(w=>w.terminate())
 }
 png(type='image/png',q){const c=this.out??=new OffscreenCanvas(this.W,this.H),g=c.getContext('2d'),d=g.createImageData(this.W,this.H),b=this.pixels();for(let y=0;y<this.H;y++)d.data.set(b.subarray((this.H-1-y)*this.W*4,(this.H-y)*this.W*4),y*this.W*4);g.putImageData(d,0,0);return c.convertToBlob({type,quality:q}).then(b=>b.arrayBuffer()).then(b=>{let s='';const u=new Uint8Array(b);for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s)})}
}
globalThis.Eyes=Eyes;globalThis.lk={view,ROW,CARS,INFO,LOOK};globalThis.ready=true
