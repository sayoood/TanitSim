// Runs inside the empty test page (convert-film.mjs): draws the pictures of the film about the camera converter. Everything that is shown is calculated here by the same engine as in camera.html.
import {runner} from '/src/convert-run.js'
import {openVideo} from '/src/convert-video.js'
import * as P from '/src/convert-setup.js'
import * as M from '/src/convert-imagers.js'
import * as C from '/src/convert-core.js'
import {PATTERNS} from '/src/convert-colour.js'
const mint='#65f1d2',white='#f6faf9',grey='#c3d0d4',soft='#93a1a9',red='#ff6a55',amber='#f2b04c',blue='#5aa2f5'
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),ease=x=>{x=clamp(x);return x*x*(3-2*x)},mix=(a,b,t)=>a+(b-a)*t
let W,H,u,out,g,enc,chunks=[],err,shot,k,fps,time,held,data={}
const to64=b=>{let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode(...b.subarray(i,i+32768));return btoa(s)}
const face="'Segoe UI Variable Display','Segoe UI',sans-serif",font=(w,px)=>w+' '+Math.round(px*u)+'px '+face
const text=(s,x,y,px,{c=white,w=500,align='left',a=1,spacing=0,fit=0,halo=true}={})=>{g.save();g.globalAlpha*=a;let q=px;g.font=font(w,q);if(fit){const m=g.measureText(s).width/u;if(m>fit)g.font=font(w,q*=fit/m)}g.letterSpacing=spacing*u+'px';g.fillStyle=c;g.textAlign=align;if(halo){g.shadowColor='rgba(0,0,0,.55)';g.shadowBlur=9*u}g.fillText(s,x*u,y*u);const m=g.measureText(s).width/u;g.restore();return m}
const box=(x,y,w,h,r=16,c='rgba(7,13,17,.78)',stroke)=>{g.save();g.fillStyle=c;g.beginPath();g.roundRect(x*u,y*u,w*u,h*u,r*u);g.fill();if(stroke){g.strokeStyle=stroke;g.lineWidth=2.5*u;g.stroke()}g.restore()}
const line=(p,c,lw,dash)=>{g.save();g.strokeStyle=c;g.lineWidth=lw*u;g.lineJoin='round';g.lineCap='round';if(dash)g.setLineDash(dash.map(q=>q*u));g.beginPath();p.forEach(([x,y],i)=>i?g.lineTo(x*u,y*u):g.moveTo(x*u,y*u));g.stroke();g.restore()}
const dot=(x,y,r,c)=>{g.save();g.fillStyle=c;g.beginPath();g.arc(x*u,y*u,r*u,0,7);g.fill();g.restore()}
const upto=(p,k)=>{const n=(p.length-1)*clamp(k),i=Math.floor(n),q=p.slice(0,i+1);if(i<p.length-1)q.push([mix(p[i][0],p[i+1][0],n-i),mix(p[i][1],p[i+1][1],n-i)]);return q}
// a small sign on a picture
const tag=(s,x,y,{c=white,px=34,align='left',a=1}={})=>{g.save();g.globalAlpha*=a;g.font=font(600,px);const w=g.measureText(s).width/u+44;box(align==='right'?x-w:align==='center'?x-w/2:x,y,w,px*1.75,14,'rgba(5,10,13,.82)');text(s,align==='right'?x-22:align==='center'?x:x+22,y+px*1.2,px,{c,w:600,align});g.restore();return w}
// picture b into a frame. at: middle of the part that is shown (0..1), zoom 1 = fills the frame. clip: only this part of the frame, 0..1 from left to right
const place=(b,x,y,w,h,{zoom=1,at=[.5,.5],r=0,a=1,clip=[0,1],smooth=true}={})=>{if(!b)return null;const k=Math.max(w/b.width,h/b.height)*zoom,sw=w/k,sh=h/k,sx=clamp(at[0]*b.width-sw/2,0,b.width-sw),sy=clamp(at[1]*b.height-sh/2,0,b.height-sh);g.save();g.globalAlpha*=a;if(r){g.beginPath();g.roundRect(x*u,y*u,w*u,h*u,r*u);g.clip()}g.beginPath();g.rect((x+w*clip[0])*u,y*u,w*(clip[1]-clip[0])*u,h*u);g.clip();g.imageSmoothingEnabled=smooth;g.imageSmoothingQuality='high';g.drawImage(b,sx,sy,sw,sh,x*u,y*u,w*u,h*u);g.restore();return {k,sx,sy,sw,sh,X:q=>x+(q-sx)*k,Y:q=>y+(q-sy)*k}}

// ---- the converter
const R=runner(new OffscreenCanvas(64,64).getContext('webgl2')),drives={},keep=new Map()
async function drive(name,handed){return drives[name+(handed?' handed':'')]??=await(async()=>{const q=await (await fetch(`/data/${name}/drive.json`)).json(),video=await openVideo(await (await fetch(`/data/${name}/a.mp4`)).blob()),src={...M.SOURCES[q.src.key],width:q.src.width,height:q.src.height,fps:q.fps,t:q.src.t},S=P.source(src),D=P.target(M.targetOf(M.IMAGERS[q.dst.key],{lens:q.dst.lens,hfov:q.dst.hfov}));R.set(S,D,video);const s=await R.study(S,handed?{seam:null}:{}),N=P.source({...src,...(s.sharp?{sigma:s.sharp.sigma,edge:s.sharp.edge}:{}),noiseCommon:s.common,seam:s.seam});N.noiseTable=s.noise;return {name,q,video,N,study:s}})()}
const bitmap=(d,w,h)=>createImageBitmap(new ImageData(new Uint8ClampedArray(d.buffer,d.byteOffset,d.byteLength),w,h)),solid=d=>{for(let i=3;i<d.length;i+=4)d[i]=255;return d}
// what: list of pictures wanted: video (whole), same (through the lens of the target), out (converted), direct (what the camera itself took), mosaic (raw, coloured), raw (numbers)
async function make(name,k,{to={},what=['out'],exposure=null,from={},handed=false,...o}={}){
 const d=await drive(name,handed),key=d.q.dst.key,T=P.target({...M.targetOf(M.IMAGERS[to.key??key],{lens:d.q.dst.lens,...to}),...(to.hfov?{hfov:to.hfov}:to.lens?{}:{hfov:d.q.dst.hfov})});let N=d.N;if(Object.keys(from).length){N=P.source({...d.N,...from,f:undefined,fall:undefined});if(!from.noise8)N.noiseTable=d.N.noiseTable}
 R.set(N,T,d.video);const r=await R.picture(k,{exposure,...o}),tone={...P.toneOf(r.toned),...(o.tone??{})};R.e.develop({white:r.shot.white,...tone});R.e.same();const res={r,tone,W:T.width,H:T.height,certificate:R.certificate(r),target:T,cells:R.cam.cells,white:r.shot.white},grab=async n=>{const p=R.e.read(n);return bitmap(solid(p.data),p.width,p.height)}
 for(const w of what)if(w==='out'||w==='same'||w==='video')res[w]=await grab(w)
 if(what.includes('mosaic')||what.includes('raw')){const q=R.e.raw(),{w,h}=R.e.size,a=new Uint8ClampedArray(w*h*4),names=R.cam.colour.names,tint={R:[255,46,30],G:[60,235,90],B:[50,110,255],Y:[255,220,40],Cy:[60,225,235],C:[245,245,245]},n=T.knees.at(-1)[1],chip=R.e.read('chip','f32').data;for(let i=0;i<w*h;i++){const c=R.cam.cells[((i%w)&1)+2*((Math.floor(i/w))&1)],t=tint[names[c]]??[230,230,230],v=Math.pow(clamp(chip[4*i]/r.shot.white[c]*tone.brightness*.9),1/2.2);a[4*i]=t[0]*v;a[4*i+1]=t[1]*v;a[4*i+2]=t[2]*v;a[4*i+3]=255}res.mosaic=await bitmap(a,w,h);res.raw=q;res.rawW=w;res.top=n}
 // burnt out in the video: the light is lost, no conversion can bring it back
 if(what.includes('ruler')){const i=R.e.read('info','f32'),n=T.width*T.height;res.lost=new Uint8Array(n);for(let o=0;o<n;o++)res.lost[o]=i.data[4*o+1]>=.002}
 if(what.includes('ruler')||what.includes('resize'))what=[...what,'direct']
 if(what.includes('resize')){const S=R.cam.src,L=R.e.read(R.e.lightOf(),'f32').data,q=S.f/T.f,a=new Float32Array(T.width*T.height*4),f=T.fall;for(let y=0;y<T.height;y++)for(let x=0;x<T.width;x++){const X=x+.5-T.width/2,Y=y+.5-T.height/2,m=S.width/2+X*q-.5,n=S.height/2+Y*q-.5,i=Math.floor(m),j=Math.floor(n);if(i<0||j<0||i>S.width-2||j>S.height-2)continue;const b=m-i,c=n-j,p=4*(j*S.width+i),z=p+4*S.width,o=4*(y*T.width+x);for(let k=0;k<3;k++)a[o+k]=(L[p+k]*(1-b)+L[p+4+k]*b)*(1-c)+(L[z+k]*(1-b)+L[z+4+k]*b)*c;a[o+3]=1}R.e.convert({...r.shot,frame:k},{given:a,noise:false});R.e.develop({white:r.shot.white,...tone});res.resize=await grab('out')}
 if(what.includes('direct')){const n=T.width*T.height,L=new Float32Array(await (await fetch(`/data/${name}/b.f32`,{headers:{Range:`bytes=${k*n*12}-${(k+1)*n*12-1}`}})).arrayBuffer()),a=new Float32Array(n*4),f=T.fall;for(let i=0;i<n;i++){const x=i%T.width+.5-T.width/2,y=Math.floor(i/T.width)+.5-T.height/2,q=(x*x+y*y)*f[0],s=1+q*(f[1]+q*(f[2]+q*f[3]));a[4*i]=L[3*i]/s;a[4*i+1]=L[3*i+1]/s;a[4*i+2]=L[3*i+2]/s;a[4*i+3]=1}R.e.convert({...r.shot,frame:k},{given:a,seed:99});R.e.develop({white:r.shot.white,...tone});res.direct=await grab('out');if(what.includes('ruler')){R.e.convert({...r.shot,frame:k+5000},{given:a,seed:7});R.e.develop({white:r.shot.white,...tone});res.ruler=await grab('out')}}
 return res
}
// keeps one result per name and calculates it again only when its settings change
async function need(id,name,k,o={}){const key=JSON.stringify([name,k,o]),was=keep.get(id);if(was?.key===key)return was.v;const v=await make(name,k,o);if(was)for(const x of Object.values(was.v))if(x instanceof ImageBitmap)x.close();keep.set(id,{key,v});return v}
// difference of two pictures, enlarged, grey = the same. Places where picture m is black (never filmed) or that are burnt out in the video (lost) do not count and stay dark
async function difference(a,b,gain=6,m=a,lost){const w=a.width,h=a.height,c=new OffscreenCanvas(w,h),q=c.getContext('2d',{willReadFrequently:true});q.drawImage(a,0,0);const p=q.getImageData(0,0,w,h);q.clearRect(0,0,w,h);q.drawImage(b,0,0,w,h);const s=q.getImageData(0,0,w,h).data,d=p.data;let z=d;if(m!==a){q.drawImage(m,0,0);z=q.getImageData(0,0,w,h).data}let e=0,n=0;for(let i=0;i<d.length;i+=4){const on=z[i]+z[i+1]+z[i+2]>0&&d[i]+d[i+1]+d[i+2]>0&&!lost?.[i/4];if(on)n+=3;for(let j=0;j<3;j++){const v=on?d[i+j]-s[i+j]:0;e+=Math.abs(v);d[i+j]=on?128+gain*v:20}}const o=await createImageBitmap(p);o.mean=e/n;return o}
// numbers from a file as a grey picture
async function grey_(file,w,h,{part,gain=1,channels=1}={}){const a=new Float32Array(await (await fetch('/data/'+file)).arrayBuffer()),[x0,y0,pw,ph]=part??[0,0,w,h],o=new Uint8ClampedArray(pw*ph*4);for(let j=0;j<ph;j++)for(let i=0;i<pw;i++){const v=255*Math.pow(clamp(a[((j+y0)*w+i+x0)*channels+(channels>1?1:0)]*gain),1/2.2),p=4*(j*pw+i);o[p]=o[p+1]=o[p+2]=v;o[p+3]=255}return bitmap(o,pw,ph)}
const pictures={},picture=async f=>pictures[f]??=await createImageBitmap(await (await fetch('/data/'+f)).blob())
const api={P,M,C,R,PATTERNS,need,make,drive,difference,grey_,picture,pictures,text,box,line,dot,upto,tag,place,ease,mix,clamp,mint,white,grey,soft,red,amber,blue,keep:{},get data(){return data},get g(){return g},get u(){return u},get W(){return W},get H(){return H}}
const fn=s=>new Function('return ('+s+')')()
async function draw(){
 const s=shot,t=time/s.secs;g.fillStyle='#060b0e';g.fillRect(0,0,W,H);if(s.fn.before)await s.fn.before(t,time,api);g.save();s.fn.over?.(t,time,api);g.restore()
 const a=ease((time-.25)/.5)*ease((s.secs-.15-time)/.4);if(s.title&&a>0){g.save();g.globalAlpha=a;if(!s.plain){const q=g.createLinearGradient(0,H*.7,0,H);q.addColorStop(0,'rgba(4,8,10,0)');q.addColorStop(1,'rgba(4,8,10,.88)');g.fillStyle=q;g.fillRect(0,H*.7,W,H*.3)}if(s.chapter)text(s.chapter.toUpperCase(),110,1222,24,{c:mint,w:650,spacing:4});text(s.title,108,1290,58,{w:600,spacing:-.6,fit:2340});if(s.note)text(s.note,110,1346,32,{c:grey,fit:2340});g.restore()}
 const cut=s.fade??.4;if(cut&&time<cut&&held){g.save();g.globalAlpha=1-ease(time/cut);g.drawImage(held,0,0);g.restore()}
 const dark=s.fadeIn&&time<s.fadeIn?1-ease(time/s.fadeIn):s.fadeOut&&s.secs-time<s.fadeOut?1-ease((s.secs-time)/s.fadeOut):0;if(dark){g.fillStyle='rgba(0,0,0,'+dark+')';g.fillRect(0,0,W,H)}
}
globalThis.film={api,
 init(w,h,f,d){W=w;H=h;u=H/1440;fps=f;data=d;out=new OffscreenCanvas(W,H);g=out.getContext('2d',{alpha:false})},
 async start(s){shot={...s,fn:{}};for(const q of ['over','before'])if(typeof s[q]==='string')shot.fn[q]=fn(s[q]);k=0;time=0;api.keep={}
  if(!enc){enc=new VideoEncoder({output:c=>{const b=new Uint8Array(c.byteLength);c.copyTo(b);chunks.push(b)},error:e=>err=String(e)});const c={codec:'avc1.640034',width:W,height:H,framerate:30,bitrate:H>1200?32e6:16e6,bitrateMode:'variable',avc:{format:'annexb'},hardwareAcceleration:'prefer-hardware',latencyMode:'quality'};let ok=(await VideoEncoder.isConfigSupported(c)).supported;if(!ok){c.hardwareAcceleration='no-preference';ok=(await VideoEncoder.isConfigSupported(c)).supported}if(!ok)throw Error('H.264 encoder unavailable');enc.configure(c)}},
 // a render in parts: the last picture of the shot before, for the crossfade
 async hold(s){await this.start(s);time=(Math.round(s.secs*fps)-1)/fps;held=null;await draw();held=new OffscreenCanvas(W,H);held.getContext('2d').drawImage(out,0,0)},
 async frames(k0,m){for(let i=0;i<m;i++,k++){time=k/fps;await draw();const f=new VideoFrame(out,{timestamp:Math.round(k*1e6/30)});enc.encode(f,{keyFrame:k%60===0});f.close();while(enc.encodeQueueSize>4)await new Promise(r=>setTimeout(r,2));if(err)throw Error(err)}
  if(k>=Math.round(shot.secs*fps)){await enc.flush();held=new OffscreenCanvas(W,H);held.getContext('2d').drawImage(out,0,0)}const n=chunks.reduce((a,b)=>a+b.length,0),b=new Uint8Array(n);let p=0;for(const c of chunks){b.set(c,p);p+=c.length}chunks=[];return to64(b)},
 async still(t){time=t;held=null;await draw();return to64(new Uint8Array(await (await out.convertToBlob({type:'image/jpeg',quality:.92})).arrayBuffer()))}
}
