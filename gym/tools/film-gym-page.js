// Runs inside gym.html (added by film-gym.mjs): draws the pictures of the evidence film.
const mint='#65f1d2',white='#f6faf9',grey='#c3d0d4',red='#ff6a55',rad=Math.PI/180
const {Show}=await import('/src/gym-show.js'),{readPolicy,DT}=await import('/src/gym-core.js'),{FILMS}=await import('/src/gym-stations.js'),{goals}=await import('/src/gym-board.js'),{default:model}=await import('/public/gym-model.js')
const S=gym.S,hall=gym.hall,clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),ease=x=>{x=clamp(x);return x*x*(3-2*x)},mix=(a,b,t)=>a+(b-a)*t
gym.show.stop();gym.show.tick=()=>0;for(const m of ['tick','films'])gym.show[m]=()=>0 // the page itself stands still
const live=requestAnimationFrame;globalThis.requestAnimationFrame=()=>0;await new Promise(r=>live(r))
let W,H,u,out,g,enc,chunks=[],err,shot,k,fps,show,time,trails,held,shared={}
const un64=b=>Uint8Array.from(atob(b),c=>c.charCodeAt(0)),to64=b=>{let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode(...b.subarray(i,i+32768));return btoa(s)}
const text=(s,x,y,px,{c=white,w=500,align='left',a=1,spacing=0}={})=>{g.save();g.globalAlpha*=a;g.font=w+' '+Math.round(px*u)+"px 'Segoe UI Variable Display','Segoe UI',sans-serif";g.letterSpacing=spacing*u+'px';g.fillStyle=c;g.textAlign=align;g.shadowColor='rgba(0,0,0,.55)';g.shadowBlur=9*u;g.fillText(s,x*u,y*u);const m=g.measureText(s).width/u;g.restore();return m}
const box=(x,y,w,h,r=16,c='rgba(7,13,17,.78)')=>{g.save();g.fillStyle=c;g.beginPath();g.roundRect(x*u,y*u,w*u,h*u,r*u);g.fill();g.restore()}
const pill=(s,x,y,{align='left',c=white,px=28}={})=>{g.save();g.font='600 '+Math.round(px*u)+"px 'Segoe UI',sans-serif";const w=g.measureText(s).width/u+44,h=px*1.85,x0=x-(align==='right'?w:align==='center'?w/2:0);g.restore();box(x0,y,w,h,h/2);text(s,x0+22,y+h*.66,px,{c,w:600});return w}
const shade=(a,h=.36)=>{const q=g.createLinearGradient(0,H*(1-h),0,H);q.addColorStop(0,'rgba(4,8,10,0)');q.addColorStop(1,'rgba(4,8,10,'+a+')');g.fillStyle=q;g.fillRect(0,H*(1-h),W,H*h)}
const line=(p,c,lw)=>{g.save();g.strokeStyle=c;g.lineWidth=lw*u;g.lineJoin='round';g.lineCap='round';g.beginPath();p.forEach(([x,y],i)=>i?g.lineTo(x*u,y*u):g.moveTo(x*u,y*u));g.stroke();g.restore()}
// point of a driver place (engine axes) in the picture
const project=(i,p)=>{const s=hall.layout.st[i],c=hall.camera,e=c.matrixWorldInverse.elements,q=c.projectionMatrix.elements,x=s.x-p[1],y=p[2],z=s.z-p[0],vx=e[0]*x+e[4]*y+e[8]*z+e[12],vy=e[1]*x+e[5]*y+e[9]*z+e[13],vz=e[2]*x+e[6]*y+e[10]*z+e[14];return vz>-.05?null:[(q[0]*vx/-vz*.5+.5)*2560,(1-(q[5]*vy/-vz*.5+.5))*1440]}
const callout=(i,p,at,title,note,a)=>{if(a<=0)return;const q=project(i,p);if(!q)return;g.save();g.globalAlpha=a;const right=at[0]>q[0],ex=at[0]+(right?-14:14);line([q,[mix(q[0],ex,ease(a*1.6-.3)),mix(q[1],at[1]-14,ease(a*1.6-.3))]],mint,2.5);g.fillStyle=mint;g.beginPath();g.arc(q[0]*u,q[1]*u,8*u,0,7);g.fill();{g.font='500 '+Math.round(28*u)+"px 'Segoe UI Variable Display','Segoe UI',sans-serif";const w1=g.measureText(note??'').width/u;g.font='620 '+Math.round(40*u)+"px 'Segoe UI Variable Display','Segoe UI',sans-serif";const w=Math.max(w1,g.measureText(title).width/u)+48;box(right?at[0]-24:at[0]-w+24,at[1]-50,w,note?112:70,14,'rgba(7,13,17,.72)')}text(title,at[0],at[1],40,{w:620,align:right?'left':'right'});if(note)text(note,at[0],at[1]+42,28,{c:grey,align:right?'left':'right'});g.restore()}
// target (white) and robot (mint) of the last seconds
const curves=(i,x,y,w,h,{key=0,secs=8,range=150,title,unit='°',scale=57.2958}={})=>{const t=trails.get(i)??[],n=secs*50,min=key?0:-range,X=j=>x+w*(1-(t.length-1-j)/n),Y=v=>y+h*(1-(clamp(v*scale,min,range)-min)/(range-min));box(x-18,y-52,w+36,h+72,14);text(title,x,y-16,25,{c:grey,w:560});const q=t.at(-1);if(!q)return;text((q[key]*scale).toFixed(0)+unit,x+w,y-16,27,{align:'right',w:620,c:mint});line([[x,Y(0)],[x+w,Y(0)]],'rgba(255,255,255,.18)',1.5);const from=Math.max(0,t.length-n);line(t.slice(from).map((r,j)=>[X(j+from),Y(r[key+3])]),'rgba(255,255,255,.85)',3);line(t.slice(from).map((r,j)=>[X(j+from),Y(r[key])]),mint,4)}
const api={text,box,pill,shade,line,project,callout,curves,ease,mix,clamp,mint,white,grey,red,hall,S,shared,get show(){return show},get g(){return g},get u(){return u},get W(){return W},get H(){return H},trail:i=>trails.get(i)??[]}
const fn=s=>new Function('return ('+s+')')()
async function policyOf(q){if(q==null)return null;if(typeof q==='number'){const all=[...film.snaps.keys()];const n=all.reduce((a,b)=>Math.abs(b-q)<Math.abs(a-q)?b:a);return film.snaps.get(n)}return readPolicy(await (await fetch(q)).arrayBuffer())}
async function build(s){
 const n=s.robots??480;if(S.robots!==n||!film.built){S.robots=n;hall.quality={mirror:true,shadow:true,near:5.5,mid:19,place:13,scale:1,bloom:true};hall.build(n);film.built=true;hall.w=0;Object.defineProperty(globalThis,'devicePixelRatio',{value:1,configurable:true});hall.sizeTo(W,H)}
 show?.stop();const core=film.core??=await (await import('/src/gym-core.js')).loadEngine('/public/');show=new Show(n,core,hall.stations,{weights:core.goal(s.goal??0),threads:s.threads});show.films=()=>{};await show.start();show.explore=s.explore??0
 const list=Array.isArray(s.policy)?s.policy:[s.policy??'/public/gym-policy-0.bin'];show.now=await policyOf(list.at(-1));for(let i=0;i<show.workers.length;i++){const p=await policyOf(list[i%list.length]);show.workers[i].postMessage({op:'policy',params:p.params,mean:p.mean,scale:p.scale})}
 show.place(s.goal??0,s.at??0)
}
const filmTime=()=>hall.info(0)[11]
let filmAt=-1
async function draw(dt){
 const s=shot,t=time/s.secs;if(s.before)await s.fn.before(t,time,api)
 const a=await show.advance(dt*(s.pace??1)),ft=Math.floor((filmTime()+a*DT)*20)/20;if(ft!==filmAt&&(s.films??true)){filmAt=ft;await hall.stations.filmsAt(ft)}
 for(const i of s.watch??[]){const q=hall.info(i),l=trails.get(i)??[];if(!l.length||l.at(-1)[6]!==show.shown){l.push([q[0],q[1],q[2],q[3],q[4],q[5],show.shown,q[6]]);if(l.length>900)l.shift();trails.set(i,l)}}
 if(s.fn.board){s.fn.board(t,time,api)}else gymBoard()
 const view=v=>{hall.goal={...hall.goal,...v};hall.view={...hall.goal}}
 if(s.fn.panels){for(const p of s.fn.panels(t,time,api)){view(p.view);hall.draw(a,1);const c=hall.renderer.domElement,[x,y,w,h]=p.at,r=w/h,sw=Math.min(c.width,c.height*r),sh=sw/r;g.drawImage(c,(c.width-sw)/2,(c.height-sh)/2,sw,sh,x*u,y*u,w*u,h*u)}}
 else{view(s.fn.cam(t,time,api));hall.draw(a,1);g.drawImage(hall.renderer.domElement,0,0,W,H)}
 g.save();s.fn.over?.(t,time,api);g.restore();captions(t)
 const cut=s.fade??.45;if(cut&&time<cut&&held){g.save();g.globalAlpha=1-ease(time/cut);g.drawImage(held,0,0);g.restore()}
 if(s.fadeIn&&time<s.fadeIn){g.fillStyle='rgba(0,0,0,'+(1-ease(time/s.fadeIn))+')';g.fillRect(0,0,W,H)}
 if(s.fadeOut&&s.secs-time<s.fadeOut){g.fillStyle='rgba(0,0,0,'+(1-ease((s.secs-time)/s.fadeOut))+')';g.fillRect(0,0,W,H)}
}
function gymBoard(extra={}){
 const w=show.goalWeights,G=extra.goalNow??shot.goal??0,first=shot.policy===undefined||typeof shot.policy==='string'&&/policy-0\.bin/.test(shot.policy)
 const log=extra.log?.map(q=>q.throttle===undefined?{...q,throttle:100*q.thr,brake:100*q.brk}:q)??[]
 hall.wall.update({goal:G,...goals[G],state:'idle',shown:shot.board||first||Array.isArray(shot.policy)?'trained':shot.shown??'beginner',learn:0,policy:show.now,...extra,log,robots:{n:S.robots,info:i=>hall.info(i),places:hall.layout.st,film:i=>model.films[i%FILMS].name,top:w[0]+w[1]+w[2]+w[3]+w[9]}},{now:time*1000,all:true})
}
function meanError(){let a=0,n=0;for(let i=0;i<S.robots;i++){const q=hall.info(i);if(q[13]<0)continue;a+=(q[0]-q[3])**2;n++}return {steer:Math.sqrt(a/Math.max(n,1))*57.2958}}
function captions(){const s=shot,a=ease((time-.25)/.5)*ease((s.secs-.2-time)/.45);if(!s.title||a<=0)return;g.save();g.globalAlpha=a;shade(.8);if(s.chapter)text(s.chapter.toUpperCase(),110,1218,24,{c:mint,w:650,spacing:4});text(s.title,108,1286,60,{w:600,spacing:-.6});if(s.note)text(s.note,110,1342,32,{c:grey});g.restore()}
globalThis.film={
 snaps:new Map(),snap(n,b){const buf=un64(b).buffer;this.snaps.set(n,readPolicy(buf))},log(l,n){shared.log=l;if(n)shared.stage=n},
 // recorded controls of the page: list of {f, kind, at, log}, pictures and policies as files
 ui:null,uiAdd(q,png,bin){(this.ui??=[]).push({...q,png:new Blob([un64(png)],{type:'image/png'}),policy:bin?readPolicy(un64(bin).buffer):null})},
 async uiAt(i){const q=this.ui[i];if(this.uiNow!==i){this.uiNow=i;this.uiPicture?.close();this.uiPicture=await createImageBitmap(q.png);if(q.policy)show.policy(q.policy)}return q},
 async init(w,h,f){W=w;H=h;u=H/1440;fps=f;out=new OffscreenCanvas(W,H);g=out.getContext('2d',{alpha:false});Object.assign(shared,{board:gymBoard,meanError})},
 async start(s){
  shot={...s,fn:{}};for(const k of ['cam','over','before','board','panels'])if(s[k])shot.fn[k]=fn(s[k]);if(s.data)shared[s.id]=s.data;k=0;time=0;trails=new Map();filmAt=-1
  await Promise.all(hall.films.map(f=>f.ready));await build(s);await show.advance(Math.max(.1,s.warm??2.5));gymBoard()
  if(!enc){enc=new VideoEncoder({output:c=>{const b=new Uint8Array(c.byteLength);c.copyTo(b);chunks.push(b)},error:e=>err=String(e)});const c={codec:'avc1.640034',width:W,height:H,framerate:30,bitrate:H>1200?26e6:14e6,bitrateMode:'variable',avc:{format:'annexb'},hardwareAcceleration:'prefer-hardware',latencyMode:'quality'};if(!(await VideoEncoder.isConfigSupported(c)).supported)throw Error('H.264 encoder unavailable');enc.configure(c)}
 },
 async frames(k0,m){
  for(let i=0;i<m;i++,k++){time=k/fps;await draw(1/fps);const f=new VideoFrame(out,{timestamp:Math.round(k*1e6/30)});enc.encode(f,{keyFrame:k%60===0});f.close();while(enc.encodeQueueSize>4)await new Promise(r=>setTimeout(r,2));if(err)throw Error(err)}
  if(k>=Math.round(shot.secs*fps)){await enc.flush();held=new OffscreenCanvas(W,H);held.getContext('2d').drawImage(out,0,0)}
  const n=chunks.reduce((a,b)=>a+b.length,0),b=new Uint8Array(n);let p=0;for(const c of chunks){b.set(c,p);p+=c.length}chunks=[];return to64(b)
 },
 async still(t){const n=Math.max(1,Math.round(t*30));for(let i=Math.round(time*30);i<n-1;i++){time=i/30;const f=shot.fn.before;if(f)await f(time/shot.secs,time,api);await show.advance((shot.pace??1)/30);for(const j of shot.watch??[]){const q=hall.info(j),l=trails.get(j)??[];l.push([q[0],q[1],q[2],q[3],q[4],q[5],show.shown,q[6]],[q[0],q[1],q[2],q[3],q[4],q[5],show.shown,q[6]]);trails.set(j,l)}}time=t;const h=held;held=null;await draw(1/30);held=h;const b=await out.convertToBlob({type:'image/jpeg',quality:.92});return to64(new Uint8Array(await b.arrayBuffer()))}
}
