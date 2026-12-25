// Film part about the image sensors of the cameras: runs inside TaniWorld (?bench&fixed), paints every sensor picture for its exact time.
import {camera,lensPreset,imagerRig} from '/src/data.js'
import {IMAGERS,sizes,reach} from '/src/imagers.js'
import {LOOK_PRESETS,cameraSettings} from '/src/camera-look.js'
import {withImager} from '/src/imager-compare.js'
let W=2560,H=1440,fps=60,u=1,out,g,shot=null,k=0,time=0,enc=null,err=null,chunks=[],S={}
const mint='#5ff0d0',grey='#b9c7cc',canv=new Map(),pics={}
const mix=(a,b,t)=>a+(b-a)*t,clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),ease=t=>{t=clamp(t);return t*t*(3-2*t)}
const font=(w,px)=>w+' '+Math.round(px*u)+"px 'Segoe UI Variable Display','Segoe UI',sans-serif"
const text=(s,x,y,px,{c='#f4f8f8',w=500,align='left',spacing=0}={})=>{g.save();g.font=font(w,px);g.letterSpacing=spacing*u+'px';g.fillStyle=c;g.textAlign=align;g.fillText(s,x*u,y*u);const m=g.measureText(s).width/u;g.restore();return m}
const box=(x,y,w,h,r,c)=>{g.save();g.fillStyle=c;g.beginPath();g.roundRect(x*u,y*u,w*u,h*u,r*u);g.fill();g.restore()}
// paints camera c and returns its canvas; one update of the world per picture is enough
let fresh=true
const paint=c=>{let e=canv.get(c.name);if(!e||e.canvas.width!==c.width||e.canvas.height!==c.height){const q=new OffscreenCanvas(c.width,c.height);e=q.getContext('2d',{alpha:false});canv.set(c.name,e)}lab.paint(c,e,fresh);fresh=false;return e.canvas}
// the same without a copy, for very large pictures: draw(p) puts parts of the picture into the film at once
const view=(c,use)=>{lab.paint(c,{drawImage:(src,ox,oy)=>use({src,ox,oy,width:c.width,height:c.height})},fresh);fresh=false}
// part of a picture into a place of the film, with round corners; like object-fit: cover
const put=(src,x,y,w,h,{r=14,part=null,sharp=false,clip=null}={})=>{g.save();g.beginPath();g.roundRect(x*u,y*u,w*u,h*u,r*u);g.clip();if(clip){g.beginPath();g.rect(clip[0]*u,clip[1]*u,clip[2]*u,clip[3]*u);g.clip()}let a=part;if(!a){const s=Math.max(w/src.width,h/src.height),pw=w/s,ph=h/s;a=[(src.width-pw)/2,(src.height-ph)/2,pw,ph]}g.imageSmoothingEnabled=!sharp;g.imageSmoothingQuality='high';g.drawImage(src.src??src,a[0]+(src.ox??0),a[1]+(src.oy??0),a[2],a[3],x*u,y*u,w*u,h*u);g.restore()}
// what a window of deg degrees around the point (yaw, pitch in degrees from the axis) covers in the picture of camera c
const window8=(c,deg,ratio,at=[0,null])=>{const f=c.width/(2*Math.tan(c.fov*Math.PI/360)),w=2*f*Math.tan(deg*Math.PI/360),h=w*ratio,x=c.width/2+Math.tan(at[0]*Math.PI/180)*f,y=c.height/2-Math.tan((at[1]??-c.pitch)*Math.PI/180)*f;return [x-w/2,y-h/2,w,h]}
const make=(name,preset,o={})=>{const {led,...rest}=o,c=withImager({...camera(name),...lensPreset,...rest,...(led===false?{}:{})},preset,lensPreset);if(rest.width){c.width=rest.width;c.height=rest.height}const {limited,...q}=cameraSettings({preset,led},c);Object.assign(c,q);if(preset==='off')delete c.look;return c}
const half=(preset,k=2)=>{const {width,height}=sizes(IMAGERS[preset]).find(s=>s.k===k);return {width,height}}
const frame=(x,y,w,h,c=mint,t=3)=>{g.save();g.strokeStyle=c;g.lineWidth=t*u;g.beginPath();g.roundRect(x*u,y*u,w*u,h*u,12*u);g.stroke();g.restore()}
// the picture of the program itself (shot.main: the window has the size of the film)
const main=()=>{lab.render();return document.getElementById('world')}
const api={text,box,put,paint,view,main,make,half,window8,frame,mix,clamp,ease,mint,grey,IMAGERS,LOOK_PRESETS,sizes,reach,imagerRig,pics,get g(){return g},get u(){return u},get S(){return S}}
const fn=s=>typeof s==='string'?(0,eval)('('+s+')'):s
function captions(){const s=shot,a=ease((time-.2)/.5)*ease((s.secs-.15-time)/.4);if(a<=0||!s.title)return;g.save();g.globalAlpha=a;if(s.top)g.translate(0,-1150*u);text((s.chapter??'Imagers').toUpperCase(),110,1256,24,{c:mint,w:650,spacing:4});text(s.title,108,1320,58,{w:600,spacing:-.6});if(s.note)text(s.note,110,1374,31,{c:grey});g.restore()}
async function draw(){if(shot.every&&k%shot.every&&k>0)return;fresh=true;g.fillStyle='#05090b';g.fillRect(0,0,W,H);g.save();const a=ease(time/.35)*ease((shot.secs-time)/.35);await shot.fn.draw(time/shot.secs,time,api);g.restore();if(a<1){g.fillStyle='rgba(5,9,11,'+(1-a)+')';g.fillRect(0,0,W,H)}captions()}
const step=n=>{for(let i=0;i<n;i++){const f=shot.pace??1;S.acc=(S.acc??0)+f*60/fps;const m=Math.floor(S.acc);if(m>0){lab.advance(m);S.acc-=m}}}
const b64=b=>{let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode(...b.subarray(i,i+32768));return btoa(s)}
globalThis.film={
 init(w,h,f){W=w;H=h;fps=f;u=w/2560;out=new OffscreenCanvas(W,H);g=out.getContext('2d',{alpha:false})},
 async picture(n,b){pics[n]=await createImageBitmap(await (await fetch('data:image/png;base64,'+b)).blob())},
 async start(s){
  shot={...s,fn:{draw:fn(s.draw),begin:s.begin&&fn(s.begin)}};k=0;time=0;S={};canv.clear();lab.setMode(1);lab.reset(s.zone??0,s.cfg??undefined);await new Promise(r=>setTimeout(r,2500));lab.configure({photo:true,...s.weather},s.drone);lab.view.resetOptics();if(s.view)lab.chooseView(s.view)
  if(s.untilStop){for(let n=0;n<240;n++){lab.advance(20);if(lab.state.ego.v<.1&&lab.state.time>4)break}lab.advance(s.after??0)}else lab.advance(s.warm??200)
  lab.render();await new Promise(r=>setTimeout(r,s.load??5000));lab.render();await shot.fn.begin?.(api)
  if(!enc){enc=new VideoEncoder({output:c=>{const b=new Uint8Array(c.byteLength);c.copyTo(b);chunks.push(b)},error:e=>err=String(e)});const c={codec:'avc1.640034',width:W,height:H,framerate:30,bitrate:H>1200?26e6:14e6,bitrateMode:'variable',avc:{format:'annexb'},hardwareAcceleration:'prefer-hardware',latencyMode:'quality'};if(!(await VideoEncoder.isConfigSupported(c)).supported)throw Error('H.264 encoder unavailable');enc.configure(c)}
  return {time:lab.state.time,v:lab.state.ego.v}
 },
 async frames(k0,m){
  for(let i=0;i<m;i++,k++){time=k/fps;step(1);await draw();const f=new VideoFrame(out,{timestamp:Math.round(k*1e6/30)});enc.encode(f,{keyFrame:k%60===0});f.close();while(enc.encodeQueueSize>4)await new Promise(r=>setTimeout(r,2));if(err)throw Error(err)}
  if(k>=Math.round(shot.secs*fps))await enc.flush();const n=chunks.reduce((a,b)=>a+b.length,0),b=new Uint8Array(n);let p=0;for(const c of chunks){b.set(c,p);p+=c.length}chunks=[];return b64(b)
 },
 async still(t){step(Math.max(0,Math.round((t-time)*fps)));time=t;await draw();const b=await out.convertToBlob({type:'image/jpeg',quality:.92});return b64(new Uint8Array(await b.arrayBuffer()))}
}
