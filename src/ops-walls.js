// Everything solid in the street: houses, benches, posts, trees. The robots, and the people of the fleet's town, keep clear of it.
// A corridor says for every place of a way how far left and right one may stand there and still get past everything that comes.
import {onPath} from './ops-site.js'
const {abs,min,max,sin,cos,atan2,hypot,floor,round,ceil}=Math
const CELL=8,D=.1,HALF=42,N=2*HALF+1,TOUCH=40,NO=1e5
/** Distance of two boxes (negative: how deep one is in the other). */
export function gapOf(ax,az,ah,al,aw,bx,bz,bh,bl,bw){
 let m=-9;const dx=bx-ax,dz=bz-az,c=abs(cos(ah-bh)),s=abs(sin(ah-bh)),f=abs(dx*sin(ah)-dz*cos(ah)),q=abs(dx*cos(ah)+dz*sin(ah)),g=abs(dx*sin(bh)-dz*cos(bh)),r=abs(dx*cos(bh)+dz*sin(bh))
 m=max(f-(al+bl*c+bw*s)/2,q-(aw+bl*s+bw*c)/2,g-(bl+al*c+aw*s)/2,r-(bw+al*s+aw*c)/2);return m
}
export class Walls{
 constructor(w,inside){
  this.w=w;this.grid=new Map();this.ways=new Map()
  for(const o of w.solids){if(!inside(o.x,o.z))continue;const r=(o.r??hypot(o.l,o.w)/2)+1.5;for(let X=floor((o.x-r)/CELL);X<=floor((o.x+r)/CELL);X++)for(let Z=floor((o.z-r)/CELL);Z<=floor((o.z+r)/CELL);Z++){const k=X*1e5+Z;(this.grid.get(k)??this.grid.set(k,[]).get(k)).push(o)}}
 }
 near(x,z){return this.grid.get(floor(x/CELL)*1e5+floor(z/CELL))??none}
 /** Distance of a box on the ground y to one solid thing. */
 to(o,x,z,h,l,w,y=0){
  if((o.y??0)>y+1.5||(o.y??0)+(o.height??9)<y+.12)return 9
  if(o.r==null)return gapOf(o.x,o.z,o.h??0,o.l,o.w,x,z,h,l,w)
  const dx=o.x-x,dz=o.z-z,f=abs(dx*sin(h)-dz*cos(h))-l/2,q=abs(dx*cos(h)+dz*sin(h))-w/2;return (f>0&&q>0?hypot(f,q):max(f,q))-o.r
 }
 gap(x,z,h,l,w,y=0){let g=9;for(const o of this.near(x,z)){const q=this.to(o,x,z,h,l,w,y);if(q<g)g=q}return g}
 /** Is the straight way from a to b free for a person? */
 line(ax,az,bx,bz,y,r=.05){const L=hypot(bx-ax,bz-az),h=atan2(bx-ax,az-bz),n=ceil(L/.2);let g=9;for(let i=0;i<=n;i++)g=min(g,this.gap(ax+(bx-ax)*i/(n||1),az+(bz-az)*i/(n||1),h,.4,.4,y));return g-r}
 /** pts: [x,z,y,heading] every half metre. wide(i): half width, also(i): additional width on a crossing. pavement(x,z,y): may one step out there?
  Returns lo and hi for every place, and how many places cannot be passed without a touch. */
 corridor(pts,{l,w,wide,also=()=>0,pavement,want=0,margin=.08}){
  const n=pts.length,cost=new Float32Array(n*N),busy=new Uint8Array(n),S=[]
  for(let i=0;i<n;i++){const [x,z,y,h]=pts[i],sx=sin(h),cx=cos(h),W=wide(i)+also(i);S[i]=[];for(const o of this.near(x,z)){if((o.y??0)>y+1.5||(o.y??0)+(o.height??9)<y+.12)continue;const dx=o.x-x,dz=o.z-z,f=abs(dx*sx-dz*cx),q=abs(dx*cx+dz*sx),c=o.r!=null?1:abs(cos((o.h??0)-h)),s=o.r!=null?0:abs(sin((o.h??0)-h)),ol=o.r!=null?o.r*2:o.l,ow=o.r!=null?o.r*2:o.w;if(f-(ol*c+ow*s)/2>l/2+margin||q-(ol*s+ow*c)/2>W+1+w/2+margin)continue;S[i].push(o)}}
  let none_=0
  // first the usual width; where something stands there, also the pavement beside it, 6 m before and after
  for(const more of [false,true])for(let i=0;i<n;i++){const [x,z,y,h]=pts[i],cx=cos(h),sx=sin(h),W=wide(i),A=also(i);if(more&&(!busy[i]||A))continue
   for(let k=0;k<N;k++){const off=(k-HALF)*D,a=abs(off),out=a>W+.35+A+.001;if(more?!out||a>W+1.05:out){if(!more)cost[i*N+k]=NO;continue}
    let c=.02*abs(off-want)+(out?.3:0);for(const o of S[i])if(this.to(o,x+cx*off,z+sx*off,h,l,w,y)<margin){c=TOUCH;break}
    if(c<TOUCH&&out&&!pavement?.(x+cx*off,z+sx*off,y))c=NO
    if(c===TOUCH&&!out&&!A)for(let j=max(0,i-12);j<=min(n-1,i+12);j++)busy[j]=1
    cost[i*N+k]=c}}
  for(let i=n-2;i>=0;i--)for(let k=0;k<N;k++){const q=(i+1)*N+k;cost[i*N+k]=min(NO*9,cost[i*N+k]+min(cost[q],k?cost[q-1]:NO,k<N-1?cost[q+1]:NO))}
  const lo=new Float32Array(n),hi=new Float32Array(n)
  for(let i=0;i<n;i++){let b=0;for(let k=1;k<N;k++)if(cost[i*N+k]<cost[i*N+b])b=k;const t=floor(cost[i*N+b]/TOUCH),ok=k=>k>=0&&k<N&&cost[i*N+k]<NO&&floor(cost[i*N+k]/TOUCH)<=t;let p=b,q=b;while(ok(p-1))p--;while(ok(q+1))q++;lo[i]=(p-HALF)*D;hi[i]=(q-HALF)*D;if(i===0)none_=t}
  return {lo,hi,touches:none_}
 }
 /** The corridor of a pavement for a walking person, in the direction dir. */
 pavement(e,i,dir,may){
  const key=i*2+(dir>0?1:0);let c=this.ways.get(key);if(c)return c
  const n=max(1,round(e.length/.5)),pts=[];for(let j=0;j<=n;j++){const p=onPath(e,dir>0?e.length*j/n:e.length*(1-j/n));pts.push([p.x,p.z,p.y,dir>0?p.h:p.h+Math.PI])}
  c=this.corridor(pts,{l:.4,w:.36,wide:()=>(e.w??1)/2-.15,pavement:may,margin:.05});c.n=n;this.ways.set(key,c);return c
 }
}
const none=[]
