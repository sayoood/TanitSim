// Collects quads for one chunk and one material and uploads them once.
import * as T from 'three'
const {hypot,cos,sin,PI}=Math
// Values of attributes that a caller leaves out.
const rest={edge:[500,500,-1]}
export class Mesher{
 constructor(extra){this.extra=extra;this.p=[];this.n=[];this.i=[];this.count=0;this.a={};for(const k in extra)this.a[k]=[]}
 v(x,y,z,nx,ny,nz,a){this.p.push(x,y,z);this.n.push(nx,ny,nz);for(const k in this.extra){const w=a[k]??rest[k];if(typeof w==='number')this.a[k].push(w);else for(let i=0;i<w.length;i++)this.a[k].push(w[i])}return this.count++}
 tri(a,b,c){this.i.push(a,b,c)}
 // a, b on one station from left to right, c, d on the next one.
 strip(a,b,c,d){this.i.push(a,b,c,b,d,c)}
 // Corners counter-clockwise seen from the front. at: one attribute set or four.
 quad(a,b,c,d,at,normal=null){
  let n=normal
  if(!n){const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[d[0]-a[0],d[1]-a[1],d[2]-a[2]];n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];const l=hypot(...n)||1;n=n.map(q=>q/l)}
  const s=Array.isArray(at)?at:[at,at,at,at],k=[a,b,c,d].map((q,i)=>this.v(q[0],q[1],q[2],n[0],n[1],n[2],s[i]))
  this.i.push(k[0],k[1],k[2],k[0],k[2],k[3])
 }
 // Upright box around a centre, turned clockwise by rot. No underside.
 box(x,y,z,w,h,d,rot,at){
  const c=cos(rot),s=sin(rot),p=(u,v,t)=>[x+u*c-t*s,y+v,z+u*s+t*c],a=w/2,b=h/2,e=d/2
  this.quad(p(-a,-b,e),p(a,-b,e),p(a,b,e),p(-a,b,e),at);this.quad(p(a,-b,-e),p(-a,-b,-e),p(-a,b,-e),p(a,b,-e),at)
  this.quad(p(a,-b,e),p(a,-b,-e),p(a,b,-e),p(a,b,e),at);this.quad(p(-a,-b,-e),p(-a,-b,e),p(-a,b,e),p(-a,b,-e),at)
  this.quad(p(-a,b,e),p(a,b,e),p(a,b,-e),p(-a,b,-e),at)
 }
 // Tube between two points with two radii.
 tube(a,b,r0,r1,at,n=8){
  const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],l=hypot(...d)||1,u=Math.abs(d[1]/l)>.9?[1,0,0]:[0,1,0]
  const e=[d[1]*u[2]-d[2]*u[1],d[2]*u[0]-d[0]*u[2],d[0]*u[1]-d[1]*u[0]],m=hypot(...e);for(let i=0;i<3;i++)e[i]/=m
  const f=[(d[1]*e[2]-d[2]*e[1])/l,(d[2]*e[0]-d[0]*e[2])/l,(d[0]*e[1]-d[1]*e[0])/l],v=[]
  for(let i=0;i<=n;i++){const q=i/n*2*PI,N=[0,1,2].map(k=>e[k]*cos(q)+f[k]*sin(q));v.push([this.v(a[0]+N[0]*r0,a[1]+N[1]*r0,a[2]+N[2]*r0,...N,at),this.v(b[0]+N[0]*r1,b[1]+N[1]*r1,b[2]+N[2]*r1,...N,at)])}
  for(let i=0;i<n;i++)this.i.push(v[i][0],v[i+1][0],v[i][1],v[i+1][0],v[i+1][1],v[i][1])
 }
 get empty(){return !this.i.length}
 geometry(origin=null){
  const g=new T.BufferGeometry(),p=new Float32Array(this.p)
  if(origin)for(let i=0;i<p.length;i+=3){p[i]-=origin.x;p[i+1]-=origin.y??0;p[i+2]-=origin.z}
  g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('normal',new T.BufferAttribute(new Float32Array(this.n),3))
  for(const k in this.extra)g.setAttribute(k,new T.BufferAttribute(new Float32Array(this.a[k]),this.extra[k]))
  g.setIndex(this.count>65535?new T.BufferAttribute(new Uint32Array(this.i),1):new T.BufferAttribute(new Uint16Array(this.i),1))
  g.computeBoundingSphere();return g
 }
 mesh(material,origin,shadow=true){
  const m=new T.Mesh(this.geometry(origin),material);m.position.set(origin.x,origin.y??0,origin.z);m.castShadow=shadow;m.receiveShadow=true;m.matrixAutoUpdate=false;m.updateMatrix();return m
 }
}
// edge: metres to the left and right border of the carriageway (+1000 at a
// kerb, 500 = none) and the kind of road history.
export const groundAttributes={metre:2,surf:4,cover:4,shade:1,edge:3}
// mark: metres across a line and half its width, or a place in the glyphs.
export const paintAttributes={ink:4,mark:4}
export const decalAttributes={spot:3}
export const wallAttributes={metre:2,tint:4}
export const glassAttributes={metre:2,room:4}
export const plainAttributes={color:3}
