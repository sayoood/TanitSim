import * as T from 'three'
import {arches,arch} from './cars-arches.js'
// Rounded black arch moulding laid on the measured outline of each wheel opening (tools/cars112-arches.mjs). The scans cut the
// openings with 10 to 14 straight facets; the smoothed ring and its 38 mm band cover the corners. Returns null if no outline.
const {sin,cos}=Math
// low-order Fourier fit (c0, cos a, sin a, cos 2a, sin 2a) of the valid samples: a clean ellipse-like outline instead of the facets
function smooth(v,from,to){
 const n=v.length,rows=[],ys=[]
 for(let i=0;i<n;i++)if(v[i]!=null){const a=from+(i+.5)/n*(to-from);rows.push([1,Math.cos(a),Math.sin(a),Math.cos(2*a),Math.sin(2*a)]);ys.push(v[i])}
 if(rows.length<12)return v.map(()=>null)
 const K=5,M=Array.from({length:K},()=>new Array(K+1).fill(0))
 rows.forEach((r,i)=>{for(let p=0;p<K;p++){for(let q=0;q<K;q++)M[p][q]+=r[p]*r[q];M[p][K]+=r[p]*ys[i]}})
 for(let p=0;p<K;p++){M[p][p]+=1e-6;let m=p;for(let q=p+1;q<K;q++)if(Math.abs(M[q][p])>Math.abs(M[m][p]))m=q;[M[p],M[m]]=[M[m],M[p]]
  for(let q=p+1;q<K;q++){const f=M[q][p]/M[p][p];for(let c=p;c<=K;c++)M[q][c]-=f*M[p][c]}}
 const co=new Array(K)
 for(let p=K-1;p>=0;p--){let t=M[p][K];for(let q=p+1;q<K;q++)t-=M[p][q]*co[q];co[p]=t/M[p][p]}
 return v.map((_,i)=>{const a=from+(i+.5)/n*(to-from);return co[0]+co[1]*Math.cos(a)+co[2]*Math.sin(a)+co[3]*Math.cos(2*a)+co[4]*Math.sin(2*a)})
}
export function archLip(key,tag,hub,R){
 const A=arches[key]?.[tag];if(!A)return null
 const n=arch.n,r=smooth(A.r,arch.from,arch.to),x=smooth(A.x.map((v,i)=>A.r[i]==null?null:Math.abs(v)),arch.from,arch.to)
 let a0=-1,a1=-1,best=0,cur=-1
 for(let i=0;i<=n;i++){if(i<n&&r[i]!=null&&r[i]<R+.2&&A.r[Math.max(0,i-2)]!=null){if(cur<0)cur=i}else if(cur>=0){if(i-cur>best){best=i-cur;a0=cur;a1=i-1}cur=-1}}
 if(best<18)return null
 const sg=Math.sign(hub.x),rows=[[-.03,-.012],[-.018,.004],[-.004,.012],[.018,.008],[.04,.0]],pos=[],idx=[]
 for(let i=a0;i<=a1;i++){
  const a=arch.from+(i+.5)/n*(arch.to-arch.from),fade=Math.min(1,(i-a0)/3,(a1-i)/3)
  for(const [dr,dx] of rows){const rr=r[i]+dr*(.4+.6*fade),xx=Math.abs(x[i])+dx*fade;pos.push(sg*xx,hub.y+rr*sin(a),hub.z+rr*cos(a))}
 }
 const m=rows.length
 for(let i=0;i<a1-a0;i++)for(let j=0;j<m-1;j++){const p=i*m+j;idx.push(p,p+1,p+m,p+1,p+m+1,p+m)}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals()
 return g
}
