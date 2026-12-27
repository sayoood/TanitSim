// Camera converter, the mathematics: a video of one camera becomes the picture of another camera at the same place.
// No drawing here, only numbers, so everything can be tested (tests/convert-core.test.mjs). Theory: docs/notes-convert/theory.md.
//
// One idea carries everything. What a camera does to a point of light is described by second moments: how far it is spread over the picture (a 2 x 2 covariance, from lens, pixel and movement)
// and how much its number of electrons varies. Both add up along the way. So the way from camera S to camera T is a difference, T minus S. Where the difference is positive it can be added,
// and the result is right in its whole statistics. Where it is negative the source knows less than the target would: this cannot be repaired, only reported.
const {PI,tan,atan,sqrt,max,min,exp,log2,log10,hypot,round,floor,abs}=Math
export const clamp=(x,a=0,b=1)=>min(b,max(a,x))
const rad=d=>d*PI/180,deg=r=>r*180/PI

// ---------------------------------------------------------------- lenses
// Every lens is a function: angle to the axis (radians) -> radius in focal lengths. kinds: pinhole (straight lines stay straight), fisheye (Kannala and Brandt, k1..k4), brown (k1..k3 on the plane), atan (one number, as in camera-look.js)
export const LENSES={
 pinhole:()=>t=>tan(min(t,1.55)),
 fisheye:({k=[]}={})=>t=>{const q=t*t;return t*(1+q*((k[0]??0)+q*((k[1]??0)+q*((k[2]??0)+q*(k[3]??0)))))},
 brown:({k=[]}={})=>t=>{const u=tan(min(t,1.5)),q=u*u;return u*(1+q*((k[0]??0)+q*((k[1]??0)+q*(k[2]??0))))},
 atan:({a=.5}={})=>t=>a>1e-4?atan(a*tan(min(t,1.55)))/a:tan(min(t,1.55))
}
export const lens=o=>(LENSES[o?.kind]??LENSES.pinhole)(o)
// radius -> angle by halving the interval, up to the turning point of the lens
export function angleOf(f,r,top=turning(f)){let a=0,b=top;if(f(b)<=r)return b;for(let i=0;i<48;i++){const m=(a+b)/2;if(f(m)<r)a=m;else b=m}return (a+b)/2}
// largest angle up to which the radius still grows: a polynomial lens folds back behind this point
export function turning(f,top=1.55){let last=0;for(let i=1;i<=310;i++){const t=top*i/310,r=f(t);if(!(r>last))return top*(i-1)/310;last=r}return top}
// focal length in pixels, so that the picture of this width shows hfov degrees. A field of view given over the diagonal can be used as well
export const focal=(o,{width,height,hfov,dfov})=>dfov?hypot(width,height)/2/lens(o)(rad(dfov)/2):width/2/lens(o)(rad(hfov)/2)
export function fieldOfView(o,{width,height,f}){const g=lens(o),at=r=>2*deg(angleOf(g,r));return {h:at(width/2/f),v:at(height/2/f),d:at(hypot(width,height)/2/f)}}
export const perDegree=(o,f,t=0)=>{const g=lens(o),h=1e-4;return f*(g(t+h)-g(max(0,t-h)))/(t>h?2*h:h+t)*PI/180}

// Both cameras stand at the same place and look the same way, so the way from picture to picture only depends on the distance to the middle: one row of numbers.
// For radius i of the target picture: radius in the source picture, stretch outwards and stretch around the middle (source pixels per target pixel)
export function radialMap(src,dst,n=1024){
 const fs=lens(src.lens),ft=lens(dst.lens),R=hypot(dst.width,dst.height)/2,out=new Float32Array(n*4),top=turning(fs),topT=turning(ft),h=1e-4;
 for(let i=0;i<n;i++){
  const r=R*i/(n-1),t=angleOf(ft,r/dst.f,topT),rs=src.f*fs(min(t,top)),dt=(ft(t+h)-ft(max(0,t-h)))*dst.f,ds=(fs(min(top,t+h))-fs(max(0,t-h)))*src.f,out_=ds/dt,round_=r>1e-6?rs/r:out_;
  out[4*i]=rs;out[4*i+1]=out_;out[4*i+2]=round_;out[4*i+3]=t>=min(top,topT)-1e-6?1:0
 }return {data:out,n,R}
}
export function mapPoint(map,src,dst,x,y){const dx=x-dst.cx,dy=y-dst.cy,r=hypot(dx,dy),q=min(map.n-1.001,r/map.R*(map.n-1)),i=floor(q),w=q-i,rs=map.data[4*i]*(1-w)+map.data[4*i+4]*w,k=r>1e-9?rs/r:0;return [src.cx+dx*k,src.cy+dy*k]}

// ---------------------------------------------------------------- sharpness
// spread of a square pixel (box of width 1): 1/12 of a pixel squared. psf: spread of the lens and everything after it, sigma in own pixels
export const BOX=1/12
// Takes sharpening off. The camera made Y (1 + a (1 - G)) out of Y, always more than 1, so the way back 1 / (1 + a (1 - G)) is always between 1/(1 + a) and 1: it never makes noise or errors larger.
// As a sum of the picture itself and four Gaussians, which the graphics card can do in rows and columns. {own, mix: 4 shares, taps: 4 weights for each distance 0, 1, 2 ...}
export function soften({amount,radius}){
 const S=[.8,1.15,1.7,2.6].map(k=>k*radius),n=Math.min(14,Math.ceil(3*S[3])),gauss=s=>{const k=Array.from({length:n+1},(_,i)=>Math.exp(-.5*(i/s)**2)),q=k[0]+2*k.slice(1).reduce((a,b)=>a+b,0);return k.map(x=>x/q)},G=S.map(gauss),own=gauss(radius),wave=(k,f)=>k.reduce((a,w,i)=>a+(i?2:1)*w*Math.cos(2*Math.PI*f*i),0)
 const M=Array.from({length:5},()=>new Array(6).fill(0));for(let i=0;i<=12;i++)for(let j=0;j<=i;j++){const a=i/24,b=j/24,row=[1,...G.map(k=>wave(k,a)*wave(k,b)),1/(1+amount*(1-wave(own,a)*wave(own,b)))],w=i?1:1e4;for(let r=0;r<5;r++)for(let c=0;c<6;c++)M[r][c]+=w*row[r]*row[c]}
 for(let r=0;r<5;r++)M[r][r]+=1e-7;for(let r=0;r<5;r++){let p=r;for(let q=r+1;q<5;q++)if(Math.abs(M[q][r])>Math.abs(M[p][r]))p=q;[M[r],M[p]]=[M[p],M[r]];for(let q=0;q<5;q++)if(q!==r){const f=M[q][r]/M[r][r];for(let c=r;c<6;c++)M[q][c]-=f*M[r][c]}}
 const x=M.map((row,i)=>row[5]/row[i]),sum=x.reduce((a,b)=>a+b);return {own:x[0]/sum,mix:x.slice(1).map(v=>v/sum),taps:Array.from({length:15},(_,i)=>G.map(k=>k[i]??0)).flat(),reach:n,gain:(f,g=0)=>x[0]/sum+G.reduce((a,k,i)=>a+x[i+1]/sum*wave(k,f)*wave(k,g),0)}
}
export const spread=c=>(c.sigma??0)**2+BOX
// MTF of a camera, f in cycles per own pixel: Gaussian spread and square pixel
const sinc=x=>abs(x)<1e-9?1:Math.sin(PI*x)/(PI*x)
export const mtf=(c,f)=>exp(-2*PI*PI*(c.sigma??0)**2*f*f)*abs(sinc(f))
export function mtf50(c){let a=0,b=2;for(let i=0;i<40;i++){const m=(a+b)/2;if(mtf(c,m)>.5)a=m;else b=m}return (a+b)/2}
// the spread that belongs to a measured MTF50 (cycles per pixel), without the pixel itself
export function sigmaOf(m50){let a=0,b=20;for(let i=0;i<50;i++){const m=(a+b)/2;if(mtf50({sigma:m})>m50)a=m;else b=m}return (a+b)/2}
// what has to be added, in source pixels squared, for a stretch s (source pixels per target pixel). Negative: the source is less sharp than the target would be
export const extraSpread=(src,dst,s)=>spread(dst)*s*s-spread(src)
// share of the target's sharpness that arrives: MTF50 of the result against MTF50 of the target camera, never above 1
export function sharpness(src,dst,s){const need=extraSpread(src,dst,s);if(need>=0)return 1;const have=sqrt(max(0,spread(src)/(s*s)-BOX));return min(1,mtf50({sigma:have})/mtf50(dst))}
// movement: a point that runs v pixels during one picture and an open time of share w of it is smeared over v*w pixels; second moment (v*w)^2/12
export const smear=(v,open,period)=>(v*open/period)**2/12

// ---------------------------------------------------------------- time
// Moment at which the middle of the exposure of a row happens, seconds after the middle of the picture time. scan: time to read all rows (0: all at once), row: 0 top to 1 bottom
export const rowTime=(c,row)=>(row-.5)*(c.scan??0)
// for picture k of the target: which source picture is nearest, and how far away in time (in source periods) is every row
export function timing(src,dst,k,count=Infinity){
 const t=k/dst.fps,i=clamp(round(t*src.fps),0,count-1);return {time:t,frame:i,shift:row=>(t-i/src.fps+rowTime(dst,row))*src.fps,back:rs=>-rowTime(src,rs)*src.fps}
}
// How much of the target's movement information is real: pictures per second of the source against those of the target
export const motionShare=(src,dst)=>min(1,src.fps/dst.fps)

// ---------------------------------------------------------------- light and electrons
// Light on the chip in lux for a white surface under `lux`, lens with F-number N and transmission T (camera equation, on the axis)
export const imageLux=(lux,{N=1.8,T=.9}={})=>lux*T/(4*N*N)
// electrons at white in one pixel: per[c] electrons per lux, second and square micrometre (convert-colour.js), pitch in micrometres, t seconds
export const electronsAt=(lux,{N,T,pitch,t,per})=>imageLux(lux,{N,T})*t*pitch*pitch*per
// Exposure control: brings the mean of the picture to `goal` of the full pixel. First the time, then the gain, as cars do; the time is limited so that moving things stay sharp
export function expose({mean,lux,N,T,pitch,per,well,goal=.18,tMin=2e-5,tMax=.011,gainMax=24}){
 const rate=imageLux(lux,{N,T})*pitch*pitch*per*max(1e-5,mean),want=goal*well/rate,t=clamp(want,tMin,tMax),gain=clamp(want/t,1,10**(gainMax/20));return {t,gain,gainDb:20*log10(gain),white:imageLux(lux,{N,T})*pitch*pitch*per*t,mean:rate*t}
}
// variance of the number of electrons in one exposure. e: mean, read: noise of reading, prnu: pixels differ by this share, dsnu: offsets, dark: electrons per second from warmth, bits and full: steps of the converter
export const variance=(e,{read=2,prnu=.005,dsnu=0,dark=0,t=0,step=0})=>e+dark*t+read*read+(prnu*e)**2+dsnu*dsnu+step*step/12
export const snr=(e,c)=>e/sqrt(variance(e,c))
// the range of one exposure in dB as EMVA 1288 defines it: full pixel over the smallest signal with SNR 1
export function threshold(c){const n0=(c.read??0)**2+(c.dsnu??0)**2+(c.step??0)**2/12;return .5+sqrt(.25+n0)}
export const range=(well,c)=>20*log10(well/threshold(c))

// ---------------------------------------------------------------- several exposures for one picture (HDR)
// captures: [{share: light against the longest one, read, well}]. For each brightness the longest exposure that is not full is used; between two of them the change is soft.
export function capturesOf({well,read,db,ratio=16,max:most=4}){
 const one=20*log10(well/threshold({read})),n=clamp(1+Math.ceil(max(0,db-one-1)/(20*log10(ratio))),1,most),r=n>1?10**(max(0,db-one)/20/(n-1)):1;return Array.from({length:n},(_,i)=>({share:r**-i,well,read}))
}
// weights of the exposures for e electrons in the longest one. from, to: where the change happens, as share of the full pixel
export function blend(captures,e,from=.75,to=.92){
 const w=captures.map(()=>0);let left=1;for(let i=0;i<captures.length;i++){const c=captures[i],x=e*c.share/c.well,use=i===captures.length-1?1:1-clamp((x-from)/(to-from));w[i]=left*use;left*=1-use}return w
}
// variance of the combined signal, in electrons of the longest exposure
export function hdrVariance(captures,e,c){const w=blend(captures,e);let v=(c.prnu??0)**2*e*e+(c.dsnu??0)**2;captures.forEach((k,i)=>{if(w[i]>0){const n=min(e*k.share,k.well);v+=w[i]**2*(n+(c.dark??0)*(c.t??0)*k.share+k.read**2+(k.step??0)**2/12)/k.share**2}});return v}
export const hdrTop=captures=>max(...captures.map(c=>c.well/c.share))

// Raw numbers with knees (companding): the long linear number is squeezed into fewer bits. knees: [[in, out], ...] both growing
export function companding(inBits,outBits,black=0){
 const top=2**inBits-1,out=2**outBits-1;if(inBits<=outBits)return [[0,black],[top,min(out,black+top)]]
 // steps follow the root of the signal, because the noise of light does: knees at powers of four, each part twice as coarse
 const pts=[0],n=max(2,min(8,round((inBits-outBits)/1.5)+1));for(let i=n-1;i>=0;i--)pts.push(round(top/4**i));const v=pts.map(x=>sqrt(x+4)-2);return pts.map((x,i)=>[x,round(black+(out-black)*v[i]/v.at(-1))])
}
export function squeeze(knees,x){x=clamp(x,knees[0][0],knees.at(-1)[0]);for(let i=1;i<knees.length;i++)if(x<=knees[i][0]){const [a,A]=knees[i-1],[b,B]=knees[i];return A+(x-a)*(B-A)/(b-a)}return knees.at(-1)[1]}
export function unsqueeze(knees,y){y=clamp(y,knees[0][1],knees.at(-1)[1]);for(let i=1;i<knees.length;i++)if(y<=knees[i][1]){const [a,A]=knees[i-1],[b,B]=knees[i];return a+(y-A)*(b-a)/(B-A)}return knees.at(-1)[0]}

// ---------------------------------------------------------------- tone curves of finished videos: light 0..1 -> number 0..1 and back
const S=(x,c)=>c?x+c*x*(1-x)*(2*x-1)*2:x                      // gentle S: more contrast in the middle, ends stay
export const CURVES={
 bt709:{name:'BT.709 (video)',to:x=>x<.018?4.5*x:1.099*x**.45-.099,from:v=>v<.081?v/4.5:((v+.099)/1.099)**(1/.45)},
 srgb:{name:'sRGB',to:x=>x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055,from:v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4},
 gamma24:{name:'BT.1886 (display 2.4)',to:x=>x**(1/2.4),from:v=>v**2.4},
 hlg:{name:'HLG',to:x=>{const e=clamp(x);return e<=1/12?sqrt(3*e):.17883277*Math.log(12*e-.28466892)+.55991073},from:v=>v<=.5?v*v/3:(exp((v-.55991073)/.17883277)+.28466892)/12}
}
// phones and dashcams add contrast to the standard curve. contrast 0..0.6
export function curve(name='bt709',contrast=0){
 const c=CURVES[name]??CURVES.bt709,k=clamp(contrast,0,.9);if(!k)return c;return {name:c.name+' + contrast',to:x=>clamp(S(c.to(clamp(x)),k)),from:v=>{let a=0,b=1;v=clamp(v);for(let i=0;i<40;i++){const m=(a+b)/2;if(S(m,k)<v)a=m;else b=m}return c.from((a+b)/2)}}
}
export const curveTable=(c,n=1024)=>Float32Array.from({length:n},(_,i)=>c.from(i/(n-1)))
// how much one step of the number is in light at this place: steps of 8 bits are a noise of the source as well
export const slope=(c,v,h=1/512)=>(c.from(min(1,v+h))-c.from(max(0,v-h)))/(min(1,v+h)-max(0,v-h))

// ---------------------------------------------------------------- the certificate
// Noise-equivalent quanta: MTF^2 / noise power, for light x (1 = white of the source), f in cycles per target pixel. The source is seen through the stretch s.
export function neqSource(src,x,f,s){const n=src.noise(x);return (x*mtf(src,f/s))**2/max(1e-12,n*n*s*s)}
export function neqTarget(dst,x,f){const e=x*dst.white;return (e*mtf(dst,f))**2/dst.variance(e)}
// share of the frequencies up to the Nyquist limit (weighted with the area they fill) at which the source knows at least as much as the target
export function covered(src,dst,x,s,n=24){let good=0,all=0;for(let i=1;i<=n;i++){const f=.5*i/n,w=f;all+=w;if(neqSource(src,x,f,s)>=neqTarget(dst,x,f))good+=w}return good/all}
// everything about a pair of cameras in plain numbers. src, dst: see setup() in convert-setup.js
export function certificate(src,dst,{levels=[.02,.05,.18,.5,.9],clipped=0}={}){
 const map=radialMap(src,dst,256),W=dst.width,H=dst.height,N=33,M=round(N*H/W);let seen=0,sharp=0,known=0,full=0,cells=0;const rows=[];
 for(let j=0;j<M;j++){const row=[];for(let i=0;i<N;i++){
  const x=(i+.5)/N*W,y=(j+.5)/M*H,[u,v]=mapPoint(map,src,dst,x,y),r=hypot(x-dst.cx,y-dst.cy),q=min(map.n-1,round(r/map.R*(map.n-1))),fold=map.data[4*q+3]>.5,inside=!fold&&u>=0&&v>=0&&u<=src.width&&v<=src.height,s=sqrt(max(1e-9,map.data[4*q+1]*map.data[4*q+2]));cells++;let k=0,c=0;
  if(inside){seen++;k=sharpness(src,dst,s);sharp+=k;c=levels.reduce((a,l)=>a+covered(src,dst,l,s,12),0)/levels.length;known+=c;if(k>.95)full++}row.push({inside,sharp:k,known:c})}rows.push(row)}
 return {field:seen/cells,sharpness:seen?sharp/seen:0,fullSharp:seen?full/seen:0,known:seen?known/seen:0,time:motionShare(src,dst),exposure:dst.t>=src.t?1:dst.t/src.t,highlights:1-clipped,rows}
}
export {rad,deg}
