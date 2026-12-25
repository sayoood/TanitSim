// The solid side of a filmed street: a light mesh of its surface and simple bodies of the filmed road users. Nobody sees them in a picture.
// They are switched on only while a sensor measures distances (LiDAR) or writes labels.
import * as T from 'three'
/** Reads shell.bin (made by real/solids.py): corner points, colours, faces; map frame (east, north, up) becomes x east, y up, z south. */
export function readShell(buf){
 const [magic,n,m]=new Uint32Array(buf,0,3);if(magic!==0x31485354)throw Error('Not a street surface')
 const box=new Float32Array(buf,12,6),index=new Uint32Array(buf,36,m*3),p=new Uint16Array(buf,36+m*12,n*3),c=new Uint8Array(buf,36+m*12+n*6,n*3),pos=new Float32Array(n*3),col=new Float32Array(n*3),s=[0,1,2].map(i=>(box[i+3]-box[i])/65535)
 for(let i=0;i<n*3;i+=3){pos[i]=box[0]+p[i]*s[0];pos[i+1]=box[2]+p[i+2]*s[2];pos[i+2]=-(box[1]+p[i+1]*s[1]);for(let k=0;k<3;k++){const v=c[i+k]/255;col[i+k]=v<=.04045?v/12.92:((v+.055)/1.055)**2.4}}
 return {pos,col,index:index.slice()}
}
const SIDE={car:[[-.5,.2],[-.495,.6],[-.40,.70],[-.30,.97],[-.18,1],[.06,.98],[.22,.68],[.44,.58],[.5,.4],[.495,.2]],box:[[-.5,.12],[-.5,1],[.40,1],[.47,.92],[.5,.5],[.5,.12]],man:[[-.4,0],[-.3,.5],[-.35,.8],[-.2,1],[.2,1],[.35,.8],[.3,.5],[.4,0]]}
/** Body of a road user: its outline from the side, narrower at the roof. Origin on the road, forward is -z. */
export function bodyShape(kind,[l,w,h]){
 const key=kind==='car'?'car':kind==='person'||kind==='bike'||kind==='motorbike'?'man':'box',P=SIDE[key],n=P.length,pos=[],ix=[]
 for(const s of [-1,1])for(const [a,b] of P)pos.push(s*w/2*(key==='car'&&b>.8?.80:key==='man'&&b>.85?.5:1),b*h,-a*l)
 for(const s of [0,1]){pos.push((s?1:-1)*w/2,h*.45,0);const c=2*n+s;for(let i=0;i<n;i++){const a=s*n+i,b=s*n+(i+1)%n;s?ix.push(c,a,b):ix.push(c,b,a)}}
 for(let i=0;i<n;i++){const j=(i+1)%n;ix.push(i,j,n+i,j,n+j,n+i)}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(ix);g.computeVertexNormals();return g
}
export function realSolid(scene){
 const root=new T.Group();root.name='real solid';root.visible=false;scene.add(root)
 const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.95,side:T.DoubleSide,name:'filmed street'}),skin=new T.MeshStandardMaterial({color:0x8a8d90,roughness:.5,side:T.DoubleSide,name:'filmed road user'}),bodies=new Map();let shell=null,key=null
 function load(id,buf){
  if(shell){root.remove(shell);shell.geometry.dispose()}for(const b of bodies.values()){root.remove(b);b.geometry.dispose()}bodies.clear();key=id;shell=null;if(!buf)return
  const s=readShell(buf),g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(s.pos,3));g.setAttribute('color',new T.BufferAttribute(s.col,3));g.setIndex(new T.BufferAttribute(s.index,1));g.computeVertexNormals();shell=new T.Mesh(g,paint);shell.name='filmed street';shell.frustumCulled=false;root.add(shell)
 }
 /** Bodies at the places of the filmed road users. */
 function follow(list){
  const seen=new Set
  for(const a of list){let b=bodies.get(a.realId);if(!b){b=new T.Mesh(bodyShape(a.label??a.kind,[a.l??.5,a.w??.5,a.height??1.7]),skin);b.name='filmed '+(a.label??a.kind);b.rotation.order='YXZ';bodies.set(a.realId,b);root.add(b)}
   b.userData.rasterId=a.id;b.userData.label=a.label??a.kind;b.position.set(a.x,a.ground??0,a.z);b.rotation.set(a.pitch??0,-a.h,0);b.visible=true;seen.add(a.realId)}
  for(const [id,b] of bodies)if(!seen.has(id))b.visible=false
 }
 return {root,load,follow,show(on){root.visible=!!on},get ready(){return !!shell},get id(){return key},bodies}
}
