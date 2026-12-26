// Runs inside truck.html (added by truck-film.mjs): draws the pictures of the film of hall 5. From film-look-page.js of hall 4.
const mint='#65f1d2',white='#f6faf9',grey='#c3d0d4',soft='#93a1a9',red='#ff6a55',amber='#f2b04c',blue='#5aa2f5'
const {TruckHall,fleetOf}=await import('/src/truck-hall.js'),{TruckShow}=await import('/src/truck-show.js'),C=await import('/src/truck-core.js'),{readPolicy,readBody,DT,view:read,zone,situations,rules,places,nameOf}=C,log=await import('/src/truck-log.js'),{counts,cases,ways}=await import('/src/truck-board.js'),{default:model}=await import('/public/rig-model.js'),geo=await import('/src/truck-geometry.js')
const S=gym.S,core=gym.core,clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),ease=x=>{x=clamp(x);return x*x*(3-2*x)},mix=(a,b,t)=>a+(b-a)*t
let hall=gym.hall
gym.show.stop();gym.show.tick=()=>0 // the page itself stands still
const live=requestAnimationFrame;globalThis.requestAnimationFrame=()=>0;await new Promise(r=>live(r))
let W,H,u,out,g,enc,chunks=[],err,shot,k,fps,show,time,held,built=0,data={}
const un64=b=>Uint8Array.from(atob(b),c=>c.charCodeAt(0)),to64=b=>{let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode(...b.subarray(i,i+32768));return btoa(s)}
const face="'Segoe UI Variable Display','Segoe UI',sans-serif",text=(s,x,y,px,{c=white,w=500,align='left',a=1,spacing=0,fit=0}={})=>{g.save();g.globalAlpha*=a;let q=px;g.font=w+' '+Math.round(q*u)+'px '+face;if(fit){const m=g.measureText(s).width/u;if(m>fit)g.font=w+' '+Math.round((q*=fit/m)*u)+'px '+face}g.letterSpacing=spacing*u+'px';g.fillStyle=c;g.textAlign=align;g.shadowColor='rgba(0,0,0,.55)';g.shadowBlur=9*u;g.fillText(s,x*u,y*u);const m=g.measureText(s).width/u;g.restore();return m}
const box=(x,y,w,h,r=16,c='rgba(7,13,17,.78)')=>{g.save();g.fillStyle=c;g.beginPath();g.roundRect(x*u,y*u,w*u,h*u,r*u);g.fill();g.restore()}
const shade=(a,h=.36)=>{const q=g.createLinearGradient(0,H*(1-h),0,H);q.addColorStop(0,'rgba(4,8,10,0)');q.addColorStop(1,'rgba(4,8,10,'+a+')');g.fillStyle=q;g.fillRect(0,H*(1-h),W,H*h)}
const line=(p,c,lw,dash)=>{g.save();g.strokeStyle=c;g.lineWidth=lw*u;g.lineJoin='round';g.lineCap='round';if(dash)g.setLineDash(dash.map(q=>q*u));g.beginPath();p.forEach(([x,y],i)=>i?g.lineTo(x*u,y*u):g.moveTo(x*u,y*u));g.stroke();g.restore()}
const dot=(x,y,r,c)=>{g.save();g.fillStyle=c;g.beginPath();g.arc(x*u,y*u,r*u,0,7);g.fill();g.restore()}
// a chart grows from left to right: list of points up to the share k of its length
const upto=(p,k)=>{const n=(p.length-1)*clamp(k),i=Math.floor(n),q=p.slice(0,i+1);if(i<p.length-1)q.push([mix(p[i][0],p[i+1][0],n-i),mix(p[i][1],p[i+1][1],n-i)]);return q}
// point of a driver place (engine axes: forward, left, up) in the picture; the floor of the cab lies higher in larger vehicles
const project=(i,p)=>{const s=hall.layout.st[i],c=hall.camera,e=c.matrixWorldInverse.elements,q=c.projectionMatrix.elements,x=s.x-p[1],y=p[2],z=s.z-p[0],vx=e[0]*x+e[4]*y+e[8]*z+e[12],vy=e[1]*x+e[5]*y+e[9]*z+e[13],vz=e[2]*x+e[6]*y+e[10]*z+e[14];return vz>-.05?null:[(q[0]*vx/-vz*.5+.5)*2560,(1-(q[5]*vy/-vz*.5+.5))*1440]}
const callout=(i,p,at,title,note,a)=>{if(a<=0)return;const q=project(i,p);if(!q)return;g.save();g.globalAlpha*=clamp(a);const right=at[0]>q[0],ex=at[0]+(right?-14:14);line([q,[mix(q[0],ex,ease(a*1.6-.3)),mix(q[1],at[1]-14,ease(a*1.6-.3))]],mint,2.5);dot(q[0],q[1],8,mint);g.font='500 '+Math.round(28*u)+'px '+face;const w1=g.measureText(note??'').width/u;g.font='620 '+Math.round(40*u)+'px '+face;const w=Math.max(w1,g.measureText(title).width/u)+48;box(right?at[0]-24:at[0]-w+24,at[1]-50,w,note?112:70,14,'rgba(7,13,17,.74)');text(title,at[0],at[1],40,{w:620,align:right?'left':'right'});if(note)text(note,at[0],at[1]+42,28,{c:grey,align:right?'left':'right'});g.restore()}
const now=i=>read(hall.row(i))
// what a robot does now
const word=i=>{const v=now(i);return v.fallen?'Lost the wheel':v.done?'Done':v.nav===0?'Keeps the distance':v.nav===10?(v.go?'Makes way':'Hears a siren'):v.go?'Goes now':v.rule===3&&v.light>0?'Waits at the red light':v.ask?'Checks if the way is free':'Drives up'}
// the six places as a row: bright where the robot looks now, fading afterwards
const gaze=(i,x,y,w,h=62)=>{const v=now(i),d=w/places.length;places.forEach((p,j)=>{const a=v.ages[j],on=a<.12;box(x+j*d,y,d-10,h,10,on?mint:'rgba(101,241,210,'+(.05+.30*Math.max(0,1-a/4)).toFixed(3)+')');text(p,x+j*d+(d-10)/2,y+h*.62,h*.34,{align:'center',w:on?650:540,c:on?'#05211a':grey,fit:d-26})})}
// the picture of the eye camera at any place of the film picture
const eyePicture=(x,y,w,h,r=16)=>{hall.eyeOnly(W,H);g.save();g.beginPath();g.roundRect(x*u,y*u,w*u,h*u,r*u);g.clip();const c=hall.renderer.domElement,k=Math.max(w/h/1.6,1),sh=1/k;g.drawImage(c,0,H*(1-sh)*.42,W,H*sh,x*u,y*u,w*u,h*u);g.restore()}
// one display of the wall, drawn flat; from: part of it [x, y, w, h] in its own 1600 x 1000 points
const panel=(name,x,y,w,h,from=[0,0,1600,1000],r=16)=>{const c=hall.displays.panels[name]?.c;if(!c)return;const q=c.width/1600;g.save();g.beginPath();g.roundRect(x*u,y*u,w*u,h*u,r*u);g.clip();g.fillStyle='#081116';g.fillRect(x*u,y*u,w*u,h*u);g.drawImage(c,from[0]*q,from[1]*q,from[2]*q,from[3]*q,x*u,y*u,w*u,h*u);g.restore()}
// picture from outside (photo, MuJoCo), fills the frame without distortion; zoom and shift for a slow move
const photo=(b,x,y,w,h,{zoom=1,px=.5,py=.5,r=0,a=1}={})=>{if(!b)return;const k=Math.max(w/b.width,h/b.height)*zoom,sw=w/k,sh=h/k;g.save();g.globalAlpha*=a;g.beginPath();g.roundRect(x*u,y*u,w*u,h*u,r*u);g.clip();g.imageSmoothingQuality='high';g.drawImage(b,(b.width-sw)*px,(b.height-sh)*py,sw,sh,x*u,y*u,w*u,h*u);g.restore()}
const api={DT,C,now,word,gaze,eyePicture,panel,photo,zone,situations,rules,places,nameOf,cases,ways,log,geo,text,box,shade,line,dot,upto,project,callout,ease,mix,clamp,mint,white,grey,soft,red,amber,blue,S,get data(){return data},get pics(){return film.pictures},get hall(){return hall},get show(){return show},get g(){return g},get u(){return u},get W(){return W},get H(){return H}}
const fn=s=>new Function('return ('+s+')')(),cache=new Map(),file=async(q,how)=>{const key=how.name+q;if(!cache.has(key))cache.set(key,how(film.snaps.get(q)??await (await fetch('/public/'+q)).arrayBuffer()));return cache.get(key)}
// robots: number; vehicle: -1 whole family, otherwise one for all, or a list with one entry per group of four. policy, body: one file, or one per thread for a comparison side by side
async function build(s){
 const n=s.robots??36;if(!built){const c=document.createElement('canvas');hall=new TruckHall(c,{eye:[2560,1600],tile:[2048,192]});await hall.load(model,'/public/')}
 const f=Array.isArray(s.vehicle)?s.vehicle:s.vehicle>=0?Array.from({length:Math.ceil(n/4)},()=>s.vehicle):fleetOf(n)
 if(built!==n){hall.quality={mirror:true,shadow:true,near:7,mid:18,place:10,scale:1,bloom:true};hall.ringEvery=1;hall.eyeEvery=1;hall.fleet=f;hall.build(n);built=n;hall.w=0;Object.defineProperty(globalThis,'devicePixelRatio',{value:1,configurable:true});hall.sizeTo(W,H)}
 hall.vehicles(f);hall.eyeFixed=s.eye??0;hall.selected=-1;hall.counts=counts();const P=await Promise.all([s.policy??'truck-policy.bin'].flat().map(q=>file(q,readPolicy))),B=await Promise.all([s.body??'truck-body.bin'].flat().map(q=>file(q,readBody)))
 show?.stop();core.body=B[0];show=new TruckShow(n,core,hall.stations,{fleet:hall.fleet,threads:s.threads??4,h1:P[0].h1,h2:P[0].h2,onError:t=>err=t});await show.start();hall.show=show;show.explore=0;hall.setCamera({preset:s.camera??'robot'})
 const all=show.workers;all.forEach((w,i)=>{show.workers=[w];const p=P[i%P.length];show.policy(p,p.task-20);show.body(B[i%B.length])});show.workers=all;show.now=P.at(-1);if(s.seeds)show.seed(s.seeds);if(s.only)show.only(s.only.map(q=>[q[0],q[1],q[2]??-1,q[3]??-1,1]))
}
async function draw(dt){
 const s=shot,t=time/s.secs;if(s.fn.before)await s.fn.before(t,time,api);const a=await show.advance(dt*(typeof s.pace==='number'?s.pace:s.fn.pace?.(time)??1));if(err)throw Error(err);boards()
 const view=v=>{hall.goal={...hall.goal,...v};hall.view={...hall.goal}}
 if(s.fn.panels){g.fillStyle='#05090b';g.fillRect(0,0,W,H);for(const p of s.fn.panels(t,time,api)){view(p.view);if(p.eye!==undefined)hall.eyeFixed=p.eye;hall.draw(a,1);const c=hall.renderer.domElement,[x,y,w,h]=p.at,r=w/h,sw=Math.min(c.width,c.height*r),sh=sw/r;g.save();g.beginPath();g.roundRect(x*u,y*u,w*u,h*u,(p.r??0)*u);g.clip();g.drawImage(c,(c.width-sw)/2,(c.height-sh)/2,sw,sh,x*u,y*u,w*u,h*u);g.restore()}}
 else if(s.fn.cam){view(s.fn.cam(t,time,api));hall.draw(a,1);g.drawImage(hall.renderer.domElement,0,0,W,H)}
 else{if(s.eyes){view({x:0,y:.6,z:0,dist:15,az:-.3,el:.34,fov:44});hall.draw(a,1)}g.fillStyle='#05090b';g.fillRect(0,0,W,H)}
 g.save();s.fn.over?.(t,time,api);g.restore();captions()
 const cut=s.fade??.45;if(cut&&time<cut&&held){g.save();g.globalAlpha=1-ease(time/cut);g.drawImage(held,0,0);g.restore()}
 const dark=s.fadeIn&&time<s.fadeIn?1-ease(time/s.fadeIn):s.fadeOut&&s.secs-time<s.fadeOut?1-ease((s.secs-time)/s.fadeOut):0;if(dark){g.fillStyle='rgba(0,0,0,'+dark+')';g.fillRect(0,0,W,H)}
}
const boards=()=>hall.displays.update({hall:5,state:'idle',shown:shot.shown??'trained',log:[],learn:0,policy:show.now,eye:hall.eyeRow,counts:hall.counts,robots:{n:built,info:i=>hall.stations.info(i),row:i=>hall.row(i)}},{now:time*1000,all:true})
function captions(){const s=shot,a=ease((time-.25)/.5)*ease((s.secs-.2-time)/.45);if(!s.title||a<=0)return;g.save();g.globalAlpha=a;if(!s.plain)shade(.8);if(s.chapter)text(s.chapter.toUpperCase(),110,1218,24,{c:mint,w:650,spacing:4});text(s.title,108,1286,60,{w:600,spacing:-.6,fit:2340});if(s.note)text(s.note,110,1342,32,{c:grey,fit:2340});g.restore()}
globalThis.film={
 snaps:new Map(),snap(n,b){this.snaps.set(n,un64(b).buffer)},pictures:{},async picture(n,b){(this.pictures[n]??=[]).push(await createImageBitmap(new Blob([un64(b)])))},
 async init(w,h,f,d){W=w;H=h;u=H/1440;fps=f;data=d;out=new OffscreenCanvas(W,H);g=out.getContext('2d',{alpha:false})},
 async start(s){
  shot={...s,fn:{}};for(const q of ['cam','over','before','panels','pace'])if(typeof s[q]==='string')shot.fn[q]=fn(s[q]);k=0;time=0;await build(s);await show.advance(Math.max(.04,s.warm??2.5));boards()
  if(!enc){enc=new VideoEncoder({output:c=>{const b=new Uint8Array(c.byteLength);c.copyTo(b);chunks.push(b)},error:e=>err=String(e)});const c={codec:'avc1.640034',width:W,height:H,framerate:30,bitrate:H>1200?26e6:16e6,bitrateMode:'variable',avc:{format:'annexb'},hardwareAcceleration:'prefer-hardware',latencyMode:'quality'};let ok=(await VideoEncoder.isConfigSupported(c)).supported;if(!ok){c.hardwareAcceleration='no-preference';ok=(await VideoEncoder.isConfigSupported(c)).supported}if(!ok)throw Error('H.264 encoder unavailable');enc.configure(c)}
 },
 async frames(k0,m){
  for(let i=0;i<m;i++,k++){time=k/fps;await draw(1/fps);const f=new VideoFrame(out,{timestamp:Math.round(k*1e6/30)});enc.encode(f,{keyFrame:k%60===0});f.close();while(enc.encodeQueueSize>4)await new Promise(r=>setTimeout(r,2));if(err)throw Error(err)}
  if(k>=Math.round(shot.secs*fps)){await enc.flush();held=new OffscreenCanvas(W,H);held.getContext('2d').drawImage(out,0,0)}
  const n=chunks.reduce((a,b)=>a+b.length,0),b=new Uint8Array(n);let p=0;for(const c of chunks){b.set(c,p);p+=c.length}chunks=[];return to64(b)
 },
 // plays the shot without drawing it and tells what robot i did. The steps are the same as in the film, so the drive is the same
 async audition(i){
  const o={looks:[0,0,0,0,0,0],go:null,end:null,ok:false,still:0};let last=2,on=0,scene=null
  for(let q=0,m=Math.round(shot.secs*fps);q<m&&o.end===null;q++){time=q/fps;await show.advance(1/fps*(typeof shot.pace==='number'?shot.pace:shot.fn.pace?.(time)??1));if(err)throw Error(err);const v=now(i),z=zone(v.yaw);scene??=v.scene;if(v.scene!==scene||v.fallen){o.end=time;o.ok=!v.fallen&&v.last>0;o.why=v.fallen?4:v.lastWhy;break}
   if(z!==last){last=z;on=0}else if(++on===Math.round(.16*fps))o.looks[z]++;if(v.go&&o.go===null)o.go=time;if(!v.go)o.go=null;if(!v.go&&v.v<.8)o.still+=1/fps}
  return o
 },
 async still(t){const n=Math.max(1,Math.round(t*fps));for(let i=Math.round(time*fps);i<n-1;i++){time=i/fps;if(shot.fn.before)await shot.fn.before(time/shot.secs,time,api);await show.advance((typeof shot.pace==='number'?shot.pace:shot.fn.pace?.(time)??1)/fps);hall.watch()}time=t;const h=held;held=null;await draw(1/fps);held=h;const b=await out.convertToBlob({type:'image/jpeg',quality:.92});return to64(new Uint8Array(await b.arrayBuffer()))}
}
