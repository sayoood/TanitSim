// Independent pinhole math. Optical axes right, down, forward. Dimensions in metres.
import {bodyBasis} from './ride.js'
import {isCalibrated,caltechLens} from './calibrated.js'
const {sin,cos,min,max,hypot}=Math
const rad=x=>x*Math.PI/180
export function cameraTransform(ego,c){
 if(ego.ride||ego.parking||ego.body){
  const {origin,right,up,back}=bodyBasis(ego)
  const project=cameraTransform({x:0,z:0,h:0},c)
  return (X,Y,Z)=>{
   const x=X-origin[0],y=Y-origin[1],z=Z-origin[2]
   const dot=a=>x*a[0]+y*a[1]+z*a[2]
   return project(dot(right),dot(up),dot(back))
  }
 }
 const dir=ego.h+rad(c.yaw),pitch=rad(c.pitch),roll=rad(c.roll)
 const x=ego.x+c.right*cos(ego.h)+c.forward*sin(ego.h)
 const z=ego.z+c.right*sin(ego.h)-c.forward*cos(ego.h)
 const cr=cos(roll),sr=sin(roll),ca=cos(dir),sa=sin(dir),cp=cos(pitch),sp=sin(pitch)
 return (X,Y,Z)=>{
  const dx=X-x,dy=Y-c.up,dz=Z-z
  const side=ca*dx+sa*dz,along=sa*dx-ca*dz,up=cp*dy-sp*along
  return [cr*side+sr*up,sr*side-cr*up,sp*dy+cp*along]
 }
}
export function cameraMatrix(c){
 const transform=cameraTransform({x:0,z:0,h:0},c),t=transform(0,0,0)
 const cols=[[1,0,0],[0,1,0],[0,0,-1]].map(p=>transform(...p).map((v,i)=>v-t[i]))
 return t.map((v,i)=>[...cols.map(c=>c[i]),v]).concat([[0,0,0,1]])
}
// The corner coefficient is normalized by the ideal pinhole's corner
// radius. Export conventional k1 as well for X/Z, Y/Z calibration tools.
export function lensModel(c){
 if(isCalibrated(c))return caltechLens()
 const tc=Math.tan(rad(c.fov)*.5)
 const radius2=tc*tc*(1+(c.height/c.width)**2)
 const cornerK=c.cornerK||0
 if(cornerK<-.12||cornerK>.2)throw Error('Radial coefficient outside supported range')
 let x=1
 for(let i=0;i<7;i++)x-=(x*(1+cornerK*x*x)-1)/(1+3*cornerK*x*x)
 return {model:'radial-k1',k1:cornerK/radius2,k2:0,p1:0,p2:0,cornerK,idealRadius2:radius2,cover:Math.max(1,x)}
}
// The forward lens polynomial is only valid on the source texture.
// Outside it, strong barrel distortion can fold points back into view.
export function sourceBounds(cam){
 const H=Math.tan(rad(cam.fov)*.5)*(cam.distortion?.cover??1)
 return [H,H*cam.height/cam.width]
}
export function pixel(c,p){
 const [x,y,z]=p,K=c.K
 const r2=(x*x+y*y)/(z*z)
 if(c.distortion?.model==='brown-conrady'){
  const {k1,k2,k3,p1,p2}=c.distortion,u=x/z,v=y/z
  const p=1+r2*(k1+r2*(k2+r2*k3))
  return [K[0][0]*(p*u+2*p1*u*v+p2*(r2+2*u*u))+K[0][2],K[1][1]*(p*v+p1*(r2+2*v*v)+2*p2*u*v)+K[1][2]]
 }
 const scale=1+(c.distortion?.k1||0)*r2
 return [K[0][0]*x/z*scale+K[0][2],K[1][1]*y/z*scale+K[1][2]]
}
const edges=[[0,1],[1,3],[3,2],[2,0],[4,5],[5,7],[7,6],[6,4],[0,4],[1,5],[2,6],[3,7]]
// Clip after distortion too. An overscan ray or a segment spanning a
// corner of the ideal raster need not be visible in the final image.
function clipChord(cam,lines,a,b){
 let lo=0,hi=1
 for(let k=0;k<2;k++){
  const edge=k?cam.height:cam.width,d=b[k]-a[k]
  if(Math.abs(d)<1e-10){if(a[k]<0||a[k]>edge)return;continue}
  const p=-a[k]/d,q=(edge-a[k])/d
  lo=max(lo,min(p,q));hi=min(hi,max(p,q))
  if(hi<lo)return
 }
 const lerp=t=>a.map((x,k)=>max(0,min(k?cam.height:cam.width,x+(b[k]-x)*t)))
 lines.push([lerp(lo),lerp(hi)])
}
export function projectBoxes(meta,frame,cam){
 const optical=cameraTransform(frame.ego,cam),boxes=[]
 for(const a of [...frame.cars,...frame.people,...(frame.objects||[]),...(frame.elevated||[]),...(meta.parked||[])]){
  const dist=hypot(a.x-frame.ego.x,a.z-frame.ego.z)
  if(dist>100)continue
  const variant=a.variant||meta.variants?.[a.id]||a.kind
  const size=a.box??meta.boxes?.[variant]
  if(!Array.isArray(size)||!size.every(v=>Number.isFinite(v)&&v>0))continue
  const [w,h,l]=size,points=[],s=sin(a.h),c=cos(a.h)
  const ground=a.ground??(a.kind==='person'&&Math.abs(a.d)>10?.165:.018)
  for(let i=0;i<8;i++){
   const x=(i&1?.5:-.5)*w,f=(i&2?.5:-.5)*l
   points.push(optical(a.x+x*c+f*s,ground+(i&4?h:0),a.z+x*s-f*c))
  }
  const lines=[]
  for(const [i,j] of edges){
   let p=points[i],q=points[j]
   if(q[2]<p[2])[p,q]=[q,p]
   if(q[2]<.1)continue
   if(p[2]<.1)p=p.map((v,k)=>v+(.1-p[2])/(q[2]-p[2])*(q[k]-v))
   if(cam.distortion?.k1){
    // Clip the ideal line against the overscan rectangle first. Far
    // extrapolation through a cubic barrel model would fold the line.
    const [H,V]=sourceBounds(cam)
    const a=[p[0]/p[2],p[1]/p[2]],d=[q[0]/q[2]-a[0],q[1]/q[2]-a[1]]
    let lo=0,hi=1
    for(let k=0;k<2;k++){
     const edge=k?V:H
     if(Math.abs(d[k])<1e-10){if(Math.abs(a[k])>edge)hi=-1;continue}
     const t0=(-edge-a[k])/d[k],t1=(edge-a[k])/d[k]
     lo=max(lo,min(t0,t1));hi=min(hi,max(t0,t1))
    }
    if(hi<lo)continue
    const curve=t=>pixel(cam,[a[0]+t*d[0],a[1]+t*d[1],1])
    const parts=min(24,1+Math.ceil(hypot(...d)*(hi-lo)/H*14))
    let point=curve(lo)
    for(let k=1;k<=parts;k++){
     const next=curve(lo+(hi-lo)*k/parts);clipChord(cam,lines,point,next);point=next
    }
   }else{
    const u=pixel(cam,p),v=pixel(cam,q)
    if(max(u[0],v[0])<0||min(u[0],v[0])>cam.width||max(u[1],v[1])<0||min(u[1],v[1])>cam.height)continue
    clipChord(cam,lines,u,v)
   }
  }
  if(lines.length)boxes.push({id:a.trackId??a.id,kind:a.kind,dist,lines,parked:!!meta.parked?.includes(a)})
 }
 return boxes.sort((a,b)=>b.dist-a.dist)
}
export function paintBoxes(canvas,meta,frame,camera){
 canvas.width=camera.width;canvas.height=camera.height
 const ctx=canvas.getContext('2d'),scale=camera.width/960
 const boxes=projectBoxes(meta,frame,camera),labels=[]
 ctx.font='bold '+Math.max(10,12*scale)+'px Arial'
 ctx.lineWidth=Math.max(1,1.35*scale);ctx.lineJoin='round'
 for(const {id,kind,dist,lines,parked} of boxes){
  const color=kind==='person'?'#ffbf6b':kind==='cyclist'?'#fb93df':parked?'#8fbdff':'#59ffcd'
  ctx.strokeStyle=color;ctx.beginPath()
  let x=Infinity,y=Infinity
  for(const [u,v] of lines){
   x=min(x,u[0],v[0]);y=min(y,u[1],v[1]);ctx.moveTo(...u);ctx.lineTo(...v)
  }
  ctx.stroke()
  if(dist>50)continue
  const text='#'+id+'   '+dist.toFixed(1)+' m'
  x=max(2,x);y=max(21*scale,y-4*scale)
  labels.push({x,y,width:ctx.measureText(text).width+11*scale,color,text})
 }
 const used=[]
 for(const label of labels.reverse()){
  const {width,color,text}=label
  const x=min(camera.width-width-2,label.x)
  let y=label.y
  while(y>20*scale&&used.some(r=>r.x<x+width+2&&r.x+r.width>x-2&&Math.abs(y-r.y)<20*scale))y-=20*scale
  if(y<=20*scale)continue
  used.push({x,y,width})
  ctx.fillStyle='#061320e8';ctx.fillRect(x,y-16*scale,width,18*scale)
  ctx.fillStyle=color;ctx.fillText(text,x+5*scale,y-3*scale)
 }
 return boxes.length
}
