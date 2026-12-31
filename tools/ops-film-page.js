// Runs inside ops.html?film (tools/ops-film.mjs): draws the film about the operation center. Every 3D picture is the running simulation,
// every number comes from the engine or from docs/report-ops/results. No picture is painted or stored before.
import {OpsScene,places,adopt} from '/src/ops-scene.js'
import {Center,DAY} from '/src/ops-center.js'
import {ink,drawReplay} from '/src/ops-board.js'
import {analyse,clock} from '/src/ops-incident.js'
import {SHOTS,RUNS} from '/tools/ops-film-shots.js'
import {filmList} from '/tools/ops-film-list.js'
const mint='#3ff0c2',white='#f4faf8',grey='#c3d0cf',soft='#8fa6a2',red='#f2564a',amber='#f0b13c'
const PI=Math.PI,clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),ease=x=>{x=clamp(x);return x*x*(3-2*x)},mix=(a,b,t)=>a+(b-a)*t,turn=a=>Math.atan2(Math.sin(a),Math.cos(a))
let W,H,u,out,g,enc,chunks=[],err,shot,k,fps,time,held,data={},scene,canvas,now=null,list=[]
const to64=b=>{let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode(...b.subarray(i,i+32768));return btoa(s)}
const face="'Segoe UI Variable Display','Segoe UI',sans-serif",font=(w,px)=>w+' '+Math.round(px*u)+'px '+face
// all lengths are those of a picture 1920 wide
const text=(s,x,y,px,{c=white,w=500,align='left',a=1,spacing=0,fit=0,halo=false}={})=>{g.save();g.globalAlpha*=a;let q=px;g.font=font(w,q);if(fit){const m=g.measureText(s).width/u;if(m>fit)g.font=font(w,q*=fit/m)}g.letterSpacing=spacing*u+'px';g.textAlign=align;g.textBaseline='alphabetic';if(halo){g.shadowColor='rgba(0,0,0,.85)';g.shadowBlur=14*u}g.fillStyle=c;g.fillText(s,x*u,y*u);g.restore()}
const width=(s,px,w=500)=>{g.save();g.font=font(w,px);const m=g.measureText(s).width/u;g.restore();return m}
const wrap=(s,px,max,w=500)=>{const o=[];for(const p of String(s).split('\n')){let l='';for(const t of p.split(/(?<= )/)){if(l&&width(l+t,px,w)>max){o.push(l.trimEnd());l=''}l+=t}o.push(l)}return o}
const para=(s,x,y,px,max,o={})=>{const l=wrap(s,px,max,o.w);l.forEach((t,i)=>text(t,x,y+i*px*(o.lead??1.4),px,o));return l.length*px*(o.lead??1.4)}
const box=(x,y,w,h,r=14,c='rgba(8,18,17,.86)',stroke,lw=1.5)=>{g.save();g.fillStyle=c;g.beginPath();g.roundRect(x*u,y*u,w*u,h*u,r*u);g.fill();if(stroke){g.strokeStyle=stroke;g.lineWidth=lw*u;g.stroke()}g.restore()}
const line=(p,c,lw,dash)=>{g.save();g.strokeStyle=c;g.lineWidth=lw*u;g.lineJoin='round';g.lineCap='round';if(dash)g.setLineDash(dash.map(q=>q*u));g.beginPath();p.forEach(([x,y],i)=>i?g.lineTo(x*u,y*u):g.moveTo(x*u,y*u));g.stroke();g.restore()}
const dot=(x,y,r,c)=>{g.save();g.fillStyle=c;g.beginPath();g.arc(x*u,y*u,r*u,0,7);g.fill();g.restore()}
const tag=(s,x,y,{c=white,px=25,align='left',a=1}={})=>{g.save();g.globalAlpha*=a;const w=width(s,px,600)+32,X=align==='right'?x-w:align==='center'?x-w/2:x;box(X,y,w,px*1.75,11,'rgba(5,14,13,.86)');text(s,X+16,y+px*1.2,px,{c,w:600});g.restore();return w}
// ---- the running simulation. One world at a time; a run goes only forward, an earlier moment starts it again.
let watch=null
async function run(key,to){
 const R=RUNS[key];if(!now||now.key!==key||now.t>to+1e-6){now=null
  let old=null;if(R.weeks){old=new Center({...R.config,...R.old},{start:0});for(let i=0;i<R.weeks*7;i++){old.advance(old.t+DAY);if(i%7===6)await new Promise(r=>setTimeout(r))}}
  scene.done=null;await scene.start(R.config,{hour:R.hour??10});if(old)adopt(scene.center,old);scene.hour=null;now={key,t:0,n:0,old}
  // The desks are filled and answered by the same operators as on the page.
  const me=scene.view.site?.ops;if(me)me.manual=true;await scene.view.actors.ready();R.begin?.(scene)}
 const n=Math.round(to*60);while(now.n<n){const e=R.at?.find(([s])=>Math.round(s*60)===now.n);if(e)e[1](scene);if(R.tick&&now.n%60===0)R.tick(scene,now.n/60);scene.step(1/60);if(now.n%60===0)scene.live.history?.take(scene.center);watch?.(now.n);now.n++;if(now.n%1200===0)await new Promise(r=>setTimeout(r))}now.t=to;return scene
}
/** Picture of a run at a moment. cam: what OpsScene.cam understands, or {eye:[x,y,z,h,tilt,fov]} in the hall, or {pose:(scene,q)=>eye} */
async function world(key,at,cam,{hour=null,labels=null,quality}={}){
 const s=await run(key,at);s.hour=hour
 if(cam.hall){const a=cam.hall,H0=s.hall;s.cam={mode:'free',eye:{x:H0.x+a.x,y:H0.y+a.y,z:H0.z+a.z,h:a.h,tilt:a.tilt,fov:a.fov},focus:{x:H0.x+a.x,z:H0.z+a.z}}}
 else if(cam.pose){const e=cam.pose(s);s.cam={mode:'free',eye:e,focus:e.focus}}else s.cam={yaw:0,tilt:-12,dist:12,fov:50,high:180,...s.cam,...cam}
 if(cam.cut||shot.fresh){s.eye=null;shot.fresh=false;s.render(0)} // 0: the weather is there at once
 s.render(shot.still?1e-4:1/fps);const O=s.view.site?.ops;if(O?.state==='loading'){await O.booted;await new Promise(r=>setTimeout(r,300));for(let i=0;i<4;i++)s.render(1e-4)}
 // a car that comes into the picture for the first time is a plain box until its file is there: wait for it
 for(let i=0;i<12;i++){const t0=performance.now();await s.view.actors.ready();if(performance.now()-t0<3&&!(shot.still&&i<4))break;s.render(1e-4)}
 const drawn=new OffscreenCanvas(W,H),d=drawn.getContext('2d');d.drawImage(canvas,0,0,W,H)
 if(labels){labelCanvas.width=W;labelCanvas.height=H;s.labels(labelCanvas.getContext('2d'),W,H,labels===true?null:labels);d.drawImage(labelCanvas,0,0)}return drawn
}
const labelCanvas=document.createElement('canvas')
/** A way between hall views: keys [{x,y,z,h,tilt,fov}], q 0..1, soft at both ends. */
const between=(a,b,q)=>{const e=ease(q),o={};for(const n of ['x','y','z','tilt','fov'])o[n]=mix(a[n],b[n],e);o.h=a.h+turn(b.h-a.h)*e;return o}
/** The side with the freest view of a system from second t0 on: no wall, post, tree, car or person between the camera and the system. yaws: the best first. */
function free(run,id,t0,secs,{dist=4,up=1.4,yaws=[PI-.6,PI+.6,PI-.95,PI+.95,.6,-.6,PI-.25,PI+.25],turn=0}={}){
 const key='free'+id+t0;if(api.keep[key]!=null)return api.keep[key]
 const T=data.track[run],W=scene.live.mover.walls,parked=scene.sim.cars.filter(c=>c.parked);let best=yaws[0],low=1e9
 yaws.forEach((yaw,i)=>{let bad=i*.35;for(let t=0;t<=secs;t+=.5){const q=T[Math.round((t0+t)*2)];if(!q)break;const [x,z,h]=q.u[id],y=scene.unit(id).body.ground??0,a=h+yaw+turn*t,X=x-Math.sin(a)*dist,Z=z+Math.cos(a)*dist,L=dist
   // distance of a thing from the line of sight; the system itself stands at its end
   const near=(px,pz,r)=>{const f=((px-X)*(x-X)+(pz-Z)*(z-Z))/L,d=Math.abs((px-X)*(z-Z)-(pz-Z)*(x-X))/L;return f>-r&&f<L-.5&&d<r||Math.hypot(px-X,pz-Z)<r+.5}
   if(W.gap(X,Z,a,.6,.6,y)<.12)bad+=3;else if(W.line(X,Z,x-(x-X)/L*.7,z-(z-Z)/L*.7,y)<.1)bad+=1
   for(let k=0;k<q.p.length;k+=2)if((Math.abs(q.p[k]-x)>.3||Math.abs(q.p[k+1]-z)>.3)&&near(q.p[k],q.p[k+1],.55))bad+=1
   for(let k=0;k<q.c.length;k+=2)if((Math.abs(q.c[k]-x)>.3||Math.abs(q.c[k+1]-z)>.3)&&near(q.c[k],q.c[k+1],1.5))bad+=up>2.6?.4:1
   for(const c of parked)if(Math.abs(c.x-x)<L+3&&Math.abs(c.z-z)<L+3&&near(c.x,c.z,1.5))bad+=up>2.6?.4:1}
  if(bad<low){low=bad;best=yaw}})
 console.log('view',id,t0,'yaw',best.toFixed(2),'blocked',low.toFixed(1));return api.keep[key]=best}
/** Camera on a circle round a system. aim: turns the camera, so that the system is not in the middle */
const round=(id,{yaw=0,dist=9,up=2.2,look=1,fov=42,side=0,aim=0}={})=>s=>{const b=s.unit(id).body,h=b.h+yaw,y0=b.ground??0,x=b.x-Math.sin(h)*dist+Math.cos(h)*side,z=b.z+Math.cos(h)*dist+Math.sin(h)*side,dx=b.x-x,dz=b.z-z,D=Math.hypot(dx,dz);return {x,y:y0+up,z,h:Math.atan2(dx,-dz)+aim,tilt:-Math.atan2(up-look,D)*180/Math.PI,fov,focus:{x:b.x,z:b.z}}}
/** Camera at a fixed place in the world that looks at a system. */
const stand=(id,x,z,up,{fov=40,look=1}={})=>s=>{const b=s.unit(id).body,y0=b.ground??0,dx=b.x-x,dz=b.z-z,D=Math.hypot(dx,dz);return {x,y:y0+up,z,h:Math.atan2(dx,-dz),tilt:-Math.atan2(up-look,D)*180/Math.PI,fov,focus:{x:b.x,z:b.z}}}
const api={free,text,width,wrap,para,box,line,dot,tag,world,between,round,stand,places,ease,mix,clamp,mint,white,grey,soft,red,amber,ink,drawReplay,analyse,clock,get data(){return data},get g(){return g},get u(){return u},get scene(){return scene},full(b,a=1){g.save();g.globalAlpha*=a;g.drawImage(b,0,0);g.restore()},keep:{}}
async function draw(){
 const s=shot,t=time;g.fillStyle='#070c0c';g.fillRect(0,0,W,H);g.save();await s.draw(t,api,s.secs);g.restore()
 const a=ease((t-.2)/.5)*ease((s.secs-.1-t)/.35);if(s.title&&a>0&&!globalThis.plain){g.save();g.globalAlpha=a;const y=s.over===false?116:930;if(s.over!==false){const q=g.createLinearGradient(0,H*.70,0,H);q.addColorStop(0,'rgba(4,10,9,0)');q.addColorStop(1,'rgba(4,10,9,.92)');g.fillStyle=q;g.fillRect(0,H*.70,W,H*.3)}text(s.title,84,y,56,{w:650,spacing:-.8,fit:1750});if(s.note)para(s.note,84,y+52,29,1740,{c:grey,lead:1.32});g.restore()}
 const cut=s.fade??.35;if(cut&&t<cut&&held){g.save();g.globalAlpha=1-ease(t/cut);g.drawImage(held,0,0);g.restore()}
 const dark=s.fadeIn&&t<s.fadeIn?1-ease(t/s.fadeIn):s.fadeOut&&s.secs-t<s.fadeOut?1-ease((s.secs-t)/s.fadeOut):0;if(dark){g.fillStyle='rgba(0,0,0,'+dark+')';g.fillRect(0,0,W,H)}
}
globalThis.film={
 /** The list of moments of a run, for ops-film-shots.js. */
 async list(key,minutes){now=null;const s=await run(key,0),L=filmList(s);watch=L.look;try{await run(key,minutes*60)}finally{watch=null}return {rows:L.rows,track:L.track}},
 async init(w,h,f,d,film='fleet',quality='Ultra'){
  list=SHOTS[film];
  W=w;H=h;u=W/1920;fps=f;data=d;out=new OffscreenCanvas(W,H);g=out.getContext('2d',{alpha:false});canvas=document.createElement('canvas');canvas.style.cssText=`position:fixed;left:0;top:0;width:${W}px;height:${H}px`;document.body.replaceChildren(canvas)
  scene=await new OpsScene(canvas).init(quality);return list.map(s=>({id:s.id,secs:s.secs,level:s.level??1,build:s.build??0}))},
 async start(id){shot={...list.find(s=>s.id===id),fresh:true};k=0;time=0;api.keep={}
  if(!enc){enc=new VideoEncoder({output:c=>{const b=new Uint8Array(c.byteLength);c.copyTo(b);chunks.push(b)},error:e=>err=String(e)});const c={codec:'avc1.640033',width:W,height:H,framerate:fps,bitrate:24e6,bitrateMode:'variable',avc:{format:'annexb'},latencyMode:'quality'};enc.configure((await VideoEncoder.isConfigSupported({...c,hardwareAcceleration:'prefer-hardware'})).supported?{...c,hardwareAcceleration:'prefer-hardware'}:c)}},
 async frames(m){for(let i=0;i<m;i++,k++){time=k/fps;await draw();const f=new VideoFrame(out,{timestamp:Math.round(k*1e6/fps)});enc.encode(f,{keyFrame:k%60===0});f.close();while(enc.encodeQueueSize>4)await new Promise(r=>setTimeout(r,2));if(err)throw Error(err)}
  if(k>=Math.round(shot.secs*fps)){await enc.flush();held=new OffscreenCanvas(W,H);held.getContext('2d').drawImage(out,0,0)}const n=chunks.reduce((a,b)=>a+b.length,0),b=new Uint8Array(n);let p=0;for(const c of chunks){b.set(c,p);p+=c.length}chunks=[];return to64(b)},
 async still(t){time=t;held=null;shot.still=true;shot.fresh=true;await draw();await draw();return to64(new Uint8Array(await (await out.convertToBlob({type:'image/jpeg',quality:.9})).arrayBuffer()))}
}
