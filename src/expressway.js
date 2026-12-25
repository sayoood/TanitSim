import {enamel} from './wayfinding.js'
import * as T from 'three'
import {mat,texture} from './models.js'
import {crossings,anchor,deckY,firstRail,railStep,beamLength} from './spans.js'
import {at,width,zones} from './sim.js'
const {abs,sin,cos,PI}=Math

function panel(map){
 return new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0xd9edff,emissiveIntensity:.07,metalness:.065,roughness:.49,side:T.FrontSide})
}
function directionBoard(title,sub){
 const map=texture((c,w,h)=>{
  c.fillStyle='#094385';c.fillRect(0,0,w,h)
  c.lineWidth=7;c.strokeStyle='#f8fbff';c.beginPath();c.roundRect(8,8,w-16,h-16,23);c.stroke()
  const color='#f7faff'
  c.textAlign='center';c.fillStyle=color
  c.font='700 111px Arial';c.fillText(title,w/2,135,865)
  c.font='600 74px Arial';c.fillText(sub,w/2,239,850)
  for(const x of [w*.258,w*.742]){
   c.save();c.translate(x,319)
   c.strokeStyle=color;c.lineWidth=15;c.lineCap='square'
   c.beginPath();c.moveTo(0,-38);c.lineTo(0,36);c.moveTo(-33,4);c.lineTo(0,39);c.lineTo(33,4);c.stroke()
   c.restore()
  }
  c.fillStyle='#e2f5ff1f'
  for(let i=37;i<w;i+=41)c.fillRect(i,0,1,h)
  c.fillStyle='#00183833'
  for(let i=38;i<w;i+=41)c.fillRect(i,0,1,h)
 },1024,414)
 return panel(map)
}
function routePlate(){
 return panel(texture((c,w,h)=>{
  c.textAlign='center';c.font='700 88px Arial'
  for(const [x,color,caption] of [[0,'#ac1d23','A 6'],[256,'#147146','E 15']]){
   c.fillStyle=color;c.fillRect(x,0,256,h)
   c.strokeStyle='#f7faff';c.lineWidth=5;c.beginPath();c.roundRect(x+5,5,246,h-10,15);c.stroke()
   c.fillStyle='white';c.fillText(caption,x+128,97,212)
  }
 },512,129))
}
function corridorMarker(n){
 return panel(texture((c,w,h)=>{
  c.fillStyle='#fbfaf3';c.fillRect(0,0,w,h);c.fillStyle='#b41b1d';c.fillRect(0,0,w,h*.4)
  c.textAlign='center';c.font='bold 80px Arial';c.fillStyle='white';c.fillText('A 6',128,90)
  c.fillStyle='#27292b';c.font='bold 99px Arial';c.fillText(String(n),128,237)
 },256,288))
}
function iceWarning(){
 const sign=panel(texture((c,w,h)=>{
  c.lineWidth=28;c.strokeStyle='#e7e6df';c.fillStyle='#f9f8ee'
  c.lineJoin='round'
  c.beginPath();c.moveTo(256,22);c.lineTo(494,432);c.lineTo(18,432);c.closePath()
  c.stroke();c.fill()
  c.strokeStyle='#ae1e24';c.lineWidth=34
  c.beginPath();c.moveTo(256,48);c.lineTo(465,413);c.lineTo(47,413);c.closePath();c.stroke()
  c.save();c.translate(252,253);c.rotate(.32);c.fillStyle='#1c2326'
  c.beginPath();c.moveTo(-66,11);c.lineTo(-64,-14);c.lineTo(-42,-60);c.lineTo(42,-60);c.lineTo(64,-14);c.lineTo(66,11);c.closePath();c.fill()
  c.fillRect(-57,4,19,21);c.fillRect(38,4,19,21)
  c.fillStyle='#e9e9df';c.beginPath();c.moveTo(-37,-50);c.lineTo(37,-50);c.lineTo(52,-19);c.lineTo(-52,-19);c.fill()
  c.restore()
  c.lineWidth=12;c.strokeStyle='#1c2326'
  for(const x of [193,284]){
   c.beginPath();c.moveTo(x,282);c.bezierCurveTo(x-82,332,x+104,316,x+7,382);c.stroke()
  }
 },512,449))
 sign.alphaTest=.5
 const text=panel(texture((c,w,h)=>{
  c.fillStyle='#eeeee5';c.fillRect(0,0,w,h)
  c.lineWidth=9;c.strokeStyle='#2c3231';c.strokeRect(7,7,w-14,h-14)
  c.fillStyle='#171d1d';c.font='bold 77px Arial';c.textAlign='center'
  c.fillText('VERGLAS',w/2,104);c.fillText('FRÉQUENT',w/2,198)
 },512,246))
 return [sign,text]
}
function corrugated(){
 const profile=[[.007,.161],[.052,.124],[.059,.107],[.043,.089],[.003,.04],[-.006,.019],[-.006,-.019],[.002,-.04],[.043,-.089],[.059,-.107],[.052,-.124],[.007,-.161]]
 const pos=[],uv=[],ix=[],shade=[]
 for(let j=0;j<profile.length;j++){
  const [x,y]=profile[j]
  for(const z of [-.5,.5]){
   pos.push(x,y,z);uv.push(z+.5,j/(profile.length-1))
   const a=.74+2.7*x-.12*(y<0?1:0)
   shade.push(a,a,a)
  }
  if(j){const k=j*2;ix.push(k-2,k-1,k,k,k-1,k+1)}
 }
 const g=new T.BufferGeometry()
 for(const [name,arr,width] of [['position',pos,3],['uv',uv,2],['color',shade,3]])g.setAttribute(name,new T.Float32BufferAttribute(arr,width))
 g.setIndex(ix);g.computeVertexNormals()
 return g
}
export function concrete(map,c){
 const m=new T.MeshStandardMaterial({map,color:c,roughness:.94})
 m.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
   #include <uv_vertex>
   vec3 size=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));
   vec2 scale=abs(normal.x)>.5?size.zy:(abs(normal.y)>.5?size.xz:size.xy);
   vMapUv=uv*scale*vec2(.238,.227)+instanceMatrix[3].xz*.097;
  `)
 }
 return m
}
export function motorwayDetail({A,zinc,geom,put,cellAt,illuminance}){
 const steel=mat(0x858989,.38,.43),dark=mat(0x464748,.56,.58),rubber=mat(0x282726)
 const rail=new T.MeshStandardMaterial({roughness:.39,color:0xbbc0bc,metalness:.49,side:T.DoubleSide,vertexColors:true})
 const curbing=concrete(A.viaduct,0xcacbcc),aged=concrete(A.forms,0xd1d3d4)
 const white=mat(0xe1e0cf),asphalt=mat(0x444444,.98),gutter=mat(0x73706a,.94)
 const reflect=new T.MeshStandardMaterial({color:0xfdf7e4,emissive:0xffe7be,roughness:.26})
 const blue=mat(0x255e73,.47,.3)

 const lit=[]
 geom.wbeam=corrugated()
 for(const m of [curbing,aged])illuminance.affect(m,'structural')
 for(const m of [steel,dark,reflect])illuminance.affect(m)
 const place=s=>{
  const p=at(s),point=anchor(p)
  cellAt(s)
  return (m,d,y,z,w,h,l,ry=0,shape='box',rx=0,rz=0)=>{
   const q=point(d,z)
   put(shape,m,q.x,y,q.z,w,h,l,-p.h+ry,rx,rz)
  }
 }
 // The profile is rolled steel in local cross section. One two-metre
 // instance follows each sampled tangent. The bolt stacks repeat every 4 m.
 for(let s=firstRail;s<zones[4].s-90;s+=railStep){
  const atS=place(s),w=width(s)
  atS(aged,0,.057,0,.854,.114,2.025)
  for(const side of [-1,1]){
   const outside=side*(w+.15),inside=side*.428
   for(const [d,normal] of [[outside,-side],[inside,side]]){
    atS(rail,d,.694,0,1,1,beamLength,normal>0?0:PI,'wbeam')
    if(s%4===0){
     atS(steel,d-normal*.098,.418,0,.074,.873,.115)
     atS(dark,d-normal*.046,.682,0,.085,.119,.149)
     atS(dark,d+normal*.017,.695,0,.029,.036,.036)
    }
    if(s%16===0){
     atS(dark,d,.889,0,.086,.18,.057)
     atS(reflect,d,.917,.036,.072,.089,.021)
     atS(reflect,d,.917,-.036,.072,.089,.021)
    }
   }
   atS(gutter,side*(w+.034),.011,0,.262,.011,2.132)
   atS(white,side*.639,.018,0,.13,.011,2.045)
   if(s%72===0)atS(dark,side*(w+.037),.026,0,.238,.027,.598)
  }
 }
 const warnings=iceWarning()
 lit.push(...warnings)
 for(const s of [935,1404,2014]){
  const a=place(s),d=width(s)+1.08
  a(steel,d,1.411,0,.052,2.822,.052,0,'cyl')
  a(zinc,d,2.393,0,1,1,1,0,'iceMount')
  a(warnings[0],d,2.393,.106,1,1,1,0,'iceFace')
  a(warnings[1],d,1.382,.071,1.155,.555,1,0,'plane')
  a(zinc,d,1.382,.05,1.177,.572,.028)
  for(const height of [1.207,1.557]){
   a(zinc,d,height,.022,.94,.04,.034)
   a(zinc,d,height,-.056,.181,.052,.016)
   for(const away of [-.076,.076])a(zinc,d+away,height,-.019,.018,.019,.101)
  }
 }
 // Each cross road uses a rigid frame, with all members tangent at its center.
 for(const [number,s] of crossings.entries()){
  const b=place(s)
  b(curbing,0,6.807,0,208,.72,11.12)
  b(asphalt,0,7.185,0,208,.05,9.886)
  for(let k=-13;k<=13;k++)b(white,k*8,deckY+.007,0,3.54,.014,.132)
  for(const side of [-1,1]){
   b(white,0,deckY+.007,side*4.32,208,.014,.135)
   b(curbing,0,7.291,side*5.21,208,.212,.754)
   b(aged,0,6.658,side*5.54,208,.16,.198)
   b(blue,0,7.43,side*5.45,208,.21,.177)
   for(let j=0;j<3;j++)b(steel,0,7.665+j*.302,side*5.455,208,.046,.048)
   for(let i=-52;i<=52;i++){
    b(blue,i*2,7.899,side*5.46,.079,1.016,.087)
    if(i%4===0)b(aged,i*2,6.917,side*5.643,.082,.55,.084)
   }
   b(dark,0,6.349,side*5.125,208,.122,.147)
   // Screen the deck ends to keep the visual focus on the span.
   for(const d of [-1,1]){
    b(aged,66*d,8.802,side*5.462,76,2.917,.198)
    b(steel,66*d,10.27,side*5.462,76,.116,.222)
    for(let i=28;i<=104;i+=4)b(steel,d*i,8.882,side*5.604,.075,2.913,.12)
   }
   const plaque=panel(texture((c,w,h)=>{
    c.fillStyle='#235b70';c.fillRect(0,0,w,h);c.fillStyle='#e5fafc';c.font='bold 55px Arial'
    c.textAlign='center';c.fillText(['PONT DE LA PLAINE','VIADUC DES PINS','PONT DU MOULIN'][number],w/2,78,w*.88)
   },768,118))
   b(plaque,side*5.11,6.928,side*5.664,5.324,.756,1,side>0?0:PI,'plane');lit.push(plaque)
  }
  for(let j=-4;j<=4;j++){
   const off=j*1.155
   b(aged,0,5.971,off,208,.967,.337)
   b(curbing,0,5.532,off,208,.221,.612)
  }
  for(const x of [-96,-80,-64,-48,-32,-14,0,14,32,48,64,80,96]){
   const center=x===0
   b(aged,x,2.568,0,center?.628:1.381,5.418,center?6.32:4.886)
   b(curbing,x,5.213,0,center?.699:1.844,.388,10.61)
   b(aged,x,.473,0,center?.794:1.74,1.04,center?7.406:5.674)
   for(const side of [-1,1]){
    b(steel,x+.221,3.141,side*(center?3.194:2.483),.059,4.323,.059,0,'cyl')
    for(let j=1;j<=4;j++)b(dark,x+.229,j*1.14,side*(center?3.194:2.483),.121,.046,.138)
   }
  }
  // Provide a closed abutment where the road meets the earth fill.
  for(const side of [-1,1]){
   b(aged,side*21,2.762,0,1.76,5.891,11.048)
   b(aged,side*66,2.757,0,74.62,5.9,10.693)
  }
 }
 const badge=routePlate()
 lit.push(badge)
 for(const [j,s] of [744,903,1511,2170].entries()){
  const a=place(s)
  for(const side of [-1,1]){
   for(const f of [-1,1]){
    a(steel,side*9.711,3.818,f*.42,.211,7.65,.211)
    a(curbing,side*9.71,.441,f*.42,.51,1.096,.54)
    a(steel,0,7.468+f*.42,side*.42,19.65,.124,.139)
   }
   for(let i=0;i<6;i++)a(dark,side*9.71,1.27+i*1.106,0,.084,.085,1.395,0,'box',i%2?.881:-.881)
   for(let i=-9;i<=9;i++)a(steel,i,7.47,side*.42,1.341,.087,.09,0,'box',0,i%2?-.705:.705)
   const sign=side===1?directionBoard(j===3?'VALLÉE':'LYON',j===3?'350 m':'CHALON  ·  BEAUNE'):directionBoard('PARIS','CENTRE')
   const u=side*3.897
   a(dark,u,6.882,side*.631,7.297,2.917,.174)
   a(sign,u,6.895,side*.74,7.232,2.888,1,side>0?0:PI,'plane')
   a(dark,u,8.701,side*.625,2.75,.719,.134)
   a(badge,u,8.701,side*.715,2.731,.691,1,side>0?0:PI,'plane')
   lit.push(sign)
   for(const x of [-2.83,-1.37,0,1.37,2.83])a(steel,u+x,6.89,side*.51,.081,2.918,.084)
  }
 }
 for(let s=812,i=0;s<ruralEnd();s+=1000,i++){
  const a=place(s),sign=corridorMarker(208+i)
  const d=width(s)+.934
  a(steel,d,.993,0,.046,2.063,.046,0,'cyl')
  a(sign,d,1.82,.077,.627,.703,1,0,'plane')
  lit.push(sign)
 }
 for(const m of lit){enamel(m.map);illuminance.affect(m,'reflector')}
 function ruralEnd(){return zones[4].s-175}
 return (day)=>{
  reflect.emissiveIntensity=(1-day)*1.85
  for(const m of lit)m.emissiveIntensity=(1-day)*.081+.008
 }
}

