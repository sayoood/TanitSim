// Camera converter: runs a video through the engine, picture by picture. Used by the page, by the proofs and by the film, so all three show the same thing.
import {converter} from './convert-gpu.js'
import {flow} from './convert-flow.js'
import * as P from './convert-setup.js'
import * as C from './convert-core.js'
import {noiseSamples,noiseTable,edgeSamples,sharpnessOf,seamSamples,seamsOf} from './convert-source.js'
// the converter's judgement of itself (errors): SAFE times the measured error, at least FLOOR times the middle one. Both were set with one recorded drive (day, 1080p) and tested with two others
const SAFE=2,FLOOR=.7,SEAMS=.985,PLAIN=.03
export function runner(gl){
 const e=converter(gl),F=flow(e);let cam=null,video=null,slots=[null,null],ring=[null,null,null],level=null,bright=null,last=null
 const forget=()=>{slots=[null,null];ring=[null,null,null];last=null}
 // cameras: result of source() and target() in convert-setup.js
 function set(src,dst,v=video){const pair=P.pair(src,dst);if(!cam||v!==video||JSON.stringify([src.width,src.height,src.curve,src.contrast,src.corner,src.seam])!==JSON.stringify([cam.src.width,cam.src.height,cam.src.curve,cam.src.contrast,cam.src.corner,cam.src.seam]))forget();cam=pair;video=v;e.use(cam);return cam}
 async function fetch_(i,slot){if(slots[slot]===i)return;const im=await video.get(i);if(im.rgba)e.load(im.rgba,slot);else e.load(im,slot);slots[slot]=i;if(ring[i%3]!==i){F.remember(i%3);ring[i%3]=i}}
 // picture k of the target camera. scale: 1 full size, 2 half size ... for a quick look
 async function picture(k,{scale=1,exposure=null,smooth=false,noise=true,movement=true,seed=1,tone={},step=1}={}){
  const S=cam.src,D=cam.dst,at=C.timing(S,D,k*step,video.count),i=at.frame,t0=performance.now()
  let now=slots.indexOf(i);if(now<0)now=slots[0]===null?0:slots[1]===null?1:slots[0]<slots[1]?0:1;const next=1-now
  if(movement&&video.count>1){if(i>0&&ring[(i-1)%3]!==i-1)await fetch_(i-1,next);await fetch_(i,now);if(i+1<video.count)await fetch_(i+1,next)}else await fetch_(i,now)
  e.use(cam);const q=meter(now),slow=(v,old)=>smooth&&old&&last!==null&&Math.abs(k-last)<=2?old+(v-old)*Math.min(1,step/D.fps/.25):v,mean=slow(q.mean,level),top=slow(q.top,bright);level=mean;bright=top;last=k
  const shot=exposure?P.fixed(cam,exposure):P.shoot(cam,{mean});let moving=false;if(movement&&video.count>1)moving=F.measure(i%3,i+1<video.count?(i+1)%3:null,i>0?(i-1)%3:null)
  e.use(P.exposed(cam,shot));e.convert({...shot,frame:k,shift:at.time*S.fps-i,flow:moving,scale},{noise,seed,from:now});e.develop({white:shot.white,...tone});return {k,source:i,time:at.time,shift:at.time*S.fps-i,shot,mean:q.mean,toned:{mean,top},clipped:q.clipped,histogram:q.histogram,ms:performance.now()-t0,slot:now,cam,moving,other:slots[next]===i+1?1:slots[next]===i-1?-1:0}
 }
 // brightness of the video in light: mean, share burnt out, how often each brightness occurs (32 steps of the root)
 function meter(slot){const m=e.meter(slot),n=m.data.length/4,h=new Float32Array(32),all=new Float32Array(n);let s=0,c=0;for(let i=0;i<n;i++){const y=.2126*m.data[4*i]+.7152*m.data[4*i+1]+.0722*m.data[4*i+2];s+=y;all[i]=m.data[4*i+3]>.5?1:y;c+=m.data[4*i+3];h[Math.min(31,Math.floor(Math.sqrt(Math.max(0,y))*32))]+=1/n}all.sort();return {mean:Math.max(1e-4,s/n),top:all[Math.floor(.995*(n-1))],clipped:c/n,histogram:h}}
 // sharpening, sharpness and noise of the video, from some pictures spread over it and nine parts of each. The sharpening is measured first and taken off; the rest is measured without it. seam: given by hand, not measured
 async function study(src,{pictures=6,part=320,seam}={}){
  const cam0=cam,v=video,noise=[],edges=[],list=[],to=C.curve(src.curve,src.contrast).to,use=s=>e.use(P.pair(s,cam0?.dst??P.target({px:[1920,1280],pitch:3,well:84000,read:1.5,db:120})));const W=src.width,H=src.height,a=Math.min(part,Math.floor(W/3)),b=Math.min(part,Math.floor(H/3)),parts=f=>{for(let y=0;y<3;y++)for(let x=0;x<3;x++){const X=Math.floor((W-a)*x/2),Y=Math.floor((H-b)*y/2);f(X,Y,e.region(e.lightOf(0),X,Y,a,b))}};
  for(let p=0;p<pictures;p++)list.push(await v.get(Math.floor((p+.5)/pictures*v.count)));// the seams are looked for in the middle half of the picture: a wide lens and the movement make the sides soft, and many soft edges hide the seams. Few edges there: the whole picture
  const inner=f=>{for(let y=0;y<3;y++)for(let x=0;x<3;x++){const X=Math.floor(W/4+(W/2-a)*x/2),Y=Math.floor(H*.1+(H*.8-b)*y/2);f(X,Y,e.region(e.lightOf(0),X,Y,a,b))}}
  let where=inner;const look=q=>{const o=[];use({...src,seam:q});for(const im of list){e.load(im.rgba??im,0);where((X,Y,d)=>seamSamples(d,a,b,to,o))}return o.length<400&&where===inner?(where=parts,look(q)):seamsOf(o)},found=look(null)
  // checked on six videos with known truth, 1080p and 4K: without sharpening compression alone makes seams of 2 to 4 %, with it they are 8 % and more. Therefore: from 5 % on it is sharpening, and taking off ends where PLAIN is left or where the model with sharpening explains nothing more (SEAMS)
  if(seam===undefined){seam=null;if(found&&found.ratio<.9&&found.seen>.05){const radius=Math.max(.8,found.radius);let lo=0,hi=5;for(let i=0;i<5;i++){const m=(lo+hi)/2,q=look({amount:m,radius});if(q&&q.ratio<SEAMS&&q.seen>PLAIN)lo=m;else hi=m}seam={amount:(lo+hi)/2,radius}}}
  const clean=seam?look(seam):found
  src={...src,seam};use(src)
  for(const im of list){e.load(im.rgba??im,0);parts((X,Y,d)=>{noiseSamples(d,a,b,noise);edgeSamples(d,a,b,edges,Math.hypot(X+a/2-W/2,Y+b/2-H/2)/Math.hypot(W/2,H/2))})}
  const plain=P.noiseOfVideo({...src,noise8:0}),n=noiseTable(noise,plain.map(x=>x*.5)),s=sharpnessOf(edges);forget();if(cam0){cam=cam0;e.use(cam)}return {noise:n.table,common:n.common,sharp:s,seam,found,clean,blocks:noise.length}
 }
 // error of every part of the picture in units of the ruler: 1 = as far from the camera as a second picture of the same camera. Parts of 16 x 16 target pixels. The video tells its own error by the comparison of two pictures.
 // Compression can wipe the same faint texture out of both pictures; they then agree and are both wrong. and compression hands errors on from picture to picture. Therefore: the larger of the part and its neighbourhood (5 x 5 parts), not less than FLOOR times the middle of the picture, and SAFE times that. steps is the plain estimate of the middle part, without these margins
 function errors(r,part=16){
  const S=cam.src,D=cam.dst,map=cam.map,w=r.shot.white[Math.min(1,r.shot.white.length-1)],m0=map.data[4*Math.floor(map.n*.35)+2],block=Math.max(8,Math.round(8*S.width/1920)),q=r.moving&&r.other?F.agree(r.slot,1-r.slot,r.other,block,m0):null,g=e.noiseLeft(Math.max(0,cam.spreads[0]*m0*m0-cam.spreads[2])),a=Math.floor(D.width/part),b=Math.floor(D.height/part),out=new Float32Array(a*b).fill(-1);
  // the comparison was made with less smoothing than the lens step of the target: the rest of it takes away as much of the error as of the noise
  if(!q)return null;const less=Math.min(1,g/e.noiseLeft(q.spread)),n=a*b,T=new Float32Array(n),E=new Float32Array(n),Z=new Float32Array(n),seen=[],own=[]
  for(let j=0;j<b;j++)for(let i=0;i<a;i++){const o=j*a+i,x=(i+.5)*part,y=(j+.5)*part,[u,v]=C.mapPoint(map,S,D,x,y);if(!(u>=0&&v>=0&&u<S.width&&v<S.height))continue;const k=4*(Math.floor(v/block)*q.width+Math.floor(u/block));if(q.data[k+2]<.5)continue
   const r2=((x-D.width/2)**2+(y-D.height/2)**2)*D.fall[0],sh=1+r2*(D.fall[1]+r2*(D.fall[2]+r2*D.fall[3])),l=q.data[k+1],W=w*sh,N=(S.noise(l)*W)**2*g;T[o]=C.hdrVariance(r.shot.captures,l*W,{prnu:D.prnu})
   // T: noise of the camera. E: what the video brings beyond it, both in electrons squared. Z: from electrons squared to steps of an 8-bit picture, squared
   // detail that the target would show and the video does not have, the same in both pictures: half the missing spread times the curvature
   const R2=((u-S.width/2)**2+(v-S.height/2)**2)*4/(S.width**2+S.height**2),rr=Math.min(1,Math.hypot(x-D.cx,y-D.cy)/map.R),z=4*Math.round(rr*(map.n-1)),h=[map.data[z+1],map.data[z+2]],want=(cam.spreads[0]+(cam.spreads[1]-cam.spreads[0])*rr*rr)*(h[0]**2+h[1]**2)/2,have=cam.spreads[2]+(cam.spreads[3]-cam.spreads[2])*R2,gap=Math.max(0,have-want)/4**q.level
   E[o]=Math.max(0,N-T[o])+Math.max(0,q.data[k]*less*W*W-N)+gap*gap/4*Math.max(0,q.data[k+3]-10*S.noise(l)**2)*W*W;Z[o]=255**2/(4*Math.max(.002,l*sh)*w*w);seen.push(E[o]*Z[o]);own.push(T[o]*Z[o])}
  const wide=new Float32Array(n),pick=q=>q.sort((x,y)=>x-y)[q.length>>1]??0,low=FLOOR**2*pick(seen);for(let j=0;j<b;j++)for(let i=0;i<a;i++){if(!Z[j*a+i])continue;let s=0,m=0;for(let v=Math.max(0,j-2);v<=Math.min(b-1,j+2);v++)for(let u=Math.max(0,i-2);u<=Math.min(a-1,i+2);u++)if(Z[v*a+u]){s+=E[v*a+u];m++}wide[j*a+i]=SAFE**2*Math.max(E[j*a+i],s/m,low/Z[j*a+i])}
  for(let o=0;o<n;o++)if(Z[o])out[o]=Math.sqrt(1+wide[o]/(2*T[o]))
  return {width:a,height:b,part,data:out,steps:Math.sqrt(pick(seen)),grain:Math.sqrt(pick(own))}
 }
 // how good this conversion is, in shares from 0 to 1 and plain numbers
 function certificate(r){
  if(r.errors===undefined)r.errors=slots[r.slot]===r.source&&cam.src===r.cam?.src&&cam.dst===r.cam?.dst?errors(r):null;let good=0,all=0;const list=[];if(r.errors)for(const v of r.errors.data)if(v>0){all++;good+=v<=1.5;list.push(v)}list.sort((a,b)=>a-b)
  const c=P.certify(cam,r.shot,{clipped:r.clipped}),S=cam.src,D=cam.dst,w=r.shot.white[Math.min(1,r.shot.white.length-1)],map=cam.map,mid=map.data[4*Math.floor(map.n*.35)+2],g=e.noiseLeft(Math.max(0,cam.spreads[0]*mid*mid-cam.spreads[2]));let quiet=0;for(let i=0;i<32;i++){const x=((i+.5)/32)**2,n=S.noise(x)*g*w,t=Math.sqrt(C.hdrVariance(r.shot.captures,x*w,{prnu:D.prnu}));if(n<=t)quiet+=r.histogram[i]}
  return {...c,noise:quiet,close:all?good/all:null,error:all?list[all>>1]:null,steps:r.errors?.steps??null,grain:r.errors?.grain??null,blur:S.t>0?Math.min(1,r.shot.t/S.t):1,colour:cam.colour.guess,chip:cam.colour.mean,pictures:Math.min(1,S.fps/D.fps)}
 }
 return {gl,e,F,set,picture,study,certificate,errors,forget,get cam(){return cam},get video(){return video}}
}
