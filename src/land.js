// Terrain of the second world on a 4 m grid. Roads and building plots pull
// the hills to their own level, so embankments and cuttings form by
// themselves. The renderer and the tyres read the same heights.
import {crossSection} from './net.js'
const {sin,cos,min,max,abs,hypot,floor,ceil,exp,sqrt,PI}=Math
const clamp=(v,l,h)=>max(l,min(h,v)),smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
export const CELL=4
function hash(i,j){let n=Math.imul(i,374761393)+Math.imul(j,668265263)|0;n=Math.imul(n^n>>>13,1274126177);return ((n^n>>>16)>>>0)/4294967296}
export function noise(x,y){
 const i=floor(x),j=floor(y),u=x-i,v=y-j,a=u*u*(3-2*u),b=v*v*(3-2*v)
 return (hash(i,j)*(1-a)+hash(i+1,j)*a)*(1-b)+(hash(i,j+1)*(1-a)+hash(i+1,j+1)*a)*b
}
export const fractal=(x,y,n=4)=>{let s=0,a=.5;for(let i=0;i<n;i++){s+=a*(noise(x,y)-.5);x=x*2.03+17.1;y=y*2.03-9.7;a*=.5}return s}
// x east, y north in the frame of the network.
// wide: the large map of build 0.120. The mountains begin behind its eastern end, and low hills lie between its roads.
export function hills(x,y,wide=false){
 let X=x,Y=y
 if(wide){X=x>0?max(0,x-7300):min(0,x+1900*smooth(700,250,y));if(y<0)Y=min(0,y+1650)}
 const far=hypot(max(0,abs(X)-1500)*1.0,max(0,abs(Y)-1050)*1.15),rim=smooth(120,900,far)
 let h=5*fractal(x/230,y/230,3)+rim*(34+120*fractal(x/520+4,y/520,5)+46*rim)
 if(wide){const low=max(smooth(1900,2500,x),smooth(-1420,-1800,y));if(low>0)h+=low*(6+26*fractal(x/410+9,y/410-3,3))}
 // Off-road park: steep knolls, a ridge and a hollow with water.
 const px=x+1545,py=y-1075,park=1-smooth(170,330,hypot(px,py*1.15))
 if(park>0){
  h+=park*(3+21*fractal(x/74+3.3,y/74,4)+9*exp(-((px+70)**2+(py-60)**2)/3400)+6*exp(-((px-95)**2+(py+25)**2)/2100)-5.2*exp(-((px+10)**2+(py+95)**2)/2600))
 }
 return h
}
export function terrain(net,{pads=[],bounds=[-2140,-1700,1960,1760],wide=false}={}){
 const {origin}=net,[x0,y0,x1,y1]=bounds,W=ceil((x1-x0)/CELL)+1,H=ceil((y1-y0)/CELL)+1
 const near=new Float32Array(W*H).fill(1e9),sw=new Float32Array(W*H),se=new Float32Array(W*H)
 const mark=(x,y,half,level,reach)=>{
  const i0=max(0,ceil((x-reach-x0)/CELL)),i1=min(W-1,floor((x+reach-x0)/CELL)),j0=max(0,ceil((y-reach-y0)/CELL)),j1=min(H-1,floor((y+reach-y0)/CELL))
  for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
   const r=hypot(x0+i*CELL-x,y0+j*CELL-y)
   if(r>reach)continue
   const d=max(0,r-half),k=j*W+i,w=1/(d*d+1.5)
   if(d<near[k])near[k]=d
   sw[k]+=w;se[k]+=w*level
  }
 }
 for(const road of net.roads){
  if(road.trail)continue
  const stride=max(1,floor(3/road.d))
  for(let i=0;i<road.n;i+=stride){
   const s=min(road.length,i*road.d)
   if(road.bridge&&s>road.bridge[0]&&s<road.bridge[1]||road.tunnel&&s>road.tunnel[0]-7)continue
   const c=crossSection(road,clamp(s,1e-6,road.length-1e-6)),mid=(c.tMax+c.tMin)/2,half=(c.tMax-c.tMin)/2,p=net.pose(road,s,mid)
   mark(p.x-origin.x,origin.z-p.z,half+1.5,p.y,half+44)
  }
 }
 const field=new Float32Array(W*H)
 const settle=(x,y,k)=>{
  let h=hills(x,y,wide),d=near[k],e=sw[k]?se[k]/sw[k]:0
  for(const p of pads){
   const q=hypot(max(0,p.x0-x,x-p.x1),max(0,p.y0-y,y-p.y1))
   if(q<60&&q<d+.01){const t=d>1e8?1:smooth(0,14,d);e=e*(1-t)+(p.z??0)*t;d=min(d,q)}
  }
  if(d<46)h=(e-.07)+(h-(e-.07))*smooth(1.5,46,d)
  return h
 }
 for(let j=0;j<H;j++)for(let i=0;i<W;i++)field[j*W+i]=settle(x0+i*CELL,y0+j*CELL,j*W+i)
 // The hill goes on over a tunnel: behind the portal it rises within some metres, and never lies below the roof.
 for(const road of net.roads)if(road.tunnel){
  const T0=road.tunnel[0],p=net.pose(road,T0,0),px=p.x-origin.x,py=origin.z-p.z,sh=sin(p.h),ch=cos(p.h),c=crossSection(road,T0-.01),mid=(c.tMax+c.tMin)/2,wide2=(c.tMax-c.tMin)/2+2.4,R=70+road.tunnel[1]-T0
  for(let j=max(0,floor((py-R-y0)/CELL));j<=min(H-1,ceil((py+R-y0)/CELL));j++)for(let i=max(0,floor((px-R-x0)/CELL));i<=min(W-1,ceil((px+R-x0)/CELL));i++){
   const x=x0+i*CELL,y=y0+j*CELL,u=(x-px)*sh+(y-py)*ch,t=-(x-px)*ch+(y-py)*sh-mid,k=j*W+i,d=near[k];if(u<-14||u>R-10||abs(t)>58)continue
   const h=hills(x,y,wide),e=(sw[k]?se[k]/sw[k]:p.y)-.07,w=smooth(-12,8,u)*(1-smooth(16,52,abs(t)))
   if(w>0&&d<46)field[k]+=(e+(h-e)*smooth(1.5,28,d)-field[k])*w
   if(u>4&&u<R-60)field[k]=max(field[k],p.y+7.3-max(0,abs(t)-wide2)*.5-max(0,8-u)*1.3)
  }
 }
 const land={W,H,x0,y0,field,near,bounds}
 // The first metres of a tunnel, where the ground of the hill would stand in the tube.
 const tubes=net.roads.filter(r=>r.tunnel).map(r=>{const T0=r.tunnel[0],p=net.pose(r,T0,0),c=crossSection(r,T0-.01);return {x:p.x,z:p.z,s:sin(p.h),c:cos(p.h),mid:(c.tMax+c.tMin)/2,half:(c.tMax-c.tMin)/2+.9}})
 land.mouth=(x,z)=>{for(const q of tubes){const dx=x-q.x,dz=z-q.z,u=dx*q.s-dz*q.c;if(u>-.6&&u<24&&abs(-dx*q.c-dz*q.s-q.mid)<q.half)return true}return false}
 // Bilinear height at a world position.
 land.height=(x,z)=>{
  const u=clamp((x-origin.x-x0)/CELL,0,W-1.001),v=clamp((origin.z-z-y0)/CELL,0,H-1.001),i=floor(u),j=floor(v),a=u-i,b=v-j,k=j*W+i
  return (field[k]*(1-a)+field[k+1]*a)*(1-b)+(field[k+W]*(1-a)+field[k+W+1]*a)*b
 }
 land.normal=(x,z)=>{
  const e=1.2,dx=(land.height(x+e,z)-land.height(x-e,z))/(2*e),dz=(land.height(x,z+e)-land.height(x,z-e))/(2*e),l=hypot(dx,1,dz)
  return [-dx/l,1/l,-dz/l]
 }
 // Metres to the nearest road or plot edge.
 land.clear=(x,z)=>{
  const i=Math.round(clamp((x-origin.x-x0)/CELL,0,W-1)),j=Math.round(clamp((origin.z-z-y0)/CELL,0,H-1));return near[j*W+i]
 }
 return land
}
// Flatten the bed of a trail across the slope of the finished terrain.
export function carve(net,land,road,width=2.6,reach=9){
 const {field,near,W,H,x0,y0}=land,{origin}=net,best=new Map()
 for(let i=0;i<road.n;i+=2){
  const p=net.pose(road,i*road.d,-2.1),x=p.x-origin.x,y=origin.z-p.z
  for(let j=ceil((y-reach-y0)/CELL);j<=floor((y+reach-y0)/CELL);j++)for(let a=ceil((x-reach-x0)/CELL);a<=floor((x+reach-x0)/CELL);a++){
   if(a<0||j<0||a>=W||j>=H)continue
   const d=hypot(x0+a*CELL-x,y0+j*CELL-y),k=j*W+a,o=best.get(k)
   if(d<reach&&(!o||d<o[0]))best.set(k,[d,p.y])
  }
 }
 for(const [k,[d,y]] of best){near[k]=min(near[k],max(0,d-width));field[k]=(y-.05)+(field[k]-(y-.05))*smooth(width,reach,d)}
}
