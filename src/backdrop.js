// The land beyond the detailed tiles of the second world. One coarse mesh
// carries an air photo drawn from the same roads, woods and roofs, a second
// one the hills around it. Boxes stand for the buildings far away. Whatever
// the tiles cover sinks below them.
import * as T from 'three'
import {hills,fractal,noise} from './land.js'
import {crossSection} from './net.js'
const {min,max,abs,hypot,floor,ceil,round,sin,cos,PI}=Math
const smooth=(a,b,x)=>{const t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
const tones={asphalt:'#6f6e6b',concrete:'#96928a',racing:'#5b5757',cobbles:'#7d7871',gravel:'#a39884',dirt:'#7c6344'}
const STEP=20
function rng(a){return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}
function photograph(w){
 const {origin}=w.net,[x0,y0,x1,y1]=w.land.bounds,K=1.25,W=ceil((x1-x0)/K),H=ceil((y1-y0)/K)
 const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H
 const c=canvas.getContext('2d'),q=8,sw=ceil(W/q),sh=ceil(H/q),small=document.createElement('canvas');small.width=sw;small.height=sh
 const s=small.getContext('2d'),im=s.createImageData(sw,sh)
 for(let j=0;j<sh;j++)for(let i=0;i<sw;i++){
  const x=x0+(i+.5)*q*K,y=y1-(j+.5)*q*K,a=fractal(x/90,y/90,3),b=noise(x/31,y/31)-.5,dry=smooth(.05,.24,fractal(x/140+7,y/140,2)),type=w.soil(origin.x+x,origin.z-y),k=4*(j*sw+i)
  let r=76+38*a+12*b+17*dry,g=90+38*a+12*b+9*dry,l=40+18*a+7*b+11*dry
  if(type!=='grass'){r=r*.45+66;g=g*.45+48;l=l*.45+34}
  im.data[k]=r;im.data[k+1]=g;im.data[k+2]=l;im.data[k+3]=255
 }
 s.putImageData(im,0,0);c.imageSmoothingQuality='high';c.drawImage(small,0,0,sw*q,sh*q)
 const X=x=>(x-origin.x-x0)/K,Y=z=>(y1-(origin.z-z))/K
 const R=rng(5)
 // Shadows first, crowns above, light from the south-west as in most photos.
 for(const pass of [0,1])for(const t of w.trees){
  const r=(t.kind==='fir'?2.3:3.4)*t.size/K,u=X(t.x),v=Y(t.z)
  if(pass){const d=.8+.4*R();c.fillStyle=t.kind==='fir'?`rgb(${38*d|0},${54*d|0},${30*d|0})`:`rgb(${58*d|0},${76*d|0},${34*d|0})`}else c.fillStyle='rgba(20,26,16,.45)'
  c.beginPath();c.arc(u+(pass?0:r*.5),v-(pass?0:r*.45),r,0,7);c.fill()
 }
 for(const f of w.floors){c.fillStyle=tones[f.type]??tones.asphalt;c.fillRect(X(f.x0),Y(f.z0),(f.x1-f.x0)/K,(f.z1-f.z0)/K)}
 for(const kind of ['walk','lane'])for(const r of w.net.roads){
  c.strokeStyle=c.fillStyle=kind==='walk'?'#9d978d':tones[r.trail?'dirt':r.material]??tones.asphalt;c.lineCap='butt'
  const n=max(1,ceil(r.length/10));let last=null
  for(let i=0;i<=n;i++){
   const at=min(r.length-1e-5,max(1e-5,r.length*i/n)),rows=crossSection(r,at).rows.filter(o=>kind==='walk'||o.lane.type!=='sidewalk');if(!rows.length){last=null;continue}
   const hi=max(...rows.map(o=>max(o.t0,o.t1))),lo=min(...rows.map(o=>min(o.t0,o.t1))),a=w.net.pose(r,at,hi),b=w.net.pose(r,at,lo)
   if(last){c.beginPath();c.moveTo(X(last[0].x),Y(last[0].z));c.lineTo(X(a.x),Y(a.z));c.lineTo(X(b.x),Y(b.z));c.lineTo(X(last[1].x),Y(last[1].z));c.closePath();c.fill();c.lineWidth=.6;c.stroke()}
   last=[a,b]
  }
 }
 for(const j of w.net.junctions)if(j.shape){c.fillStyle=tones[j.material]??tones.asphalt;c.beginPath();for(const p of j.shape.outline)c.lineTo(X(p.x),Y(p.z));c.closePath();c.fill()}
 for(const b of w.buildings){
  c.save();c.translate(X(b.x),Y(b.z));c.rotate(b.h);c.fillStyle='rgba(16,18,20,.5)';const k=min(9,b.height*.35)/K;c.fillRect(-b.w/2/K+k*.4,-b.l/2/K-k,b.w/K,b.l/K+k)
  const d=.85+.3*R();c.fillStyle=b.style==='de'?`rgb(${132*d|0},${72*d|0},${52*d|0})`:`rgb(${128*d|0},${126*d|0},${120*d|0})`;c.fillRect(-b.w/2/K,-b.l/2/K,b.w/K,b.l/K);c.restore()
 }
 if(w.pond){c.fillStyle='#3c4a44';c.beginPath();c.arc(X(w.pond.x),Y(w.pond.z),w.pond.r/K,0,7);c.fill()}
 return canvas
}
// Fields, hedges and woods for the land outside, eighteen kilometres wide.
const RADIUS=9000
const woodAt=(x,y)=>smooth(.0,.07,fractal(x/210+9,y/210,3)+.05*smooth(1800,5200,hypot(x,y))+.55*fractal(x/900+3,y/900,2))
// middle, OUT: the large map lies further east than the old one, so its surroundings are centred on it.
function countryside(cx=0,cy=0,OUT=9000){
 const N=2048,canvas=document.createElement('canvas');canvas.width=canvas.height=N
 const c=canvas.getContext('2d'),R=rng(41),M=34,cell=N/M,at=(i,j)=>{const n=rng(i*131+j*7919+5);n();return [(i+(n()-.5)*.55)*cell,(j+(n()-.5)*.55)*cell]}
 const crops=['#5f6b36','#74703f','#8d7f49','#516130','#97884f','#6b5a38','#5a6a35','#7c7844','#48592c','#715f3e']
 c.fillStyle='#5f6b36';c.fillRect(0,0,N,N)
 for(let j=-1;j<=M;j++)for(let i=-1;i<=M;i++){
  const a=at(i,j),b=at(i+1,j),d=at(i,j+1),e=at(i+1,j+1),strips=2+floor(R()*4),along=R()<.5,mix=(p,q,t)=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]
  for(let n=0;n<strips;n++){
   const u=n/strips,v=(n+1)/strips,P=along?[mix(a,b,u),mix(a,b,v),mix(d,e,v),mix(d,e,u)]:[mix(a,d,u),mix(a,d,v),mix(b,e,v),mix(b,e,u)]
   c.fillStyle=crops[floor(R()*crops.length)];c.beginPath();for(const p of P)c.lineTo(...p);c.closePath();c.fill()
   c.strokeStyle=R()<.4?'rgba(48,62,34,.8)':'rgba(150,140,110,.35)';c.lineWidth=R()<.4?1.3:.7;c.stroke()
  }
 }
 // Woods from the same formula that plants the trees inside.
 const n=N/3|0,mask=document.createElement('canvas');mask.width=mask.height=n;const m=mask.getContext('2d'),im=m.createImageData(n,n)
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){const x=cx+(i+.5)/n*2*OUT-OUT,y=cy+OUT-(j+.5)/n*2*OUT,q=4*(j*n+i),g=.8+.4*noise(x/70,y/70);im.data[q]=44*g;im.data[q+1]=60*g;im.data[q+2]=32*g;im.data[q+3]=255*woodAt(x,y)}
 m.putImageData(im,0,0);c.imageSmoothingQuality='high';c.drawImage(mask,0,0,N,N)
 return canvas
}
const picture=canvas=>{const t=new T.CanvasTexture(canvas);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;return t}
export function backdrop(adopt){
 const eye={value:new T.Vector3()},reach={value:900},snow={value:0},season={value:new T.Color(1,1,1)}
 // Everything inside the tiles is lowered or folded away.
 const field=map=>{
  const m=new T.MeshStandardMaterial({map,roughness:1,metalness:0})
  m.onBeforeCompile=s=>{
   Object.assign(s.uniforms,{tileEye:eye,tileReach:reach,farSnow:snow,farSeason:season})
   s.vertexShader='uniform vec3 tileEye;uniform float tileReach;attribute float crown;varying float crownP;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
    {vec2 g=(modelMatrix*vec4(position,1.)).xz-tileEye.xz;float o=smoothstep(tileReach-70.,tileReach-6.,length(g));crownP=crown*o;transformed.y+=crown*11.*o-mix(60.,.7,o);}`) // far below the ground near the eye: 16 m, as until 0.119, reached into the tunnels under a hill
   s.fragmentShader='uniform float farSnow;uniform vec3 farSeason;varying float crownP;\n'+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
    diffuseColor.rgb*=farSeason;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.78,.81,.85),farSnow*(1.-.55*crownP));`)
  }
  adopt(m);return m
 }
 const block=new T.MeshStandardMaterial({color:0xffffff,roughness:.85})
 block.onBeforeCompile=s=>{
  Object.assign(s.uniforms,{tileEye:eye,tileReach:reach})
  s.vertexShader='uniform vec3 tileEye;uniform float tileReach;varying vec3 wallP;varying vec3 sizeP;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   {vec3 c=instanceMatrix[3].xyz;sizeP=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));wallP=vec3(position.x*sizeP.x,(position.y+.5)*sizeP.y,position.z*sizeP.z);transformed*=step(tileReach-20.,distance(c.xz,tileEye.xz));}`)
  // Rows of windows, softened by distance.
  s.fragmentShader='varying vec3 wallP;varying vec3 sizeP;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   {float along=abs(wallP.x)>sizeP.x*.499?wallP.z:wallP.x;vec2 g=vec2(along/3.3,wallP.y/3.1),f=abs(fract(g)-.5),d=fwidth(g);float soft=1.-smoothstep(.25,.9,max(d.x,d.y));
   float pane=(1.-smoothstep(.24-d.x,.24+d.x,f.x))*(1.-smoothstep(.27-d.y,.27+d.y,f.y));float side=step(wallP.y,sizeP.y*.998);diffuseColor.rgb*=1.-side*.62*mix(.26,pane,soft);}`)
 }
 adopt(block)
 let parts=[];const outer={}
 const free=()=>{for(const o of parts){o.removeFromParent();o.geometry.dispose();if(!o.userData.keep){o.material.map?.dispose();if(o.material!==block)o.material.dispose()}}parts=[]}
 function mesh(P,U,C,I,material){
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));g.setAttribute('crown',new T.Float32BufferAttribute(C,1));g.setIndex(I);g.computeVertexNormals()
  const o=new T.Mesh(g,material);o.frustumCulled=false;o.castShadow=o.receiveShadow=false;o.matrixAutoUpdate=false;return o
 }
 function load(root,w){
  free()
  const {origin}=w.net,[x0,y0,x1,y1]=w.land.bounds
  {
   const nx=ceil((x1-x0)/STEP),ny=ceil((y1-y0)/STEP),P=[],U=[],C=[],I=[],wood=new Float32Array((nx+1)*(ny+1))
   for(const t of w.trees){if(t.kind==='street')continue;const i=round((t.x-origin.x-x0)/STEP),j=round((origin.z-t.z-y0)/STEP);if(i>=0&&j>=0&&i<=nx&&j<=ny)wood[j*(nx+1)+i]+=.42}
   for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){const x=min(x1,x0+i*STEP),y=min(y1,y0+j*STEP),X=origin.x+x,Z=origin.z-y;P.push(X,w.land.height(X,Z),Z);U.push((x-x0)/(x1-x0),(y-y0)/(y1-y0));C.push(min(1,wood[j*(nx+1)+i]))
    if(i&&j){const k=j*(nx+1)+i;I.push(k-nx-2,k-nx-1,k,k-nx-2,k,k-1)}}
   const map=picture(photograph(w)),o=mesh(P,U,C,I,field(map));o.name='Air photo';root.add(o);parts.push(o)
  }
  {
   const S=110,wide=!!w.wide,OUT=wide?10500:RADIUS,cx=wide?round((x0+x1)/2/S)*S:0,cy=wide?round((y0+y1)/2/S)*S:0,n=ceil(2*OUT/S),P=[],U=[],C=[],I=[]
   // The border of the inner mesh is matched by its own row of points.
   const snap=(v,a,b)=>abs(v-a)<S/2?a:abs(v-b)<S/2?b:v
   for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
    const x=snap(cx-OUT+i*S,x0,x1),y=snap(cy-OUT+j*S,y0,y1),r=hypot(x,y),
     // The far mountains rise from the border of the map on, never at it: there both sheets must meet.
     rise=(wide?smooth(250,4200,hypot(max(0,x0-x,x-x1),max(0,y0-y,y-y1))):smooth(2600,7000,r))*(70+190*fractal(x/1500+2,y/1500,3)),inside=x>=x0&&x<=x1&&y>=y0&&y<=y1
    P.push(origin.x+x,hills(x,y,w.wide)+rise,origin.z-y);U.push((x-cx+OUT)/(2*OUT),(y-cy+OUT)/(2*OUT));C.push(inside?0:woodAt(x,y))
    if(i&&j){const k=j*(n+1)+i,X=cx-OUT+(i-.5)*S,Y=cy-OUT+(j-.5)*S;if(!(X>x0&&X<x1&&Y>y0&&Y<y1))I.push(k-n-2,k-n-1,k,k-n-2,k,k-1)}
   }
   const o=mesh(P,U,C,I,outer[wide]??=field(picture(countryside(cx,cy,OUT))));o.userData.keep=true;o.name='Countryside';root.add(o);parts.push(o)
  }
  if(w.buildings.length){
   const g=new T.BoxGeometry(1,1,1),o=new T.InstancedMesh(g,block,w.buildings.length),m=new T.Matrix4(),q=new T.Quaternion(),up=new T.Vector3(0,1,0),col=new T.Color()
   w.buildings.forEach((b,i)=>{q.setFromAxisAngle(up,-b.h);m.compose(new T.Vector3(b.x,b.y+b.height/2-.3,b.z),q,new T.Vector3(b.w*.97,b.height*.985,b.l*.97));o.setMatrixAt(i,m);const d=.8+.4*noise(b.x*.31,b.z*.27);o.setColorAt(i,b.style==='us'?col.setRGB(.36*d,.22*d,.17*d):b.style==='cn'?col.setRGB(.52*d,.49*d,.45*d):col.setRGB(.56*d,.52*d,.44*d))})
   o.frustumCulled=false;o.castShadow=o.receiveShadow=false;o.userData.keep=true;o.name='Far buildings';root.add(o);parts.push(o)
  }
 }
 const tint={spring:[1.02,1.06,.96],summer:[1,1,1],autumn:[1.18,.96,.78],winter:[1.05,.95,.88]}
 return {load,update(e,limit,w){eye.value.set(e.x,0,e.z);reach.value=limit;snow.value=w.snow;season.value.setRGB(...(tint[w.season]??tint.summer))},get parts(){return parts}}
}
