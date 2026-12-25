// French street furniture of the first world, build 0.112: cast-iron bollards,
// litter bins, enamel street name plaques, pavement boards, a locked bicycle,
// and what lies in the carriageway: covers, a trench repair, old paint.
// All parts are real geometry or decals on the road, so every sensor and
// label sees them.
import * as T from 'three'
import {mergeGeometries} from '../vendor/BufferGeometryUtils.js'
import {mat,texture} from './models.js'
import {bicycleParts} from './bike-share.js'
import {decalMaterial,clock} from './site-materials.js'
const {PI,sin,floor}=Math
const hash=(a,b)=>{const v=sin(a*127.1+b*311.7)*43758.5453;return v-floor(v)}
export const parisDecals=()=>new T.TextureLoader().loadAsync('public/paris-decals.png').then(t=>{t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t})
// Cells of paris-decals.png with the side of the square cell in metres.
const DECAL={cover:[0,0,.98],chamber:[1,0,1.42],patch:[0,1,2.5],fleck:[1,1,1.5]}
const lathe=(rows,n=20)=>new T.LatheGeometry(rows.map(([r,y])=>new T.Vector2(r,y)),n)
function plaque(name,quarter){
 // Blue enamel, green rim with a bright and a dark edge, district on top.
 return texture((c,w,h)=>{
  c.clearRect(0,0,w,h);const rim=(x,y,W,H,s)=>{c.fillStyle=s;c.beginPath();c.roundRect(x,y,W,H,5);c.fill()}
  rim(w*.34,0,w*.32,h*.34,'#0d3f2a');rim(w*.35,h*.02,w*.30,h*.3,'#14306f');rim(0,h*.24,w,h*.76,'#0d3f2a');rim(5,h*.24+5,w-10,h*.76-10,'#6f9a80');rim(9,h*.24+9,w-18,h*.76-18,'#0f4a31');rim(17,h*.24+17,w-34,h*.76-34,'#16357c')
  c.fillStyle='#f1efe6';c.textAlign='center';c.textBaseline='middle';c.font=`600 ${h*.17}px "Helvetica Neue",Arial,sans-serif`;c.fillText(quarter,w/2,h*.165)
  const rows=name.split('|');rows.forEach((t,i)=>{let s=rows.length>1&&i===0?h*.21:h*.27;c.font=`600 ${s}px "Arial Narrow","Helvetica Neue",Arial,sans-serif`;const m=c.measureText(t).width;if(m>w-64)c.font=`600 ${s*(w-64)/m}px "Arial Narrow","Helvetica Neue",Arial,sans-serif`;c.fillText(t,w/2,h*(rows.length>1?i?.78:.49:.635))})
  // Chips and rust at the screw holes.
  for(const [x,y] of [[.035,.31],[.965,.31],[.035,.93],[.965,.93]]){c.fillStyle='#4a2a18';c.beginPath();c.arc(w*x,h*y,4.5,0,7);c.fill()}
  c.globalAlpha=.10;c.fillStyle='#20160c';for(let i=0;i<60;i++)c.fillRect(w*hash(i,3),h*(.26+.7*hash(i,5)),1+3*hash(i,7),2+16*hash(i,9));c.globalAlpha=1
 },512,320)
}
function board(rows,seed){
 return texture((c,w,h)=>{
  c.fillStyle='#5b4430';c.fillRect(0,0,w,h);c.fillStyle='#1c1f1e';c.fillRect(w*.07,h*.045,w*.86,h*.91)
  c.globalAlpha=.09;c.fillStyle='#fff';for(let i=0;i<70;i++){c.save();c.translate(w*hash(i,seed),h*hash(i,seed+2));c.rotate(3*hash(i,seed+4));c.fillRect(0,0,w*.3*hash(i,seed+6),9);c.restore()}
  c.globalAlpha=.92;c.textAlign='center'
  rows.forEach(([t,s,k],i)=>{c.fillStyle=k??'#ece8da';c.font=`italic ${s}px Georgia,serif`;c.save();c.translate(w/2,h*(.17+i*.155));c.rotate(.02*(hash(i,seed+8)-.5));c.fillText(t,0,0);c.restore()})
  c.globalAlpha=1
 },384,640)
}
export function parisStreet({geom,put,illuminance,decals}){
 const iron=mat(0x35332f,.52,.35),green=mat(0x24412f,.5,.2),liner=mat(0x6e7a70,.6),wood=mat(0x4c3a29,.8),frame=mat(0x23343c,.38,.5);for(const m of [iron,green,liner,wood,frame])illuminance.affect(m)
 // Potelet: conical shaft with two rings and a round head, 1.12 m.
 geom.potelet=lathe([[.001,1.12],[.034,1.108],[.047,1.075],[.045,1.04],[.031,1.015],[.034,1.0],[.036,.93],[.044,.925],[.044,.905],[.037,.90],[.043,.30],[.055,.285],[.055,.24],[.047,.22],[.06,.04],[.085,.03],[.085,0]],16)
 const bin=[lathe([[.03,.98],[.245,1.0],[.262,.985],[.262,.955],[.245,.94],[.205,.30],[.215,.285],[.205,.27],[.06,.25],[.05,.02],[.15,.015],[.15,0]],24)]
 for(let i=0;i<24;i++){const a=i*PI/12;bin.push(new T.BoxGeometry(.016,.62,.012).rotateX(-.055).translate(0,.625,.238).rotateY(a))}
 geom.corbeille=mergeGeometries(bin.map(g=>g.index?g.toNonIndexed():g).map(g=>{for(const k in g.attributes)if(!['position','normal','uv'].includes(k))g.deleteAttribute(k);return g}))
 geom.corbeilleBag=lathe([[.001,.93],[.215,.95],[.236,.985],[.24,1.012],[.232,.99],[.2,.9]],18)
 geom.velo=bicycleParts(false).bike;geom.velo.translate(0,.0,0)
 const leg=[-1,1].map(k=>new T.BoxGeometry(.60,1.02,.028).rotateX(-k*.20).translate(0,.5,k*.115));geom.chevalet=mergeGeometries(leg)
 const paintBike=new T.MeshStandardMaterial({vertexColors:true,color:0x5f7f86,roughness:.42,metalness:.25});illuminance.affect(paintBike)
 const enamel=new Map(),plate=(name,quarter)=>{const k=name+quarter;if(!enamel.has(k)){const m=new T.MeshStandardMaterial({map:plaque(name,quarter),roughness:.22,transparent:false,alphaTest:.5});illuminance.affect(m);enamel.set(k,m)}return enamel.get(k)}
 const menus=[[['Bistrot',74,'#f0d9a0'],['Plat du jour',44],['Blanquette',50],['Tarte tatin',46],['14 €',62,'#f0d9a0']],[['Café',84,'#cfe3d2'],['Crème 3 €',46],['Croissant',50],['Jus pressé',48]]].map((r,i)=>{const m=new T.MeshStandardMaterial({map:board(r,11+i*17),roughness:.9});illuminance.affect(m);return m})
 const road=decals?decalMaterial({decals},illuminance,'paris'):null
 if(road)for(const [k,[u,v,size]] of Object.entries(DECAL)){
  const g=new T.PlaneGeometry(size,size).rotateX(-PI/2),uv=g.attributes.uv,s=new Float32Array(12);for(let i=0;i<4;i++){s[i*3]=(u+.004+.992*uv.getX(i))/2;s[i*3+1]=1-(v+1-(.004+.992*uv.getY(i)))/2;s[i*3+2]=1}
  g.setAttribute('spot',new T.BufferAttribute(s,3));geom['decal-'+k]=g
 }
 return {
  bollard:(x,y,z)=>put('potelet',iron,x,y,z,1,1,1),
  bin(x,y,z,ry=0){put('corbeille',green,x,y,z,1,1,1,ry);put('corbeilleBag',liner,x,y,z,1,1,1,ry)},
  board(x,y,z,ry,k=0){put('chevalet',wood,x,y,z,1,1,1,ry);for(const a of [0,PI])put('plane',menus[k%2],x+sin(ry+a)*.134,y+.502,z+Math.cos(ry+a)*.134,.56,.96,1,ry+a,-.20)},
  bike:(x,y,z,ry)=>put('velo',paintBike,x,y,z,1,1,1,ry),
  plaque(x,y,z,ry,name,quarter){put('box',iron,x,y-.03,z,.60,.29,.012,ry);put('plane',plate(name,quarter),x+sin(ry)*.012,y,z+Math.cos(ry)*.012,.62,.388,1,ry)},
  decal(kind,x,y,z,ry=0,sx=1,sz=1){if(road)put('decal-'+kind,road,x,y,z,sx,1,sz,ry)},
  update(w){clock.siteWet.value=w.rain??0;clock.siteSnow.value=w.snow??0}
 }
}
