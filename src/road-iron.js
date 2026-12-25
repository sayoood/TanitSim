// What lies in and beside the asphalt of a street: covers, gullies, leaves in
// the gutter and the kerbs of the race track. Placement comes from the road
// itself, so it is the same in every run.
import {crossSection} from './net.js'
import {WALL} from './site-materials.js'
const {abs,min,max,floor,ceil,sin,hypot}=Math,clamp=(v,l,h)=>max(l,min(h,v))
const hash=(a,b,c=0)=>{const v=sin(a*127.1+b*311.7+c*74.7)*43758.5453;return v-floor(v)}
// Cells of site-decals.png and their size in metres.
const lids={de:[[0,.80],[1,.76]],us:[[3,.84]],cn:[[5,.80]]},drains={de:[2,.56],us:[4,.72],cn:[2,.52]},LEAVES=6
export function roadIron(kitchen,{strip,ends}){
 function patch(kit,r,s,t,cell,size,turn,tone){
  const h=size/2,u=cell%4,v=floor(cell/4),uv=[[0,0],[1,0],[1,1],[0,1]]
  if(s-h<0||s+h>r.length)return
  // Corners counter-clockwise from near right, turned in quarters.
  const at=(a,b)=>{let i=(a?(b?2:1):(b?3:0));i=(i+turn)%4;const e=.004;return [(u+clamp(uv[i][0],e,1-e))/4,1-(v+1-clamp(uv[i][1],e,1-e))/2,tone]}
  strip(kit.d,r,s-h,s+h,()=>t+h,()=>t-h,(q,side)=>({spot:at(side?1:0,q>s?1:0)}))
 }
 function kerbs({walls},r,a,b){
  const {net}=kitchen.W,P=(s,t,d)=>{const p=net.pose(r,s,t);return [p.x,p.y+d,p.z]},shape=[[5.98,.002],[6.10,.022],[6.62,.055],[7.02,.075],[7.08,-.2]]
  const face=(q,m,tint)=>{const u=[q[1][0]-q[0][0],q[1][2]-q[0][2]],v=[q[3][0]-q[0][0],q[3][2]-q[0][2]],up=u[1]*v[0]-u[0]*v[1]>0,k=up?[0,1,2,3]:[0,3,2,1];walls.quad(...k.map(i=>q[i]),k.map(i=>({metre:m[i],tint})))}
  for(let n=ceil(a/1.5);n*1.5<b;n++){
   const s=n*1.5,e=min(r.length,s+1.5);if(abs(net.pose(r,s).k)<.009)continue
   const c=n%2?[.42,.040,.032,WALL.concrete]:[.66,.65,.62,WALL.concrete]
   for(const side of [1,-1])for(let i=0;i<shape.length-1;i++){const [t0,d0]=shape[i],[t1,d1]=shape[i+1];face([P(s,side*t0,d0),P(e,side*t0,d0),P(e,side*t1,d1),P(s,side*t1,d1)],[[s,t0],[e,t0],[e,t1],[s,t1]],c)}
  }
 }
 function place(kit,r,a,b,index){
  if(r.material==='racing')return kerbs(kit,r,a,b)
  const region=['us','cn'].includes(r.district)?r.district:'de'
  if(r.type?.[0]?.type!=='town'||r.trail||['ncap','race','offroad'].includes(r.district)||['dirt','gravel','mud'].includes(r.material))return
  const sec=r.sections[index],E=ends(r),lo=E.start+1.2,hi=r.length-E.end-1.2,cut=s=>crossSection(r,clamp(s,sec.s+1e-5,sec.end-1e-5)),R=r.index??0
  const walk=(c,k)=>c.rows.some(q=>q.lane.type==='sidewalk'&&(!k||q.lane.id*k>0)),side=(c,k)=>{const f=c.rows.filter(q=>q.lane.type!=='sidewalk'&&!((q.lane.height??0)>.05));return k>0?max(...f.map(q=>max(q.t0,q.t1))):min(...f.map(q=>min(q.t0,q.t1)))}
  for(let n=0;n*36<b;n++){
   const s=8+n*36+22*hash(R,n);if(s<max(a,lo)||s>=min(b,hi))continue
   const c=cut(s);if(!walk(c))continue
   const drive=c.rows.filter(q=>q.lane.type==='driving');if(!drive.length)continue
   const q=drive[floor(hash(R,n,1)*drive.length)],[cell,size]=lids[region][floor(hash(R,n,2)*lids[region].length)]
   patch(kit,r,s,(q.t0+q.t1)/2+(hash(R,n,3)-.5)*1.3,cell,size,floor(hash(R,n,4)*4),.85+.3*hash(R,n,5))
  }
  for(const k of [1,-1]){
   for(let n=0;n*24<b;n++){
    const s=5+n*24+6*hash(R,n,k*7);if(s<max(a,lo)||s>=min(b,hi))continue
    const c=cut(s);if(!walk(c,k))continue
    const [cell,size]=drains[region];patch(kit,r,s,side(c,k)-k*(size/2+.02),cell,size,region==='us'?1:0,1)
   }
   for(let n=0;n*5<b;n++){
    const s=2+n*5+4*hash(R,n,k*11);if(s<a||s>=b||hash(R,n,k*13)>.42)continue
    const c=cut(s);if(!walk(c,k))continue
    const size=.5+.7*hash(R,n,k*17);patch(kit,r,s,side(c,k)-k*(size*.42),LEAVES,size,floor(hash(R,n,k*19)*4),.7+.4*hash(R,n,k*23))
   }
  }
 }
 return {place}
}
