// Runs inside agent.html?view (agent-film.mjs): draws the film about the agent server. Every number comes from film.json,
// which holds results of real runs; every 3D picture is a run that is repeated here from its own commands.
import {makeView,skies,droneDefault} from '/src/view.js'
import {openCase,begin,repeat} from '/src/agent-run.js'
import {SHOTS} from '/tools/agent-film-shots.js'
const mint='#62f1d0',white='#f6faf9',grey='#c3d0d4',soft='#93a1a9',red='#ff6a55',amber='#f2b04c',blue='#5aa2f5',good='#4cc38a'
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),ease=x=>{x=clamp(x);return x*x*(3-2*x)},mix=(a,b,t)=>a+(b-a)*t
let W,H,u,out,g,enc,chunks=[],err,shot,k,fps,time,held,data={},v,canvas
const to64=b=>{let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode(...b.subarray(i,i+32768));return btoa(s)}
const face="'Segoe UI Variable Display','Segoe UI',sans-serif",mono="Consolas,'Cascadia Mono',monospace",font=(w,px,f=face)=>w+' '+Math.round(px*u)+'px '+f
// all lengths are those of a picture 1920 wide
const text=(s,x,y,px,{c=white,w=500,align='left',a=1,spacing=0,fit=0,code=false,halo=false}={})=>{g.save();g.globalAlpha*=a;let q=px;g.font=font(w,q,code?mono:face);if(fit){const m=g.measureText(s).width/u;if(m>fit)g.font=font(w,q*=fit/m,code?mono:face)}g.letterSpacing=spacing*u+'px';g.fillStyle=c;g.textAlign=align;if(halo){g.shadowColor='rgba(0,0,0,.7)';g.shadowBlur=10*u}g.fillText(s,x*u,y*u);const m=g.measureText(s).width/u;g.restore();return m}
const width=(s,px,w=500,code=false)=>{g.save();g.font=font(w,px,code?mono:face);const m=g.measureText(s).width/u;g.restore();return m}
const wrap=(s,px,max,w=500,code=false)=>{const o=[];for(const p of String(s).split('\n')){let l='';for(const t of p.split(code?/(?<=[ ,])/:/(?<= )/)){if(l&&width(l+t,px,w,code)>max){o.push(l.trimEnd());l='';}l+=t}o.push(l)}return o}
const para=(s,x,y,px,max,o={})=>{const l=wrap(s,px,max,o.w,o.code);l.forEach((t,i)=>text(t,x,y+i*px*(o.lead??1.4),px,o));return l.length*px*(o.lead??1.4)}
const box=(x,y,w,h,r=14,c='rgba(12,19,23,.9)',stroke,lw=1.5)=>{g.save();g.fillStyle=c;g.beginPath();g.roundRect(x*u,y*u,w*u,h*u,r*u);g.fill();if(stroke){g.strokeStyle=stroke;g.lineWidth=lw*u;g.stroke()}g.restore()}
const line=(p,c,lw,dash)=>{g.save();g.strokeStyle=c;g.lineWidth=lw*u;g.lineJoin='round';g.lineCap='round';if(dash)g.setLineDash(dash.map(q=>q*u));g.beginPath();p.forEach(([x,y],i)=>i?g.lineTo(x*u,y*u):g.moveTo(x*u,y*u));g.stroke();g.restore()}
const dot=(x,y,r,c)=>{g.save();g.fillStyle=c;g.beginPath();g.arc(x*u,y*u,r*u,0,7);g.fill();g.restore()}
const upto=(p,q)=>{const n=(p.length-1)*clamp(q),i=Math.floor(n),o=p.slice(0,i+1);if(i<p.length-1)o.push([mix(p[i][0],p[i+1][0],n-i),mix(p[i][1],p[i+1][1],n-i)]);return o}
const tag=(s,x,y,{c=white,px=25,align='left',a=1}={})=>{g.save();g.globalAlpha*=a;const w=width(s,px,600)+32,X=align==='right'?x-w:align==='center'?x-w/2:x;box(X,y,w,px*1.75,11,'rgba(5,10,13,.86)');text(s,X+16,y+px*1.2,px,{c,w:600});g.restore();return w}
const picture=(b,x,y,w,h,{r=0,a=1,clip=[0,1],at=[.5,.5],zoom=1}={})=>{if(!b)return;const q=Math.max(w/b.width,h/b.height)*zoom,sw=w/q,sh=h/q,sx=clamp(at[0]*b.width-sw/2,0,b.width-sw),sy=clamp(at[1]*b.height-sh/2,0,b.height-sh);g.save();g.globalAlpha*=a;g.beginPath();g.roundRect(x*u,y*u,w*u,h*u,r*u);g.clip();g.beginPath();g.rect((x+w*clip[0])*u,y*u,w*(clip[1]-clip[0])*u,h*u);g.clip();g.imageSmoothingQuality='high';g.drawImage(b,sx,sy,sw,sh,x*u,y*u,w*u,h*u);g.restore()}
// a tool call as an agent sees it: the question is typed, the answer comes
const terminal=(x,y,w,h,ask,answer,t,{px=23,speed=46,wait=.5,title='agent',hot=[]}={})=>{
 box(x,y,w,h,14,'rgba(7,12,15,.94)','rgba(255,255,255,.13)');for(const [i,c] of ['#ff6a55','#f2b04c','#4cc38a'].entries())dot(x+24+i*22,y+25,6,c);text(title,x+w/2,y+32,19,{c:soft,align:'center'})
 const typed=ask.slice(0,Math.floor(Math.max(0,t)*speed)),l=wrap('› '+typed,px,w-48,500,true);let Y=y+78;for(const s of l){text(s,x+24,Y,px,{code:true,c:mint});Y+=px*1.38}
 const done=ask.length/speed+wait;if(t>=done){Y+=10;const rows=wrap(answer,px,w-48,500,true),n=Math.floor((t-done)*26);for(const s of rows.slice(0,n)){if(Y>y+h-16)break;text(s,x+24,Y,px,{code:true,c:hot.some(q=>s.includes(q))?amber:white});Y+=px*1.38}}else if(t*speed<ask.length&&Math.floor(t*2.4)%2===0){const s=l.at(-1);g.save();g.fillStyle=mint;g.fillRect((x+24+width(s,px,500,true)+3)*u,(Y-px*1.38-px*.78)*u,px*.5*u,px*u);g.restore()}
 return done
}
// ---- 3D: one view, many runs
const runs=new Map();let site='',size=''
async function world(name){
 if(runs.has(name))return runs.get(name);const r=await (await fetch('/data/'+name+'.json')).json(),fresh=()=>r.model?openCase(structuredClone(r.model),r.seed??1):begin(r.o),it={r,sim:fresh(),fresh,length:r.commands.length/60};runs.set(name,it);return it
}
/** The picture of a run at a moment, w x h as in the film. */
async function scene(name,t,{w=1920,h=1080,view='drone',drone={},hour=13}={}){
 const it=await world(name),n=clamp(Math.round(t*60),0,it.r.commands.length);if(n<it.sim.tick)it.sim=it.fresh();const place=it.r.o?name:JSON.stringify(it.r.model.map?.kind==='custom'?name:'ring');if(site!==place){await v.prepareSite(it.sim);site=place}repeat(it.sim,it.r.commands,n)
 const cw=Math.round(w*u),ch=Math.round(h*u);if(size!==cw+'x'+ch){size=cw+'x'+ch;canvas.style.width=cw+'px';canvas.style.height=ch+'px';v.resize()}
 const look={...skies,hour},cam={...droneDefault,...drone};v.update(it.sim,look);v.show(it.sim,look,view,cam);await v.actors.ready();v.show(it.sim,look,view,cam);return createImageBitmap(canvas)
}
const images={},image=async f=>images[f]??=await createImageBitmap(await (await fetch('/data/'+f)).blob())
const api={text,width,wrap,para,box,line,dot,upto,tag,picture,terminal,scene,world,image,ease,mix,clamp,mint,white,grey,soft,red,amber,blue,good,get data(){return data},get g(){return g},get u(){return u},keep:{}}
async function draw(){
 const s=shot,t=time;g.fillStyle='#070c0f';g.fillRect(0,0,W,H);g.save();await s.draw(t,api,s.secs);g.restore()
 const a=ease((t-.2)/.5)*ease((s.secs-.1-t)/.35);if(s.title&&a>0){g.save();g.globalAlpha=a;if(s.over){const q=g.createLinearGradient(0,H*.72,0,H);q.addColorStop(0,'rgba(4,8,10,0)');q.addColorStop(1,'rgba(4,8,10,.9)');g.fillStyle=q;g.fillRect(0,H*.72,W,H*.28)}if(s.chapter)text(s.chapter,84,s.over?930:84,21,{c:mint,w:650});text(s.title,82,s.over?985:134,43,{w:620,spacing:-.4,fit:1750});if(s.note)text(s.note,84,s.over?1028:174,25,{c:grey,fit:1750});g.restore()}
 const cut=s.fade??.35;if(cut&&t<cut&&held){g.save();g.globalAlpha=1-ease(t/cut);g.drawImage(held,0,0);g.restore()}
 const dark=s.fadeIn&&t<s.fadeIn?1-ease(t/s.fadeIn):s.fadeOut&&s.secs-t<s.fadeOut?1-ease((s.secs-t)/s.fadeOut):0;if(dark){g.fillStyle='rgba(0,0,0,'+dark+')';g.fillRect(0,0,W,H)}
}
globalThis.film={
 async init(w,h,f,d){W=w;H=h;u=W/1920;fps=f;data=d;out=new OffscreenCanvas(W,H);g=out.getContext('2d',{alpha:false});canvas=document.createElement('canvas');canvas.style.cssText='position:fixed;left:0;top:0;width:'+W+'px;height:'+H+'px';document.body.replaceChildren(canvas);v=await makeView(canvas);v.resize('Ultra');return SHOTS.map(s=>({id:s.id,secs:s.secs,level:s.level??.6,build:!!s.build}))},
 async start(id){shot=SHOTS.find(s=>s.id===id);k=0;time=0;api.keep={}
  if(!enc){enc=new VideoEncoder({output:c=>{const b=new Uint8Array(c.byteLength);c.copyTo(b);chunks.push(b)},error:e=>err=String(e)});const c={codec:'avc1.640033',width:W,height:H,framerate:fps,bitrate:18e6,bitrateMode:'variable',avc:{format:'annexb'},hardwareAcceleration:'prefer-hardware',latencyMode:'quality'};if(!(await VideoEncoder.isConfigSupported(c)).supported)c.hardwareAcceleration='no-preference';enc.configure(c)}},
 async frames(m){for(let i=0;i<m;i++,k++){time=k/fps;await draw();const f=new VideoFrame(out,{timestamp:Math.round(k*1e6/fps)});enc.encode(f,{keyFrame:k%60===0});f.close();while(enc.encodeQueueSize>4)await new Promise(r=>setTimeout(r,2));if(err)throw Error(err)}
  if(k>=Math.round(shot.secs*fps)){await enc.flush();held=new OffscreenCanvas(W,H);held.getContext('2d').drawImage(out,0,0)}const n=chunks.reduce((a,b)=>a+b.length,0),b=new Uint8Array(n);let p=0;for(const c of chunks){b.set(c,p);p+=c.length}chunks=[];return to64(b)},
 async still(t){time=t;held=null;await draw();return to64(new Uint8Array(await (await out.convertToBlob({type:'image/jpeg',quality:.9})).arrayBuffer()))}
}
