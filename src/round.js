// Orchard Circle. Local angles increase counter-clockwise from the south.
// Arm 0 is south, 1 east, 2 north, 3 west. All lengths are in metres.
import {dimensions} from './catalog.js'
const {abs,sqrt,sin,cos,hypot,min,max,PI,asin,atan2}=Math
export const quarter=PI/2,zc=-546,lane=1.85,roadHalf=4.1
export const wrap=a=>atan2(sin(a),cos(a)),mod=(x,m)=>(x%m+m)%m
function profile(R,turn,outer,inner,curb){
 const q=sqrt((R+turn)**2-(lane+turn)**2)
 const angle=asin((lane+turn)/(R+turn))
 const approach=turn*(quarter-angle)
 const circumference=2*PI*R
 const distance=n=>2*approach+R*(n*quarter-2*angle)
 const curbX=curb+roadHalf,curbZ=sqrt((outer+curb)**2-curbX**2)
 const finish=asin(curbX/(outer+curb)),minZ=outer*cos(finish)
 const rimAngle=Math.acos(((R+turn)**2+turn**2-outer**2)/(2*(R+turn)*turn))
 const line=approach-rimAngle*turn
 return {R,turn,outer,inner,curb,q,angle,approach,circumference,distance,curbX,curbZ,finish,minZ,line}
}
export const hub=profile(16.48,15.4,20.23,12.46,14.4),end=profile(10.49,11.38,14.39,6.51,10.06)
export const armLength=184,northSeam=602,southSeam=485
export const mainEntry=-zc-hub.q,mainExit=-zc+hub.q+7.3573472142201
export const midpoint=(mainEntry+mainExit)/2
const through=hub.distance(2)
export const toHub=s=>s<mainEntry?s-mainEntry:s<=mainExit?(s-mainEntry)*through/(mainExit-mainEntry):through+s-mainExit
export const toMain=t=>t<0?t+mainEntry:t<=through?t*(mainExit-mainEntry)/through+mainEntry:mainExit+t-through
export const runLength=armLength-hub.q-end.q
export const returnLength=2*runLength+end.distance(4)
export const routeLength=arm=>2*hub.distance(arm)+returnLength
export const halfLap=through+returnLength
export const lap=halfLap*2

// In each approach frame +x is driver's right on entry and +z points away.
export function rotate(k,x,z,h=0){
 const a=k*quarter,ca=cos(a),sa=sin(a)
 return {x:x*ca+z*sa,z:zc+z*ca-x*sa,h:wrap(h-a)}
}
function approach(t,p){
 if(t<=0)return {x:lane,z:p.q-t,h:0}
 const h=t/p.turn
 return {x:lane+p.turn*(1-cos(h)),z:p.q-p.turn*sin(h),h}
}
export function crossing(t,arm,n,p=hub){
 const remain=p.distance(n)-t
 if(t<=p.approach){
  const pt=approach(t,p)
  return rotate(arm,pt.x,pt.z,pt.h)
 }
 if(remain<=p.approach){
  const pt=approach(remain,p)
  return rotate(arm+n,-pt.x,pt.z,PI-pt.h)
 }
 const a=arm*quarter+p.angle+(t-p.approach)/p.R
 return {x:p.R*sin(a),z:zc+p.R*cos(a),h:wrap(quarter-a)}
}
export function mainPose(s,d){
 const p=crossing(toHub(s),0,2)
 const lateral=d-lane
 return {x:p.x+lateral*cos(p.h),z:p.z+lateral*sin(p.h),h:p.h}
}
// A terminal loop has only one approach. Include both connecting straights
// by extending the entry/exit parameter beyond the interval of curvature.
export function terminal(t,arm){
 const p=crossing(t-runLength,arm+2,4,end)
 p.x+=arm===1?armLength:-armLength
 return p
}
export function tour(t,arm){
 const j=hub.distance(arm)
 if(t<j)return crossing(t,0,arm)
 if(t<j+returnLength)return terminal(t-j,arm)
 return crossing(t-j-returnLength,arm,arm)
}
export function loopPose(t){
 const phase=mod(t,lap),arm=phase<halfLap?1:3,u=phase%halfLap
 return u<through?crossing(u,arm,2):terminal(u-through,4-arm)
}
export function across(t,arm){
 const j=hub.distance(arm)
 return t<j+returnLength/2?{arm:0,n:arm,q:t}:{arm,n:arm,q:t-j-returnLength}
}
export function nearest(p,t,arm){
 for(let i=0;i<4;i++){
  const a=tour(t,arm)
  t+=max(-5,min(5,(p.x-a.x)*sin(a.h)-(p.z-a.z)*cos(a.h)))
 }
 const a=tour(t,arm)
 return {arm,t,d:(p.x-a.x)*cos(a.h)+(p.z-a.z)*sin(a.h)}
}
// Recovery when a driver continues past a planned exit. Use heading and
// lateral position together so identical portions of a route do not oscillate.
const alternatives=[1,2,3].map(n=>Array.from({length:Math.ceil(hub.distance(n)+8)},(_,i)=>({n,t:i,...crossing(i,0,n)})))
function distance(p,q){
 return hypot(p.x-q.x,p.z-q.z)+3.5*(1-cos(p.h-q.h))
}
function newExit(p,e){
 if(abs(p.x)>hub.q||abs(p.z-zc)>hub.q)return null
 const plan=e.spur?.arm??2
 const u=e.spur?.t??toHub(e.s)
 if(u>hub.distance(plan)+9||u<hub.approach-2.5)return null
 if(distance(p,crossing(u,0,plan))<.96)return null
 let value=Infinity,option=plan,best
 for(let k=0;k<alternatives.length;k++){
  const cost=k+1===plan?0:.83
  for(const a of alternatives[k]){
   if(abs(p.x-a.x)>5||abs(p.z-a.z)>5)continue
   const score=distance(p,a)+cost
   if(score<value){value=score;best=a;option=k+1}
  }
 }
 if(option===plan||value>3.7)return null
 return {arm:option,t:best.t}
}
export function spurProjection(p,e){
 const selected=newExit(p,e)
 if(selected?.arm===2){
  let t=selected.t
  for(let i=0;i<4;i++){
   const a=crossing(t,0,2)
   t+=(p.x-a.x)*sin(a.h)-(p.z-a.z)*cos(a.h)
  }
  const a=crossing(t,0,2)
  return {s:toMain(t),d:lane+(p.x-a.x)*cos(a.h)+(p.z-a.z)*sin(a.h),spur:null}
 }
 let spur=selected||e.spur
 const large=abs(p.x)>hub.outer
 if(p.z>zc+hub.q+1.5&&(cos(p.h)<-.18||p.x<-.19))return {s:-p.z,d:p.x,spur:null}
 if(large&&(!spur||p.x*(2-spur.arm)<0||abs(p.x)<hub.q+19&&p.x*sin(p.h)>5&&spur.t>hub.distance(spur.arm)+returnLength/2)){
  const arm=p.x>0?1:3,s=abs(p.x)-hub.q
  const outbound=sin(p.h)*p.x>=0
  spur={arm,t:hub.distance(arm)+(outbound?s:returnLength-s)}
 }
 if(!spur){
  if(p.z<zc-hub.q-1.6&&cos(p.h)>.18)return {s:mainExit+(zc-hub.q-p.z),d:p.x,spur:null}
  return null
 }
 const v=nearest(p,spur.t,spur.arm)
 if(v.t>routeLength(v.arm)+1.4||p.z<zc-hub.q-3)return {s:mainExit+(zc-hub.q-p.z),d:p.x,spur:null}
 if(v.t< -75||p.z>zc+hub.q+75)return {s:-p.z,d:p.x,spur:null}
 const {arm,n,q}=across(v.t,v.arm)
 const s=arm===0?min(midpoint,toMain(q)):max(midpoint,toMain(through-hub.distance(n)+q))
 return {s,d:lane+v.d,spur:v}
}
export function instructions(e){
 const {t,arm}=e.spur
 const j=hub.distance(arm),toBend=runLength+j-t,toReturn=j+returnLength-t
 const place=arm===1?'Les Vergers':'Le Moulin',number=arm===1?'first':'third'
 const turn=arm===1?'right':'left'
 if(t<j-3)return {next:place,distance:max(0,j-t),command:turn,text:'Take the '+number+' exit',limit:30}
 if(toBend>35)return {next:place,distance:toBend,command:'straight',text:'Continue to the turning circle',limit:30}
 if(toBend> -end.distance(4))return {next:place,distance:toBend<0?toBend+end.distance(4):toBend,command:'left',text:'Follow the circle back',limit:30}
 if(toReturn>41)return {next:'Orchard Circle',distance:toReturn,command:'straight',text:'Return to Orchard Circle',limit:30}
 return {next:'A6 Expressway',distance:max(0,routeLength(arm)-t),command:turn,text:'Take the '+number+' exit',limit:30}
}
export function edge(z,p=hub){
 if(z>=p.curbZ)return roadHalf
 if(z<=p.minZ)return sqrt(max(0,p.outer**2-z*z))
 return p.curbX-sqrt(max(0,p.curb**2-(z-p.curbZ)**2))
}
// Raised splitter island with linear taper. Two short round caps and
// the convex connectors use the same footprint for drawing and contact.
export const splitter=[[21.35,.736],[23.9,.295],[34.5,.185]]
// One edge of the painted border. Follow the common tangents of the
// three discs and miter the inward bend at their shared station.
export function splitterBorder(offset=.165){
 const [[z0,r0],[z1,r1],[z2,r2]]=splitter
 const a=Math.asin((r0-r1)/(z1-z0)),b=Math.asin((r1-r2)/(z2-z1))
 const points=[]
 const arc=(z,r,start,stop)=>{
  for(let i=0;i<=12;i++){
   const angle=start+(stop-start)*i/12
   points.push([(r+offset)*cos(angle),z+(r+offset)*sin(angle)])
  }
 }
 arc(z0,r0,-quarter,a)
 const d=(r1+offset)/cos((a-b)*.5)
 points.push([d*cos((a+b)*.5),z1+d*sin((a+b)*.5)])
 arc(z2,r2,b,quarter)
 return points
}
export function inside(x,z){
 const a=abs(x),b=abs(z-zc)
 if(a>armLength-end.curbZ){
  const d=armLength-a
  return d<end.minZ?d*d+b*b<=end.outer**2:b<=edge(d,end)
 }
 const u=min(a,b),v=max(a,b)
 return u<=edge(v)+1e-6
}
// A pair of rounded tapers. Both the extrusion and contact logic use
// these same convex loops. A single hull would erase the waist.
function outline(pair){
 const dots=[]
 for(const [z,r] of pair)for(let i=0;i<36;i++){
  const a=2*PI*i/36
  dots.push([cos(a)*r,z+sin(a)*r])
 }
 dots.sort((a,b)=>a[0]-b[0]||a[1]-b[1])
 const chain=pts=>{
  const out=[]
  for(const p of pts){
   while(out.length>=2){
    const a=out.at(-2),b=out.at(-1)
    if((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])>0)break
    out.pop()
   }
   out.push(p)
  }
  return out.slice(0,-1)
 }
 return [...chain(dots),...chain(dots.reverse())]
}
export const splitterHulls=[outline(splitter.slice(0,2)),outline(splitter.slice(1))]
function touchesHull(points,x,z,c,s,hw,hl){
 let lo=Infinity,hi=-Infinity,near=Infinity,far=-Infinity
 for(let i=0,j=points.length-1;i<points.length;j=i++){
  const a=points[j],b=points[i],ux=b[0]-x,uz=b[1]-z
  const side=ux*c+uz*s,fore=ux*s-uz*c
  lo=min(lo,side);hi=max(hi,side);near=min(near,fore);far=max(far,fore)
  const nx=b[1]-a[1],nz=a[0]-b[0]
  if(-ux*nx-uz*nz>hw*abs(nx*c+nz*s)+hl*abs(nx*s-nz*c))return false
 }
 return hi>=-hw&&lo<=hw&&near<=hl&&far>=-hl
}
function nearDisc(p,c,s,hw,hl,x,z,r){
 const dx=x-p.x,dz=z-p.z
 return max(0,abs(dx*c+dz*s)-hw)**2+max(0,abs(dx*s-dz*c)-hl)**2<r*r
}
export function bounds(p,vehicle=dimensions.concept){
 const [w,,l]=vehicle,hw=w/2,hl=l/2,c=cos(p.h),s=sin(p.h)
 const hits=(x,z,r)=>nearDisc(p,c,s,hw,hl,x,z,r)
 if(hits(0,zc,hub.inner)||hits(armLength,zc,end.inner)||hits(-armLength,zc,end.inner))return 'Island'
 if(max(abs(p.x),abs(p.z-zc))<38){
  const arm=abs(p.x)>abs(p.z-zc)?(p.x>0?1:3):p.z>zc?0:2
  const a=arm*quarter,ca=cos(a),sa=sin(a)
  const x=p.x*ca-(p.z-zc)*sa,z=p.x*sa+(p.z-zc)*ca
  if(z>17&&abs(x)<4.4)for(const poly of splitterHulls){
   if(touchesHull(poly,x,z,c*ca-s*sa,s*ca+c*sa,hw,hl))return 'Splitter island'
  }
 }
 return outerBounds(p,vehicle)
}
export function outerBounds(p,vehicle=dimensions.concept){
 const [w,,l]=vehicle,hw=w/2,hl=l/2,c=cos(p.h),s=sin(p.h)
 for(const i of [-1,1])for(const j of [-1,1]){
  const X=p.x+i*hw*c+j*hl*s,Z=p.z+i*hw*s-j*hl*c
  if(!inside(X,Z))return 'Road edge'
  // Corners and midpoints at the concave entry fillets.
  if(!inside(p.x+i*hw*c,p.z+i*hw*s))return 'Road edge'
 }
 return ''
}

