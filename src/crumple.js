// Visible crash damage. The dents recorded by the physics (body.js) push the
// vertices of the struck vehicle inwards. The geometry is changed once per
// impact on the processor, so every pass sees it: picture, shadow, labels
// and lidar. Rows: [x, y, z, normal x, normal z, depth, radius] in body axes.
import * as T from 'three'
const {abs,min,max,hypot,floor}=Math
const h3=(x,y,z)=>{const s=Math.sin(x*127.1+y*311.7+z*74.7)*43758.5453;return s-floor(s)}
function noise(x,y,z){
 const i=floor(x),j=floor(y),k=floor(z),f=x-i,g=y-j,h=z-k,u=f*f*(3-2*f),v=g*g*(3-2*g),w=h*h*(3-2*h),m=(a,b,t)=>a+(b-a)*t
 return m(m(m(h3(i,j,k),h3(i+1,j,k),u),m(h3(i,j+1,k),h3(i+1,j+1,k),u),v),m(m(h3(i,j,k+1),h3(i+1,j,k+1),u),m(h3(i,j+1,k+1),h3(i+1,j+1,k+1),u),v),w)
}
// Displacement of one point. Returns the share of the deepest dent.
export function push(p,dents,out){
 let hit=0;out[0]=out[1]=out[2]=0
 for(const [x,y,z,nx,nz,depth,r] of dents){
  const dx=p[0]-x,dy=(p[1]-y)*.8,dz=p[2]-z,q=hypot(dx,dy,dz)/r;if(q>=1)continue
  // Always towards the middle of the car, whatever sign the contact had.
  const side=-(nx*x+nz*z)>=0?1:-1,f=(1-q*q)**2,k=depth*f*(.62+.76*noise(p[0]*7.3,p[1]*7.3,p[2]*7.3))
  out[0]+=side*nx*k+(noise(p[0]*15+9,p[1]*15,p[2]*15)-.5)*.10*depth*f
  out[1]+=(noise(p[0]*11,p[1]*11+7,p[2]*11)-.42)*.24*depth*f
  out[2]+=side*nz*k+(noise(p[0]*15,p[1]*15,p[2]*15+5)-.5)*.10*depth*f;hit=max(hit,f*min(1,depth*4))
 }
 return hit
}
const skipName=/wheel|tyre|tire|rim|brake|running|contact/i
export function crumple(root,dents,skip=()=>false){
 const key=dents?.length?JSON.stringify(dents):'',u=root.userData
 if((u.dentKey??'')===key)return false
 u.dentKey=key;root.updateMatrixWorld(true)
 const inverse=root.matrixWorld.clone().invert(),m=new T.Matrix4(),n3=new T.Matrix3(),v=new T.Vector3(),n=new T.Vector3(),back=new T.Matrix4(),nb=new T.Matrix3(),out=[0,0,0],step=[0,0,0]
 const walk=o=>{
  if(skipName.test(o.name)||skip(o)||o.isSprite)return
  if(o.isMesh&&!o.isInstancedMesh&&!o.isSkinnedMesh&&o.geometry?.attributes.position){
   const base=o.userData.sound??=o.geometry
   if(o.geometry!==base){o.geometry.dispose();o.geometry=base}
   if(key){
    m.multiplyMatrices(inverse,o.matrixWorld);if(!base.boundingSphere)base.computeBoundingSphere()
    const s=base.boundingSphere.clone().applyMatrix4(m)
    if(dents.some(d=>hypot(d[0]-s.center.x,d[1]-s.center.y,d[2]-s.center.z)<d[6]*1.25+s.radius))bend(o,base)
   }
  }
  for(const c of o.children)walk(c)
 }
 const bend=(o,base)=>{
  const P=base.attributes.position,N=base.attributes.normal,count=P.count
  back.copy(m).invert();n3.getNormalMatrix(m);nb.getNormalMatrix(back)
  const pos=new Float32Array(count*3),nor=N?new Float32Array(count*3):null;let touched=false
  for(let i=0;i<count;i++){
   v.fromBufferAttribute(P,i);const x=v.x,y=v.y,z=v.z;v.applyMatrix4(m);const p=[v.x,v.y,v.z],hit=push(p,dents,out)
   if(hit>0){touched=true;v.set(p[0]+out[0],p[1]+out[1],p[2]+out[2]).applyMatrix4(back);pos[i*3]=v.x;pos[i*3+1]=v.y;pos[i*3+2]=v.z}
   else{pos[i*3]=x;pos[i*3+1]=y;pos[i*3+2]=z}
   if(!N)continue
   n.fromBufferAttribute(N,i)
   if(hit>.01){
    // Tilt the normal by the slope of the displacement field.
    n.applyMatrix3(n3).normalize();const e=.05,g=[0,0,0]
    for(let a=0;a<3;a++){const q=[...p];q[a]+=e;push(q,dents,step);g[a]=((step[0]-out[0])*n.x+(step[1]-out[1])*n.y+(step[2]-out[2])*n.z)/e}
    n.set(n.x-g[0],n.y-g[1],n.z-g[2]).applyMatrix3(nb).normalize()
   }
   nor[i*3]=n.x;nor[i*3+1]=n.y;nor[i*3+2]=n.z
  }
  if(!touched)return
  const g=new T.BufferGeometry();g.index=base.index;for(const k in base.attributes)g.setAttribute(k,base.attributes[k])
  g.setAttribute('position',new T.BufferAttribute(pos,3));if(nor)g.setAttribute('normal',new T.BufferAttribute(nor,3));for(const q of base.groups)g.addGroup(q.start,q.count,q.materialIndex)
  g.computeBoundingSphere();o.geometry=g
 }
 walk(root);return true
}
