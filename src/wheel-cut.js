import * as T from 'three'

// Remove the baked wheels from an indexed scan. Intersect each candidate
// face with a convex wheel opening. Keep the outside pieces, discarding
// only the final inside fragment. Shadow and label passes use the same cut.
export function openArches(source,g){
 const ix=source.index.array,idx=[]
 const attrs=['position','normal','uv'].map(key=>{
  const a=source.attributes[key],values=[]
  for(let i=0;i<a.count;i++)for(let j=0;j<a.itemSize;j++)values.push(a.getComponent(i,j))
  return {key,n:a.itemSize,values}
 })
 const p=attrs[0].values
 const planes=Array.from({length:36},(_,i)=>{
  const a=(i+.5)*Math.PI*2/36
  return [Math.cos(a),Math.sin(a)]
 })
 function lerp(a,b,t){
  const k=p.length/3
  for(const {n,values:v} of attrs)for(let j=0;j<n;j++)
   v.push(v[a*n+j]*(1-t)+v[b*n+j]*t)
  return k
 }
 function emit(poly){
  for(let i=2;i<poly.length;i++)idx.push(poly[0],poly[i-1],poly[i])
 }
 function cut(poly,side,z){
  const ds=[]
  // Clip inboard last. AABB rejection below handles distant faces.
  for(let j=0;j<=planes.length;j++){
   let inside=0
   for(let i=0;i<poly.length;i++){
    const a=3*poly[i]
    ds[i]=j===planes.length?.463-side*p[a]:
     (p[a+1]-g.r)*planes[j][0]+(p[a+2]-z)*planes[j][1]-g.arch
    if(ds[i]<=0)inside++
   }
   if(inside===0){emit(poly);return}
   if(inside===poly.length)continue
   const keep=[],discard=[]
   for(let i=0,h=poly.length-1;i<poly.length;h=i++){
    if((ds[h]>0)!==(ds[i]>0)){
     const k=lerp(poly[h],poly[i],ds[h]/(ds[h]-ds[i]))
     keep.push(k);discard.push(k)
    }
    const group=ds[i]>0?keep:discard
    group.push(poly[i])
   }
   emit(keep);poly=discard
  }
 }
 for(let i=0;i<ix.length;i+=3){
  const a=3*ix[i],b=3*ix[i+1],c=3*ix[i+2]
  const z=(p[a+2]+p[b+2]+p[c+2])<0?g.front:g.rear
  if(Math.min(p[a+1],p[b+1],p[c+1])>g.r+g.arch+.003||
   Math.min(p[a+2],p[b+2],p[c+2])>z+g.arch+.003||
   Math.max(p[a+2],p[b+2],p[c+2])<z-g.arch-.003||
   Math.max(Math.abs(p[a]),Math.abs(p[b]),Math.abs(p[c]))<.463)
   idx.push(ix[i],ix[i+1],ix[i+2])
  else cut([ix[i],ix[i+1],ix[i+2]],Math.sign(p[a]+p[b]+p[c]),z)
 }
 const out=new T.BufferGeometry(),remap=new Uint32Array(p.length/3),vertices=[]
 for(let i=0;i<idx.length;i++){
  const k=idx[i]
  if(!remap[k])remap[k]=vertices.push(k)
  idx[i]=remap[k]-1
 }
 out.setIndex(idx)
 for(const {key,n,values:v} of attrs){
  const a=new Float32Array(vertices.length*n)
  for(let i=0;i<vertices.length;i++)for(let j=0;j<n;j++)a[i*n+j]=v[vertices[i]*n+j]
  out.setAttribute(key,new T.BufferAttribute(a,n))
 }
 fairDoors(out,g)
 out.normalizeNormals()
 out.computeBoundingSphere()
 out.computeBoundingBox()
 return out
}

// Scan seams carry inconsistent normals across the same sheet of steel.
// Estimate the lateral crown in horizontal bands from both sides. Retain
// handles and sharp stamped edges. Neither position nor UV is moved.
function fairDoors(geo,g){
 const p=geo.attributes.position.array,n=geo.attributes.normal.array
 const bands=new Float32Array(60),weight=new Float32Array(60)
 const aft=g.rear-g.arch,fore=g.front+g.arch
 for(let k=0;k<n.length;k+=3){
  if(Math.abs(p[k])<.705||p[k+1]<.29||p[k+1]>1.03||p[k+2]>aft||p[k+2]<fore||Math.abs(n[k])<.91)continue
  const centre=Math.round(50*p[k+1])
  for(let j=-2;j<=2;j++){
   const w=3-Math.abs(j)
   bands[centre+j]+=n[k+1]*w
   weight[centre+j]+=w
  }
 }
 for(let k=0;k<n.length;k+=3){
  const x=p[k],y=p[k+1],z=p[k+2],i=Math.round(50*y)
  if(Math.abs(x)<.705||!weight[i])continue
  const edge=Math.min(.99-y,y-.294,z-fore,aft-z)
  const r=Math.min(1,Math.max(0,edge*8))*Math.min(1,Math.max(0,(Math.abs(n[k])-.87)*10))*.8
  if(!r)continue
  const ny=bands[i]/weight[i],nz=(z-.1)*.025
  n[k]+=(Math.sign(x)*Math.sqrt(Math.max(0,1-ny*ny-nz*nz))-n[k])*r
  n[k+1]+=(ny-n[k+1])*r
  n[k+2]+=(nz-n[k+2])*r
 }
}
