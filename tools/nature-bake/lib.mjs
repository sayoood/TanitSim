// Software baking of real tree scans into billboard clouds and impostors.
// Pure Node, no GPU: a tiny orthographic rasteriser with alpha-tested textures.
import fs from 'node:fs'
import path from 'node:path'
const {sin,cos,sqrt,min,max,floor,ceil,abs,hypot,PI,atan2,log2}=Math

export function loadGltf(dir,file){
 const json=JSON.parse(fs.readFileSync(path.join(dir,file)))
 const bin=fs.readFileSync(path.join(dir,json.buffers[0].uri))
 return {json,bin}
}
const TYPES={5126:Float32Array,5125:Uint32Array,5123:Uint16Array,5121:Uint8Array}
const NC={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}
export function accessor(g,i){
 const a=g.json.accessors[i],bv=g.json.bufferViews[a.bufferView],C=TYPES[a.componentType],n=NC[a.type]
 const off=(bv.byteOffset||0)+(a.byteOffset||0),len=a.count*n
 // copy: offsets can be unaligned
 const out=new C(len),src=new Uint8Array(g.bin.buffer,g.bin.byteOffset+off,len*C.BYTES_PER_ELEMENT);new Uint8Array(out.buffer).set(src)
 return out
}
export function primitive(g,mesh,k){
 const p=g.json.meshes[mesh].primitives[k],A=p.attributes
 return {pos:accessor(g,A.POSITION),nor:accessor(g,A.NORMAL),uv:A.TEXCOORD_0!=null?accessor(g,A.TEXCOORD_0):null,idx:accessor(g,p.indices),material:p.material}
}
// ------------------------------------------------------------------ textures
export function texture(dir,name,transform){
 const [w,h]=fs.readFileSync(path.join(dir,name+'.size'),'utf8').split(' ').map(Number),raw=fs.readFileSync(path.join(dir,name+'.rgba'))
 const mips=[{w,h,d:new Uint8Array(raw.buffer,raw.byteOffset,raw.length)}]
 while(mips.at(-1).w>1&&mips.at(-1).h>1){
  const s=mips.at(-1),W=s.w>>1,H=s.h>>1,d=new Uint8Array(W*H*4)
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
   let r=0,gg=0,b=0,a=0,wsum=0
   for(let j=0;j<2;j++)for(let i=0;i<2;i++){const o=((2*y+j)*s.w+2*x+i)*4,al=s.d[o+3]+1;r+=s.d[o]*al;gg+=s.d[o+1]*al;b+=s.d[o+2]*al;a+=s.d[o+3];wsum+=al}
   const o=(y*W+x)*4;d[o]=r/wsum;d[o+1]=gg/wsum;d[o+2]=b/wsum;d[o+3]=a/4
  }
  mips.push({w:W,h:H,d})
 }
 return {mips,transform}
}
const out4=[0,0,0,0]
export function sample(tex,u,v,lod,o=out4){
 if(tex.transform){u=u*tex.transform.scale[0]+tex.transform.offset[0];v=v*tex.transform.scale[1]+tex.transform.offset[1]}
 const m=tex.mips[min(tex.mips.length-1,max(0,lod|0))],W=m.w,H=m.h
 const x=u*W-.5,y=v*H-.5,x0=floor(x),y0=floor(y),fx=x-x0,fy=y-y0
 let r=0,g=0,b=0,a=0
 for(let j=0;j<2;j++)for(let i=0;i<2;i++){
  const xx=((x0+i)%W+W)%W,yy=((y0+j)%H+H)%H,o=(yy*W+xx)*4,wt=(i?fx:1-fx)*(j?fy:1-fy)
  r+=m.d[o]*wt;g+=m.d[o+1]*wt;b+=m.d[o+2]*wt;a+=m.d[o+3]*wt
 }
 o[0]=r;o[1]=g;o[2]=b;o[3]=a;return o
}
// ------------------------------------------------------------------ raster
// Basis: screen x = dot(p,right), y = dot(p,up) - dot(p,toward)*shear, depth = dot(p,toward)*dk + p.y*dy (bigger is nearer).
export function makeView({right,up,toward,shear=0,dk=1,dy=0,cx=0,cy=0,sx,sy,w,h}){
 return {right,up,toward,shear,dk,dy,cx,cy,sx,sy,w,h}
}
export class Target{
 constructor(w,h,S){this.w=w*S;this.h=h*S;this.S=S;const n=this.w*this.h;this.c=new Float32Array(n*3);this.a=new Float32Array(n);this.z=new Float32Array(n).fill(-1e9);this.n=new Float32Array(n*3);this.ao=new Float32Array(n);this.sz=new Float32Array(n)}
}
// tri: three vertices already as {p:[x,y,z],n:[..],uv:[u,v]} flattened by the caller through callbacks
export function raster(T,view,tris,shade){
 // tris: {pos,nor,uv,idx,list(optional Uint32Array of triangle ids)}, shade(ctx)->true when sample accepted
 const {pos,uv,idx}=tris,list=tris.list,count=list?list.length:idx.length/3
 const {right,up,toward,shear,dk,dy,cx,cy,sx,sy}=view,W=T.w,H=T.h
 const X=new Float32Array(3),Y=new Float32Array(3),Z=new Float32Array(3)
 const ctx={t:0,tri:0,i:[0,0,0],b:[0,0,0],lod:0,px:0}
 for(let q=0;q<count;q++){
  const t=list?list[q]:q,i0=idx[3*t],i1=idx[3*t+1],i2=idx[3*t+2],I=[i0,i1,i2]
  for(let k=0;k<3;k++){
   const j=I[k]*3,px=pos[j],py=pos[j+1],pz=pos[j+2],tw=px*toward[0]+py*toward[1]+pz*toward[2]
   X[k]=((px*right[0]+py*right[1]+pz*right[2])-cx)*sx+W/2
   Y[k]=H/2-((px*up[0]+py*up[1]+pz*up[2]-tw*shear)-cy)*sy
   Z[k]=tw*dk+py*dy
  }
  const minx=max(0,floor(min(X[0],X[1],X[2]))),maxx=min(W-1,ceil(max(X[0],X[1],X[2]))),miny=max(0,floor(min(Y[0],Y[1],Y[2]))),maxy=min(H-1,ceil(max(Y[0],Y[1],Y[2])))
  if(minx>maxx||miny>maxy)continue
  const area=(X[1]-X[0])*(Y[2]-Y[0])-(X[2]-X[0])*(Y[1]-Y[0]);if(abs(area)<1e-9)continue
  let lod=0
  if(uv&&tris.tex){const ua=abs((uv[2*i1]-uv[2*i0])*(uv[2*i2+1]-uv[2*i0+1])-(uv[2*i2]-uv[2*i0])*(uv[2*i1+1]-uv[2*i0+1]))*tris.tex.mips[0].w*tris.tex.mips[0].h*(tris.tex.transform?abs(tris.tex.transform.scale[0]*tris.tex.transform.scale[1]):1);lod=max(0,.5*log2(ua/abs(area))-.8-(tris.lodBias||0))}
  ctx.t=t;ctx.i=I;ctx.lod=lod
  const inv=1/area
  for(let y=miny;y<=maxy;y++)for(let x=minx;x<=maxx;x++){
   const fx=x+.5,fy=y+.5
   const w0=((X[1]-fx)*(Y[2]-fy)-(X[2]-fx)*(Y[1]-fy))*inv,w1=((X[2]-fx)*(Y[0]-fy)-(X[0]-fx)*(Y[2]-fy))*inv,w2=1-w0-w1
   if(w0<-1e-6||w1<-1e-6||w2<-1e-6)continue
   const z=w0*Z[0]+w1*Z[1]+w2*Z[2],o=y*W+x
   if(z<=T.z[o])continue
   ctx.b[0]=w0;ctx.b[1]=w1;ctx.b[2]=w2;ctx.o=o;ctx.z=z
   if(shade(ctx,T))T.z[o]=z
  }
 }
}
export function resolve(T){
 // box filter S x S -> w x h, returns {rgb(Float32 3*n),a,n3,ao}
 const S=T.S,w=T.w/S,h=T.h/S,n=w*h,c=new Float32Array(n*3),a=new Float32Array(n),nn=new Float32Array(n*3),ao=new Float32Array(n),zz=new Float32Array(n)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  let r=0,g=0,b=0,A=0,nx=0,ny=0,nz=0,q=0
  for(let j=0;j<S;j++)for(let i=0;i<S;i++){const o=(y*S+j)*T.w+x*S+i;if(T.a[o]>0){r+=T.c[3*o];g+=T.c[3*o+1];b+=T.c[3*o+2];nx+=T.n[3*o];ny+=T.n[3*o+1];nz+=T.n[3*o+2];q+=T.ao[o];A+=T.a[o]}}
  const o=y*w+x
  if(A>0){c[3*o]=r/A;c[3*o+1]=g/A;c[3*o+2]=b/A;const l=hypot(nx,ny,nz)||1;nn[3*o]=nx/l;nn[3*o+1]=ny/l;nn[3*o+2]=nz/l;ao[o]=q/A}
  a[o]=A/(S*S)
 }
 return {w,h,c,a,n:nn,ao}
}
// ------------------------------------------------------------------ geometry helpers
export const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]
export const norm=a=>{const l=hypot(a[0],a[1],a[2])||1;return [a[0]/l,a[1]/l,a[2]/l]}
export function eigen3(C){
 // Jacobi on a symmetric 3x3 (array of 9). Returns {values,vectors(columns as arrays)} sorted ascending.
 const A=[...C],V=[1,0,0,0,1,0,0,0,1]
 for(let sweep=0;sweep<30;sweep++){
  let off=A[1]*A[1]+A[2]*A[2]+A[5]*A[5];if(off<1e-18)break
  for(const [p,q] of [[0,1],[0,2],[1,2]]){
   const apq=A[3*p+q];if(abs(apq)<1e-18)continue
   const th=(A[3*q+q]-A[3*p+p])/(2*apq),t=Math.sign(th||1)/(abs(th)+sqrt(th*th+1)),c=1/sqrt(t*t+1),s=t*c
   for(let k=0;k<3;k++){const akp=A[3*k+p],akq=A[3*k+q];A[3*k+p]=c*akp-s*akq;A[3*k+q]=s*akp+c*akq}
   for(let k=0;k<3;k++){const apk=A[3*p+k],aqk=A[3*q+k];A[3*p+k]=c*apk-s*aqk;A[3*q+k]=s*apk+c*aqk}
   for(let k=0;k<3;k++){const vkp=V[3*k+p],vkq=V[3*k+q];V[3*k+p]=c*vkp-s*vkq;V[3*k+q]=s*vkp+c*vkq}
  }
 }
 const e=[0,1,2].map(i=>({v:A[4*i],vec:[V[i],V[3+i],V[6+i]]})).sort((a,b)=>a.v-b.v)
 return {values:e.map(x=>x.v),vectors:e.map(x=>x.vec)}
}
// octahedral encode of a unit vector to [0,1]^2
export function octa(n){
 const l=abs(n[0])+abs(n[1])+abs(n[2]);let x=n[0]/l,y=n[1]/l
 if(n[2]<0){const ox=(1-abs(y))*(x>=0?1:-1),oy=(1-abs(x))*(y>=0?1:-1);x=ox;y=oy}
 return [x*.5+.5,y*.5+.5]
}
export const rng=seed=>{let a=seed|0;return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}
export function writeRaw(file,w,h,u8){fs.writeFileSync(file+'.rgba',u8);fs.writeFileSync(file+'.size',w+' '+h)}
