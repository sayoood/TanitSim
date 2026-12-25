// Contact against the low curbs of Orchard Circle and its terminal loops.
// The rendering basis uses +x right and +z back. A right steer is positive.
import {hub,end,armLength,zc,quarter,rotate,splitterHulls,outerBounds,bounds} from './round.js'
import * as q4 from './q4-profile.js'
import * as audi from './a6-profile.js'
import {egoSize,isAudi} from './catalog.js'
import {nose,stem,rim,full,hubs,apron} from './contact-profile.js'
const {cos,sin,abs,hypot,PI}=Math
const wheelNames=['body','front left','front right','rear left','rear right']

// All polygons have counterclockwise winding in (x,z). SAT needs the
// outward edge normals of both hulls, including those of a steered tire.
function separated(a,b){
 for(let i=0,j=a.length-1;i<a.length;j=i++){
  const [x,z]=a[j],nx=a[i][1]-z,nz=x-a[i][0]
  if(nx===0&&nz===0)continue
  let k=0
  while(k<b.length&&nx*(b[k][0]-x)+nz*(b[k][1]-z)>1e-10)k++
  if(k===b.length)return true
 }
 return false
}
export const overlap=(a,b)=>a.length>=3&&b.length>=3&&!separated(a,b)&&!separated(b,a)
function place(poly,x,z,c,s){
 return poly.map(([a,b])=>[x+a*c-b*s,z+a*s+b*c])
}
function box(x,z,w,d,a=0){
 const u=w/2,v=d/2
 return place([[-u,-v],[u,-v],[u,v],[-u,v]],x,z,cos(a),sin(a))
}
function disk(x,z,r,n){
 return Array.from({length:n},(_,i)=>[x+r*cos(2*PI*i/n),z+r*sin(2*PI*i/n)])
}
function fixture(x,z,r,w,theta){
 // Project the whole circular sign against the full-height car. This is
 // conservative near the upper corners of a panel, e.g. the high arrows.
 return [disk(x,z,r/cos(PI/24),24),place(box(0,.08,w,.04),x,z,cos(theta),-sin(theta))]
}
function island(cx,p,arms){
 const count=164,k=PI/count,r=p.inner-.103
 // Match plaza.js bar endpoints, chord length and the 15 mm overlap.
 const blocks=Array.from({length:count},(_,i)=>{
  const a=(2*i+1)*k,x=cx+sin(a)*r*cos(k),z=zc+cos(a)*r*cos(k)
  return {x,z,poly:box(x,z,2*r*sin(k)+.015,.203,-a)}
 })
 const markers=arms.flatMap(i=>{
  const q=rotate(i,-1.68,p.inner-.595)
  return fixture(cx+q.x,q.z,.051,1.02,i*quarter)
 })
 return {cx,r:p.inner,blocks,markers,core:disk(cx,zc,p.inner-1.62,160)}
}
export const islands=[island(0,hub,[0,1,2,3]),island(armLength,end,[3]),island(-armLength,end,[1])]
export const dividerSigns=fixture(0,28.96,.048,.656,0)
const concept={nose,stem,rim,full,hubs,apron}

export function slices(p,steer=0,kind='rim',profile=null){
 const c=cos(p.h),s=sin(p.h)
 const sections=profile??(p.model==='q4'?q4:isAudi(p.model)?audi:concept)
 if(kind==='apron')return [place(sections.apron,p.x,p.z,c,s)]
 return sections[kind].map((part,i)=>{
  if(i===0)return place(part,p.x,p.z,c,s)
  const [dx,dz]=sections.hubs[i-1]
  const angle=p.h+(dz<0?steer:0)
  return place(part,p.x+c*dx-s*dz,p.z+s*dx+c*dz,cos(angle),sin(angle))
 })
}
function first(hulls,obstacles,event,feature){
 for(const [i,poly] of hulls.entries()){
  if(obstacles.some(o=>overlap(poly,o)))return {event,feature,part:wheelNames[i]}
 }
 return null
}
function hitIsland(p,steer,o){
 const x=p.x-o.cx,z=p.z-zc,len=hypot(x,z)
 const a6=isAudi(p.model)
 if(len>o.r+(a6?2.8:2.55))return null
 if(len<o.r-1.62)return {event:'Island',feature:'core',part:'body'}
 const ux=x*cos(p.h)+z*sin(p.h),uz=z*cos(p.h)-x*sin(p.h)
 // A steered tire can project beyond the nominal width including mirrors.
 if(Math.max(0,abs(ux)-1.26)**2+Math.max(0,abs(uz)-(a6?2.47:2.19))**2>(o.r+.002)**2)return null
 const close=[]
 for(const b of o.blocks)if((b.x-p.x)**2+(b.z-p.z)**2<(a6?3.1:2.82)**2)close.push(b.poly)
 const contact=first(slices(p,steer,'rim'),close,'Island','curb')
 if(contact)return contact
 const apronHit=first(slices(p,steer,'apron'),[o.core],'Island','apron')
 if(apronHit)return apronHit
 return first(slices(p,steer,'full'),o.markers,'Island','sign')
}
export function curbHit(p,steer=p.steer??0){
 for(const o of islands){
  const hit=hitIsland(p,steer,o)
  if(hit)return hit
 }
 const a=abs(p.x),b=abs(p.z-zc),near=Math.min(a,b),along=Math.max(a,b)
 if(near>3.32||along<18||along>37.3)return null
 const arm=a>b?(p.x>0?1:3):p.z>zc?0:2
 const angle=arm*quarter,c=cos(angle),s=sin(angle)
 const local={model:p.model,x:p.x*c-(p.z-zc)*s,z:p.x*s+(p.z-zc)*c,h:p.h+angle}
 if(abs(local.z-28.96)<2.64){
  const sign=first(slices(local,steer,'full'),dividerSigns,'Splitter island','sign')
  if(sign)return sign
 }
 for(const [i,shape] of splitterHulls.entries()){
  if(i?along<21:along>26.9)continue
  const label=i?'stem':'nose'
  const touch=first(slices(local,steer,label),[shape],'Splitter island',label)
  if(touch)return touch
 }
 return null
}
export function egoBounds(p,steer=0,mode='profile'){
 if(mode==='rectangle')return bounds(p,egoSize(p))
 return curbHit(p,steer)?.event||outerBounds(p,egoSize(p))
}

