// Single objects of the second world: petrol station, stand, gantries, rocks.
import * as T from 'three'
import {Mesher,plainAttributes,wallAttributes,glassAttributes} from './mesher.js'
import {WALL} from './site-materials.js'
import {gymHall} from './hall-world.js'
const {sin,cos,PI,abs,max,floor}=Math
const canvasMat=(key,w,h,draw,k,emissive=0)=>{
 k.cache??=new Map();if(k.cache.has(key))return k.cache.get(key)
 const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
 const m=new T.MeshStandardMaterial({map,roughness:.5});if(emissive){m.emissiveMap=map;m.emissive=new T.Color(1,1,1);m.emissiveIntensity=emissive}
 k.illuminance.affect(m,'site-plain');k.cache.set(key,m);return m
}
const panel=(q,m,w,h,x,y,z,ry=0)=>{const o=new T.Mesh(new T.PlaneGeometry(w,h),m);o.position.set(x,y,z);o.rotation.y=ry;q.add(o);return o}
const lines=(rows,bg,fg,size=.3)=>(g,w,h)=>{g.fillStyle=bg;g.fillRect(0,0,w,h);g.fillStyle=fg;g.textAlign='center';g.textBaseline='middle';rows.forEach((t,i)=>{g.font='bold '+h*size+'px Bahnschrift,Arial';g.fillText(t,w/2,h*(i+.5+.02)/rows.length,w*.92)})}
const seeded=n=>{let a=n*7919+13|0;return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}
const rocks=[]
function rock(i,k){
 if(rocks[i])return rocks[i]
 // A lump with flat breaks, relief from three scales of noise.
 const g=new T.IcosahedronGeometry(.62,4).toNonIndexed(),p=g.attributes.position,r=seeded(i+3),planes=Array.from({length:9},()=>{const v=new T.Vector3(r()-.5,r()-.5,r()-.5).normalize();return [v,.36+.16*r()]}),v=new T.Vector3()
 for(let j=0;j<p.count;j++){v.fromBufferAttribute(p,j);for(const [n,d] of planes){const q=v.dot(n);if(q>d)v.addScaledVector(n,d-q)}const s=1+.035*sin(v.x*11+i)+.03*sin(v.y*17+v.z*9)+.018*sin(v.z*31+v.x*23);p.setXYZ(j,v.x*s*1.25,v.y*s*.85,v.z*s)}
 g.computeVertexNormals()
 const metre=new Float32Array(2*p.count),tint=new Float32Array(4*p.count);for(let j=0;j<p.count;j++){const n=g.attributes.normal;const a=abs(n.getX(j))>abs(n.getZ(j));metre.set([a?p.getZ(j)*1.6:p.getX(j)*1.6,(abs(n.getY(j))>.7?p.getZ(j):p.getY(j))*1.6],2*j);tint.set([.27,.25,.225,WALL.concrete],4*j)}
 g.deleteAttribute('uv');g.setAttribute('metre',new T.BufferAttribute(metre,2));g.setAttribute('tint',new T.BufferAttribute(tint,4));g.userData.shared=true;return rocks[i]=g
}
export function propMesh(p,k){
 const q=new T.Group(),{plain,metal,wall,glass}=k,shadow=o=>{o.castShadow=o.receiveShadow=true;return o}
 q.position.set(p.x,p.y??0,p.z);q.rotation.y=-(p.h??0)
 const solid=new Mesher(plainAttributes),steel=new Mesher(plainAttributes),walls=new Mesher(wallAttributes),panes=new Mesher(glassAttributes),grey={color:[.42,.43,.44]},white={color:[.62,.63,.62]},teal={color:[.03,.20,.18]}
 if(p.kind==='rock'){const o=shadow(new T.Mesh(rock(p.seed,k),wall));o.scale.setScalar(p.size);o.rotation.set(p.seed*.3,p.h,p.seed*.2);q.add(o);return q}
 if(p.kind==='log'){const r=(p.rise??0)/2;solid.tube([-p.length/2,.17-r,0],[p.length/2,.20+r,0],.19,.155,{color:[.13,.095,.07]},12);solid.tube([p.length/2-.01,.2+r,0],[p.length/2,.2+r,0],.155,.001,{color:[.42,.32,.2]},12)}
 else if(p.kind==='cone'){solid.box(0,.02,0,.36,.04,.36,0,{color:[.02,.02,.02]});solid.tube([0,.04,0],[0,.22,0],.135,.098,{color:[.62,.13,.02]},14);solid.tube([0,.22,0],[0,.36,0],.098,.066,{color:[.68,.67,.64]},14);solid.tube([0,.36,0],[0,.5,0],.066,.03,{color:[.62,.13,.02]},14)}
 else if(p.kind==='pump'){
  walls.box(0,.09,0,1.15,.18,5.2,0,{metre:[0,0],tint:[.40,.39,.37,WALL.concrete]})
  for(const z of [-1.25,1.25]){solid.box(0,1.05,z,.52,1.75,1.05,0,white);solid.box(0,1.98,z,.56,.16,1.1,0,teal);for(const s of [-1,1]){panel(q,canvasMat('pump',256,384,(g,w,h)=>{g.fillStyle='#e9ecea';g.fillRect(0,0,w,h);g.fillStyle='#0c1a1c';g.fillRect(26,24,w-52,130);g.fillStyle='#9ff3da';g.font='bold 44px Consolas';g.fillText('  45.20 €',34,78);g.fillText('  26.13 L',34,132);['Super E10','Super','Diesel'].forEach((t,i)=>{g.fillStyle=['#157347','#2c5aa0','#222'][i];g.fillRect(26,190+i*60,w-52,48);g.fillStyle='#fff';g.font='bold 30px Bahnschrift,Arial';g.fillText(t,44,224+i*60)})},k,.05),.9,1.35,s*.262,1.12,z,s*PI/2);for(const d of [-.32,0,.32]){steel.box(s*.30,.95,z+d,.07,.26,.07,0,{color:[.03,.03,.03]});solid.tube([s*.31,.85,z+d],[s*.36,.42,z+d*1.1],.013,.013,{color:[.02,.02,.02]},6)}}}
 }else if(p.kind==='station'){
  // Canopy with a lit soffit on the columns of the collision list.
  walls.box(0,5.75,0,17,.75,28,0,{metre:[0,0],tint:[.62,.62,.60,WALL.plaster]});solid.box(0,5.75,0,17.1,.34,28.1,0,teal)
  solid.quad([-8.4,5.36,-13.9],[8.4,5.36,-13.9],[8.4,5.36,13.9],[-8.4,5.36,13.9],{color:[.66,.66,.64]})
  for(const x of [-6.5,6.5])for(const z of [-7.6,0,7.6])steel.tube([z*0+x*0+(z),0,-x],[z,5.4,-x],.2,.2,grey,16)
  const lamp=k.lampPanel??=Object.assign(new T.MeshStandardMaterial({color:0xffffff,emissive:0xfff4e2,emissiveIntensity:1.2}),{});k.lampPanel=lamp
  for(let x=-6;x<=6;x+=4)for(let z=-11;z<=11;z+=5.5){const o=new T.Mesh(new T.PlaneGeometry(1.1,.5),lamp);o.rotation.x=PI/2;o.position.set(x,5.35,z);q.add(o)}
  const m=canvasMat('brand',1024,96,lines(['TANIT  ENERGY'],'#0a3a35','#d6fff4',.8),k,.12);for(const [w,x,z,r] of [[17,0,14.06,0],[17,0,-14.06,PI],[28,8.56,0,PI/2],[28,-8.56,0,-PI/2]])panel(q,m,w,.55,x,5.75,z,r)
 }else if(p.kind==='pylon'){
  solid.box(0,4,0,2.6,8,.34,0,teal);const m=canvasMat('prices',384,1024,(g,w,h)=>{g.fillStyle='#0a3a35';g.fillRect(0,0,w,h);g.fillStyle='#d6fff4';g.textAlign='center';g.font='bold 88px Bahnschrift,Arial';g.fillText('TANIT',w/2,130);[['Super E10','1.719'],['Super','1.779'],['Diesel','1.639'],['Ad Blue','0.949'],['Strom kWh','0.59']].forEach(([a,b],i)=>{g.fillStyle='#eef4f2';g.fillRect(24,210+i*158,w-48,136);g.fillStyle='#14312e';g.font='bold 38px Bahnschrift,Arial';g.textAlign='left';g.fillText(a,40,254+i*158);g.textAlign='right';g.font='bold 70px Consolas';g.fillText(b,w-40,328+i*158)})},k,.15);panel(q,m,2.5,6.7,0,4.4,.18);panel(q,m,2.5,6.7,0,4.4,-.18,PI)
 }else if(p.kind==='gate'){
  for(const x of [-9,9]){walls.box(x,3.3,0,1.1,6.6,1.1,0,{metre:[0,0],tint:[.40,.39,.37,WALL.concrete]})}
  solid.box(0,6.5,0,19,1.5,.7,0,{color:[.035,.09,.10]});const m=canvasMat('gate'+p.text,1536,128,lines([p.text],'#0a1f25','#8ff2dc',.72),k,.25);panel(q,m,16,1.3,0,6.5,.37);panel(q,m,16,1.3,0,6.5,-.37,PI)
 }else if(p.kind==='gantry'){
  const s=p.span/2;for(const x of [-s,s])steel.tube([x,0,0],[x,7.2,0],.17,.15,grey,12);for(const y of [6.3,7.2])steel.tube([-s,y,0],[s,y,0],.08,.08,grey,8);for(let x=-s;x<s;x+=1.4)steel.tube([x,6.3,0],[x+.7,7.2,0],.03,.03,grey,5)
  const m=canvasMat('start',1536,160,(g,w,h)=>{g.fillStyle='#0b0c0d';g.fillRect(0,0,w,h);for(let i=0;i<w/40;i++)for(const y of [0,h-20]){g.fillStyle=(i+(y?1:0))%2?'#f4f4f0':'#111';g.fillRect(i*40,y,40,20)}g.fillStyle='#f6f6f2';g.font='bold 92px Bahnschrift,Arial';g.textAlign='center';g.textBaseline='middle';g.fillText('TANIT RING  ·  START  FINISH',w/2,h/2+4)},k,.06);panel(q,m,p.span*.8,1.35,0,6.75,.12);panel(q,m,p.span*.8,1.35,0,6.75,-.12,PI)
 }else if(p.kind==='stand'){
  const L=p.length,tint=[.40,.39,.37,WALL.concrete];for(let i=0;i<9;i++)walls.box(0,.3+i*.42,-3.6+i*.95+0,L,.6+i*.84,.95,0,{metre:[0,0],tint})
  const r=seeded(5),cols=[[.03,.18,.17],[.30,.03,.03],[.5,.5,.48],[.05,.09,.3]];for(let i=0;i<9;i++)for(let x=-L/2+1;x<L/2-1;x+=.62)solid.box(x,.62+i*.84+.18,-3.6+i*.95,.44,.34,.40,0,{color:cols[floor((x+L/2)/14)%4]})
  for(let x=-L/2+3;x<L/2;x+=13){steel.tube([x,0,5],[x,10.4,4.4],.16,.14,grey,10);steel.tube([x,10.4,4.4],[x,9.4,-5.4],.13,.08,grey,8)}
  solid.quad([-L/2,9.6,-5.8],[L/2,9.6,-5.8],[L/2,10.7,5.6],[-L/2,10.7,5.6],white);solid.quad([L/2,9.5,-5.8],[-L/2,9.5,-5.8],[-L/2,10.6,5.6],[L/2,10.6,5.6],grey)
 }else if(p.kind==='tower'){
  // Concrete shaft, stairs in glass and a cabin with inclined panes.
  walls.box(0,7.5,0,4.6,16.2,4.6,0,{metre:[0,0],tint:[.44,.43,.41,WALL.concrete]});walls.box(0,16.0,0,7.6,.5,7.6,0,{metre:[0,0],tint:[.36,.36,.36,WALL.concrete]})
  for(let y=1.2;y<14.5;y+=2.9)solid.box(0,y+1,2.31,1.5,2.1,.05,0,{color:[.028,.04,.047]})
  const b=3.5,t=4.15,dark={color:[.030,.045,.052]};for(let k=0;k<4;k++){const c=Math.round(cos(k*PI/2)),s=Math.round(sin(k*PI/2)),w=(u,v,y)=>[u*c-v*s,y,u*s+v*c];solid.quad(w(-b,b,16.25),w(b,b,16.25),w(t,t,19.1),w(-t,t,19.1),dark);for(let i=0;i<=4;i++){const u=-1+i/2;steel.tube(w(u*b,b+.02,16.25),w(u*t,t+.02,19.1),.05,.05,grey,6)}}
  walls.box(0,19.4,0,9.1,.6,9.1,0,{metre:[0,0],tint:[.58,.58,.56,WALL.plaster]});steel.tube([1.8,19.7,1.8],[1.8,25.5,1.8],.07,.03,grey,8);steel.tube([-1.6,19.7,1],[-1.6,22.4,1],.05,.05,grey,8);solid.box(-1.6,22.5,1,2.4,.28,.34,.4,white)
  for(const [x,z,w,d] of [[4.4,0,.05,8.8],[-4.4,0,.05,8.8],[0,4.4,8.8,.05],[0,-4.4,8.8,.05]])steel.box(x,20.7,z,w,.05,d,0,grey)
 }else if(p.kind==='container'){
  const tone=[[.30,.07,.04],[.04,.12,.26],[.10,.22,.13],[.42,.42,.40],[.38,.20,.05]];for(let k=0;k<(p.two?2:1);k++){const c={color:tone[(p.seed+k*2)%5]},y=1.3+k*2.6;solid.box(0,y,0,2.36,2.5,6.0,0,c);for(let z=-2.8;z<=2.8;z+=.28)for(const x of [-1.2,1.2])solid.box(x,y,z,.05,2.3,.13,0,c);for(const x of [-1.2,1.2])for(const z of [-3.02,3.02])solid.box(x,y,z,.1,2.58,.1,0,c);for(const x of [-.55,-.2,.2,.55])steel.tube([x,y-1.15,3.04],[x,y+1.15,3.04],.018,.018,grey,6)}
 }else if(p.kind==='banner'){
  const ads=[['TANIT','#0a3a35','#d6fff4'],['ATLAS TYRES','#c8a415','#14120b'],['CARTHAGE ENERGY','#f0efe9','#8d1f1a'],['HANNO MOTOR OIL','#14305c','#f3f4f0'],['BYRSA ROBOTICS','#1b1c1e','#7ce7c9']][p.seed%5]
  solid.box(0,.55,0,6.2,1.0,.08,0,{color:[.30,.30,.30]});const m=canvasMat('ad'+ads[0],1024,160,(g,w,h)=>{g.fillStyle=ads[1];g.fillRect(0,0,w,h);g.fillStyle=ads[2];g.textAlign='center';g.textBaseline='middle';g.font='bold 108px Bahnschrift,Arial';g.fillText(ads[0],w/2,h/2+6,w*.92)},k,.02)
  for(const [z,r] of [[.05,0],[-.05,PI]])panel(q,m,6.1,.92,0,.56,z,r);for(const x of [-2.6,0,2.6])steel.tube([x,0,-.1],[x,1.1,-.1],.03,.03,grey,6)
 }else if(p.kind==='gymhall')return gymHall(p,k)
 else return null
 for(const [m,mat] of [[solid,plain],[steel,metal],[walls,wall],[panes,glass]])if(!m.empty)q.add(m.mesh(mat,{x:0,y:0,z:0}))
 return q
}
