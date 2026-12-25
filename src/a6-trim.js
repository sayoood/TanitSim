import * as T from 'three'
import {mesh,block} from './models.js'
import {PI,cos,sin,abs,pow,mix,cord,bezel,physical} from './a6-shapes.js'

// Lazily share one grain sample across coated hides. This is a material
// channel. No part of the photograph is projected into the scene.
let sample
export function finishLeather(materials){
 sample??=new T.TextureLoader().loadAsync('public/a6-grain.png').then(t=>{
  t.colorSpace=T.NoColorSpace
  t.wrapS=t.wrapT=T.RepeatWrapping
  t.anisotropy=4
  t.name='Nappa grain'
  return t
 })
 return sample.then(t=>{
  for(const [m,ru,rv] of materials){
   if(m.userData.hide)continue
   m.userData.hide=true
   const map=t.clone()
   map.repeat.set(ru,rv)
   map.needsUpdate=true
   m.map=m.roughnessMap=m.bumpMap=map
   m.color.multiplyScalar(1.58)
   m.roughness=.83
   m.bumpScale=.00039
   m.needsUpdate=true
  }
  return true
 }).catch(e=>{console.warn('Cabin grain unavailable',e.message);return false})
}

// Each grip recess has a beveled mouth, an occluded base and a closed floor.
// Wrap the strip around the actual section of the steering wheel. A half
// cell shift on alternate rows follows the staggered leather punch pattern.
export function grip(parent,material,ring,a,b){
 const pos=[],uv=[],tri=[],colors=[]
 const n=Math.ceil((b-a)*.16/.00455),m=26
 const point=(u,v,d,k)=>{
  const t=mix(a,b,u)
  pos.push(...ring(t,v*2*PI,-d))
  uv.push((t-a)*.16,v*.124)
  colors.push(k,k,k)
  return pos.length/3-1
 }
 for(let i=0;i<n;i++)for(let j=0;j<m;j++){
  const row=(i%2)*.5
  const p=(u,v,d=0,k=1)=>point((i+u)/n,(j+v+row)/m,d,k)
  const base=p(.5,.5,.00166,.051)
  const face=[],lip=[],wall=[]
  for(let k=0;k<8;k++){
   const h=k*PI/4,x=cos(h),y=sin(h),w=.5/Math.max(abs(x),abs(y))
   face.push(p(.5+x*w,.5+y*w))
   lip.push(p(.5+x*.196,.5+y*.196,.00011,.89))
   wall.push(p(.5+x*.138,.5+y*.138,.00103,.16))
  }
  for(let k=0;k<8;k++){
   const q=(k+1)%8
   tri.push(face[k],face[q],lip[q],face[k],lip[q],lip[k],
    lip[k],lip[q],wall[q],lip[k],wall[q],wall[k],wall[k],wall[q],base)
  }
 }
 const geo=new T.BufferGeometry()
 for(const [name,arr,size] of [['position',pos,3],['uv',uv,2],['color',colors,3]])
  geo.setAttribute(name,new T.Float32BufferAttribute(arr,size))
 geo.setIndex(tri);geo.computeVertexNormals()
 const part=mesh(parent,geo,material)
 part.name='Perforated leather grip'
 return part
}

export function seating(group,leather,black,satin){
 const seam=physical(0x515459,.68)
 const belt=physical(0x101115,.79)
 // Back rest, parcel shelf and rear head restraints are visible through glass.
 block(group,black,0,.941,1.688,1.548,.083,.614,.036,.105)
 block(group,leather,0,.665,1.308,1.497,.61,.163,.069,.203)
 block(group,black,0,.394,1.094,1.507,.171,.571,.081)
 block(group,black,0,1.004,1.486,1.451,.07,.29,.031)
 for(let s of [-1,0,1]){
  const x=s*.505
  const y=s===0?1.024:1.074
  for(const k of [-1,1])block(group,satin,x+.065*k,y-.107,1.364,.011,.158,.012,.004,.168)
  block(group,leather,x,y,1.358,s===0?.208:.244,.164,.125,.043,.194)
  if(s===0)continue
  block(group,leather,x,.661,1.218,.401,.478,.094,.038,.203)
  for(const d of [-1,1]){
   const u=x+.154*d
   cord(group,seam,[[u,.47,1.129],[u-.008*d,.62,1.149],[u,.841,1.201]],.00155,12)
   cord(group,seam,[[s*.38+.15*d,.45,.489],[s*.38+.145*d,.8,.531],[s*.38+.165*d,1.019,.564]],.00135,18)
  }
  block(group,black,s*.758,1.102,.184,.076,.571,.093,.017,0,0,s*.199)
  block(group,belt,s*.724,.873,.243,.023,.584,.049,.004,.049,0,s*.117)
  block(group,satin,s*.732,1.118,.225,.045,.049,.083,.011)
 }
}

export function cabinDetails(group,satin,black,piano,air){
 // Centre tunnel with inlaid physical key strip and knurled rotary controller.
 block(group,piano,0,.543,-.411,.241,.02,.096,.008,.077)
 for(let k=0;k<6;k++){
  const x=-.098+.039*k
  block(group,black,x,.557,-.412,.035,.01,.054,.003,.077)
  block(group,satin,x,.563,-.411,.012,.001,.002)
 }
 mesh(group,new T.CylinderGeometry(.029,.031,.023,40),satin,.072,.558,-.295)
 mesh(group,new T.CylinderGeometry(.027,.027,.014,40),piano,.072,.573,-.295)
 for(let i=0;i<36;i++){
  const a=i/18*PI
  block(group,air,.072+.03*cos(a),.559,-.295+.03*sin(a),.0014,.014,.0014)
 }
 for(let s of [-1,1]){
  cord(group,satin,[[s*.119,.537,-.527],[s*.128,.537,-.373],[s*.127,.537,.087]],.0022,20)
  // Closely spaced stitched seam around the soft upper door.
  for(let i=0;i<63;i++){
   const z=-.642+i*.009
   const y=.703+.012*(z+.642)
   block(group,satin,s*.759,y,z,.0014,.0014,.005)
  }
  const pull=new T.Group()
  pull.rotation.y=-s*PI/2;pull.position.set(s*.761,.751,-.312)
  group.add(pull)
  bezel(pull,black,0,0,0,.221,.079,.026,.008,.004)
  bezel(pull,piano,0,.004,.009,.199,.055,.021,.005,.002)
  const handle=bezel(pull,satin,0,.002,.013,.162,.023,.01,.018,.002)
  handle.rotation.z=s*.072
 }
}
