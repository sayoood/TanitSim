// Order of the points of a real world from far to near, by distance from the eye (counting sort). Used by the worker and, for exact pictures, directly.
// pose: 12 numbers per object (rows of the turn, then the place); an object whose place is below -1e6 is hidden. Returns the number of drawn points.
const count=new Uint32Array(1<<16),NEAR=Math.log2(.3),K=65534/(Math.log2(1400)-NEAR)
export function order(P,O,n,[ex,ey,ez],pose,out,key,look=null,cut=-1e9){
 count.fill(0);let live=0
 for(let i=0,j=0;i<n;i++,j+=3){
  let x=P[j],y=P[j+1],z=P[j+2];const o=O[i]
  if(o){const q=o*12;if(!pose||pose[q+9]<-1e6){key[i]=65535;continue}const a=x,b=y,c=z;x=pose[q]*a+pose[q+1]*b+pose[q+2]*c+pose[q+9];y=pose[q+3]*a+pose[q+4]*b+pose[q+5]*c+pose[q+10];z=pose[q+6]*a+pose[q+7]*b+pose[q+8]*c+pose[q+11]}
  x-=ex;y-=ey;z-=ez
  if(look&&x*look[0]+y*look[1]+z*look[2]<cut){key[i]=65535;continue}
  const d=.5*Math.log2(x*x+y*y+z*z+1e-9),q=d<=NEAR?0:Math.min(65534,(d-NEAR)*K|0);key[i]=q;count[q]++;live++
 }
 let s=0;for(let q=65534;q>=0;q--){const c=count[q];count[q]=s;s+=c}
 for(let i=0;i<n;i++){const q=key[i];if(q!==65535)out[count[q]++]=i}
 return live
}
