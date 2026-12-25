import * as T from 'three'
import {at,random} from './sim.js'
import {texture} from './models.js'
import {house,housePose} from './village-house.js'
import {runs,setback} from './court-layout.js'
import {portal,gardenWalls,drivewayMesh,ivy} from './court-mesh.js'

function enamel(){
 return texture((c,w)=>{
  const side=w/10
  c.textAlign='center';c.textBaseline='middle'
  c.fillStyle='#153154';c.fillRect(0,0,w,w)
  c.strokeStyle='#eee8db';c.lineWidth=2.6
  c.fillStyle='#faf7ec';c.font='bold 59px Georgia'
  for(let n=0;n<100;n++){
   const x=(n%10)*side,y=Math.floor(n/10)*side
   c.beginPath();c.roundRect(x+6,y+6,side-12,side-12,8);c.stroke()
   c.fillText(n,x+side/2,y+side*.53)
  }
 },960,960)
}

export function buildCourts({gates,houses,A,illuminance,put,cellAt,geom}){
 const rng=random(1297)
 const material=(map,options={})=>{
  const m=new T.MeshStandardMaterial({map,vertexColors:true,roughness:.846,...options})
  m.userData.ledge=true
  illuminance.affect(m,'court')
  return m
 }
 const masonry=material(A.stone,{normalMap:A.stoneN,normalScale:new T.Vector2(.78,.78)})
 const mineral=material(A.cour)
 const plate=material(enamel(),{roughness:.43,metalness:.18})
 const leaves=material(A.cour,{side:T.DoubleSide,roughness:.96})
 const facade=new T.MeshStandardMaterial({map:A.toits,vertexColors:true,roughness:.807})
 // The UV flag denotes an inset glass surface. Vary illuminated rooms
 // using their actual world locations, stable across all four cameras.
 facade.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <map_fragment>',`
    bool pane=vMapUv.x<0.;
    if(!pane)diffuseColor*=texture2D(map,vMapUv);
   `)
   .replace('#include <metalnessmap_fragment>',`
    #include <metalnessmap_fragment>
    if(pane){
     roughnessFactor=.218;
     metalnessFactor=.218;
     float lamp=pickLight(floor(cellXZ+.5)+vec2(floor(-vMapUv.x),2.718));
     float fabric=fract((-vMapUv.x-.25)*2.5);
     float folds=.87+.085*sin(fabric*58.)+.045*cos(fabric*37.);
     float valance=smoothstep(.018,.21,1.-vMapUv.y);
     float shade=mix(.26,1.,valance)*mix(1.,folds,step(.83,lamp));
     diffuseColor.rgb*=mix(.48,1.3,lamp)*(.56+.51*vMapUv.y);
     totalEmissiveRadiance+=vec3(.712,.433,.209)*dark*smoothstep(.684,.743,lamp)*shade;
    }
   `)
 }
 facade.userData.ledge=true
 illuminance.affect(facade,'villageHome')
 const stats={houses:houses.length,gates:gates.length,segments:0,patches:0,triangles:0,bytes:0}
 const register=(name,g)=>{
  geom[name]=g
  stats.triangles+=g.index.count/3
  stats.bytes+=g.index.array.byteLength
  for(const a of Object.values(g.attributes))stats.bytes+=a.array.byteLength
 }
 for(let style=0;style<4;style++)register('estate'+style,house(style))
 for(const h of houses){
  const {p,style,turn}=housePose(h)
  cellAt(h.s)
  put('estate'+style,facade,p.x,0,p.z,h.scale,h.scale,h.scale,turn)
 }
 for(let i=0;i<3;i++){
  register('portal'+i,portal(i))
  register('wallIvy'+i,ivy(i))
 }
 const cells=new Map()
 function section(s){
  const k=Math.floor(s/120)
  if(!cells.has(k))cells.set(k,{panels:[],entries:[]})
  cellAt(k*120+60)
  return cells.get(k)
 }
 for(const g of gates){
  const {s,side,point,style}=g
  section(s).entries.push(g)
  put('portal'+style,mineral,point.x,0,point.z,1,1,1,-point.h-side*Math.PI/2)
 }
 for(const side of [-1,1])for(const path of runs(gates,side)){
  const h=.83+rng()*.401
  let u=rng()*74,next=1.65+rng()*6
  for(let j=1;j<path.length;j++){
   const a=path[j-1],b=path[j]
   section(a.s).panels.push({a,b,h,side,u,first:j===1,last:j===path.length-1})
   stats.segments++
   u+=Math.hypot(b.s-a.s,b.d-a.d);next-=b.s-a.s
   if(next>0||j<3||j>path.length-3)continue
   const p=at(a.s,side*setback(side))
   put('wallIvy'+Math.floor(rng()*3),leaves,p.x,h+.117,p.z,.8+rng()*.45,.68+rng()*.43,1,-p.h-side*Math.PI/2)
   stats.patches++
   next=5+rng()*14
  }
 }
 for(const [k,{panels,entries}] of cells){
  cellAt(k*120+60)
  const add=(name,g,m)=>{
   register(name+k,g)
   put(name+k,m,0,0,0,1,1,1)
  }
  if(panels.length){
   const [wall,cap]=gardenWalls(panels)
   add('limestone',wall,masonry);add('coping',cap,mineral)
  }
  if(entries.length){
   const [drive,plates]=drivewayMesh(entries)
   add('apron',drive,mineral);add('enamel',plates,plate)
  }
 }
 return {stats,facade}
}
