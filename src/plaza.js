import * as T from 'three'
import {stoneMill} from './mill.js'
import {vergeMeshes} from './orchard-edges.js'
import {beds} from './orchard-flowers.js'
import {fittings} from './orchard-mounts.js'
import {islandWeathering,coldShoulders} from './round-wear.js'
import {markWear} from './pavement.js'
import {mergeGeometries} from '../vendor/BufferGeometryUtils.js'
import {mesh,mat,texture,block} from './models.js'
import {random} from './sim.js'
import {hub,end,armLength,roadHalf,rotate,edge,zc,quarter,splitterBorder,splitterHulls,northSeam,southSeam} from './round.js'
const {abs,sin,cos,sqrt,PI,min,max,hypot}=Math
const TAU=2*PI
export const south=southSeam,north=northSeam
import {armSigns,exits,destinations,enamel} from './wayfinding.js'
const placeNames=destinations.map(n=>n.toUpperCase())
const line=(c,x1,y1,x2,y2)=>{c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke()}
function shield(c,x,y,style='yield'){
 c.save();c.translate(x,y)
 if(style==='yield'){
  c.lineJoin='round';c.lineWidth=28;c.strokeStyle='#bb1421';c.fillStyle='#fffcf6'
  c.beginPath();c.moveTo(-126,-98);c.lineTo(126,-98);c.lineTo(0,122);c.closePath();c.fill();c.stroke()
 }else if(style==='pass'){
  // Keep-right beacon. The actual plate sits in the contact footprint.
  c.fillStyle='#f7f8ef';c.fillRect(-158,-158,316,316)
  c.fillStyle='#064990';c.beginPath();c.roundRect(-148,-148,296,296,15);c.fill()
  c.fillStyle='#fbfbf2'
  c.beginPath();c.moveTo(-100,-111);c.lineTo(-54,-111);c.lineTo(-54,-86)
  c.lineTo(57,25);c.lineTo(57,-37);c.lineTo(103,-37);c.lineTo(103,104)
  c.lineTo(-38,104);c.lineTo(-38,58);c.lineTo(25,58);c.lineTo(-100,-67)
  c.closePath();c.fill()
 }else{
  c.beginPath();c.arc(0,0,145,0,TAU)
  c.fillStyle='#07549b';c.strokeStyle='#faf9f0';c.lineWidth=12;c.fill();c.stroke()
  c.lineWidth=37;c.lineJoin='miter';c.lineCap='butt'
  line(c,-101,0,75,0);c.beginPath();c.moveTo(6,-72);c.lineTo(83,0);c.lineTo(6,72);c.stroke()
 }
 c.restore()
}
function rosette(c,x,y,arm){
 const list=exits(arm),text=i=>list[i-1]
 c.lineWidth=23;c.strokeStyle='#17222a';c.lineJoin='round';c.lineCap='round'
 c.beginPath();c.arc(x,y,93,.50*PI,.79*PI,true);c.stroke()
 line(c,x,y+152,x,y+96)
 for(const i of [1,2,3]){
  c.save();c.translate(x,y);c.rotate(-(i-1)*quarter)
  line(c,94,0,169,0);c.beginPath();c.moveTo(144,-22);c.lineTo(172,0);c.lineTo(144,22);c.stroke();c.restore()
 }
 c.textAlign='center';c.font='bold 46px Arial'
 c.fillStyle='#18252b';c.fillText(text(1),x+306,y+14,214);c.fillText(text(3),x-308,y+14,214)
 c.fillStyle=arm===0?'#14518e':'#f1f0e9';c.fillRect(x-171,y-282,342,83)
 c.fillStyle=arm===0?'#fafaf5':'#18252b';c.font='bold 56px Arial';c.fillText(text(2),x,y-222,315)
}
function graphic(kind,arm){
 const [width,height]=kind==='map'?[896,488]:kind==='exit'?[832,192]:kind==='yieldText'?[672,160]:[316,316]
 const map=texture((c,w,h)=>{
  if(kind==='arrow'||kind==='yield'||kind==='pass'){shield(c,w/2,h/2,kind);return}
  c.fillStyle='#f9f8ef';c.strokeStyle='#253338';c.lineWidth=9;c.lineJoin='round'
  if(kind==='exit'){
   if(arm===2){c.fillStyle='#0c4787';c.strokeStyle='white'}
   c.beginPath();c.moveTo(9,9);c.lineTo(w-106,9);c.lineTo(w-8,h/2);c.lineTo(w-106,h-9);c.lineTo(9,h-9);c.closePath()
   c.fill();c.stroke();c.fillStyle=c.strokeStyle;c.font='bold 98px Arial';c.textAlign='center'
   c.fillText(placeNames[arm],.437*w,130,w*.77)
  }else{
   c.beginPath();c.roundRect(7,7,w-14,h-14,18);c.fill();c.stroke()
   if(kind==='map')rosette(c,w/2,299,arm)
   else {c.fillStyle='#11191c';c.font='bold 65px Arial';c.textAlign='center';c.fillText('CÉDEZ LE PASSAGE',w/2,102,w*.925)}
  }
 },width,height)
 return new T.MeshStandardMaterial({map,alphaTest:.47,polygonOffset:true,polygonOffsetUnits:-2,polygonOffsetFactor:-1,roughness:.48,metalness:.024,emissiveMap:map,emissive:0xffffff})
}
function ribbon(parent,material,count,point,textureScale=6.6){
 const positions=[],indices=[],uv=[],coord=[]
 for(let i=0;i<=count;i++){
  for(const side of [0,1]){
   const {x,y,z,d=0,s=0}=point(i/count,side)
   positions.push(x,y,z);uv.push(x/textureScale,z/textureScale);coord.push(d,s)
  }
  if(i){
   const k=i*2
   indices.push(k-2,k-1,k,k,k-1,k+1)
  }
 }
 const g=new T.BufferGeometry()
 for(const [name,data,size] of [['position',positions,3],['uv',uv,2],['surfaceCoord',coord,2]])g.setAttribute(name,new T.Float32BufferAttribute(data,size))
 g.setIndex(indices);g.computeVertexNormals()
 const o=mesh(parent,g,material)
 o.castShadow=false
 return o
}
export function plaza({A,scene,roads,geom,put,road,verge,paving,orchard,illuminance,primers,collectHome,legacyEdge}){
 const rng=random(402541),paint=mat(0xe4e1d4,.87),lineGray=mat(0xcac6b6,.9),cement=new T.MeshStandardMaterial({map:A.forms,color:0xdfdbd0,roughness:.846}),dark=mat(0x535553,.56,.47)
 const metal=mat(0x9ca3a0,.44,.53),rubber=mat(0x2a2b28),soil=mat(0x5f4631)
 const fixtures=new T.Group();scene.add(fixtures)
 const plots=new T.Group();roads.add(plots)
 const details=new T.Group();fixtures.add(details)
 const hardware=fittings(details,A,illuminance)
 const flowers=beds(details,A,illuminance)
 const pole=(x,z,h,base=0,r=.047,m=metal)=>put('cyl',m,x,h*.5+base,z,r,h,r)
 const bar=(m,a,b,w,h,y,overlap=.015)=>{
  put('box',m,(a.x+b.x)*.5,y,(a.z+b.z)*.5,w,h,hypot(a.x-b.x,a.z-b.z)+overlap,Math.atan2(b.x-a.x,b.z-a.z))
 }
 const stone=new T.MeshStandardMaterial({map:A.forms,color:0xbbaf9d,roughness:.92,side:T.DoubleSide})
 const chip=new T.MeshStandardMaterial({map:A.shoulder,color:0xbab1a0,roughness:.98,side:T.DoubleSide})
 chip.userData.turf=1
 // Turf creeps over the shoulder: gravel at the tarmac, lawn at the outer rim.
 chip.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{lawnMap:{value:A.meadow},lawnTone:{value:verge.color}})
  shader.vertexShader='attribute vec2 surfaceCoord; varying float rimP;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nrimP=surfaceCoord.x;')
  shader.fragmentShader='uniform sampler2D lawnMap; uniform vec3 lawnTone; varying float rimP;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   vec3 grains=texture2D(map,vMapUv*1.531).rgb;
   float mass=texture2D(map,vMapUv*.413).g;
   diffuseColor.rgb*=vec3(grains.g*.944+.03)*(.811+mass*.72);
   vec3 blades=texture2D(lawnMap,vMapUv*2.3).rgb;
   float tuft=texture2D(lawnMap,vMapUv*.9).g,lawnP=smoothstep(.10,.34,rimP+1.1*(tuft-.20)+.5*(blades.g-.2));
   diffuseColor.rgb=mix(diffuseColor.rgb,blades*lawnTone*(.70+1.55*texture2D(lawnMap,vMapUv*.17).g),lawnP);
  `)
 }
 const grass=new T.MeshStandardMaterial({map:A.meadow,color:0x84a34f,roughness:.89,side:T.DoubleSide})
 grass.userData.turf=1
 const asphalt=(a,b)=>ribbon(plots,road,a,b)
 const signs=[]
 function board(kind,arm=0){
  const m=graphic(kind,arm);signs.push(m);return m
 }
 const arrow=board('arrow'),giveWay=board('yield'),plaque=board('yieldText'),keep=board('pass')
 const signBack=mat(0x727d7b,.61,.41)
 // Closed backs. The cut shapes follow the graphic in plate-local coordinates.
 const panel=points=>new T.ExtrudeGeometry(new T.Shape(points.map(([x,y])=>new T.Vector2(x,y))),
  {depth:1,bevelEnabled:false}).translate(0,0,-.5)
 geom.signFace=new T.CylinderGeometry(.49,.49,1,36).rotateX(quarter)
 geom.yieldPlate=panel([[-.451,.323],[-.424,.367],[.424,.367],[.451,.323],[.027,-.433],[-.027,-.433]])
 geom.exitPlate=panel([[-.496,.487],[.377,.487],[.497,0],[.377,-.487],[-.496,-.487]])
 signBack.onBeforeCompile=shader=>{
  shader.uniforms.patina={value:A.forms}
  shader.fragmentShader='uniform sampler2D patina;\n'+shader.fragmentShader
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   vec2 sheet=vec2(dot(worldP.xz,vec2(.73,.97)),worldP.y);
   float ox=texture2D(patina,sheet*.77).r;
   float stain=texture2D(patina,sheet*vec2(4.7,.32)).g;
   diffuseColor.rgb*=clamp(.65+.53*ox+.39*stain,.58,1.34);
  `)
 }
 illuminance.affect(signBack,'plate')
 for(const [i,poly] of splitterHulls.entries()){
  const shape=new T.Shape(poly.map(([x,z])=>new T.Vector2(x,-z)))
  geom['splitter'+i]=new T.ExtrudeGeometry(shape,{depth:.127+i*.001,bevelEnabled:false}).rotateX(-quarter)
 }
 const labels=placeNames.map((_,i)=>board('exit',i))
 
 function post(m,p,h,w,t,a,round=false){
  const fx=sin(a),fz=cos(a)
  const shape=round?'signFace':m===giveWay?'yieldPlate':labels.includes(m)?'exitPlate':'box'
  const part=(type,material,x,y,z,width,height,depth)=>
   put(type,material,p.x+fz*x+fx*z,h+y,p.z-fx*x+fz*z,width,height,depth,a)
  part(shape,signBack,0,0,.08,w,t,.04)
  part('plane',m,0,0,.105,w,t,1)
  const kind=round?'island':m===giveWay?'yield':m===plaque?'plaque':m===keep?'splitter':w>4?'map':'exit'
  hardware.plate(kind,p,h,w,t,a)
  legacyEdge(()=>oldRails(m,w,t,round,shape,part))
 }
 function oldRails(m,w,t,round,shape,part){
  const wide=w>4,band=m===plaque?[0]:wide?[-.385,-.132,.132,.325]:[-.228,.228]
  for(const ratio of band){
   const span=m===giveWay?(ratio<0?.218:.741):round?.74:shape==='exitPlate'?.854:.926
   const x=shape==='exitPlate'?-.058*w:0
   part('box',metal,x,ratio*t,.049,w*span,wide?.063:.031,.026)
   for(const u of wide?[-1.57,1.57]:[0]){
    part('box',dark,u,ratio*t,.005,.083,.061,.092)
    for(const side of [-1,1])part('box',metal,u+side*.031,ratio*t,-.041,.014,.017,.009)
   }
  }
 }
 function detail(name,x,z,y,scale,angle,stretch=1){
  for(const [i,piece] of A.fleet[name].entries()){
   const key=name+i;geom[key]=piece.geometry
   put(key,piece.material,x,y,z,scale*stretch,scale,scale,angle)
  }
 }
 // Preserve the same seeded placement for current and archived sessions.
 // Only the two perimeter beds use the new instanced crowns.
 const flora=[]
 for(const [tile,color] of [[0,0xdeefa7],[1,0xffffff],[1,0xf36561],[3,0xe4cb9d],[2,0xd7e9c2]]){
  const t=A.planting.clone();t.repeat.set(.491,.494);t.offset.set((tile%2)*.5+.004,1-((tile>>1)+1)*.5+.003)
  const m=new T.MeshLambertMaterial({map:t,color,alphaTest:.41,side:T.DoubleSide})
  flora.push(m)
 }
 const shrub=(p,y,w,h,k,cx=null)=>{
  const a=TAU*rng()
  const original=()=>{for(let j=0;j<3;j++)put('plane',flora[k],p.x,y+h*.409,p.z,w,h,1,a+j*PI/3)}
  if(cx===null)original()
  else{
   legacyEdge(original)
   if(cx==='shrub')flowers.bush(p,w,h,a)
   else flowers.plant(cx,p,y,w,h,k,a)
  }
 }
 function sector(cx,p,arm,extent){
  const frame=(x,z)=>{
   const a=rotate(arm,x,z)
   a.x+=cx
   return a
  }
  const theta=arm*quarter,faces=armSigns(arm)
  for(const side of [-1,1]){
   const start=p.minZ-.004
   const bands=[start,p.outer,p.curbZ,extent]
   for(let j=1;j<bands.length;j++){
    const a=bands[j-1],b=bands[j]
    const n=j===3?Math.ceil((b-a)/2):28
    const sample=t=>j===1?a+(b-a)*t*(2-t):a+(b-a)*t
    asphalt(n,(t,k)=>{
     const z=sample(t),d=side*(k?edge(z,p):sqrt(max(0,(p.outer-.021)**2-z*z)))
     return {...frame(d,z),d,s:z,y:.008}
    })
    ribbon(fixtures,chip,n,(t,k)=>{
     const z=sample(t)
     return {...frame(side*(edge(z,p)+k*1.65),z),d:k,y:k?-.056:.001}
    },3)
    const outer=side*p.curbX
    function edgePt(alpha,inset){
     return frame(outer-side*(p.curb+inset)*cos(alpha),p.curbZ-(p.curb+inset)*sin(alpha))
    }
    if(j===1){
     for(let i=0;i<24;i++){
      const a=i/24*(quarter-p.finish),b=(i+1)/24*(quarter-p.finish)
      legacyEdge(()=>bar(cement,edgePt(a,-.087),edgePt(b,-.087),.175,.161,.075))
      bar(paint,edgePt(a,.194),edgePt(b,.194),.115,.008,.018)
     }
    }
   }
   for(let d=p.curbZ;d<extent-.002;d+=2){
    const q=min(d+2,extent),f=side*roadHalf
    bar(paint,frame(f-side*.218,d),frame(f-side*.218,q),.115,.01,.018)
    if(d<46)legacyEdge(()=>bar(cement,frame(f+side*.091,d),frame(f+side*.091,q),.184,.157,.075-Math.max(0,d-40)*.031))
   }
  }
  const main=p===hub
  if(main){
   for(const i of [0,1])put('splitter'+i,cement,cx,.011,zc,1,1,1,theta)
   const marker=frame(0,28.96)
   legacyEdge(()=>pole(marker.x,marker.z,1.12,.13,.048))
   hardware.mast(marker,faces.splitter,1.12,.144)
   post(keep,marker,.907,.656,.656,faces.splitter)
   const border=splitterBorder()
   for(const side of [-1,1]){
    let prev=null
    for(const [x,z] of border){
     const q=frame(x*side,z)
     if(prev)bar(paint,prev,q,.107,.006,.017,.014)
     prev=q
    }
   }
   for(let i=0;i<4;i++){
    const pos=frame(0,35.18+1.6*i)
    put('box',paint,pos.x,.018,pos.z,.46-.086*i,.01,.49,theta)
   }
   if(arm%2===0){
    const seam=extent+(arm===2?1:0)
    for(const side of [-1,1]){
     const d=side*.112
     for(let z=41;z<seam;z+=2)bar(paint,frame(d,z),frame(d,min(z+2,seam)),.104,.01,.018)
     if(arm===2)bar(paint,frame(side*(roadHalf-.218),extent),frame(side*(roadHalf-.24+.085*2),seam),.121,.009,.017)
    }
   }else for(let z=41;z<extent;z+=2)bar(paint,frame(0,z),frame(0,min(z+2,extent)),.139,.012,.02)
   // Yield bar follows the outside of the circulating lane.
   for(let i=0;i<9;i++){
    const a=.042+.035*i,b=a+.020
    const g=t=>frame(sin(t)*(p.outer+.53),cos(t)*(p.outer+.53))
    bar(paint,g(a),g(b),.471,.013,.025)
   }
   const y=frame(7.592,21.32)
   legacyEdge(()=>pole(y.x,y.z,3.295,0,.053))
   hardware.mast(y,faces.yield,3.295,.069)
   post(giveWay,y,2.917,1.403,1.403,faces.yield)
   post(plaque,y,2.073,1.326,.337,faces.yield)
   const exit=frame(-7.32,21.66)
   legacyEdge(()=>pole(exit.x,exit.z,2.66))
   hardware.mast(exit,faces.exit,2.66,.073)
   post(labels[arm],exit,2.347,2.924,.674,faces.exit)
   const map=board('map',arm),p0=frame(6.981,51.58)
   for(const dx of [-1.57,1.57]){
    const a={x:p0.x+cos(faces.map)*dx,z:p0.z-sin(faces.map)*dx}
    legacyEdge(()=>{pole(a.x,a.z,3.64,0,.061);pole(a.x,a.z,.265,0,.21,cement)})
    hardware.mast(a,faces.map,3.64,.041,true)
   }
   post(map,p0,2.681,4.79,2.609,faces.map)
  }
  const dir=frame(-1.68,p.inner-.595)
  legacyEdge(()=>pole(dir.x,dir.z,1.68,.088,.051))
  hardware.mast(dir,faces.island,1.784,.177)
  post(arrow,dir,1.488,1.02,1.02,faces.island,true)
 }

 const dots=(cx,a,r)=>({x:cx+r*sin(a),z:zc+r*cos(a)})
 function circle(cx,p){
  const ring=(m,lo,hi,y0,y1,scale=3)=>ribbon(m===road?plots:fixtures,m,160,(t,i)=>{
   const r=i?hi:lo
   return {...dots(cx,t*TAU,r),d:r-p.R+1.85,s:t*TAU*p.R,y:i?y1:y0}
  },scale)
  ring(road,p.inner-.028,p.outer+.02,.011,.011,6.6)
  ring(stone,p.inner-1.6,p.inner-.08,.184,.128)
  ring(paving,p.inner-1.62,p.inner-.22,.19,.146,2.1)
  ring(grass,0,p.inner-1.5,.76,.191,2.77)
  const main=p===hub
  for(let i=0;i<164;i++){
   const k=i*TAU/164,b=(i+1)*TAU/164
   const ridge=(material,r,w,d,y)=>bar(material,dots(cx,k,r),dots(cx,b,r),w,d,y)
   legacyEdge(()=>{
    ridge(i%4?cement:lineGray,p.inner-.103,.203,.151,.072)
    ridge(cement,p.inner-1.614,.174,.237,.16)
   })
   ridge(paint,p.inner+.247,.115,.008,.021)
   const a=main?(k+b)*.5%quarter:(k+b)*.5-(cx<0?quarter:3*quarter)
   if(main?a>p.finish&&a<quarter-p.finish:abs(a)>p.finish){
    legacyEdge(()=>ridge(cement,p.outer+.112,.228,.165,.082))
    ridge(paint,p.outer-.21,.126,.011,.024)
   }
  }
  for(const [j,R] of [p.inner-2.332,p.inner-3.21].entries()){
   const count=Math.floor(TAU*R/.54)
   for(let i=0;i<count;i++){
    const a=TAU*i/count,r=R-.22*sin(5*a)+.14*rng()
    const pos=dots(cx,a,r)
    shrub(pos,.17+(p.inner-r)*.04,1.52+rng()*.75,.67+.244*rng()+j*.192,j?0:Math.floor(a*3.82)%2?1:2,cx)
   }
  }
  for(let i=0;i<(main?24:8);i++){
   const pos=dots(cx,rng()*TAU,rng()*(p.inner-3.8))
   shrub(pos,.359,1.2+rng()*1.41,1.79+rng(),i%2?3:4)
  }
  const trees=main?5:1
  for(let i=0;i<trees;i++){
   const a=i/trees*TAU+.307,r=main?3.9+rng()*1.74:.13
   const k=dots(cx,a,r),h=8.7+rng()*5.34
   orchard.plant(i%3,k.x,.22,k.z,h*(.78+rng()*.42),h,a+rng(),false)
  }
  if(main){
   for(const a of [.03,quarter+.061,PI+.08,3*quarter+.113]){
    const pos=dots(cx,a,7)
    for(let i=-1;i<=1;i++)detail('rock',pos.x+cos(a)*i*.865,pos.z-sin(a)*i*.865,.275,4.81+rng()*2,rng()*TAU)
   }
  }
 }
 circle(0,hub)
 for(const arm of [0,1,2,3]){
  const extent=arm===0?-zc-south+.02:arm===2?north+zc-7.3573472142201+.02:armLength-31
  sector(0,hub,arm,extent)
 }
 for(const side of [-1,1]){
  const cx=side*armLength
  circle(cx,end)
  sector(cx,end,side>0?3:1,31.02)
  bar(paint,{x:cx-side*31,z:zc},{x:cx-side*end.curbZ,z:zc},.139,.012,.02)
 }
 hardware.finish()
 vergeMeshes(details,A,illuminance,verge.color)
 const bole=mat(0x584739),cap=mat(0x877666,.79),frame=mat(0xd0c3ac)
 function lantern(x,z,a,h=8.64){
  const r=sin(a),f=cos(a)
  pole(x,z,h,0,.079,dark);pole(x,z,.366,0,.193,cement)
  pole(x,z,1.38,0,.113,dark)
  put('box',dark,x+r*.846,h,z+f*.846,.151,.119,1.84,a)
  put('box',metal,x+r*1.72,h-.058,z+f*1.72,.414,.149,.956,a)
  put('box',lamp,x+r*1.72,h-.132,z+f*1.72,.334,.036,.752,a)
  illuminance.add(x+r*1.72,h-.16,z+f*1.72,203)
 }
 const lamp=new T.MeshStandardMaterial({color:0xe4ddca,emissive:0xffe6bd})
 for(let i=0;i<4;i++){
  const a=i*quarter+quarter*.5,p=dots(0,a,23.1)
  lantern(p.x,p.z,a+PI)
  const frame=(x,z)=>rotate(i,x,z)
  for(const side of [-1,1]){
   for(let k=0;k<11;k++){
    const q=frame(side*(11.75+rng()*4.6),24.7+k*2.71)
    const w=2.2+rng()*2.9
    shrub(q,-.021,w,2.43*rng()+1.29,k%3?0:1,'shrub')
    if(k%4===0)orchard.plant(k%3,q.x,-.075,q.z,10.43,11.4+rng()*4,TAU*rng(),false)
   }
  }
 }

 const earth=new T.MeshStandardMaterial({map:A.bank,color:0xbbc5af,roughness:.963})
 const garage=new T.MeshStandardMaterial({map:A.forms,color:0x9b9790,roughness:.878})
 const gravel=new T.MeshStandardMaterial({map:A.viaduct,color:0xb7af9f,roughness:.968})
 const porch=new T.MeshStandardMaterial({map:A.stone,color:0xd9d3bb,roughness:.93})
 const ridge=new T.MeshStandardMaterial({map:A.bank,color:0x827a6e})
 const fillet=mat(0x655f56)
 const baseMap=texture((c,w,h)=>{
  const grad=c.createRadialGradient(w/2,h/2,.132*w,w/2,h/2,w/2)
  grad.addColorStop(0,'rgba(0,0,0,.91)');grad.addColorStop(.51,'rgba(0,0,0,.56)');grad.addColorStop(1,'rgba(0,0,0,0)')
  c.fillStyle=grad;c.fillRect(0,0,w,h)
 },96,96)
 const occlusion=new T.MeshBasicMaterial({map:baseMap,transparent:true,opacity:.85,depthWrite:false})
 occlusion.userData.noShadow=true
 flowers.finish(occlusion)
 const ao=(x,z,w,d)=>put('plane',occlusion,x,-.039,z,w,d,1,0,-quarter)
 const yard=random(28200)

 const fenceEnds=[]
 const properties=['old-farmhouse','italian-stone-farmhouse','european-house','red-brick-cottage']
 for(const side of [-1,1])for(const f of [-1,1]){
  const east=side>0
  const driveX=Array.from({length:8},(_,k)=>side*(49+k*21.56))
  for(let k=0;k<116;k++){
   const x=(39.6+k*1.117)*side,z=zc+f*(5.78+rng()*.6)
   const cover=.927+rng()*1.39,tall=.675+rng()*.844
   const gap=driveX.some((q,i)=>abs(x-q)<2.78&&!(east&&f<0&&i>0&&i<6))
   if(!gap){
    shrub({x,z},-.061,cover,tall,k%7?0:1)
    if(k%2===0)ao(x,zc+f*6.221,5.78,3.8)
   }
   const hasRails=at=>at<116&&driveX.every(q=>abs(q-side*(39.6+at*1.117+1.677))>3.92)
   if(k%3===0&&hasRails(k)){
    if(!hasRails(k+3))fenceEnds.push([x+side*3.351,zc+f*7.31])
    pole(x,zc+f*7.31,1.276,0,.092,bole)
    for(const y of [.5,1.05])put('box',cap,x+side*1.687,y,zc+f*7.31,3.407,.127,.067)
   }
   if(k%17===2&&!(side<0&&f>0&&k>49&&k<79)){
    const h=7.51+rng()*6.7
    orchard.plant(k%3,x,-.083,zc+f*9.41,h*.88,h,rng()*TAU,false)
   }
   if(k%37===1&&f===(k%2?1:-1))lantern(x,zc+f*5.26,f>0?PI:0,7.713)
  }
  for(let k=0;k<8;k++){
   const x=side*(49+k*21.56+rng()*3),z=zc+f*(22.62+rng()*7.8)
   if(east&&f<0&&k>0&&k<6)continue
   if(!east&&f>0&&k>3&&k<7)continue
   const idx=(k+(east?1:0)+(f<0?2:0))%4
   const scale=1.14+rng()*.32,angle=(f>0?0:PI)+.186*(rng()-.5)
   const site=idx===1?((k+f)%3===0?0:idx):idx
   const w=[12.5,12.6,10.38,6.97][site]*scale,d=[6.8,8.43,10.33,6.17][site]*scale
   const path=driveX[k],front=abs(z-zc)-d/2
   ao(x,z,w*1.81,d*1.856)
   collectHome({x,z,f,site,path,scale,angle,garage,gravel,porch},()=>{
    detail(properties[site],x,z,-.112,scale,angle)
    put('box',garage,x,.148,z,w*1.017,.42,d*1.03,angle)
    if(abs(path)<157)put('box',gravel,path,-.049,zc+f*(front+5.25)*.5,3.26,.092,front-4.47)
   })
   if(abs(path)<157){
    for(const dir of [-1,1]){
     const px=path+dir*2.03
     put('box',porch,px,.615,zc+f*9.34,.545,1.37,.574)
     put('box',ridge,px,1.332,zc+f*9.34,.653,.139,.652)
     put('box',fillet,px+dir*1.644,.642,zc+f*9.34,2.841,.08,.096)
     for(let j=0;j<7;j++){
      const u=px+dir*(.36+j*.401)
      put('box',porch,u,.288,zc+f*9.34,.407,.734,.346)
      put('box',ridge,u,.699,zc+f*9.34,.411,.109,.415)
     }
    }
    put('box',dark,path+2.03,.984,zc+f*9.018,.344,.298,.137)
    put('box',metal,path+2.03,1.048,zc+f*8.944,.223,.026,.057)
    put('box',earth,path+4*side,-.053,zc+f*10.378,3.94,.075,1.19)
    for(let i=0;i<7;i++)shrub({x:path+(2.67+.476*i)*side,z:zc+f*10.353},-.057,1.57,.96+yard()*.49,i<3?2:1)
   }

   for(let j=0;j<3;j++){
    const X=x+11*rng()-5.5,Z=z+f*13
    orchard.plant(j%3,X,-.062,Z,11+rng()*7.3,12+rng()*8.17,rng()*PI,false)
   }
  }
  for(let i=0;i<6;i++){
   const p=dots(side*armLength,i*.386+(side>0?.51:-2.63),18.21)
   orchard.plant(i%3,p.x,-.079,p.z,10.6+rng()*3,12.784+rng()*5,TAU*rng(),false)
   shrub(p,-.021,5.3,3.06,0)
  }
 }
 // Orchard rows east of the main island.
 for(let i=0;i<4;i++)for(let j=0;j<11;j++){
  const x=62.81+j*8.46+i*.29,z=zc-13.27-i*9.27
  const h=5.28+.51*rng()
  orchard.plant((i+j)%3,x,-.104,z,h*1.451,h,TAU*rng(),false)
  if(i===0)for(let k=0;k<12;k++)shrub({x:x+k*.752,z:z+1.47},-.058,1.52,.88+.71*rng(),3)
 }
 // Close the visual horizon beyond the two turning circles.
 const screen=[0,1].map(k=>{
  const map=A.trees.clone();map.repeat.set(.496,1);map.offset.x=k*.5+.002
  return new T.MeshLambertMaterial({map,side:T.DoubleSide,alphaTest:.47,color:0xb5ca97})
 })
 for(const side of [-1,1]){
  for(let i=0;i<89;i++){
   const h=12+yard()*21,x=side*(225+yard()*44),z=zc+(yard()-.5)*241
   const w=h*(.84+.3*yard())
   for(let j=0;j<2;j++)put('plane',screen[i%2],x,h*.41,z,w,h,1,side*quarter+j*1.19)
  }
  for(const f of [-1,1]){
   for(let j=0;j<42;j++){
    const x=side*(36+j*4.09),z=zc+f*(54+yard()*39),h=10.72+yard()*13
    for(let k=0;k<2;k++)put('plane',screen[j%2],x,h*.435,z,h,h,1,k*quarter+yard()*.6)
   }
   for(let j=0;j<31;j++){
    const x=side*(f>0?208:211)+yard()*2,z=zc-54+3.45*j
    shrub({x,z},-.047,6.48,2.92+yard()*2.2,j%2?0:1)
   }
  }
 }
 for(const m of [garage,gravel,porch,ridge])illuminance.affect(m)
 // Prime exactly the shader variants otherwise compiled synchronously
 // when the boulevard first faces the east end of Orchard Circle.
 const models=[new T.Mesh(geom.plane,stone),new T.Mesh(geom.plane,chip),new T.InstancedMesh(geom.plane,garage,1)]
 for(const q of models){
  q.position.y=-20;q.frustumCulled=false;q.receiveShadow=true
  primers.add(q)
 }
 ao(-125,zc+17.35,16.9,14)
 const mill=windmill(scene,A,-125,zc+17.35)
 // A rail ends at the next post, including the last span before a drive.
 const posts=new T.InstancedMesh(geom.cyl,bole,fenceEnds.length)
 posts.name='Mill Road • terminal fence posts'
 posts.castShadow=posts.receiveShadow=true
 fenceEnds.forEach(([x,z],i)=>posts.setMatrixAt(i,new T.Matrix4().makeScale(.092,1.355,.092).setPosition(x,.5985,z)))
 fixtures.add(posts)
 const stoneTower=stoneMill(A)
 stoneTower.group.position.copy(mill.group.position)
 stoneTower.group.rotation.copy(mill.group.rotation)
 scene.add(stoneTower.group)
 for(const node of [...stoneTower.group.children,...stoneTower.wheel.children])if(node.isMesh)illuminance.affect(node.material)
 for(const m of signs){enamel(m.map);illuminance.affect(m,'reflector')}
 markWear(paint,A,illuminance)
 cement.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
   vec2 coord=worldP.xz*.82+worldP.y*vec2(.46,.79);
   vec3 face=texture2D(map,coord).rgb;
   float wetBase=smoothstep(.009,.17,worldP.y);
   float slabS=abs(worldP.x)>8.?worldP.x:worldP.z;
   float aa=clamp(fwidth(slabS),.002,.11);
   float division=1.-smoothstep(.003,.008+aa,abs(fract(slabS*.69+.317)-.5));
   float stripe=division*min(1.,.017/aa)*(1.-smoothstep(.162,.221,worldP.y));
   diffuseColor.rgb*=vec3(.11)+face*vec3(1.45,1.51,1.55);
   diffuseColor.rgb*=(.58+.35*wetBase)*(1.-.53*stripe);
  `)
 }
 const frost=coldShoulders(chip,flora)
 islandWeathering(cement,A)
 illuminance.affect(cement,'island')
 for(const m of [metal,dark,frame])illuminance.affect(m)
 return (sim,w,far,day)=>{
  const e=sim.ego,visible=abs(e.z-zc)<far+70&&abs(e.x)<far+220
  fixtures.visible=plots.visible=visible
  details.visible=sim.orchardDetails===true
  posts.visible=sim.millDetails===true
  mill.group.visible=visible&&sim.millDetails!==true
  stoneTower.group.visible=visible&&sim.millDetails===true
  if(!visible)return
  lamp.emissiveIntensity=(1-day)*7
  for(const m of signs)m.emissiveIntensity=.008+(1-day)*.083
  const rotor=sim.millDetails===true?stoneTower.wheel:mill.wheel
  rotor.rotation.z=sim.time*w.wind*.068+.36
  frost(w)
  grass.color.set(w.season==='autumn'?0xbaa65f:0x84a34f).lerp(new T.Color(0xffffff),w.snow*.96)
 }
}


function windmill(scene,A,x,z){
 const group=new T.Group();scene.add(group);group.position.set(x,-.1,z)
 group.rotation.y=PI-.768
 const wood=mat(0x48352a),oak=mat(0x8e704c),iron=mat(0x323838,.61,.29)
 const plaster=A.forms.clone();plaster.repeat.set(6,3)
 const body=new T.MeshStandardMaterial({map:plaster,color:0xffe6bf,roughness:.915})
 const slate=new T.MeshStandardMaterial({map:A.bank,color:0x493e38,roughness:.872})
 mesh(group,new T.CylinderGeometry(3.42,4.417,12.9,48),body,0,6.45,0)
 mesh(group,new T.ConeGeometry(3.947,4.91,52),slate,0,15.355,0)
 for(const y of [.42,3.8,8.1,12.83]){
  mesh(group,new T.CylinderGeometry(4.491-y*.076,4.493-y*.076,y<1?.83:.179,48),y<1?slate:iron,0,y,0)
 }
 for(let i=0;i<8;i++){
  const a=i/8*TAU
  for(const y of [2.4,6.7,10.66]){
   if(i%2===0&&y>9)continue
   const door=y<3&&i===0,Y=door?1.56:y,r=4.426-.076*Y
   const u=sin(a)*r,v=cos(a)*r
   block(group,wood,u,Y,v,door?1.7:1.04,door?3.14:1.63,.179,0,0,a)
   block(group,iron,u+.126*sin(a),Y,v+.126*cos(a),door?1.39:.814,door?2.871:1.251,.144,0,0,a)
   if(door)continue
   for(const f of [-1,1])block(group,oak,u+.245*sin(a),Y+f*.23,v+.245*cos(a),.89,.051,.056,0,0,a)
   block(group,oak,u+.245*sin(a),Y,v+.245*cos(a),.057,1.36,.06,0,0,a)
  }
 }
 const wheel=new T.Group();group.add(wheel);wheel.position.set(0,11.971,5.51)
 const axis=(r,h,z,m)=>mesh(wheel,new T.CylinderGeometry(r,r,h,18),m,0,0,z,PI/2)
 axis(.39,3.74,-1.62,iron);axis(.619,.52,.163,wood)
 const cloth=new T.MeshStandardMaterial({map:A.forms,color:0xffedc4,side:T.DoubleSide,roughness:.93})
 for(let i=0;i<4;i++){
  const arm=new T.Group();wheel.add(arm);arm.rotation.z=i*quarter
  block(arm,wood,0,4.956,0,.261,9.98,.241)
  for(const x of [-.56,.874,1.716])block(arm,oak,x,6.068,-.084,.089,7.44,.104)
  for(let k=0;k<15;k++)block(arm,wood,.574,2.4+.524*k,-.05,2.451,.087,.104)
  for(let k=0;k<5;k++)mesh(arm,new T.PlaneGeometry(1.603,1.477),cloth,.862,3.19+1.489*k,.027,0,.082)
 }
 // A single draw per material for the fixed envelope and moving sails.
 group.updateMatrixWorld(true)
 function bake(root,skip){
  const inv=root.matrixWorld.clone().invert(),groups=new Map()
  for(const node of [...root.children]){
   if(node===skip)continue
   node.traverse(obj=>{
    if(!obj.isMesh)return
    if(!groups.has(obj.material))groups.set(obj.material,[])
    const M=new T.Matrix4().multiplyMatrices(inv,obj.matrixWorld)
    groups.get(obj.material).push(obj.geometry.clone().applyMatrix4(M))
   })
   root.remove(node)
  }
  for(const [m,parts] of groups)mesh(root,mergeGeometries(parts),m)
 }
 bake(group,wheel);bake(wheel)
 return {group,wheel}
}

