// Camera converter: measures the video itself, because makers do not tell and web clips have lost their notes: how sharp it is, how much noise is left in it, how much is burnt out.
// Everything in linear light on a few parts of some pictures. Not measured here: field of view, lens curve and the time of the rows (from the list of cameras or by hand).
import {KNOTS} from './convert-setup.js'
const {sqrt,max,min,abs,hypot,exp,floor}=Math
const luma=(d,n)=>{const o=new Float32Array(n);for(let i=0;i<n;i++)o[i]=.25*d[4*i]+.65*d[4*i+1]+.1*d[4*i+2];return o}
const quantile=(a,q)=>{if(!a.length)return NaN;const s=Float64Array.from(a).sort();return s[min(s.length-1,floor(q*s.length))]}
// ---- noise: blocks of 8 x 8 pixels without structure. The second difference in both directions leaves out every even slope (Immerkaer 1996); the quietest blocks of each brightness count
export function noiseSamples(d,w,h,out=[]){
 const L=luma(d,w*h),B=8;for(let y=1;y+B<h;y+=B)for(let x=1;x+B<w;x+=B){let s=0,m=0,c=[0,0,0,0,0,0],clip=0;for(let j=0;j<B;j++)for(let i=0;i<B;i++){const p=(y+j)*w+x+i,r=L[p-w-1]-2*L[p-w]+L[p-w+1]-2*L[p-1]+4*L[p]-2*L[p+1]+L[p+w-1]-2*L[p+w]+L[p+w+1];s+=r*r;m+=L[p];if(d[4*p+3]>.5)clip++;
   const f=k=>d[4*(p-w-1)+k]-2*d[4*(p-w)+k]+d[4*(p-w+1)+k]-2*d[4*(p-1)+k]+4*d[4*p+k]-2*d[4*(p+1)+k]+d[4*(p+w-1)+k]-2*d[4*(p+w)+k]+d[4*(p+w+1)+k],a=f(0),b=f(1),e=f(2);c[0]+=a*a;c[1]+=b*b;c[2]+=e*e;c[3]+=a*b;c[4]+=b*e;c[5]+=a*e}
  if(!clip)out.push({x:m/64,s:sqrt(s/64/36),c:sqrt((c[0]+c[1]+c[2])/3/64/36),common:(c[3]+c[4]+c[5])/max(1e-12,c[0]+c[1]+c[2])})}return out
}
// eight numbers (noise of one colour in light) at the brightnesses KNOTS. least: smallest value that steps of 8 bits give
export function noiseTable(list,least){
 const t=KNOTS.map((k,i)=>{const lo=i?(KNOTS[i-1]+k)/2:0,hi=i<7?(k+KNOTS[i+1])/2:9,q=list.filter(b=>b.x>=lo&&b.x<hi);return q.length>=12?quantile(q.map(b=>b.c),.12)*1.1:NaN});
 for(let i=0;i<8;i++)if(!(t[i]>=0)){let a=i-1,b=i+1;while(b<8&&!(t[b]>=0))b++;const l=a>=0?t[a]:NaN,r=b<8?t[b]:NaN;t[i]=l>=0&&r>=0?l+(r-l)/(b-a)*(i-a):l>=0?l*sqrt(KNOTS[i]/max(.01,KNOTS[a])):r>=0?r*sqrt((KNOTS[i]+.01)/(KNOTS[b]+.01)):0}
 const quiet=[...list].sort((a,b)=>a.c-b.c).slice(0,Math.ceil(list.length*.15));return {table:t.map((v,i)=>max(v,least?.[i]??0)),common:min(1,max(0,quantile(quiet.map(b=>b.common),.5)||0))}
}
// ---- sharpening: phones and action cameras draw a dark and a bright seam along every edge. No raw camera does that, so it is measured here and taken off before everything else (C.soften).
// Method: edge profile as in ISO 12233. Every straight, lonely edge is shifted until its half height lies at 0. The edges are sorted by steepness into groups; each group has its own blur, all have the same sharpening.
// Model in the finished picture: seen = y + a (y - G*y). y: step of light blurred by the camera (sigma b) and one pixel; G: Gaussian of radius s
// ratio: what the model misses with sharpening, compared with the best one without. line: profile of the steepest group. left: misfit of a plain soft step, as a part of the height. Videos with known sharpening: 0.3 to 0.7, without any 0.89 to 0.98. The strength a of this fit is too large (steep edges are sorted together), so it is found by a closed loop in convert-run.js: take it off, measure again, until the seams are gone
const erf=x=>{const t=1/(1+.3275911*abs(x)),v=1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-.284496736)*t+.254829592)*t*exp(-x*x);return x<0?-v:v}
const ramp=(u,s)=>u*.5*(1+erf(u/s/Math.SQRT2))+s/sqrt(2*Math.PI)*exp(-.5*(u/s)**2),stepOf=(x,s)=>ramp(x+.5,s)-ramp(x-.5,s)
const REACH=9,PLACES=61,placeOf=i=>-6+.2*i
// to: from light to the finished picture (tone curve)
export function seamSamples(d,w,h,to,out=[]){
 const L=luma(d,w*h),Y=new Float32Array(w*h),N=REACH,v=new Float32Array(2*N+1);const T=new Float32Array(1025);for(let i=0;i<1025;i++)T[i]=to((i/1024)**2);for(let i=0;i<w*h;i++){const q=sqrt(min(1,max(0,L[i])))*1024,k=q|0;Y[i]=k>1023?T[1024]:T[k]+(T[k+1]-T[k])*(q-k)}const D=(p,s)=>(Y[p+s]-Y[p-s])/2
 for(const [s,t] of [[1,w],[w,1]])for(let y=N+2;y<h-N-2;y++)for(let x=N+2;x<w-N-2;x++){const p=y*w+x,g=D(p,s),a=abs(g);if(a<.015||a<abs(D(p-s,s))||a<=abs(D(p+s,s)))continue;const sign=g>0?1:-1;if(D(p+t,s)*sign<.75*a||D(p-t,s)*sign<.75*a||D(p+2*t,s)*sign<.75*a||D(p-2*t,s)*sign<.75*a)continue
  let full=false,lo=9,hi=-9;for(let i=-N;i<=N;i++){const q=Y[p+i*s];v[i+N]=q*sign;if(d[4*(p+i*s)+3]>.5)full=true;if(q<lo)lo=q;if(q>hi)hi=q}if(full||lo<.05||hi>.93)continue
  const mid=(i)=>{const q=[v[i],v[i+1],v[i+2],v[i+3]].sort((a,b)=>a-b);return [(q[1]+q[2])/2,q[3]-q[0]]},[l,rl]=mid(0),[r,rr]=mid(2*N-3),height=r-l;if(height<.1||rl>.08*height+.006||rr>.08*height+.006)continue
  const half=l+.5*height;let u=N-1;while(u<N+3&&v[u]<half)u++;if(u===N-1||u===N+3||v[u]-v[u-1]<.05*height)continue;const at=u-1+(half-v[u-1])/(v[u]-v[u-1])-N;out.push({at,height,v:Float32Array.from(v,q=>(q-l)/height)})}
 return out
}
const BLURS=Array.from({length:46},(_,i)=>.25+.05*i),RADII=Array.from({length:21},(_,i)=>.6+.1*i),AMOUNTS=Array.from({length:21},(_,i)=>.2*i);let steps=null
export function seamsOf(list){
 if(list.length<200)return null;const groups=max(1,min(5,floor(list.length/130))),steep=e=>{let m=0;for(let i=1;i<e.v.length;i++)m=max(m,e.v[i]-e.v[i-1]);return m},order=list.map(e=>[steep(e),e]).sort((a,b)=>a[0]-b[0]).map(q=>q[1])
 const profile=part=>{const bins=Array.from({length:PLACES},()=>[]);for(const e of part)for(let i=0;i<e.v.length;i++){const k=Math.round((i-REACH-e.at+6)/.2);if(k>=0&&k<PLACES)bins[k].push(e.v[i])}return bins.map(b=>{if(b.length<12)return NaN;b.sort((x,y)=>x-y);const c=floor(b.length/5);let q=0;for(let i=c;i<b.length-c;i++)q+=b[i];return q/(b.length-2*c)})}
 steps??={y:BLURS.map(b=>Float64Array.from({length:PLACES},(_,i)=>stepOf(placeOf(i),b))),z:BLURS.map(b=>RADII.map(s=>Float64Array.from({length:PLACES},(_,i)=>stepOf(placeOf(i),b)-stepOf(placeOf(i),hypot(b,s)))))}
 const cost=RADII.map(()=>new Float64Array(AMOUNTS.length));let used=0,seen=0,line=null
 for(let g=0;g<groups;g++){const m=profile(order.slice(floor(order.length*g/groups),floor(order.length*(g+1)/groups))),know=m.map((v,i)=>i).filter(i=>m[i]===m[i]);if(know.length<40)continue;used++;line=m;let lo=0,hi=1;for(const i of know){lo=min(lo,m[i]);hi=max(hi,m[i])}seen+=(hi-1-lo)/2
  RADII.forEach((_,r)=>{const best=new Float64Array(AMOUNTS.length).fill(1e9);BLURS.forEach((_,b)=>{const y=steps.y[b],z=steps.z[b][r];let ee=0,ez=0,zz=0;for(const i of know){const e=m[i]-y[i];ee+=e*e;ez+=e*z[i];zz+=z[i]*z[i]}AMOUNTS.forEach((a,j)=>{const c=(ee-2*a*ez+a*a*zz)/know.length;if(c<best[j])best[j]=c})});best.forEach((c,j)=>cost[r][j]+=c)})}
 if(!used)return null;let r=0,a=0;cost.forEach((row,i)=>row.forEach((c,j)=>{if(c<cost[r][a]){r=i;a=j}}));return {ratio:sqrt(max(0,cost[r][a])/max(1e-12,cost[0][0])),radius:RADII[r],seen:seen/used,left:sqrt(cost[0][0]/used),count:list.length,line}
}
// ---- sharpness: at strong edges the slope is compared before and after a known blur (Zhuo and Sim 2011). An edge of spread s has slope ~ 1/s, after the blur b ~ 1/sqrt(s^2 + b^2). The sharpest edges tell what the camera can do
const kernel=s=>{const n=Math.ceil(3*s),k=Array.from({length:2*n+1},(_,i)=>exp(-.5*((i-n)/s)**2)),q=k.reduce((a,b)=>a+b);return k.map(x=>x/q)}
function blur(L,w,h,s){const k=kernel(s),n=k.length>>1,a=new Float32Array(w*h),b=new Float32Array(w*h),c=(v,m)=>v<0?0:v>=m?m-1:v;for(let y=0;y<h;y++)for(let x=0;x<w;x++){let v=0;for(let i=-n;i<=n;i++)v+=k[i+n]*L[y*w+c(x+i,w)];a[y*w+x]=v}for(let y=0;y<h;y++)for(let x=0;x<w;x++){let v=0;for(let i=-n;i<=n;i++)v+=k[i+n]*a[c(y+i,h)*w+x];b[y*w+x]=v}return b}
// each part is looked at in full size, half size and quarter size, because a very soft edge is too wide for the window
export function edgeSamples(d,w,h,out=[],where=0,tile=out.tile=(out.tile??0)+1){
 let L=luma(d,w*h),full=new Uint8Array(w*h);for(let i=0;i<w*h;i++)full[i]=d[4*i+3]>.5?1:0;
 for(let level=0;level<3;level++){for(const e of edges(L,full,w,h))out.push({s2:e,where,tile,level});if(level<2){const W=w>>1,H=h>>1,l=new Float32Array(W*H),f=new Uint8Array(W*H);for(let y=0;y<H;y++)for(let x=0;x<W;x++){const p=2*(y*w+x);l[y*W+x]=(L[p]+L[p+1]+L[p+w]+L[p+w+1])/4;f[y*W+x]=full[p]|full[p+1]|full[p+w]|full[p+w+1]}L=l;full=f;w=W;h=H}}return out
}
function edges(L,full,w,h){
 const b=1.2,B=blur(L,w,h,b),q=4,D=(A,p,s)=>(A[p+s]-A[p-s])/2,top=[];
 for(let y=q;y<h-q;y+=1)for(let x=q;x<w-q;x+=1){const p=y*w+x,gx=D(L,p,1),gy=D(L,p,w),g=hypot(gx,gy),m=L[p];if(g<.045||g<.12*m||full[p])continue;const s=abs(gx)>=abs(gy)?1:w,a=D(L,p,s);if(abs(a)<abs(D(L,p+s,s))||abs(a)<abs(D(L,p-s,s)))continue
  // it goes on to both sides along the edge: a line of the picture, not a grain of the road
  const t=s===1?w:1;let go=true;for(const k of [-3,-2,-1,1,2,3]){let m_=0;for(const o of [-1,0,1]){const v=D(L,p+k*t+o*s,s)/a;if(v>m_)m_=v}if(m_<.7||m_>1.43){go=false;break}}if(!go)continue
  // a lonely step: both sides even, no line and no corner
  const l1=L[p-3*s],l2=L[p-4*s],r1=L[p+3*s],r2=L[p+4*s],height=abs(r1-l1);if(height<.12||abs(l1-l2)>.08*height||abs(r1-r2)>.08*height||full[p+3*s]||full[p-3*s])continue;const G=hypot(D(B,p,1),D(B,p,w)),R=g/max(G,1e-6);if(R>1.02)top.push(b*b/(R*R-1))}
 return top
}
// spread of the whole camera (lens, processing), without the pixel itself and without the width of the slope filter (both known): sigma in pixels.
// In each part the sharpest third of the edges counts, then the middle value of the parts: signs that a dashcam writes into the picture do not disturb. CAL: small error of the method on slanted edges with known blur (tools/convert-proof.mjs, part "source")
const CAL=[[0,0],[.35,.2],[.62,.5],[.83,.8],[1.09,1.2],[1.3,1.6]],FILTER=1/12+1/3
const cal=m=>{let i=1;while(i<CAL.length-1&&m>CAL[i][0])i++;const [a,A]=CAL[i-1],[b,B]=CAL[i];return A+(m-a)*(B-A)/(b-a)}
export function sharpnessOf(list){
 const value=(lo,hi,level)=>{const t=new Map();for(const e of list)if(e.level===level&&e.where>=lo&&e.where<hi)(t.get(e.tile)??t.set(e.tile,[]).get(e.tile)).push(e.s2);const v=[...t.values()].filter(a=>a.length>=20).map(a=>quantile(a,.3));return v.length?cal(sqrt(max(0,quantile(v,.5)-FILTER)))*(level?.89*2**level:1):NaN}
 const best=(lo,hi)=>{const v=[0,1,2].map(l=>value(lo,hi,l));return v[0]<1.32?v[0]:v[1]<2.4?v[1]:v[2]>=0?v[2]:v[1]>=0?v[1]:v[0]},all=best(0,2);if(!(all>=0))return null;const a=best(0,.5),b=best(.5,2),mid=a>=0?a:all,out_=b>=0?b:mid
 // the parts at the side lie at 0.78 of the way to the corner; the blur grows with the square of the way
 return {sigma:max(.25,mid),edge:sqrt(max(max(.25,mid)**2,mid*mid+(out_*out_-mid*mid)/.61)),count:list.filter(e=>!e.level).length}
}
