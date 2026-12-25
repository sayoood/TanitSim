// Trace connected surfaces from the soles. UV seams duplicate positions,
// so weld the connectivity only. Keep the original indices, UVs and normals.
export function bindLegs(pos,index,type){
 const parent=Int32Array.from({length:pos.length/3},(_,i)=>i),byPoint=new Map()
 const top=type?.61:.78
 function root(i){
  while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}
  return i
 }
 const seeds=[]
 for(let i=0;i<parent.length;i++){
  const x=pos[3*i],y=pos[3*i+1],z=pos[3*i+2]
  if(y>=top)continue
  const key=x+','+y+','+z
  const match=byPoint.get(key)
  if(match!=null)parent[i]=match
  else byPoint.set(key,i)
  if(y<.055)seeds[z<0?0:1]=i
 }
 for(let i=0;i<index.length;i+=3){
  const a=index[i],b=index[i+1],c=index[i+2]
  if(Math.max(pos[3*a+1],pos[3*b+1],pos[3*c+1])>=top)continue
  parent[root(b)]=root(a);parent[root(c)]=root(a)
 }
 if(seeds[0]==null||seeds[1]==null||root(seeds[0])===root(seeds[1]))throw Error('Missing split between scanned legs')
 const first=root(seeds[0]),second=root(seeds[1])
 return Float32Array.from(parent,(_,i)=>root(i)===first?1:root(i)===second?-1:0)
}
// Ankle frames are measured in metres after the actor meshes are normalized.
// Order is scan-leading shoe (+X), scan-trailing shoe (-X). Values are
// scan pitch, rotated sole minimum, ankle Z, X centre and contact length.
const shoe=[
 [[.014,.0040515,-.174,.102,.28],[.72,-.1663183,.347,-.058,.257]],
 [[.264,.0428501,-.067,.053,.244],[.704,-.0678431,.238,-.043,.228]]
]
const {sin,cos,abs,min,max,PI}=Math,tau=PI*2
export const strideLength=p=>p.id%2?1.16:1.32
export const wrapped=x=>Math.atan2(sin(x),cos(x))
const clamp=x=>max(0,min(1,x))
const approach=(a,b,step)=>a+max(-step,min(step,b-a))
export function movePhase(p,previous,travel,oldX=p.x,oldZ=p.z){
 const yaw=abs(wrapped(p.h-previous))
 const speed=travel*60
 const energy=clamp(speed/.8),turn=clamp(yaw*21)
 const was=p.walk??0
 p.walk=approach(was,energy,.079)
 p.pivot=approach(p.pivot??0,turn*(1-energy),.073)
 const prev=p.stride
 // At low speeds take shorter steps instead of freezing a full-length
 // stride in mid-air. Finish the last transfer of support after a stop.
 const active=travel>1e-8||yaw>1e-6
 p.settle=active?1.32:max(0,(p.settle??0)-1/60)
 const cadence=max(speed/strideLength(p),p.settle>0?1.04:0)
 p.stride+=max(tau*cadence/60,yaw*4.68*(1-energy))
 // Pin through deceleration, low speed and rotation. At constant speed
 // and heading the distance clock alone maintains stance.
 for(let leg=0;leg<2;leg++){
  const key=leg?'plantB':'plantA',prior=p[key]
  if(!prior&&yaw<1e-6&&(p.walk===1&&was===1&&speed>=strideLength(p)*1.04||!p.settle||(!was&&!active)))continue
  const t=(p.stride/tau+leg*.5)%1
  const start=(prev/tau+leg*.5)%1
  if(t<start||!p.settle){delete p[key];continue}
  if(!prior&&t<=.54){
   const x=(leg?-1:1)*(p.id%2?.077:.094)
   const z=was*strideLength(p)*(start-.27)
   p[key]=[oldX+x*cos(previous)-z*sin(previous),oldZ+x*sin(previous)+z*cos(previous),previous]
  }else if(prior&&t>.54&&prior.length===3){
   // Fade the last ankle correction during swing, without chasing the old
   // contact after toe-off.
   const dx=prior[0]-p.x,dz=prior[1]-p.z
   prior.push(dx*cos(p.h)+dz*sin(p.h),dz*cos(p.h)-dx*sin(p.h)-p.walk*strideLength(p)*(t-.27),wrapped(prior[2]-p.h))
  }
 }
}
// The foot is stationary in world space for the first 54% of a stride.
// The cubic swing joins the stride with matching position and velocity.
export function footPose(p,leg,terrain,frame){
 const type=p.id%2,side=leg===0?1:-1
 const [rest,base,z0,x0,length]=frame??shoe[type][leg]
 const t=(((p.stride??0)/tau+leg*.5)%1+1)%1
 const u=clamp((t-.54)/.46),arc=sin(PI*u)
 const stance=t<=.54,energy=p.walk??clamp((p.v??0)/.8),pivot=p.pivot??0
 let z=energy*strideLength(p)*(t-.27-u*u*(3-2*u))
 let x=side*(type?.077:.094),yaw=0
 const anchor=leg?p.plantB:p.plantA
 if(anchor){
  const dx=anchor[0]-p.x,dz=anchor[1]-p.z
  const blend=1-u*u*(3-2*u)
  const clip=(v,r)=>max(-r,min(r,v))
  x+=blend*clip((anchor[3]??(dx*cos(p.h)+dz*sin(p.h)))-x,.084)
  z+=blend*clip(anchor[4]??(dz*cos(p.h)-dx*sin(p.h)-z),.39)
  yaw=blend*clip(anchor[5]??wrapped(anchor[2]-p.h),.58)
 }
 const settling=anchor?clamp((p.settle??0)*2):0
 const lift=arc*arc*max(energy*(type?.092:.119)+.064*pivot,.047*settling)
 const sample=offset=>{
  const d=p.d+x*cos(p.h)-z*sin(p.h)-offset*sin(p.h+yaw)
  const s=p.s-x*sin(p.h)-z*cos(p.h)-offset*cos(p.h+yaw)
  return terrain(p,d,s)-(p.ground??terrain(p))
 }
 const toe=sample(-.7*length),heel=sample(.30*length)
 const pitch=Math.atan2(heel-toe,length)+arc*arc*energy*(.32-.55*u)
 const normal=Math.max(sample(-.45*length)+.45*length*sin(pitch),sample(0),
  toe+.7*length*sin(pitch),heel-.3*length*sin(pitch))
 const angle=rest-pitch
 const c=cos(angle),s=sin(angle)
 // Compose scan-to-flat and flat-to-surface into one rigid transformation.
 const y=normal+lift-base*cos(pitch)-z0*sin(pitch)
 const dz=z+base*sin(pitch)-z0*cos(pitch)
 return {x:x-x0,center:x,yaw,y,z:dz,c,s,stance,t,arc,lift,forward:-z,pitch,surface:normal}
}
