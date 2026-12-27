// Camera converter: runs a video through the engine, picture by picture. Used by the page, by the proofs and by the film, so all three show the same thing.
import {converter} from './convert-gpu.js'
import {flow} from './convert-flow.js'
import * as P from './convert-setup.js'
import * as C from './convert-core.js'
import {noiseSamples,noiseTable,edgeSamples,sharpnessOf} from './convert-source.js'
export function runner(gl){
 const e=converter(gl),F=flow(e);let cam=null,video=null,slots=[null,null],ring=[null,null,null],level=null,last=null
 const forget=()=>{slots=[null,null];ring=[null,null,null];last=null}
 // cameras: result of source() and target() in convert-setup.js
 function set(src,dst,v=video){const pair=P.pair(src,dst);if(!cam||v!==video||JSON.stringify([src.width,src.height,src.curve,src.contrast,src.corner])!==JSON.stringify([cam.src.width,cam.src.height,cam.src.curve,cam.src.contrast,cam.src.corner]))forget();cam=pair;video=v;e.use(cam);return cam}
 async function fetch_(i,slot){if(slots[slot]===i)return;const im=await video.get(i);if(im.rgba)e.load(im.rgba,slot);else e.load(im,slot);slots[slot]=i;if(ring[i%3]!==i){F.remember(i%3);ring[i%3]=i}}
 // picture k of the target camera. scale: 1 full size, 2 half size ... for a quick look
 async function picture(k,{scale=1,exposure=null,smooth=false,noise=true,movement=true,seed=1,tone={},step=1}={}){
  const S=cam.src,D=cam.dst,at=C.timing(S,D,k*step,video.count),i=at.frame,t0=performance.now()
  let now=slots.indexOf(i);if(now<0)now=slots[0]===null?0:slots[1]===null?1:slots[0]<slots[1]?0:1;const next=1-now
  if(movement&&video.count>1){if(i>0&&ring[(i-1)%3]!==i-1)await fetch_(i-1,next);await fetch_(i,now);if(i+1<video.count)await fetch_(i+1,next)}else await fetch_(i,now)
  e.use(cam);const q=meter(now),mean=smooth&&level&&last!==null&&Math.abs(k-last)<=2?level+(q.mean-level)*Math.min(1,step/D.fps/.25):q.mean;level=mean;last=k
  const shot=exposure?P.fixed(cam,exposure):P.shoot(cam,{mean});let moving=false;if(movement&&video.count>1)moving=F.measure(i%3,i+1<video.count?(i+1)%3:null,i>0?(i-1)%3:null)
  e.use(P.exposed(cam,shot));e.convert({...shot,frame:k,shift:at.time*S.fps-i,flow:moving,scale},{noise,seed,from:now});e.develop({white:shot.white,...tone});return {k,source:i,time:at.time,shift:at.time*S.fps-i,shot,mean:q.mean,clipped:q.clipped,histogram:q.histogram,ms:performance.now()-t0,slot:now}
 }
 // brightness of the video in light: mean, share burnt out, how often each brightness occurs (32 steps of the root)
 function meter(slot){const m=e.meter(slot),n=m.data.length/4,h=new Float32Array(32);let s=0,c=0;for(let i=0;i<n;i++){const y=.2126*m.data[4*i]+.7152*m.data[4*i+1]+.0722*m.data[4*i+2];s+=y;c+=m.data[4*i+3];h[Math.min(31,Math.floor(Math.sqrt(Math.max(0,y))*32))]+=1/n}return {mean:Math.max(1e-4,s/n),clipped:c/n,histogram:h}}
 // sharpness and noise of the video, from some pictures spread over it and nine parts of each
 async function study(src,{pictures=5,part=320}={}){
  const cam0=cam,v=video,noise=[],edges=[];e.use(P.pair(src,cam?.dst??P.target({px:[1920,1280],pitch:3,well:84000,read:1.5,db:120})));const W=src.width,H=src.height,a=Math.min(part,Math.floor(W/3)),b=Math.min(part,Math.floor(H/3));
  for(let p=0;p<pictures;p++){const i=Math.floor((p+.5)/pictures*v.count),im=await v.get(i);e.load(im.rgba??im,0);for(let y=0;y<3;y++)for(let x=0;x<3;x++){const X=Math.floor((W-a)*x/2),Y=Math.floor((H-b)*y/2),d=e.region('light',X,Y,a,b);noiseSamples(d,a,b,noise);edgeSamples(d,a,b,edges,Math.hypot(X+a/2-W/2,Y+b/2-H/2)/Math.hypot(W/2,H/2))}}
  const plain=P.noiseOfVideo({...src,noise8:0}),n=noiseTable(noise,plain.map(x=>x*.5)),s=sharpnessOf(edges);forget();if(cam0){cam=cam0;e.use(cam)}return {noise:n.table,common:n.common,sharp:s,blocks:noise.length}
 }
 // how good this conversion is, in shares from 0 to 1 and plain numbers
 function certificate(r){
  const c=P.certify(cam,r.shot,{clipped:r.clipped}),S=cam.src,D=cam.dst,w=r.shot.white[Math.min(1,r.shot.white.length-1)],map=cam.map,mid=map.data[4*Math.floor(map.n*.35)+2],g=e.noiseLeft(Math.max(0,cam.spreads[0]*mid*mid-cam.spreads[2]));let quiet=0;for(let i=0;i<32;i++){const x=((i+.5)/32)**2,n=S.noise(x)*g*w,t=Math.sqrt(C.hdrVariance(r.shot.captures,x*w,{prnu:D.prnu}));if(n<=t)quiet+=r.histogram[i]}
  return {...c,noise:quiet,blur:S.t>0?Math.min(1,r.shot.t/S.t):1,colour:cam.colour.guess,chip:cam.colour.mean,pictures:Math.min(1,S.fps/D.fps)}
 }
 return {gl,e,F,set,picture,study,certificate,forget,get cam(){return cam},get video(){return video}}
}
