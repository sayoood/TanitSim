// Vertical exposure in the object's original metre coordinates. The grid
// can be discarded after baking one normalized byte per vehicle vertex.
// A covered surface can face up (wheel arch, bonnet seam) without seeing sky.
export function exposedSurface(pos,index,nx=128,nz=256){
 const {min,max,ceil,floor,abs,round}=Math
 const values=new Float32Array(nx*nz).fill(-Infinity)
 const n=pos.count,N=index?index.count:n
 const X=new Float32Array(n),Z=new Float32Array(n),Y=new Float32Array(n)
 let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity
 for(let i=0;i<n;i++){
  const x=X[i]=pos.getX(i),z=Z[i]=pos.getZ(i)
  Y[i]=pos.getY(i)
  x0=min(x0,x);x1=max(x1,x);z0=min(z0,z);z1=max(z1,z)
 }
 for(let i=0;i<n;i++){
  X[i]=1+(X[i]-x0)*(nx-3)/max(.001,x1-x0)
  Z[i]=1+(Z[i]-z0)*(nz-3)/max(.001,z1-z0)
 }
 for(let i=0;i<N;i+=3){
  const a=index?index.getX(i):i,b=index?index.getX(i+1):i+1,c=index?index.getX(i+2):i+2
  const x=X[a],z=Z[a],bx=X[b]-x,bz=Z[b]-z,cx=X[c]-x,cz=Z[c]-z
  const det=bx*cz-bz*cx
  if(abs(det)<1e-8)continue
  const l=ceil(min(x,X[b],X[c])),r=floor(max(x,X[b],X[c]))
  const near=ceil(min(z,Z[b],Z[c])),far=floor(max(z,Z[b],Z[c]))
  for(let j=near;j<=far;j++)for(let k=l;k<=r;k++){
   const u=((k-x)*cz-(j-z)*cx)/det,v=((j-z)*bx-(k-x)*bz)/det
   if(min(u,v,1-u-v)<-1e-5)continue
   const h=Y[a]+(Y[b]-Y[a])*u+(Y[c]-Y[a])*v
   const id=j*nx+k
   values[id]=max(values[id],h)
  }
 }
 const light=new Uint8Array(n)
 for(let i=0;i<n;i++){
  const ix=round(X[i]),iz=round(Z[i])
  let open=0
  for(let j=iz-1;j<=iz+1;j++)for(let k=ix-1;k<=ix+1;k++){
   const drop=values[j*nx+k]-Y[i]
   open+=min(1,max(0,(.108-drop)/.064))
  }
  light[i]=round(open*255/9)
 }
 return light
}

