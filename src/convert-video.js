// Camera converter: the source video. MP4 / MOV through the decoder of the browser (WebCodecs) with exact picture numbers and the untouched brightness and colour planes; everything else through a hidden <video>.
import {readMp4} from './convert-mp4.js'
const matrixOf=(m,h)=>/2020/.test(m??'')?'bt2020':/170m|470|601/.test(m??'')?'bt601':m?'bt709':h<720?'bt601':'bt709'
export async function openVideo(file,{plain=false}={}){
 let mp4=null,why='';if(!plain&&globalThis.VideoDecoder)try{mp4=await readMp4(file)}catch(e){why=e.message}else why='This browser has no WebCodecs.'
 if(mp4?.rotation&&mp4.rotation!==180)why='The picture is stored turned by '+mp4.rotation+'°.';else if(mp4){const config={codec:mp4.codec,codedWidth:mp4.width,codedHeight:mp4.height,...(mp4.description?{description:mp4.description}:{})};let ok=false;try{ok=(await VideoDecoder.isConfigSupported(config)).supported}catch{}if(ok)return exact(mp4,config);why='The browser cannot decode '+mp4.codec+' exactly.'}
 return plainVideo(file,why,mp4)
}
// pictures by number, in the order in which they are shown
function exact(m,config){
 const {samples:S,order}=m,held=new Map(),waiting=new Map();let dec=null,next=0,failed=null,busy=Promise.resolve(),lowest=0
 const drop=keep=>{for(const [k,f] of held)if(!keep(k)){f.close?.();held.delete(k)}}
 // a decoder has only few pictures of its own: every one is copied out and closed at once
 const start=i=>{if(dec&&dec.state!=='closed')dec.close();failed=null;next=i;dec=new VideoDecoder({error:e=>{failed=e;for(const w of waiting.values())w.reject(e);waiting.clear()},output:async f=>{const k=f.timestamp;if(k<lowest){f.close();return}const p=planes(f,m).finally(()=>f.close());held.set(k,p);waiting.get(k)?.resolve();waiting.delete(k)}});dec.configure(config)}
 async function get_(k){
  k=Math.max(0,Math.min(m.count-1,k));if(!held.has(k)){
   const target=order[k];// start at a key picture that is also shown before this one: phones store pictures that are shown before the key picture they follow in the file, and a decoder that starts there leaves them out
   let key=target;while(key>0&&!(S[key].key&&S[key].show<=k))key--;const goOn=dec&&dec.state==='configured'&&!failed&&next<=target+1&&(next>key||next===key)&&next>0;lowest=k-3;if(!goOn||[...held.keys()].some(q=>q>k+40))start(key)
   const got=new Promise((resolve,reject)=>waiting.set(k,{resolve,reject}));got.catch(()=>{})
   while(!held.has(k)&&!failed){if(next>target+90)throw Error('The decoder left out picture '+k+'.');if(next<S.length&&dec.decodeQueueSize<6){const i=next++,s=S[i];dec.decode(new EncodedVideoChunk({type:s.key?'key':'delta',timestamp:s.show,data:await m.read(i)}))}else if(next>=S.length){await dec.flush();start_=true;break}else await Promise.race([got,new Promise(r=>setTimeout(r,4))])}
   if(start_){start_=false;dec.close();dec=null}if(failed)throw failed;if(!held.has(k))throw Error('Picture '+k+' is missing in the file.')}
  const p=await held.get(k);drop(q=>q>=k-2);return p}
 let start_=false
 return {...m,exact:true,time:k=>S[order[k]].time,get:k=>(busy=busy.catch(()=>{}).then(()=>get_(k))),close(){if(dec&&dec.state!=='closed')dec.close();held.clear()}}
}
// a phone that hung upside down: every plane read from its end. The numbers themselves stay untouched
export function turned(p){const ten=/P10|010/.test(p.format),nv=!p.v,c=[Math.ceil(p.width/2),Math.ceil(p.height/2)],flip=(pl,w,h,q)=>{const size=q*(ten?2:1),T=size===4?Uint32Array:size===2?Uint16Array:Uint8Array,o=new T(w*h),row=w*size,line=new T(w),b=new Uint8Array(line.buffer);for(let y=0;y<h;y++){b.set(pl.data.subarray(y*pl.stride,y*pl.stride+row));line.reverse();o.set(line,(h-1-y)*w)}return {data:new Uint8Array(o.buffer),stride:row}};return {...p,y:flip(p.y,p.width,p.height,1),u:flip(p.u,...c,nv?2:1),v:p.v?flip(p.v,...c,1):null}}
async function planes(f,m){
 const w=f.codedWidth,h=f.codedHeight,r=f.visibleRect??{x:0,y:0,width:w,height:h},cs=f.colorSpace??{},full=cs.fullRange??m.colour.full??false,matrix=matrixOf(cs.matrix??m.colour.matrix,m.height),format=f.format
 if(!/^(I420|NV12|I420P10|P010|I420A)$/.test(format??'')){const c=new OffscreenCanvas(r.width,r.height),g=c.getContext('2d',{willReadFrequently:true});if(m.rotation===180){g.translate(r.width,r.height);g.rotate(Math.PI)}g.drawImage(f,0,0);return {rgba:new Uint8Array(g.getImageData(0,0,r.width,r.height).data.buffer),width:r.width,height:r.height}}
 const b=new Uint8Array(f.allocationSize()),l=await f.copyTo(b),part=i=>l[i]&&{data:b.subarray(l[i].offset),stride:l[i].stride};const o={format,width:r.width,height:r.height,y:part(0),u:part(1),v:/^I420/.test(format)?part(2):null,full,matrix};return m.rotation===180?turned(o):o
}
async function plainVideo(file,why,mp4){
 const v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='auto';const url=URL.createObjectURL(file);v.src=url;await new Promise((r,j)=>{v.onloadeddata=r;v.onerror=()=>j(Error('The browser cannot play this file.'+(why?' '+why:'')))})
 const width=v.videoWidth,height=v.videoHeight,fps=mp4?.fps??await rate(v),count=Math.max(1,Math.floor(v.duration*fps)),c=new OffscreenCanvas(width,height),g=c.getContext('2d',{willReadFrequently:true});let busy=Promise.resolve()
 const get_=async k=>{const t=Math.min(v.duration-1e-3,(k+.5)/fps);if(Math.abs(v.currentTime-t)>1e-4){v.currentTime=t;await new Promise(r=>v.onseeked=r)}g.drawImage(v,0,0);return {rgba:new Uint8Array(g.getImageData(0,0,width,height).data.buffer),width,height}}
 return {kind:'browser',exact:false,why,codec:mp4?.codec??file.type,width,height,rotation:0,colour:mp4?.colour??{},notes:mp4?.notes??{},fps,count,duration:v.duration,bitrate:file.size*8/v.duration,time:k=>k/fps,get:k=>(busy=busy.catch(()=>{}).then(()=>get_(k))),close(){URL.revokeObjectURL(url);v.src=''}}
}
// pictures per second of a file without a table: play a moment and look at the times
async function rate(v){if(!v.requestVideoFrameCallback)return 30;const t=[];await v.play().catch(()=>{});await new Promise(r=>{const end=setTimeout(r,1500),f=(_,m)=>{t.push(m.mediaTime);t.length<20?v.requestVideoFrameCallback(f):(clearTimeout(end),r())};v.requestVideoFrameCallback(f)});v.pause();const d=t.slice(1).map((x,i)=>x-t[i]).filter(x=>x>1e-4).sort((a,b)=>a-b);const f=d.length?1/d[d.length>>1]:30;return [23.976,24,25,29.97,30,50,59.94,60].reduce((a,b)=>Math.abs(b-f)<Math.abs(a-f)?b:a)}
