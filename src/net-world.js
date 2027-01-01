// Draws an OpenDRIVE site: ground, paint, kerbs, terrain, barriers, lamps,
// lights, signs, trees and buildings. Chunks are built when the ego comes
// near and skipped by distance.
import * as T from 'three'
import {crossSection} from './net.js'
import {mixedAt,MID as BED,COURSE,KINDS,partAt} from './mixed.js'
import {roadLook,junctionLook} from './road-look.js'
import {siteSets,groundMaterial,paintMaterial,paintCut,decalMaterial,wallMaterial,glassMaterial,clock,LAYER,WALL} from './site-materials.js'
import {roadMarks,LIFT} from './road-marks.js'
import {roadIron} from './road-iron.js'
import {photoTrees} from './photo-trees.js'
import {photoLow} from './photo-low.js'
import {patina} from './patina.js'
import {Mesher,groundAttributes,paintAttributes,decalAttributes,wallAttributes,glassAttributes,plainAttributes} from './mesher.js'
import {furniture} from './site-furniture.js'
import {house,boardMaterials} from './houses.js'
import {propMesh} from './site-props.js'
import {storyThing} from './story-mesh.js'
import {CELL as GRID,noise} from './land.js'
import {siteGrass} from './site-grass.js'
import {nature} from './nature.js'
import {streetKit} from './street-kit.js'
import {backdrop} from './backdrop.js'
import {hallLive} from './hall-live.js'
import {opsHall} from './ops-hall.js'
import {houseBoxes} from './unseen.js'
import {streetLight} from './street-light.js'
import {farCaster} from './sun-shadow.js'
const {sin,cos,abs,min,max,hypot,floor,ceil,PI,round,sqrt}=Math
const SIZE=148,clamp=(v,l,h)=>max(l,min(h,v)),smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
const layerOf=t=>LAYER[t]??LAYER.asphalt
// Road history per place, see wearPick in site-materials.js.
const HISTORY={de:0,us:1,cn:2,ncap:6}
const none=[0,0,0,0],flat=[0,1,0],KINDBASE=part=>KINDS[COURSE[part][1]][0]
export async function netWorld(scene,A,{illuminance,lightField,trees}){
 const sets=await siteSets(),ground=groundMaterial(sets,illuminance),paint=paintMaterial(sets,illuminance),decal=decalMaterial(sets,illuminance),cut=paintCut(sets),wall=wallMaterial(sets,illuminance),glass=glassMaterial(sets,illuminance)
 const metal=new T.MeshStandardMaterial({vertexColors:true,roughness:.42,metalness:.75}),plain=new T.MeshStandardMaterial({vertexColors:true,roughness:.68,metalness:.05})
 for(const m of [metal,plain])illuminance.affect(m,'site-plain')
 patina(metal,{layer:'zinc'});patina(plain,{strength:.8})
 const adopt=m=>lightField.attach({traverse:f=>f({material:m})})
 const boards=boardMaterials(illuminance);boards.tube=new T.MeshStandardMaterial({color:0x24231f,emissive:0xfff0d6,emissiveIntensity:1,roughness:.5})
 for(const m of [ground,paint,decal,wall,glass,metal,plain,...Object.values(boards)])adopt(m)
 const root=new T.Group();root.name='site';scene.add(root)
 let W=null,cells=new Map(),flats=[],canopy=new Map(),houses=null,shown=[],lit=new Set()
 const walls=streetLight(SIZE),outline=new T.MeshBasicMaterial({side:T.DoubleSide})
 const kitchen={root,ground,paint,wall,glass,metal,plain,illuminance,lightField,adopt,trees,sets,A,get W(){return W}}
 const hall=hallLive(kitchen),ops=opsHall(kitchen),inkwell=roadMarks(kitchen),iron=roadIron(kitchen,inkwell),{marks}=inkwell
 const extra=furniture(kitchen),grass=siteGrass(root,lightField)
 const [nat,street,wood,low]=await Promise.all([nature({illuminance,lightField,adopt,trees:[]}),streetKit({illuminance,adopt}),photoTrees({illuminance,adopt}),photoLow({illuminance,adopt})]);root.add(nat.root)
 const far=backdrop(adopt)
 function load(w){
  if(W===w)return
  grass.inst.removeFromParent();nat.root.removeFromParent();root.traverse(o=>{if(o.geometry&&!o.geometry.userData.shared)o.geometry.dispose()});root.clear();root.add(nat.root);nat.invalidate();cells=new Map();W=w;flats=[];shown=[];lit=new Set();houses=houseBoxes(w.buildings);walls.load(w.buildings)
  const cell=(x,z)=>{const i=floor(x/SIZE),j=floor(z/SIZE),k=i+','+j;let c=cells.get(k);if(!c)cells.set(k,c={n:cells.size,i,j,x:(i+.5)*SIZE,z:(j+.5)*SIZE,runs:[],junctions:[],built:null,houses:[],trees:[],rails:[],lamps:[],props:[],under:[],street:[]});return c}
  const {net}=w
  for(const road of net.roads){
   if(road.junction!=='-1')continue
   // Stations close enough for a 2 cm chord error, plus section borders.
   const list=[0];let s=0
   while(s<road.length-1e-6){
    const k=max(abs(net.pose(road,s).k),abs(net.pose(road,min(road.length,s+3)).k)),next=road.sections.find(q=>q.s>s+1e-6)?.s??road.length
    s=min(next,road.length,s+(road.tunnel?4:road.mixed?(/broken|ford/.test(COURSE[partAt(s+.01)][1])?.21:.42):clamp(sqrt(.16/max(1e-5,k)),1.1,road.trail?2.2:6)));list.push(s)
   }
   road.stations=list
   for(let i=0;i<list.length-1;i++){
    const p=net.pose(road,(list[i]+list[i+1])/2),c=cell(p.x,p.z),r=c.runs.at(-1),sec=road.sections.findLastIndex(q=>q.s<=(list[i]+list[i+1])/2)
    if(r?.road===road&&r.to===i&&r.sec===sec)r.to=i+1;else c.runs.push({road,sec,from:i,to:i+1})
   }
  }
  for(const j of net.junctions)if(j.shape){const a=j.shape.outline;cell(a.reduce((n,p)=>n+p.x,0)/a.length,a.reduce((n,p)=>n+p.z,0)/a.length).junctions.push(j)}
  for(const [from,to] of [['buildings','houses'],['trees','trees'],['lamps','lamps'],['props','props'],['under','under'],['street','street']])for(const b of w[from]??[])cell(b.x,b.z)[to].push(b)
  for(const r of w.rails)for(let i=0;i<r.pts.length-1;){const c=cell(r.pts[i][0],r.pts[i][2]);let k=i+1;while(k<r.pts.length-1&&cell(r.pts[k][0],r.pts[k][2])===c)k++;c.rails.push({kind:r.kind,pts:r.pts.slice(i,k+1)});i=k}
  // Needles and leaves gather under groups of trees.
  canopy=new Map()
  for(const t of w.trees){
   if(t.kind==='street')continue
   const a=round(t.x/GRID),b=round(t.z/GRID),n=t.kind==='fir'?.62:.42
   for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){const k=(a+i)*65536+b+j;canopy.set(k,(canopy.get(k)??0)+n*Math.exp(-(i*i+j*j)*.42))}
  }
  // Terrain covers the bounds, also where nothing else stands.
  const {origin}=net,[x0,y0,x1,y1]=w.land.bounds
  for(let x=origin.x+x0+1;x<origin.x+x1;x+=SIZE/2)for(let z=origin.z-y1+1;z<origin.z-y0;z+=SIZE/2)cell(x,z)
  extra.load(w);far.load(root,w);flats.push(...far.parts);hall.load(root,w);ops.load(root,w)
 }
 // ------------------------------------------------------------------ chunk
 function build(c){
  const kit={W,g:new Mesher(groundAttributes),k:new Mesher(paintAttributes),d:new Mesher(decalAttributes),walls:new Mesher(wallAttributes),panes:new Mesher(glassAttributes),steel:new Mesher(plainAttributes),solid:new Mesher(plainAttributes),boards:Object.fromEntries(Object.keys(boards).map(k=>[k,new Mesher({uv:2})]))}
  const group=c.built=new T.Group(),rough=kit.rough=[],copy=(m,from)=>{for(let k=from;k<m.i.length;k++){const q=m.i[k]*3;rough.push(m.p[q],m.p[q+1],m.p[q+2])}}
  for(const r of c.runs)road(kit,r)
  for(const j of c.junctions)junction(kit,j)
  terrain(kit,c)
  for(const r of c.rails)extra.rail(kit,r,group)
  // Far shadows need the outline only: closed walls and the roof, not every window sill. Halls, kiosks and bridges go as they are.
  copy(kit.walls,0);copy(kit.solid,0)
  for(const b of c.houses){
   const w0=kit.walls.i.length,s0=kit.solid.i.length;house(kit,b)
   if(b.style!=='de'&&b.style!=='us'&&b.style!=='cn'){copy(kit.walls,w0);copy(kit.solid,s0);continue}
   const s=sin(b.h),k=cos(b.h),q=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v])=>[b.x+u*b.w/2*k+v*b.l/2*s,b.z+u*b.w/2*s-v*b.l/2*k]),lo=b.y-1,hi=b.y+b.height
   for(let i=0;i<4;i++){const [x,z]=q[i],[X,Z]=q[(i+1)%4];rough.push(x,lo,z,X,lo,Z,X,hi,Z,x,lo,z,X,hi,Z,x,hi,z)}
   for(const i of [0,1,2,0,2,3])rough.push(q[i][0],hi,q[i][1])
  }
  const put=(m,mat,shadow)=>{if(m.empty)return null;const q=m.mesh(mat,{x:c.x,y:0,z:c.z},shadow);group.add(q);return q}
  const base=put(kit.g,ground,false);if(base)flats.push(base)
  const ink=put(kit.k,paint,false);// First of the transparent layers: glass is drawn over it.
  if(ink){ink.renderOrder=-1;ink.customDepthMaterial=cut;flats.push(ink)}
  const lids=put(kit.d,decal,false);if(lids){lids.renderOrder=-2;flats.push(lids)}
  for(const q of [put(kit.walls,wall,true),put(kit.steel,metal,true),put(kit.solid,plain,true)])if(q)q.userData.fine=true;put(kit.panes,glass,false);c.rough=null
  if(rough.length){const p=new Float32Array(rough);for(let i=0;i<p.length;i+=3){p[i]-=c.x;p[i+2]-=c.z}const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(p,3));g.computeBoundingSphere();const m=c.rough=new T.Mesh(g,outline);m.position.set(c.x,0,c.z);m.updateMatrix();m.matrixAutoUpdate=false;m.castShadow=true;m.visible=false;m.name='far shadow';group.add(m)}
  for(const k in boards)put(kit.boards[k],boards[k],false)
  extra.lamps(group,c.lamps);wood.plant(group,c.trees);low.scatter(group,W,c.x-SIZE/2,c.z-SIZE/2,SIZE);nat.scatter(group,c.under);street.place(group,c.street);extra.signs(group,c)
  for(const p of c.props){const q=propMesh(p,kitchen);if(q){lightField.attach(q.userData.hall?q.children[0]:q);group.add(q)}}
  root.add(group)
  // Single things of the cell with the cylinder around them, for unseen.js. Large meshes reach past any house.
  group.updateMatrixWorld(true);group.still=!c.props.length;c.small=[]
  for(const o of group.children){
   if(o===c.rough||o.userData.hall||o.material?.userData?.lidar==='leaf')continue   // leaves move and grow in the shader
   const b=box.makeEmpty();let sure=true
   o.traverse(q=>{if(q.isSprite||q.isSkinnedMesh||q.isLight)sure=false;else if(q.isMesh||q.isLine){if(q.isInstancedMesh){q.boundingBox??q.computeBoundingBox();b.union(part.copy(q.boundingBox).applyMatrix4(q.matrixWorld))}else{q.geometry.boundingBox??q.geometry.computeBoundingBox();b.union(part.copy(q.geometry.boundingBox).applyMatrix4(q.matrixWorld))}}})
   if(!sure||b.isEmpty())continue
   const r=hypot(b.max.x-b.min.x,b.max.z-b.min.z)/2;if(r<30)c.small.push({o,x:(b.min.x+b.max.x)/2,z:(b.min.z+b.max.z)/2,r:r+.3,top:b.max.y+.2})
  }
  sort(c,group)
 }
 const box=new T.Box3(),part=new T.Box3()
 // Sorted once when the cell is built: what throws a far shadow (stays in the group), only a near one (c.close) or none (c.plain).
 // So a shadow pass leaves out whole groups, and a camera whole cells (c.room, the space that the cell takes up).
 function sort(c,group){
  const parts=[...group.children];c.close=new T.Group();c.plain=new T.Group();c.ranged=parts.filter(o=>o.userData.range);c.room=new T.Box3()
  for(const o of parts){
   let kind=0,sure=true
   o.traverse(q=>{
    if(q.isSprite||q.isLight||q.isSkinnedMesh||q.isPoints)sure=false
    if(!q.isMesh&&!q.isLine)return
    if(q.isInstancedMesh){q.boundingBox??q.computeBoundingBox();part.copy(q.boundingBox)}else{q.geometry.boundingBox??q.geometry.computeBoundingBox();part.copy(q.geometry.boundingBox)}
    if(!part.isEmpty())c.room?.union(part.applyMatrix4(q.matrixWorld))
    if(q.castShadow)kind=max(kind,farCaster(q)?2:1)
   })
   if(!sure)c.room=null   // never left out as a whole
   if(o===c.rough||o.userData.hall||!sure||kind===2)continue
   (kind?c.close:c.plain).add(o)
  }
  group.add(c.close,c.plain);group.updateMatrixWorld(true);c.room?.expandByScalar(6)   // leaves move, lamps glow
 }
 /** Before a shadow pass: 'far', 'near', or null for everything. reach: does this space lie in the map? */
 function shade(which,reach){for(const c of shown){c.close.visible=which!=='far';c.plain.visible=!which;c.built.visible=!which||!c.room||reach(c.room)}}
 const normalOf=p=>{const s=sin(p.h),c=cos(p.h),b=Math.tan(p.bank||0),gx=p.grade*s-b*c,gz=-p.grade*c-b*s,l=hypot(gx,1,gz);return [-gx/l,1/l,-gz/l]}
 const verge=(x,z,cover=none,shade=1)=>({metre:[x,-z],surf:[0,0,LAYER.grass,9],cover,shade})
 // ------------------------------------------------------------------ roads
 function road(kit,{road:r,sec,from,to}){
  const {g}=kit,{net,land}=W,S=r.stations
  if(r.trail)return trail(kit,r,from,to)
  if(r.mixed)return mixed(kit,r,sec,from,to)
  const section=r.sections[sec],base=layerOf(r.material),kind=r.material==='racing'?3:r.material==='cobbles'?0:r.type?.[0]?.type==='motorway'?2:1
  const history=(kind===3?4:kind===2?3:HISTORY[r.district]??7)+16*(kind===3||kind===0?0:roadLook(r))
  let prior=null
  for(let i=from;i<=to;i++){
   const s=S[i],c=crossSection(r,clamp(s,section.s+1e-5,section.end-1e-5)),p=net.pose(r,s),up=normalOf(p),ch=cos(p.h),sh=sin(p.h),tb=Math.tan(p.bank||0),dim=r.tunnel?gloom(s-r.tunnel[0]):1
   const at=(t,dy)=>[p.x-ch*t,p.y+t*tb+dy,p.z-sh*t],strips=[]
   const flush=c.rows.filter(q=>q.lane.type!=='sidewalk'&&!((q.lane.height??0)>.05)),L=max(...flush.map(q=>max(q.t0,q.t1))),R=min(...flush.map(q=>min(q.t0,q.t1)))
   // 1000: kerb. 500: the edge lies on another road, where a ramp leaves or joins, so no soil on it.
   const over=(t,side)=>r.type?.[0]?.type==='motorway'&&!!net.locate(p.x-ch*(t+side*.4),p.z-sh*(t+side*.4),p.y+t*tb)?.road
   const kerbL=c.tMax>L+.05?1000:over(L,1)?500:0,kerbR=c.tMin<R-.05?1000:over(R,-1)?500:0
   for(const q of c.rows){
    const type=q.lane.type,walk=type==='sidewalk',lift=q.lane.height??(walk?.15:0),mid=(q.t0+q.t1)/2,w=q.w/2,side=mid>0?1:-1
    const lane=['driving','entry','exit','bus'].includes(type)
    const layer=q.lane.material?layerOf(q.lane.material):walk?r.district==='service'?LAYER.asphalt:r.district==='us'?LAYER.concrete:r.district==='cn'?LAYER.paving:LAYER.slabs:type==='median'?LAYER.granite:base
    const kn=layer===LAYER.concrete?5:walk||type==='median'?0:kind,a=t=>({metre:[t,s],surf:[lane?t-mid:0,lane?w:0,layer,kn],cover:none,shade:dim,edge:[L-t+kerbL,t-R+kerbR,history]})
    if(walk||lift>.05){
     // Granite kerb with a face towards the carriageway.
     const inn=abs(q.t0)<abs(q.t1)?q.t0:q.t1,out=inn===q.t0?q.t1:q.t0,e=inn+side*min(.15,q.w*.4),fn=[side*ch,0,side*sh],kerb=(u,shade=1)=>({metre:[u,s],surf:[0,0,LAYER.granite,0],cover:none,shade})
     const v=[g.v(...at(inn,-.02),...fn,kerb(0,.72)),g.v(...at(inn,lift-.012),...fn,kerb(.15,.95)),g.v(...at(inn,lift-.004),...up,kerb(0)),g.v(...at(e,lift),...up,kerb(.15)),g.v(...at(e,lift),...up,{...a(e),shade:.9}),g.v(...at(out,lift),...up,a(out))]
     strips.push({key:q.lane.id,side,kerb:true,v})
    }else strips.push({key:q.lane.id,v:(lane&&(w>1||r.single)?[max(q.t0,q.t1),mid,min(q.t0,q.t1)]:[max(q.t0,q.t1),min(q.t0,q.t1)]).map(t=>g.v(...at(t,lift),...up,a(t)))})
   }
   for(const side of [1,-1]){
    // Verge from the road edge into the terrain, with a flap below.
    const t0=side>0?c.tMax:c.tMin,edge=c.rows[side>0?0:c.rows.length-1]?.lane,lift=edge?.height??(edge?.type==='sidewalk'?.15:0),town=lift>0,y0=p.y+t0*tb+lift,open=!(r.bridge&&s>r.bridge[0]-1&&s<r.bridge[1]+1)&&!(r.tunnel&&s>r.tunnel[0]),v=[],ok=[]
    for(const [n,d] of [0,.9,2.6,5].entries()){
     const x=p.x-ch*(t0+side*d),z=p.z-sh*(t0+side*d),h=land.height(x,z)+.02,y=n===0?y0-.012:n===1?y0+(h-y0)*(town?.6:.22)-.02:n===2?y0+(h-y0)*(town?1:.62)-.01:h
     v.push(g.v(x,y,z,...(n<2?up:land.normal(x,z)),verge(x,z,[0,0,town?0:n===0?.75:n===1?.35:0,town?[1,1,.8,0][n]:0],n?1:.85)));ok.push(open&&(n===0||!net.locate(x,z,y0)))
    }
    const x=p.x-ch*(t0+side*5),z=p.z-sh*(t0+side*5);v.push(g.v(x,land.height(x,z)-.55,z,...up,verge(x,z,none,.7)));ok.push(ok[3])
    strips.push({key:'v'+side,side,ok,v})
   }
   if(prior)for(const b of strips){
    const a=prior.find(q=>q.key===b.key);if(!a)continue
    if(b.kerb){for(const m of [0,2,4])b.side<0?g.strip(a.v[m],a.v[m+1],b.v[m],b.v[m+1]):g.strip(a.v[m+1],a.v[m],b.v[m+1],b.v[m])}
    else if(b.ok){for(let i=0;i<4&&a.ok[i+1]&&b.ok[i+1]&&a.ok[i]&&b.ok[i];i++)b.side<0?g.strip(a.v[i],a.v[i+1],b.v[i],b.v[i+1]):g.strip(a.v[i+1],a.v[i],b.v[i+1],b.v[i])}
    else for(let i=0;i<b.v.length-1;i++)g.strip(a.v[i],a.v[i+1],b.v[i],b.v[i+1])
   }
   prior=strips
  }
  marks(kit,r,S[from],S[to],sec);iron.place(kit,r,S[from],S[to],sec);if(r.bridge)deck(kit,r,S[from],S[to]);if(r.tunnel)tunnel(kit,r,S[from],S[to])
 }
 function trail({g},r,from,to){
  const {net,land}=W,S=r.stations,D=[-5.2,-3.5,-2.5,-1.3,0,1.3,2.5,3.5,5.2];let prior=null
  for(let i=from;i<=to;i++){
   const p=net.pose(r,S[i]),row=[]
   D.forEach((d,k)=>{
    const t=-2.1-d,x=p.x-cos(p.h)*t,z=p.z-sin(p.h)*t,n=land.normal(x,z),q=abs(d),y=land.height(x,z)
    const at=(dy,a)=>g.v(x,y+dy+(abs(q-1.3)<.1?.025:0),z,...n,a)
    // Worn earth beside the ruts on grass. Sand, rock and gravel come up to
    // the ruts with less weight, so their border frays instead of cutting.
    const around=()=>{const c=soil(x,z,n,y),o=max(c[1],abs(c[2]),abs(c[3])),w=q<3&&o<.3?.5:0,f=q<3&&o>=.3?.42:1;return [max(w,c[0]*f),c[1]*f,c[2]*f,c[3]*f]}
    const bed=()=>at(.045,{metre:[d,S[i]],surf:[d,2,LAYER.dirt,4],cover:around(),shade:1}),side=()=>at(q<3?.045:q<4?.02:-.14,verge(x,z,around()))
    if(q<3)row.push(k===2?[side(),bed()]:k===6?[bed(),side()]:[bed()]);else row.push([side()])
   })
   if(prior)for(let k=0;k<row.length-1;k++)g.strip(prior[k].at(-1),prior[k+1][0],row[k].at(-1),row[k+1][0])
   prior=row
  }
 }
 // The mixed course: every vertex carries its base, its covers and its water, see mixed.js.
 const COLS=[3,2.65,2.4,2.2,2,1.8,1.6,1.4,1.2,1.1,1,.9,.8,.7,.6,.5,.4,.2],BEDS=[...COLS,0,...[...COLS].reverse().map(v=>-v)]
 const BESIDE={asphalt:[.35,0,.3],broken:[.3,0,.6],split:[.3,0,.5],gravel:[.3,0,.75],twin:[.45,0,0],rock:[.2,.85,.3],strips:[.3,0,0],mud:[.95,0,0],sand:[0,0,-.95],ford:[.2,.55,.8],cobbles:[.4,0,.2]}
 function mixed({g},r,sec,from,to){
  const {net,land}=W,S=r.stations,rows=[],n=BEDS.length,base=layerOf(KINDBASE(sec)),wear=7+16*(base===LAYER.asphalt?roadLook(r):0)
  for(let i=from-1;i<=to+1;i++){const s=S[i]??(i<0?S[0]-.42:S.at(-1)+.42);rows.push({s,o:BEDS.map(u=>mixedAt(s,u,sec))})}
  let prior=null
  for(let i=from;i<=to;i++){
   const s=S[i],A=rows[i-from],R=rows[i-from+1],B=rows[i-from+2],p=net.pose(r,s),up=normalOf(p),ch=cos(p.h),sh=sin(p.h),row=[]
   const lift=o=>o.level!=null?max(o.dy,o.level):o.dy
   for(let k=0;k<n;k++){
    const o=R.o[k],u=BEDS[k],t=BED+u,y=p.y+lift(o),a=k?k-1:0,b=k<n-1?k+1:k,gs=(lift(B.o[k])-lift(A.o[k]))/(B.s-A.s),gu=(lift(R.o[a])-lift(R.o[b]))/(BEDS[a]-BEDS[b])
    // Along: (sh, -ch), to the left: (-ch, -sh).
    let nx=up[0]-sh*gs+ch*gu,ny=up[1],nz=up[2]+ch*gs+sh*gu;const l=hypot(nx,ny,nz)
    row.push(g.v(p.x-ch*t,y,p.z-sh*t,nx/l,ny/l,nz/l,{metre:[t,s],surf:[u,o.wet,base,8],cover:[o.earth,o.sand>o.gravel?-o.sand:o.gravel,o.rock,o.grass],shade:clamp(1+3.2*(o.dy+.015),.66,1.04),edge:[99,99,wear]}))
   }
   // Beside the bed the ground of the piece runs out into the meadow.
   const near=BESIDE[COURSE[sec][1]],q=partAt(s+7)!==sec?partAt(s+7):partAt(max(0,s-7)),d=q>sec?COURSE[q][0]-s:q<sec?s-COURSE[sec][0]:7,m=q===sec?0:.5-.5*clamp(d/7,0,1),mixC=near.map((v,j)=>v*(1-m)+BESIDE[COURSE[q][1]][j]*m),sides=[]
   for(const side of [1,-1]){
    const t0=BED+side*3,y0=p.y+lift(R.o[side>0?0:n-1]),v=[]
    for(const [j,e] of [0,.9,2.6,5].entries()){
     const x=p.x-ch*(t0+side*e),z=p.z-sh*(t0+side*e),h=land.height(x,z)+.02,y=j===0?y0:j===1?y0+(h-y0)*.3-.02:j===2?y0+(h-y0)*.7-.01:h,f=[.9,.72,.38,0][j]*(.55+.9*noise(x*.23,z*.23))
     v.push(g.v(x,y,z,...(j<2?up:land.normal(x,z)),verge(x,z,[mixC[0]*f,mixC[1]*f,mixC[2]*f,0],1)))
    }
    const x=p.x-ch*(t0+side*5),z=p.z-sh*(t0+side*5);v.push(g.v(x,land.height(x,z)-.55,z,...up,verge(x,z,none,.7)));sides.push(v)
   }
   if(prior){
    for(let k=0;k<n-1;k++)g.strip(prior.row[k],prior.row[k+1],row[k],row[k+1])
    sides.forEach((v,j)=>{const a=prior.sides[j];for(let k=0;k<v.length-1;k++)j?g.strip(a[k],a[k+1],v[k],v[k+1]):g.strip(a[k+1],a[k],v[k+1],v[k])})
   }
   prior={row,sides}
  }
 }
 // Daylight reaches some metres into a tunnel.
 const gloom=d=>d<0?1:.30+.60*Math.exp(-d/9)+.06*cos((d-5)*PI/5)*min(1,d/10)
 function tunnel({g,walls,boards:{tube}},r,a,b){
  const [T0,T1]=r.tunnel,lo=max(a,T0),hi=min(b,T1),{net,land}=W;if(hi<=lo+.01)return
  const c=crossSection(r,min(T0+1,r.length-.1)),L=c.tMax+.35,R=c.tMin-.35,H=5.4,O=.55,mid=(L+R)/2,half=(L-R)/2,TOP=H+1.1
  const P=(s,t,h)=>{const u=min(s,r.length),p=net.pose(r,u,0),e=s-u,ch=cos(p.h),sh=sin(p.h);return [p.x-ch*t+sh*e,p.y+h,p.z-sh*t-ch*e]}
  const face=(p,want,m,tint)=>{const u=[0,1,2].map(i=>p[1][i]-p[0][i]),v=[0,1,2].map(i=>p[2][i]-p[0][i]),n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],w=want;const o=n[0]*w[0]+n[1]*w[1]+n[2]*w[2]<0?[3,2,1,0]:[0,1,2,3];walls.quad(...o.map(i=>p[i]),o.map(i=>({metre:m[i],tint:Array.isArray(tint[0])?tint[i]:tint})))}
  const q=net.pose(r,(lo+hi)/2),left=[-cos(q.h),0,-sin(q.h)],right=left.map(v=>-v),back=[-sin(q.h),0,cos(q.h)],n=max(1,ceil((hi-lo)/4)),k=(d,v)=>{const l=v*gloom(d);return [l,l,l*.97,WALL.concrete]}
  for(let i=0;i<n;i++){
   const s=lo+(hi-lo)*i/n,e=lo+(hi-lo)*(i+1)/n,A=s-T0,B=e-T0
   // Light panels up to 3 m, bare concrete above, dark ceiling.
   for(const [t,w] of [[L,right],[R,left]])for(const [h0,h1,v] of [[-.3,.95,.26],[.95,3.1,.62],[3.1,H,.24]])face([P(s,t,h0),P(e,t,h0),P(e,t,h1),P(s,t,h1)],w,[[s,h0],[e,h0],[e,h1],[s,h1]],[k(A,v),k(B,v),k(B,v),k(A,v)])
   face([P(s,L,H),P(e,L,H),P(e,R,H),P(s,R,H)],[0,-1,0],[[s,0],[e,0],[e,9],[s,9]],[k(A,.17),k(B,.17),k(B,.17),k(A,.17)])
  }
  // Lamps below the ceiling, one row over each lane.
  for(const l of W.lamps)if(l.style==='tube'){const q=net.projectOn(r,l.x,l.z);if(!q||q.s<lo||q.s>=hi||abs(q.t)>9)continue;const s=q.s,t=q.t,A=P(s-1.1,t-.16,H-.12),B=P(s+1.1,t-.16,H-.12),C=P(s+1.1,t+.16,H-.12),D=P(s-1.1,t+.16,H-.12),u=[0,0];tube.quad(A,B,C,D,{uv:u},[0,-1,0]);tube.quad(D,C,B,A,{uv:u},[0,-1,0])}
  if(b>=T1-.01)face([P(T1,L,-.3),P(T1,R,-.3),P(T1,R,H),P(T1,L,H)],back,[[0,0],[9,0],[9,5],[0,5]],[.004,.004,.004,WALL.concrete])
  if(a<=T0+.01){
   // Portal: a wall with a wide coping, wings that follow the slope of the earth on it.
   const front=T0-.35,wing=11,C=[.46,.45,.42,WALL.concrete],D=[.36,.35,.33,WALL.concrete],h=t=>{const d=max(0,abs(t-mid)-half-O-.6);return TOP+.35-(TOP-.9)*min(1,d/wing)}
   const at=[mid+half+O+.6+wing,mid+half+O+.6,L,R,mid-half-O-.6,mid-half-O-.6-wing]
   for(const [t0,t1,h0] of [[at[0],at[1],-1],[at[1],L,-1],[L,R,H],[R,at[4],-1],[at[4],at[5],-1]]){
    face([P(front,t0,h0),P(front,t1,h0),P(front,t1,h(t1)),P(front,t0,h(t0))],back,[[t0,h0],[t1,h0],[t1,h(t1)],[t0,h(t0)]],C)
    face([P(front-.18,t0,h(t0)),P(front-.18,t1,h(t1)),P(front+.75,t1,h(t1)),P(front+.75,t0,h(t0))],[0,1,0],[[t0,0],[t1,0],[t1,1],[t0,1]],D)
    face([P(front-.18,t0,h(t0)-.32),P(front-.18,t1,h(t1)-.32),P(front-.18,t1,h(t1)),P(front-.18,t0,h(t0))],back,[[t0,0],[t1,0],[t1,.3],[t0,.3]],D)
    face([P(front+.75,t0,-1),P(front+.75,t1,-1),P(front+.75,t1,h(t1)),P(front+.75,t0,h(t0))].map((v,i)=>i<2&&h0>0?P(front+.75,i?t1:t0,h0):v),back.map(v=>-v),[[t0,0],[t1,0],[t1,6],[t0,6]],D)
   }
   for(const [t,w] of [[L,right],[R,left]])face([P(front,t,-.3),P(T0,t,-.3),P(T0,t,H),P(front,t,H)],w,[[0,0],[.4,0],[.4,5],[0,5]],C)
   face([P(front,L,H),P(T0,L,H),P(T0,R,H),P(front,R,H)],[0,-1,0],[[0,0],[.4,0],[.4,9],[0,9]],D)
  }
  // Earth and grass over the first metres of the tunnel. Behind them the hill itself lies over the roof (land.js).
  if(lo>T0+COVER)return
  const rows=[],T=[-30,-24,-19,-15,-12,-10,-half-O,-half*.6,0,half*.6,half+O,10,12,15,19,24,30].map(v=>v+mid)
  for(let s=max(lo,T0+.3);s<min(hi,T0+COVER);s+=2)rows.push(s);rows.push(min(hi,T0+COVER))
  const Y=(s,t)=>{const [x,y,z]=P(s,t,TOP),d=max(0,abs(t-mid)-half-O);return [x,max(land.height(x,z)+.03,y-.56*d-(s<T0+1.2&&d>.7?.5*min(1,(d-.7)/3):0)+.2*(noise(x*.21,z*.21)-.5)*smooth(0,3,s-T0)),z]}
  let prior=null
  for(const s of rows){
   const row=T.map(t=>{const [x,y,z]=Y(s,t),a=Y(s,t+.6),b=Y(s,t-.6),c=Y(s+.8,t),d=Y(max(T0+.3,s-.8),t),u=a.map((v,i)=>v-b[i]),v=c.map((v,i)=>v-d[i]);let m=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];if(m[1]<0)m=m.map(v=>-v);const l=hypot(...m)||1,n=m.map(v=>v/l);return g.v(x,y,z,...n,verge(x,z,soil(x,z,n,y)))})
   if(prior)for(let i=0;i<T.length-1;i++)g.strip(prior[i+1],prior[i],row[i+1],row[i])
   prior=row
  }
 }
 const COVER=26
 function deck({walls},r,a,b){
  const lo=max(a,r.bridge[0]-1),hi=min(b,r.bridge[1]+1);if(hi-lo<.2)return
  const tint=[.40,.39,.37,WALL.concrete],n=max(1,ceil((hi-lo)/4)),P=(s,t,d)=>{const p=W.net.pose(r,s,t);return [p.x,p.y+d,p.z]}
  const q=(p,m)=>walls.quad(...p,m.map(metre=>({metre,tint})))
  for(let i=0;i<n;i++){
   const s=lo+(hi-lo)*i/n,e=lo+(hi-lo)*(i+1)/n,c=crossSection(r,s),L=c.tMax+.75,R=c.tMin-.75,D=-1.3
   q([P(s,L,D),P(e,L,D),P(e,L,-.06),P(s,L,-.06)],[[s,0],[e,0],[e,1.2],[s,1.2]]);q([P(e,R,D),P(s,R,D),P(s,R,-.06),P(e,R,-.06)],[[e,0],[s,0],[s,1.2],[e,1.2]])
   q([P(s,R,D),P(e,R,D),P(e,L,D),P(s,L,D)],[[s,0],[e,0],[e,9],[s,9]])
  }
  // Round piers in the median and beside the motorway.
  for(const s of r.piers?.at??[-29.5,0,29.5].map(u=>r.length/2+u)){if(s<lo||s>=hi)continue
   for(const t of r.piers?.t??[-3,3]){const p=W.net.pose(r,s,t),y0=W.land.height(p.x,p.z)-.3,h=p.y-1.2;for(let i=0;i<16;i++){const a=i/16*2*PI,b=(i+1)/16*2*PI,R=.55,w=(ang,y)=>[p.x+R*cos(ang),y,p.z+R*sin(ang)];q([w(b,y0),w(a,y0),w(a,h),w(b,h)],[[b*R,0],[a*R,0],[a*R,h-y0],[b*R,h-y0]])}}}
 }
 // -------------------------------------------------------------- junctions
 function junction({g},j){
  const {arms,y,fine:{outline,corners}}=j.shape,pts=[];for(const p of outline)if(!pts.length||hypot(p.x-pts.at(-1).x,p.z-pts.at(-1).z)>.02)pts.push(p)
  const district=arms[0].road.district,L0=layerOf(j.material)
  const v=pts.map(p=>g.v(p.x,y,p.z,0,1,0,{metre:[p.x*.7986+p.z*.6018,-p.z*.7986+p.x*.6018],surf:[0,0,L0,L0===LAYER.asphalt?1:0],cover:none,shade:1,edge:[500,500,5+16*(L0===LAYER.asphalt?junctionLook(j):0)]}))
  for(const [p,q,r] of T.ShapeUtils.triangulateShape(pts.map(p=>new T.Vector2(p.x,-p.z)),[])){const A=pts[p],B=pts[q],C=pts[r];(B.z-A.z)*(C.x-A.x)-(B.x-A.x)*(C.z-A.z)>0?g.tri(v[p],v[q],v[r]):g.tri(v[p],v[r],v[q])}
  const L=district==='us'?LAYER.concrete:district==='cn'?LAYER.paving:LAYER.slabs,kn=district==='us'?5:0
  for(const c of corners){
   const q=c.points,walk=c.walk;let prior=null,s=0
   q.forEach((p,i)=>{
    const A=q[max(0,i-1)],B=q[min(q.length-1,i+1)],l=hypot(B.x-A.x,B.z-A.z)||1;let nx=(B.z-A.z)/l,nz=-(B.x-A.x)/l
    if(i===0||i===q.length-1){const o=(i?c.to:c.from).h;nx=cos(o)*(i?-1:1);nz=sin(o)*(i?-1:1)}
    if(i)s+=hypot(p.x-q[i-1].x,p.z-q[i-1].z)
    const at=(d,h,n,a)=>g.v(p.x+nx*d,h,p.z+nz*d,...n,a),lay=(d,shade)=>({metre:[p.x+nx*d,-p.z-nz*d],surf:[0,0,L,kn],cover:none,shade}),kerb=(u,shade=1)=>({metre:[u,s],surf:[0,0,LAYER.granite,0],cover:none,shade}),row=[]
    const X=d=>[p.x+nx*d,p.z+nz*d]
    if(walk>.5){
     const [x,z]=X(walk+3);row.push(at(0,y-.02,[-nx,0,-nz],kerb(0,.72)),at(0,y+.138,[-nx,0,-nz],kerb(.15,.95)),at(0,y+.146,flat,kerb(0)),at(.15,y+.15,flat,kerb(.15)),at(.15,y+.15,flat,lay(.15,.9)),at(walk,y+.15,flat,lay(walk,1)),at(walk,y+.14,flat,verge(...X(walk),[0,0,0,1],.85)),g.v(x,W.land.height(x,z),z,0,1,0,verge(x,z,[0,0,0,.6])))
    }else for(const [d,dy] of [[0,-.01],[1,-.1],[2.8,null],[5,null]]){const [x,z]=X(d),h=W.land.height(x,z)+.02;row.push(g.v(x,dy==null?h:d?y+(h-y)*.25:y-.01,z,0,1,0,verge(x,z,[0,0,d<.5?.75:d<2?.3:0,0],d?1:.8)))}
    if(prior)for(const [m,n] of walk>.5?[[0,1],[2,3],[4,5],[6,7]]:[[0,1],[1,2],[2,3]]){
     const e=(p.x-q[i-1].x)*nz-(p.z-q[i-1].z)*nx;e<0?g.strip(prior[n],prior[m],row[n],row[m]):g.strip(prior[m],prior[n],row[m],row[n])
    }
    prior=row
   })
  }
 }
 // ---------------------------------------------------------------- terrain
 function terrain({g},c){
  const {land}=W,{origin}=W.net,x0=c.i*SIZE,z0=c.j*SIZE,n=SIZE/GRID,ids=[],[bx0,by0,bx1,by1]=land.bounds
  const tubes=W.net.roads.some(r=>r.tunnel)
  for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
   const x=x0+i*GRID,z=z0+j*GRID,lx=x-origin.x,ly=origin.z-z
   if(lx<bx0-.5||ly<by0-.5||lx>bx1+.5||ly>by1+.5){ids.push(-1);continue}
   const h=land.height(x,z),nn=land.normal(x,z);// Lowered below the road only. Until 0.119 it was lowered 3.6 m further, and the meadow dropped by 27 cm where the verge ends.
   ids.push(g.v(x,h-.42*(1-smooth(0,1.2,land.clear(x,z))),z,...nn,verge(x,z,soil(x,z,nn,h))))
  }
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){if(tubes&&[0,1,2,3,4].some(u=>[0,1,2,3,4].some(v=>land.mouth(x0+(i+u/4)*GRID,z0+(j+v/4)*GRID))))continue;const a=ids[j*(n+1)+i],b=ids[j*(n+1)+i+1],d=ids[(j+1)*(n+1)+i],e=ids[(j+1)*(n+1)+i+1];if(a>=0&&b>=0&&d>=0&&e>=0)g.i.push(a,d,b,b,d,e)}
  for(const f of W.floors){
   const X0=max(x0,f.x0),X1=min(x0+SIZE,f.x1),Z0=max(z0,f.z0),Z1=min(z0+SIZE,f.z1);if(X1<=X0||Z1<=Z0)continue
   const m=ceil((X1-X0)/12),o=ceil((Z1-Z0)/12),v=[]
   for(let b=0;b<=o;b++)for(let a=0;a<=m;a++){const x=X0+(X1-X0)*a/m,z=Z0+(Z1-Z0)*b/o;v.push(g.v(x,f.y+.03,z,0,1,0,{metre:[x,-z],surf:[0,0,layerOf(f.type),1],cover:none,shade:1,edge:[500,500,7]}))}
   for(let b=0;b<o;b++)for(let a=0;a<m;a++){const p=b*(m+1)+a;g.i.push(v[p],v[p+m+1],v[p+1],v[p+1],v[p+m+1],v[p+m+2])}
  }
 }
 function soil(x,z,n,h){
  const type=W.soil(x,z),lx=x-W.net.origin.x,ly=W.net.origin.z-z,pad=W.pads?.find(p=>lx>p.x0&&lx<p.x1&&ly>p.y0&&ly<p.y1)?.name
  const mix=W.soilMix?.(x,z);if(mix)return [mix.dirt,max(smooth(.90,.70,n[1]),smooth(48,90,h)*.6),mix.loose,{us:.9,cn:.85}[pad]??-min(1,canopy.get(round(x/GRID)*65536+round(z/GRID))??0)]
  return [type==='dirt'?1:type==='mud'?.85:0,max(smooth(.90,.70,n[1]),type==='rock'?1:0,smooth(48,90,h)*.6),type==='gravel'?1:type==='sand'?-.95:0,{us:.9,cn:.85}[pad]??-min(1,canopy.get(round(x/GRID)*65536+round(z/GRID))??0)]
 }
 // ---------------------------------------------------------------- update
 const stats={chunks:0,ms:0,built:0}
 function update(sim,w,range,day,photo){
  const e=sim.ego,reach=min(range+90,photo?900:420);far.update(e,reach,w);let budget=9;shown=[]
  clock.siteWet.value=Math.max(w.rain,w.wet??0);clock.siteSnow.value=w.snow;clock.siteTime.value=sim.time;clock.sitePlane.value=e.body?.y??0
  // Only the cells in reach, and those of the last picture that have to go.
  const order=[],now=new Set();for(let i=floor((e.x-reach)/SIZE);i<=floor((e.x+reach)/SIZE);i++)for(let j=floor((e.z-reach)/SIZE);j<=floor((e.z+reach)/SIZE);j++){const c=cells.get(i+','+j);if(c){const d=hypot(max(0,abs(c.x-e.x)-SIZE/2),max(0,abs(c.z-e.z)-SIZE/2));if(d<reach)order.push([c,d])}}
  order.sort((a,b)=>a[1]-b[1]||a[0].n-b[0].n)
  for(const [c] of order)now.add(c);for(const c of lit)if(!now.has(c)&&c.built)c.built.visible=false;lit=now
  for(const [c,d] of order){
   // Whatever is close must exist before the picture is taken.
   if(!c.built&&(d<260||budget>0)){const t=performance.now();build(c);const ms=performance.now()-t;budget-=ms;stats.ms+=ms;stats.built++}
   if(!c.built)continue
   c.built.visible=true
   shown.push(c);const near=hypot(c.x-e.x,c.z-e.z)
   for(const o of c.ranged)o.visible=near>=o.userData.range[0]&&near<o.userData.range[1]
  }
  for(const k in boards)boards[k].emissiveIntensity=(1-day)*(photo?.22:.7)+(photo?.02:0)
  boards.tube.emissiveIntensity=photo?1.5:.9
  if(kitchen.lampPanel)kitchen.lampPanel.emissiveIntensity=photo?.35+1.6*(1-day):.7
  if(photo!=null)grass.update(W,e,null,w,sim.time)
  for(const q of [wood,low])q.update({time:sim.time,wind:w.wind,snow:w.snow,wet:w.rain,season:w.season})
  nat.update({eye:e,time:sim.time,wind:w.wind,snow:w.snow,wet:w.rain,season:w.season,photo})
  if(trees)trees.leaves.visible=trees.bark.visible=true
  stats.chunks=shown.length;extra.update(sim,photo,day);hall.update(e);ops.update(sim,photo!=null&&photo!==false,day)
 }
 return {root,load,update,hall,ops,nat,walls,get houses(){return houses},*small(){for(const c of shown)if(c.built.visible)yield* c.small},*cells(){yield* shown},shade,*rough(){for(const c of shown)if(c.rough)yield c.rough},thing:a=>storyThing(a,kitchen),hideGround:v=>{for(const f of flats)f.visible=v},stats,materials:{ground,paint,decal,wall,glass,metal,plain},lamps:()=>(W?.lamps??[]).map(l=>{const r={us:2.64,cn:2.14,ncap:1.84}[l.style]??.79;return [l.x+r*sin(l.h),l.y+l.high-.05,l.z-r*cos(l.h),{us:-470,cn:760,ncap:-620,service:-460}[l.style]??190]})}
}
