// What a camera cannot see behind houses, build 0.121. Three.js draws everything
// inside the view, also what stands behind a row of houses: in the old town of
// the large map three of four draw calls left no pixel in the picture.
//
// Around the eye lies a ring of directions. For each of them, and for a row of
// distances, it holds how high the houses up to that distance reach (slope of
// the eaves over the eye). A thing is hidden when the houses in front of it
// reach over its top in every direction it covers.
//
// Every rounding goes to the side of "visible". Nothing is remembered from
// earlier pictures, so the same place gives the same answer, and two cameras
// do not disturb each other. Pure functions, no Three.js: tests/unseen121.test.mjs.
const {PI,sin,cos,min,max,abs,hypot,atan2,asin,floor,ceil,sqrt}=Math
export const BINS=2048
// Borders of the distance steps in metres. A house counts from the border behind its front.
export const STEPS=[...Array(44)].map((_,i)=>+(3*1.118**i).toFixed(1))   // 3 to 363 m, each 12 % further
const TURN=BINS/(2*PI),N=STEPS.length
const COS=new Float64Array(BINS),SIN=new Float64Array(BINS);for(let i=0;i<BINS;i++){COS[i]=cos(i/TURN);SIN[i]=sin(i/TURN)}
const stepOf=new Uint8Array(3841);for(let i=0,k=0;i<stepOf.length;i++){while(k<N&&STEPS[k]<=i/10)k++;stepOf[i]=k}   // number of borders at or below a distance, in tenths of a metre

/** Boxes {x,z,h,w,l,top}: middle, heading as in w.buildings (w across, l along), height of the top. */
export function packBoxes(list){
 const d=new Float64Array(list.length*8)
 list.forEach((b,i)=>{
  // Five centimetres inside the wall: no corner of a neighbour is judged by a rounding.
  const hw=b.w/2-.05,hl=b.l/2-.05;d.set([b.x,b.z,cos(b.h),sin(b.h),hw,hl,b.top,hypot(hw,hl)],i*8)
 })
 return d
}
/** Houses of the large map whose walls stand closed from the ground to the eaves. */
export const houseBoxes=buildings=>packBoxes(buildings.filter(b=>b.style==='de'||b.style==='us'||b.style==='cn').map(b=>({x:b.x,z:b.z,h:b.h,w:b.w,l:b.l,top:b.y+b.height-.1})))

export function horizon(){
 const H=new Float32Array(BINS*N),edge=new Float64Array(BINS+2),count={boxes:0,asked:0,hidden:0};let ex=0,ey=0,ez=0,any=false
 const entry=(px,pz,hw,hl,dx,dz)=>{   // distance at which a ray enters a box around the origin, Infinity when it misses
  let a=-Infinity,b=Infinity
  if(abs(dx)>1e-12){const s=(-hw-px)/dx,t=(hw-px)/dx;a=max(a,min(s,t));b=min(b,max(s,t))}else if(abs(px)>hw)return Infinity
  if(abs(dz)>1e-12){const s=(-hl-pz)/dz,t=(hl-pz)/dz;a=max(a,min(s,t));b=min(b,max(s,t))}else if(abs(pz)>hl)return Infinity
  return a<=b&&a>0?a:Infinity
 }
 /** Looks around from a point. reach: houses further away do not count. */
 function look(x,y,z,boxes,reach=260){
  ex=x;ey=y;ez=z;any=false;count.boxes=count.asked=count.hidden=0
  for(let i=0;i<boxes.length;i+=8){
   const X=boxes[i]-x,Z=boxes[i+1]-z,rad=boxes[i+7],D=hypot(X,Z),rise=boxes[i+6]-y
   if(D-rad>reach||rise<.2)continue   // from above the eaves a house hides little: leave it out
   const c=boxes[i+2],s=boxes[i+3],hw=boxes[i+4],hl=boxes[i+5]
   // The eye in the frame of the box. Across is (cos,sin), along is (sin,-cos).
   const px=-(X*c+Z*s),pz=-(X*s-Z*c);if(abs(px)<hw+.3&&abs(pz)<hl+.3)continue
   const mid=atan2(Z,X);let lo=9,hi=-9
   for(let k=0;k<4;k++){const u=k&1?hw:-hw,v=k&2?hl:-hl,qx=X+u*c+v*s,qz=Z+u*s-v*c;let a=atan2(qz,qx)-mid;if(a>PI)a-=2*PI;else if(a<-PI)a+=2*PI;if(a<lo)lo=a;if(a>hi)hi=a}
   // Whole steps of the ring only: the two at the rims stay open.
   const b0=ceil((mid+lo)*TURN+1e-6),b1=floor((mid+hi)*TURN-1e-6);if(b1<=b0)continue
   if(!any){any=true;H.fill(-1e9)}
   count.boxes++
   for(let b=b0;b<=b1;b++){const a=((b%BINS)+BINS)%BINS,dx=COS[a],dz=SIN[a];edge[b-b0]=entry(px,pz,hw,hl,dx*c+dz*s,dx*s-dz*c)}
   for(let b=b0;b<b1;b++){
    // The front of a box is convex: inside a step it is never further away than at one of its two borders.
    const far=max(edge[b-b0],edge[b-b0+1]);if(!(far<STEPS[N-1]))continue
    const k=far<=0?0:stepFrom(far),at=(((b%BINS)+BINS)%BINS)*N+k,slope=rise/far
    if(slope>H[at])H[at]=slope
   }
  }
  if(any)for(let b=0;b<BINS;b++)for(let k=1,o=b*N;k<N;k++)if(H[o+k-1]>H[o+k])H[o+k]=H[o+k-1]
  return any
 }
 const stepFrom=d=>{let k=stepOf[min(stepOf.length-1,floor(d*10))];while(k<N&&STEPS[k]<d)k++;while(k>0&&STEPS[k-1]>=d)k--;return min(k,N-1)}
 /** True when an upright cylinder (middle, radius, height of its top) lies completely behind houses. */
 function hides(x,z,r,height){
  if(!any)return false
  count.asked++
  const X=x-ex,Z=z-ez,D=hypot(X,Z),near=D-r;if(near<=STEPS[0])return false
  let k=stepOf[min(stepOf.length-1,floor(near*10))];while(k>0&&STEPS[k-1]>near)k--
  if(!k)return false
  const top=height-ey,slope=top>0?top/near:top/(D+r),a=atan2(Z,X),w=asin(min(1,r/D)),b0=floor((a-w)*TURN-1e-6),b1=ceil((a+w)*TURN+1e-6)
  for(let b=b0;b<b1;b++)if(!(H[(((b%BINS)+BINS)%BINS)*N+k-1]>slope))return false
  count.hidden++;return true
 }
 return {look,hides,count}
}
