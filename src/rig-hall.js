// Halls 2 and 3 of TanitRLGym: a light studio like those where car makers judge the paint of a new car. Dark glossy floor, large light fields
// under a black roof, oak fins on the walls, displays between them. Renderer, reflection, camera and picture are those of hall 1.
import * as T from 'three'
import {Hall} from './gym-hall.js'
import {loadRig,RigStations} from './rig-stations.js'
import {loadCharge,ChargeStations} from './charge-stations.js'
import {DIMS as BAYS,PLATE as BAY,layout as bays} from './charge-layout.js'
import {PX,PZ,AISLE,CROSS,BLOCK,PLATE,layout} from './rig-layout.js'
import {RigBoards} from './rig-board.js'
import {ChargeBoards} from './charge-board.js'
import {mergeGeometries} from '../vendor/BufferGeometryUtils.js'
export {layout}
export class RigHall extends Hall{
 constructor(canvas,number=2){super(canvas);this.number=number;const three=number===3;this.dims=three?BAYS:{PX,PZ,AISLE,CROSS,BLOCK};this.title=three?'Hall 3: Integration hall':'Hall 2: The car door';this.ringX=(three?BAY:PLATE).x;this.ringZ=(three?BAY:PLATE).z;Object.assign(this.quality,{near:4.4,mid:12,place:6.5})}
 async load(G,base='public/'){this.G=G;this.assets=await(this.number===3?loadCharge(G,base):loadRig(G,base));this.films=this.assets.films}
 build(n){
  this.clear();const S=this.scene,{AISLE}=this.dims;this.layout=this.plan(n);this.n=n;this.root=new T.Group();S.add(this.root)
  this.stations=this.places();this.root.add(this.stations.root);this.U=this.stations.U
  this.lights();this.sun.intensity=1.15;this.sun.color.set('#fffaf2');this.structure()
  const f=v=>v.toFixed(4);this.floor({color:'#24272a',rough:'mix(.22,.36,gN)',gloss:'.055+.70*pow(1.-nv,5.)',marks:`float ax=abs(p.x);float mid=ln(ax-${f(AISLE/2-.32)},.012,e);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.46,.46),mid*.9);`})
  this.ring.geometry.dispose();this.ring.geometry=(this.number===3?new T.RingGeometry(2.46,2.50,128):new T.RingGeometry(1.86,1.90,96)).rotateX(-Math.PI/2);this.bake();this.home()
 }
  // what hall 4 does in its own way
 plan(n){return this.number===3?bays(n):layout(n)}
 places(){return new (this.number===3?ChargeStations:RigStations)(this.assets,this.layout,{mirror:true})}
 boards(o){return this.number===3?new ChargeBoards(o):new RigBoards(this.number,o)}
 structure(){
  const {W,D,H,zMin,zMax,rowZ,cols,rows}=this.layout,{PX,PZ,AISLE,BLOCK}=this.dims,R=this.root,z0=-D/2-1.5,z1=D/2-1.5,x0=-W/2,x1=W/2;this.box={x0,x1,z0,z1,H}
  const add=(g,m,l=[0,1])=>{const o=new T.Mesh(g,m);o.layers.disableAll();l.forEach(k=>o.layers.enable(k));R.add(o);return o},std=(c,r=.6,m=0)=>new T.MeshStandardMaterial({color:c,roughness:r,metalness:m}),light=(r,g,b)=>new T.MeshBasicMaterial({color:new T.Color(r,g,b)})
  const boxes=(list,m,l=[0,1])=>{if(!list.length)return;const g=new T.BoxGeometry(1,1,1),o=new T.InstancedMesh(g,m,list.length),M=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler();list.forEach(([x,y,z,a,b,c,rx=0,ry=0,rz=0],i)=>o.setMatrixAt(i,M.compose(new T.Vector3(x,y,z),q.setFromEuler(e.set(rx,ry,rz)),new T.Vector3(a,b,c))));o.frustumCulled=false;o.layers.disableAll();l.forEach(k=>o.layers.enable(k));R.add(o);return o}
  // shell: walls of dark plaster, black roof
  const plane=(w,h,x,y,z,rx,ry)=>{const g=new T.PlaneGeometry(w,h);if(rx)g.rotateX(rx);if(ry)g.rotateY(ry);g.translate(x,y,z);return g},plaster=std('#2a2d30',.85);add(mergeGeometries([plane(D,H,x0,H/2,(z0+z1)/2,0,Math.PI/2),plane(D,H,x1,H/2,(z0+z1)/2,0,-Math.PI/2)]),plaster);add(plane(W,H,0,H/2,z0,0,0),std('#101214',.8));add(plane(W,H,0,H/2,z1,0,Math.PI),plaster);add(plane(W,D,0,H,(z0+z1)/2,Math.PI/2,0),std('#08090a',.95))
  // light fields: one large frame of light over each group of places, with a soft field inside. They draw the lines on the paint
  const half=cols/2,bw=half*PX,frames=[],fields=[],shell=[],rods=[],yl=H-1.55,blocks=Math.ceil(rows/BLOCK)
  for(let b=0;b<blocks;b++){const r0=b*BLOCK,r1=Math.min(rows,r0+BLOCK)-1,za=rowZ[r0]+PZ/2,zb=rowZ[r1]-PZ/2,zc=(za+zb)/2,d=za-zb-.5;for(const s of [-1,1]){const x=s*(AISLE/2+bw/2),w=bw-.5;fields.push([x,yl+.10,zc,w*.80,.02,d*.80]);shell.push([x,yl+.15,zc,w+.24,.07,d+.24]);for(const q of [-1,1]){frames.push([x+q*w/2,yl,zc,.09,.05,d+.09],[x,yl,zc+q*d/2,w-.09,.05,.09]);for(const t of [-1,1])rods.push([x+q*w*.42,(yl+H)/2+.08,zc+t*d*.42,.012,H-yl-.18,.012])}}}
  boxes(shell,std('#15171a',.7));boxes(rods,std('#5b6167',.5,.6),[0]);this.lamp=light(6.6,6.4,6.1);boxes(frames,this.lamp)
  this.sky=light(1.30,1.30,1.29);boxes(fields,this.sky)
  // two thin lines of light along the main aisle
  boxes([-1,1].map(s=>[s*(AISLE/2-.55),yl+.35,(z0+z1)/2+3.2,.035,.03,D-10]),light(1.1,6.2,4.6));boxes([-1,1].map(s=>[s*(AISLE/2-.55),yl+.40,(z0+z1)/2+3.2,.08,.07,D-9.9]),std('#0d0f10',.6))
  // displays, and oak fins with light behind them where no display hangs
  const glass=map=>new T.MeshBasicMaterial({map,color:new T.Color(1.55,1.55,1.55)});this.displays=this.boards({glass,frame:std('#0b0d0f',.35,.5),glow:light(.25,2.6,2.05)});const before=R.children.length;this.displays.place(R,{x0,x1,z0,z1,layers:[0,1],gates:[],width:Math.min(6.2,D/3-1),foot:1.05,side:.30});const used=R.children.slice(before).filter(o=>/screen/.test(o.name)&&Math.abs(o.rotation.y)>1).map(o=>[o.position.z,o.geometry.parameters.width/2+.35])
  const fin=[],glow=[],skirt=[];for(const s of [-1,1]){const x=s*(W/2-.12);for(let z=z0+.35;z<z1-.2;z+=.42)if(!used.some(([c,w])=>Math.abs(z-c)<w))fin.push([x,H/2-.35,z,.24,H-1.9,.055]);skirt.push([s*(W/2-.03),.09,(z0+z1)/2,.06,.18,D]);glow.push([s*(W/2-.05),H-1.18,(z0+z1)/2,.03,.05,D-.4],[s*(W/2-.05),.40,(z0+z1)/2,.03,.035,D-.4])}
  const oak=std('#8a5a34',.62);oak.onBeforeCompile=s=>{s.vertexShader='varying vec3 vW;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvW=(instanceMatrix*vec4(position,1.)).xyz;');s.fragmentShader='varying vec3 vW;\n'+s.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n{float k=floor(vW.z/.42+.5);float a=sin(vW.y*2.1+k*3.7+sin(vW.y*.9+k)*2.)*.5+.5,b=sin(vW.x*190.+a*7.+sin(vW.y*5.+k*2.)*1.3)*.5+.5;diffuseColor.rgb*=.72+.34*mix(a,b,.5)+.12*fract(sin(k*12.9898)*43758.5);}')};boxes(fin,oak);boxes(glow,light(3.4,2.5,1.5));boxes(skirt,std('#0b0c0d',.5))
  // entrance side: name of the hall in light letters
  const c=document.createElement('canvas');c.width=2048;c.height=320;const g=c.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,2048,320);g.fillStyle='#fff';g.font='650 170px "Segoe UI",Arial';g.textAlign='center';g.textBaseline='middle';g.fillText(this.title,1024,165);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;const sg=new T.Mesh(new T.PlaneGeometry(9.2,1.44),new T.MeshBasicMaterial({map:t,color:new T.Color(3.2,3.1,2.9),blending:T.AdditiveBlending,transparent:true,depthWrite:false}));sg.position.set(0,H*.55,z1-.04);sg.rotation.y=Math.PI;sg.layers.enable(1);R.add(sg)
 }
 // hall 3: a robot that is working at the flap or with the plug right now
 worker(){let b=-1,best=-1;for(let i=0;i<this.n;i++){const q=this.stations.info(i);if(q[6]<1.5||q[13]>.5)continue;const v=(q[6]>2.5?q[5]>.03&&q[5]<.6:q[5]>.25&&q[5]<.62?1:.4)*1-i*1e-4;if(v>best){best=v;b=i}}return b}
 pickFocus(){const L=this.layout,k=this.selected>=0?this.selected:Math.min(this.n-1,Math.floor(L.rows*.5)*L.cols+L.cols/2);return L.st[k]}
 home(k='hall'){
  const L=this.layout,g=this.goal,p=this.pickFocus(),X=p.x,Z=p.z;this.preset=k
  if(k==='hall')Object.assign(g,{x:0,y:.75,z:(L.zMax+L.zMin)/2-1,dist:Math.min(20,(L.zMax-L.zMin)*.80+4),az:-.50,el:.22,fov:44})
  else if(k==='wall')Object.assign(g,{x:0,y:2.3,z:L.zMin+2,dist:14,az:0,el:.02,fov:50})
  else if(k==='row')Object.assign(g,{x:X-.4,y:.7,z:Z,dist:7.2,az:-1.15,el:.17,fov:40})
  else if(k==='robot')Object.assign(g,{x:X-.55,y:.72,z:Z+.05,dist:3.3,az:-1.02,el:.17,fov:42})
  else if(k==='front')Object.assign(g,this.number===3?{x:X-.30,y:.72,z:Z-.45,dist:3.0,az:2.40,el:.46,fov:44}:{x:X-.45,y:.70,z:Z-.1,dist:3.3,az:-2.35,el:.18,fov:42})
  else if(k==='seat')Object.assign(g,{x:X-.22,y:.70,z:Z-.10,dist:1.95,az:1.92,el:.36,fov:46})
  else if(k==='handle')Object.assign(g,{x:X-.56,y:.78,z:Z+.16,dist:1.15,az:-.55,el:.22,fov:44})
  else if(k==='flap')Object.assign(g,{x:X-.62,y:.80,z:Z-.86,dist:1.55,az:-.42,el:.30,fov:44})
  else if(k==='station')Object.assign(g,{x:X-1.02,y:.92,z:Z-1.06,dist:1.75,az:.55,el:.16,fov:44})
  else if(k==='top')Object.assign(g,{x:X-.45,y:.4,z:Z,dist:4.4,az:-1.57,el:1.05,fov:42})
 }
 pick(nx,ny){const o=this.camera.position,d=new T.Vector3(nx,ny,.5).unproject(this.camera).sub(o).normalize();let best=-1,t0=1e9;for(const s of this.layout.st){const c=[s.x-.35-o.x,.65-o.y,s.z-o.z],t=c[0]*d.x+c[1]*d.y+c[2]*d.z;if(t<0||t>t0)continue;const q=(c[0]-d.x*t)**2+(c[1]-d.y*t)**2+(c[2]-d.z*t)**2;if(q<.9){best=s.i;t0=t}}return best}
}
