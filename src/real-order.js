// Order of the points of a real world from far to near, by distance from the eye (counting sort). Used by the worker and, for exact pictures, directly.
// limits ({aim,range}, see real-splats.js): points that their limits hide from this eye are left out, with a small reserve because the eye moves on.
// pose: 12 numbers per object (rows of the turn, then the place); an object whose place is below -1e6 is hidden. Returns the number of drawn points.
const count=new Uint32Array(1<<16),NEAR=Math.log2(.3),K=65534/(Math.log2(1400)-NEAR)
const WIDEST=Float32Array.from({length:256},(_,c)=>{const a=(c-1)/254*Math.PI+.1;return c&&a<Math.PI?Math.cos(a):-2}),NEAREST=Float32Array.from({length:256},(_,c)=>c?(.8*.25*2**((c-1)/24))**2:0)
/** How far a gate is open for an eye, 0 to 1: closed on the filmed way, open as soon as the eye is inside a street that the film never entered. reserve: metres that the eye may still move. */
export function opening(g,x,z,reserve=0){
 const f=(a,b,v)=>{const t=Math.max(0,Math.min(1,(v-a)/(b-a)));return t*t*(3-2*t)},s=(x-g.x)*g.dx+(z-g.z)*g.dz,l=Math.abs((x-g.x)*g.dz-(z-g.z)*g.dx),w=8+.3*Math.max(s,0)
 return f(g.from,g.to,s+reserve)*(1-f(w,w+3,l-reserve))
}
export function order(P,O,n,[ex,ey,ez],pose,out,key,look=null,cut=-1e9,limits=null){
 count.fill(0);let live=0;const A=limits?.aim,R=limits?.range,Z=limits?.gates?.length?limits.kind:null
 // number of a gate in bits 1-5 of the kind; bit 6: such a point shows only while the gate is closed
 const skip=new Uint8Array(256);if(Z)for(let k=2;k<128;k++){const g=limits.gates[(k>>1&31)-1];if(g)skip[k]=k&64?opening(g,ex,ez,-.8)>.999:opening(g,ex,ez,.8)<.001}
 for(let i=0,j=0;i<n;i++,j+=3){
  let x=P[j],y=P[j+1],z=P[j+2];const o=O[i]
  if(o){const q=o*12;if(!pose||pose[q+9]<-1e6){key[i]=65535;continue}const a=x,b=y,c=z;x=pose[q]*a+pose[q+1]*b+pose[q+2]*c+pose[q+9];y=pose[q+3]*a+pose[q+4]*b+pose[q+5]*c+pose[q+10];z=pose[q+6]*a+pose[q+7]*b+pose[q+8]*c+pose[q+11]}
  x-=ex;y-=ey;z-=ez
  if(look&&x*look[0]+y*look[1]+z*look[2]<cut){key[i]=65535;continue}
  if(Z&&!o&&skip[Z[i]]){key[i]=65535;continue}
  if(A&&!o){
   const w=WIDEST[R[i*2]],m=NEAREST[R[i*2+1]]
   if(w>-2||m>0){const d2=x*x+y*y+z*z;if(d2<m){key[i]=65535;continue}
    if(w>-2){const a=A[j],b=A[j+1],c=A[j+2];if(-(x*a+y*b+z*c)<w*Math.sqrt(d2*(a*a+b*b+c*c))){key[i]=65535;continue}}}
  }
  const d=.5*Math.log2(x*x+y*y+z*z+1e-9),q=d<=NEAR?0:Math.min(65534,(d-NEAR)*K|0);key[i]=q;count[q]++;live++
 }
 let s=0;for(let q=65534;q>=0;q--){const c=count[q];count[q]=s;s+=c}
 for(let i=0;i<n;i++){const q=key[i];if(q!==65535)out[count[q]++]=i}
 return live
}
