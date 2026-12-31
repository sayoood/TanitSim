// Barriers, street lamps, traffic lights, signs and trees of a site.
import * as T from 'three'
import {Mesher,plainAttributes} from './mesher.js'
import {signalPlan,signalScene} from './signals112.js'
import {edges} from './decor.js'
import {WALL} from './site-materials.js'
import {signFace,gantryFace} from './site-signs.js'
import {portal,show,setShine} from './matrix-view.js'
import {cultivars} from './arbor.js'
const {sin,cos,abs,min,max,hypot,floor,PI,atan2}=Math
export function furniture(k){
 const {root,wall,metal,plain,illuminance,lightField,adopt,trees}=k
 const mesh=new T.MeshStandardMaterial({color:0x8b9196,roughness:.5,metalness:.7,alphaMap:chain(),alphaTest:.42,side:T.DoubleSide});illuminance.affect(mesh,'site-plain');adopt(mesh)
 const rubber=new T.MeshStandardMaterial({roughness:.85});illuminance.affect(rubber,'site-plain');adopt(rubber)
 const tyre=new T.TorusGeometry(.225,.105,8,18).rotateX(PI/2);tyre.userData.shared=true
 const grey={color:[.46,.48,.49]},dark={color:[.24,.25,.26]}
 let lenses=null
 // --------------------------------------------------------------- barriers
 function rail({steel,walls},{kind,pts},group){
  const N=pts.map((p,i)=>{const a=pts[max(0,i-1)],b=pts[min(pts.length-1,i+1)],l=hypot(b[0]-a[0],b[2]-a[2])||1;return [-(b[2]-a[2])/l,(b[0]-a[0])/l]})
  const M=[0];for(let i=1;i<pts.length;i++)M.push(M[i-1]+hypot(pts[i][0]-pts[i-1][0],pts[i][2]-pts[i-1][2]))
  // Sweep a profile of [offset, height] along the line.
  const sweep=(m,profile,at)=>{
   let prior=null
   pts.forEach((p,i)=>{
    const [nx,nz]=N[i],row=[]
    for(let j=0;j<profile.length-1;j++){const a=profile[j],b=profile[j+1],l=hypot(b[0]-a[0],b[1]-a[1])||1,u=(b[1]-a[1])/l,w=-(b[0]-a[0])/l;for(const q of [a,b])row.push(m.v(p[0]+nx*q[0],p[1]+q[1],p[2]+nz*q[0],nx*u,w,nz*u,at(q,M[i],j)))}
    // Counter-clockwise seen from outside. Until 0.119 it was the other way round, so one looked into the hollow barrier.
    if(prior)for(let j=0;j<row.length;j+=2)m.i.push(prior[j],row[j],prior[j+1],prior[j+1],row[j],row[j+1])
    prior=row
   })
  }
  const turn=i=>atan2(N[i][0],-N[i][1])
  if(kind==='guard'){
   const beam=[[.02,.43],[.075,.47],[.075,.52],[.02,.565],[.02,.605],[.075,.65],[.075,.70],[.02,.745]]
   sweep(steel,beam.map(([x,y])=>[x+.03,y]),()=>grey);sweep(steel,[...beam].reverse().map(([x,y])=>[-x-.03,y]),()=>grey)
   pts.forEach((p,i)=>steel.box(p[0],p[1]+.30,p[2],.10,.86,.06,turn(i),dark))
  }else if(kind==='jersey'){
   const half=[[.30,0],[.30,.08],[.17,.30],[.10,.88]]
   sweep(walls,[...half,...half.map(([x,y])=>[-x,y]).reverse()],(q,m,j)=>({metre:[m,q[1]+(j>3?2:0)],tint:[.40,.39,.37,WALL.concrete]}))
  }else if(kind==='parapet'){
   sweep(walls,[[.22,-.05],[.22,.32],[-.22,.32],[-.22,-.05]],(q,m)=>({metre:[m,q[1]+q[0]],tint:[.42,.41,.39,WALL.concrete]}))
   for(const h of [.62,.86,1.08])sweep(steel,[[.03,h-.03],[.03,h+.03],[-.03,h+.03],[-.03,h-.03],[.03,h-.03]],()=>grey)
   pts.forEach((p,i)=>steel.box(p[0],p[1]+.70,p[2],.07,.80,.07,turn(i),grey))
  }else if(kind==='fence'){
   const m=new Mesher({uv:2});let prior=null
   pts.forEach((p,i)=>{const row=[0,2.3].map(h=>m.v(p[0],p[1]+h,p[2],N[i][0],0,N[i][1],{uv:[M[i]*3.4,h*3.4]}));if(prior)m.i.push(prior[0],prior[1],row[0],prior[1],row[1],row[0]);prior=row;steel.box(p[0],p[1]+1.2,p[2],.06,2.5,.06,0,grey)})
   group.add(m.mesh(mesh,{x:pts[0][0],y:0,z:pts[0][2]},false))
  }else if(kind==='tyres'){
   const list=[]
   for(let i=0;i<pts.length-1;i++)for(let u=0;u<4;u+=.68)for(let n=0;n<3;n++){const f=u/4,a=pts[i],b=pts[i+1];list.push([a[0]+(b[0]-a[0])*f,a[1]+.13+.24*n,a[2]+(b[2]-a[2])*f,floor((M[i]+u)/6)%3===0])}
   const inst=new T.InstancedMesh(tyre,rubber,list.length),m=new T.Matrix4(),c=new T.Color()
   list.forEach(([x,y,z,w],i)=>{inst.setMatrixAt(i,m.makeTranslation(x,y,z));inst.setColorAt(i,w?c.setRGB(.55,.54,.52):c.setRGB(.018,.018,.019))})
   inst.castShadow=inst.receiveShadow=true;group.add(inst)
  }
 }
 // ------------------------------------------------------------------ lamps
 const kinds={}
 function mast(style,high){
  const key=style+high;if(kinds[key])return kinds[key]
  const m=new Mesher(plainAttributes),c={color:style==='cn'?[.30,.31,.32]:style==='de'?[.10,.11,.11]:[.42,.43,.43]}
  // The arm points along +x, towards the carriageway.
  m.tube([0,0,0],[0,high-.5,0],.085,.05,c)
  const reach={us:2.4,cn:1.9,ncap:1.6}[style]??.55
  for(const s of style==='cn'?[1,-.55]:[1]){
   const f=t=>[s*reach*t,high-.5+.5*sin(t*PI/2),0];for(let i=0;i<5;i++)m.tube(f(i/5),f((i+1)/5),.04,.034,c)
   const x=s*reach+(s>0?.24:-.24);m.box(x,high,0,.62,.085,.24,0,c);m.quad([x-.22,high-.046,-.085],[x+.22,high-.046,-.085],[x+.22,high-.046,.085],[x-.22,high-.046,.085],{color:[.75,.74,.70]})
  }
  m.box(0,.45,0,.19,.9,.19,0,c)
  const g=m.geometry();g.userData.shared=true;return kinds[key]=g
 }
 function lamps(group,list){
  const by=new Map();for(const l of list){if(l.style==='tube')continue/* drawn with the tunnel */;const q=l.style+'/'+l.high;if(!by.has(q))by.set(q,[]);by.get(q).push(l)}
  for(const rows of by.values()){
   const inst=new T.InstancedMesh(mast(rows[0].style,rows[0].high),plain,rows.length),m=new T.Matrix4()
   rows.forEach((l,i)=>{m.makeRotationY(PI/2-l.h);m.setPosition(l.x,l.y,l.z);inst.setMatrixAt(i,m)});inst.castShadow=inst.receiveShadow=true;group.add(inst)
  }
 }
 // ------------------------------------------------------------------ trees
 function plant(group,list){
  if(!trees)return
  const by=new Map(),m=new T.Matrix4(),q=new T.Quaternion(),e=new T.Euler(),v=new T.Vector3(),s=new T.Vector3()
  for(const t of list){const n=t.kind==='fir'?6:t.kind==='street'?t.seed%3===0?3:t.seed%3===1?1:0:t.seed%3;if(!by.has(n))by.set(n,[]);by.get(n).push(t)}
  for(const [n,rows] of by)for(const lv of 'NML')for(const part of [0,1]){
   const geo=trees.geom['arbor'+lv+part+n];if(!geo)continue
   geo.userData.shared=true
   const inst=new T.InstancedMesh(geo,part?trees.leaves:trees.bark,rows.length)
   const {W,H}=cultivars[n]
   rows.forEach((t,i)=>{const w=t.size*W*(.92+.16*((t.seed*7)%10)/10);inst.setMatrixAt(i,m.compose(v.set(t.x,t.y,t.z),q.setFromEuler(e.set(0,t.seed*2.39,0)),s.set(w,t.size*H*(t.kind==='fir'?1.15:.95),w)))})
   inst.castShadow=lv!=='L';inst.receiveShadow=true;inst.userData.range={N:[0,100],M:[100,430],L:[430,1e5]}[lv];inst.computeBoundingSphere();group.add(inst)
  }
 }
 // --------------------------------------------------------- traffic lights
 const lights=signalScene({root,plain,illuminance,adopt})
 function load(w){lights.load(w,signalPlan(w.net))}
 const portals=[]
 function update(sim,photo,day){
  lights.update(sim,photo,day)
  if(portals.length){setShine(photo?day:1);const s=sim.site?.signs?.state??sim.site?.signs?.near;for(let i=portals.length-1;i>=0;i--){const q=portals[i];if(!q.parent)portals.splice(i,1);else show(q,s?.[q.userData.display])}}
 }
 function signs(group,cell){
  for(const run of cell.runs){
   const r=run.road,a=r.stations[run.from],b=r.stations[run.to],{net}=k.W
   for(const s of r.signals??[]){
    if(s.dynamic||!(s.s>=a&&s.s<b))continue
    const q=signFace(s,{sun:r.district,plain,metal,illuminance});if(!q)continue
    const p=net.pose(r,s.s,s.t);q.position.set(p.x,p.y,p.z);{const [lx,ly,lz]=q.userData.lean??[0,0,0];q.rotation.set(lx,-(p.h+(s.orientation==='+'?0:PI))+ly,lz,'YXZ')}lightField.attach(q);group.add(q)
   }
   for(const o of r.gantries??[])if(o.s>=a&&o.s<b){const p=net.pose(r,o.s),q=gantryFace(o,edges(r,o.s,-1).out,{plain,metal,illuminance});q.position.set(p.x,p.y,p.z);q.rotation.y=-p.h;lightField.attach(q);group.add(q)}
   for(const d of k.W.signs?.displays??[])if(d.roadIndex===r.index&&d.s>=a&&d.s<b){const p=net.pose(r,d.s),q=portal(d,edges(r,d.s,-1).out,{plain,metal});q.position.set(p.x,p.y,p.z);q.rotation.y=-p.h;group.add(q);portals.push(q)}
  }
 }
 return {rail,lamps,plant,load,signs,update}
}
function chain(){
 const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,64,64);g.strokeStyle='#fff';g.lineWidth=7
 for(const d of [-64,0,64]){g.beginPath();g.moveTo(d,0);g.lineTo(d+64,64);g.moveTo(d+64,0);g.lineTo(d,64);g.stroke()}
 const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;return t
}
