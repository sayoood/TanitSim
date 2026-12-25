// Off-road pilots. The trail pilot follows the forest trail. The cross-country
// pilot plans its own way over the hills with A* on slope, texture and trees.
import {grip,grounds,G} from './body.js'
import {wheelbase,rearOffset} from './catalog.js'
const {sin,cos,abs,min,max,hypot,sqrt,atan2,atan,round}=Math
const clamp=(v,l,h)=>max(l,min(h,v)),wrap=a=>atan2(sin(a),cos(a))
function chase(sim,pts,limit){
 const e=sim.ego,s=sim.site,v=max(0,e.v),b=rearOffset(e),n=pts.length
 let i=s.chase??0,best=1e18,from=max(0,i-4)
 for(let k=from;k<min(n,i+40);k++){const q=(pts[k][0]-e.x)**2+(pts[k][1]-e.z)**2;if(q<best){best=q;i=k}}
 s.chase=i
 const L=3.2+v*.75;let k=i,sum=0
 while(k<n-1&&sum<L){sum+=hypot(pts[k+1][0]-pts[k][0],pts[k+1][1]-pts[k][1]);k++}
 const dx=pts[k][0]-e.x+b*sin(e.h),dz=pts[k][1]-e.z-b*cos(e.h),err=wrap(atan2(dx,-dz)-e.h),D=hypot(dx,dz)
 // Slow down for bends, bumps and steep pieces ahead.
 let want=limit,done=k>=n-1&&hypot(pts[n-1][0]-e.x,pts[n-1][1]-e.z)<2.4
 for(let j=i,d=0;j<min(n-2,i+16);j++){
  const p=pts[max(0,j-2)],q=pts[j],r=pts[min(n-1,j+2)],h0=atan2(q[0]-p[0],p[1]-q[1]),h1=atan2(r[0]-q[0],q[1]-r[1])
  const len=(hypot(q[0]-p[0],q[1]-p[1])+hypot(r[0]-q[0],r[1]-q[1]))/2||1,turn=abs(wrap(h1-h0))/len
  const grade=abs(r[2]-p[2])/(2*len),at=min(limit,sqrt(2.1/max(.004,turn)),limit*(1-.9*min(.8,grade*1.5)))
  want=min(want,sqrt(at*at+2*1.3*d));d+=len/2
 }
 const rough=abs(e.body.w[0])+abs(e.body.w[2]);want*=clamp(1.12-rough*.55,.45,1)
 if(done)want=0
 const a=clamp((want-v)*1.3,-3.6,2.2),need=a+.0012*v*v+(grounds[e.body.ground]?.[2]??.05)*G+G*sin(e.body.pitch)
 return {steer:clamp(atan(2*wheelbase(e)*sin(err)/max(2.6,D))/.57,-1,1),throttle:need>0?clamp(need/4.3,0,1):0,brake:need<0?clamp(-need/9.5,0,1):done?.6:0,reverse:false,drive:'awd',esc:true}
}
export function trailPilot(sim){
 const w=sim.world,s=sim.site
 if(!w.trailPoints){const r=w.trail;w.trailPoints=[];for(let q=0;q<r.length;q+=1.5){const p=w.net.pose(r,q,-2.1);w.trailPoints.push([p.x,p.z,p.y])}}
 const e=sim.ego
 if(s.chase==null){let best=1e18;w.trailPoints.forEach((p,i)=>{const q=(p[0]-e.x)**2+(p[1]-e.z)**2;if(q<best){best=q;s.chase=i}})}
 return chase(sim,w.trailPoints,s.trailSpeed??7.6)
}
// Cheapest way for a car over open ground. 3 m cells, eight directions.
export function planGround(w,from,to,{step=3,reach=420}={}){
 const n=2*Math.ceil(reach/step)+1,ox=(from.x+to.x)/2-(n-1)/2*step,oz=(from.z+to.z)/2-(n-1)/2*step
 const cell=(x,z)=>[clamp(round((x-ox)/step),0,n-1),clamp(round((z-oz)/step),0,n-1)],[sx,sz]=cell(from.x,from.z),[gx,gz]=cell(to.x,to.z)
 const cost=new Float32Array(n*n).fill(Infinity),back=new Int32Array(n*n).fill(-1),block=new Uint8Array(n*n),H=new Float32Array(n*n).fill(NaN)
 for(const b of w.solids){const r=(b.r??max(b.w,b.l)/2)+1.7;if(abs(b.x-ox-(n-1)/2*step)>reach+9||abs(b.z-oz-(n-1)/2*step)>reach+9)continue;for(let i=Math.floor((b.x-r-ox)/step);i<=(b.x+r-ox)/step;i++)for(let j=Math.floor((b.z-r-oz)/step);j<=(b.z+r-oz)/step;j++)if(i>=0&&j>=0&&i<n&&j<n&&hypot(ox+i*step-b.x,oz+j*step-b.z)<r)block[j*n+i]=1}
 const h=(i,j)=>{const k=j*n+i;if(H[k]!==H[k])H[k]=w.land.height(ox+i*step,oz+j*step);return H[k]}
 const heap=[],push=(f,k)=>{heap.push([f,k]);let i=heap.length-1;while(i){const p=(i-1)>>1;if(heap[p][0]<=heap[i][0])break;[heap[p],heap[i]]=[heap[i],heap[p]];i=p}}
 const pop=()=>{const r=heap[0],l=heap.pop();if(heap.length){heap[0]=l;let i=0;for(;;){let c=2*i+1;if(c>=heap.length)break;if(c+1<heap.length&&heap[c+1][0]<heap[c][0])c++;if(heap[i][0]<=heap[c][0])break;[heap[i],heap[c]]=[heap[c],heap[i]];i=c}}return r}
 const S=sz*n+sx,T=gz*n+gx;cost[S]=0;push(0,S);let seen=0
 while(heap.length){
  const [,k]=pop();if(k===T)break
  if(++seen>90000)return null
  const i=k%n,j=(k-i)/n
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
   if(!a&&!b)continue
   const x=i+a,y=j+b;if(x<0||y<0||x>=n||y>=n||block[y*n+x])continue
   const len=hypot(a,b)*step,g=abs(h(x,y)-h(i,j))/len,cross=abs(h(clamp(i+b,0,n-1),clamp(j-a,0,n-1))-h(clamp(i-b,0,n-1),clamp(j+a,0,n-1)))/(2*len)
   if(g>.46||cross>.34)continue
   const water=w.pond&&hypot(ox+x*step-w.pond.x,oz+y*step-w.pond.z)<w.pond.r+2?8:0
   const c=cost[k]+len*(1+7*g*g*4+9*cross*cross*4+water),q=y*n+x
   if(c<cost[q]){cost[q]=c;back[q]=k;push(c+hypot(gx-x,gz-y)*step,q)}
  }
 }
 if(back[T]<0)return null
 const raw=[];for(let k=T;k>=0&&k!==S;k=back[k]){const i=k%n,j=(k-i)/n;raw.unshift([ox+i*step,oz+j*step])}
 raw.unshift([from.x,from.z])
 // Round the corners of the grid path.
 for(let r=0;r<14;r++)for(let i=1;i<raw.length-1;i++){const x=(raw[i-1][0]+2*raw[i][0]+raw[i+1][0])/4,z=(raw[i-1][1]+2*raw[i][1]+raw[i+1][1])/4;raw[i]=[x,z]}
 return raw.map(([x,z])=>[x,z,w.land.height(x,z)])
}
export function crossPilot(sim){
 const s=sim.site
 if(!s.cross||s.crossFor!==s.target?.join()){s.crossFor=s.target?.join();s.chase=0;s.cross=s.target?planGround(sim.world,sim.ego,{x:s.target[0],z:s.target[1]}):null}
 return s.cross?chase(sim,s.cross,s.trailSpeed??6.4):{steer:0,throttle:0,brake:1,reverse:false}
}
