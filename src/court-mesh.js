import * as T from 'three'
import {random,at} from './sim.js'

// Small opaque parts share a single indexed mesh per gate style. All
// material coordinates stay inside their quarter, including edge bevels.
const {sin,cos,PI}=Math
export function batch(){
 const position=[],color=[],uv=[],indices=[]
 function quad(a,b,c,d,coords,tint,shade=[1,1,1,1]){
  const n=position.length/3
  for(const [i,p] of [a,b,c,d].entries()){
   position.push(...p)
   const k=shade[i];color.push(tint[0]*k,tint[1]*k,tint[2]*k)
  }
  uv.push(...coords)
  indices.push(n,n+1,n+2,n,n+2,n+3)
 }
 function end(){
  const g=new T.BufferGeometry()
  for(const [k,a,n] of [['position',position,3],['color',color,3],['uv',uv,2]])g.setAttribute(k,new T.Float32BufferAttribute(a,n))
  g.setIndex(indices);g.computeVertexNormals();g.computeBoundingBox();g.computeBoundingSphere()
  return g
 }
 return {quad,end}
}
export function tile(id,x=0,y=0,w=1,h=1){
 const l=(id%2)*.5+.017+x*.466,b=(id<2?.5:0)+.017+y*.466
 const r=l+.466*w,t=b+.466*h
 return [l,b,r,b,r,t,l,t]
}
const pale=[1.25,1.27,1.215],iron=[.073,.099,.098],brass=[1.18,.68,.193],zinc=[.47,.53,.52]
export function portal(style){
 const {quad,end}=batch(),rand=random(1778+style)
 // +Z faces the street. Each solid is tapered independently at the top.
 function box(x,y,z,w,h,d,id=0,tint=pale,top=1,angle=0){
  const co=cos(angle),si=sin(angle)
  const p=(a,b,c)=>{
   const u=b>0?top:1,dx=a*w*u*.5,dy=b*h*.5
   return [x+co*dx-si*dy,y+si*dx+co*dy,z+c*d*u*.5]
  }
  const a=p(-1,-1,1),b=p(1,-1,1),c=p(1,1,1),e=p(-1,1,1)
  const f=p(-1,-1,-1),g=p(1,-1,-1),j=p(1,1,-1),k=p(-1,1,-1)
  const face=(size,height)=>{
   const u=Math.min(.99,size*(id?.51:.98)),v=Math.min(.99,height*(id?.57:.98))
   return tile(id,rand()*(1-u),rand()*(1-v),u,v)
  }
  const shades=[y<.32?.58:.81,y<.32?.58:.81,1,1]
  quad(a,b,c,e,face(w,h),tint,shades);quad(g,f,k,j,face(w,h),tint,shades)
  quad(f,a,e,k,face(d,h),tint,shades);quad(b,g,j,c,face(d,h),tint,shades)
  quad(e,c,j,k,face(w,d),tint);quad(f,g,b,a,face(w,d),tint)
 }
 const height=[1.72,1.52,1.39][style]
 for(const sign of [-1,1]){
  const px=sign*1.94
  // Base, rebated mortar courses and overhanging two-stage cornice.
  box(px,.096,0,.625,.36,.624)
  box(px,.301,0,.625,.058,.624,0,pale,.82)
  const step=(height-.132)/5
  box(px,.33+2.5*step,0,.49,5*step,.49,0,[.44,.44,.41])
  for(let i=0;i<5;i++){
   const k=.95+rand()*.16
   box(px,.33+step*(i+.5),0,.538,step-.009,.538,0,[k*1.32,k*1.29,k*1.21])
  }
  const top=.33+5*step
  box(px,top+.033,0,.55,.067,.55,0,pale,1.15)
  box(px,top+.099,0,.672,.084,.672)
  box(px,top+.182,0,.608,.087,.608,0,pale,.76)
  if(!style){
   box(px,top+.243,0,.262,.064,.262)
   box(px,top+.349,0,.226,.155,.226,0,pale,.31)
  }
  const panel=style===0?0:style===1?1:3
  const trim=style===0?iron:style===1?[.38,.49,.48]:[.181,.16,.13]
  for(const x of [.05,1.57])box(sign*x,height/2+.033,.018,.069,height-.025,.092,0,trim)
  for(const y of [.13,height-.103]){
   box(sign*.81,y,.016,1.56,.078,.09,0,trim)
   box(sign*1.604,y,.077,.142,.054,.03,0,iron)
   box(sign*1.65,y,.076,.032,.107,.038,0,zinc)
  }
  if(!style){
   box(sign*.812,.326,.003,1.47,.494,.042,0,[.087,.122,.123])
   box(sign*.812,.324,.031,1.306,.321,.042,0,[.113,.155,.148])
   for(const y of [.585,height-.278])box(sign*.812,y,.021,1.51,.045,.066,0,iron)
   for(let j=0;j<12;j++){
    const x=sign*(.14+.122*j),peak=height+.116-.09*Math.sin(j/11*PI)
    box(x,(peak+.551)/2,0,.024,peak-.551,.027,0,iron)
    box(x,peak+.036,0,.072,.089,.056,0,iron,.12)
    box(x,height-.28,.008,.047,.075,.069,0,iron)
   }
  }else{
   // Open joints between boards remain visible in depth and shadow.
   for(let j=0;j<12;j++){
    const h=height-.272
    const k=.76+rand()*.39
    box(sign*(.142+.121*j),.153+h*.5,0,.115,h,.052,panel,[k,k,k])
   }
   if(style===2)box(sign*.814,height*.5,.047,1.79,.084,.037,3,[.73,.72,.69],1,-sign*.584)
   for(const y of [.338,height-.334]){
    box(sign*1.377,y,.05,.438,.046,.023,0,iron)
    for(const x of [1.207,1.467])box(sign*x,y,.068,.018,.018,.015,0,zinc)
   }
  }
  box(sign*.049,.914,.092,.057,.127,.039,0,iron)
  box(sign*.097,.928,.129,.114,.021,.028,0,brass)
 }
 // Wall-mounted post box with slotted flap, lock and rim.
 box(1.94,.923,.332,.374,.337,.182,0,[.156,.22,.186])
 box(1.94,1.095,.333,.405,.042,.212,0,iron)
 box(1.94,1.012,.43,.294,.041,.016,0,iron)
 box(1.94,1.038,.448,.304,.018,.056,0,zinc)
 box(1.94,.915,.434,.164,.043,.012,0,pale)
 box(1.94,.848,.437,.02,.023,.013,0,brass)
 return end()
}

function loc(p,side,w,y){
 const q=at(p.s,p.d*side+w)
 return [q.x,y,q.z]
}
const stoneUV=(a,b,h)=>[a,0,b,0,b,h,a,h]
export function gardenWalls(parts){
 const masonry=batch(),trim=batch(),rng=random(1889)
 for(const {a,b,side,h,u,first,last} of parts){
  const k=.74+.24*sin(u*1.13)+.061*rng()
  const tone=[.831+.126*k,.815+.134*k,.764+.135*k]
  for(const sign of [-1,1]){
   const [l,r]=sign>0?[a,b]:[b,a]
   const x=.18*sign
   const pt=(p,y)=>loc(p,side,x,y)
   const len=Math.hypot(r.s-l.s,r.d-l.d)
   const start=(u+(sign<0?len:0))/2.471,finish=(u+(sign>0?len:0))/2.471
   // The existing colour and OpenGL normal scans share continuous metre UVs.
   const levels=[[-.12,.19],[.11,.59],[.51,.94],[h-.082,1],[h,.67]]
   for(let j=1;j<levels.length;j++){
    const [y,low]=levels[j-1],[z,high]=levels[j]
    const uv=stoneUV(start,finish,(z-y)/1.006).map((v,i)=>i%2?v+y/1.006:v)
    masonry.quad(pt(l,y),pt(r,y),pt(r,z),pt(l,z),uv,tone,[low,low,high,high])
   }
  }
  // Close free ends where the boundary meets an entrance or changes terrain.
  for(const sign of [-1,1]){
   if(!(sign===1?last:first))continue
   const end=sign===1?b:a
   const p=(w,y)=>loc(end,side,sign*w,y)
   masonry.quad(p(.18,-.12),p(-.18,-.12),p(-.18,h),p(.18,h),stoneUV(.1,.246,h+.12),tone,[.19,.19,.91,.91])
   trim.quad(p(.218,h),p(-.218,h),p(-.218,h+.107),p(.218,h+.107),tile(0,.18,.2,.4,.12),tone)
   trim.quad(p(.192,h+.107),p(-.192,h+.107),p(-.009,h+.131),p(.009,h+.131),tile(0,.18,.32,.4,.046),tone)
  }
  // Individually sloped coping stones.
  const n=Math.max(1,Math.round((b.s-a.s)/.623))
  const interp=t=>({s:a.s+t*(b.s-a.s),d:a.d+t*(b.d-a.d)})
  const seam=(t,y,width)=>loc(interp(t),side,width,y)
  const section=[[.18,h-.005],[.218,h+.015],[.218,h+.082],[.192,h+.105],[0,h+.131],[-.192,h+.105],[-.218,h+.082],[-.218,h+.015],[-.18,h-.005]]
  for(let i=0;i<n;i++){
   const k=.72+.35*rng(),tint=[k*1.04,k,k*.901]
   const start=i/n,end=(i+1)/n
   const p=(j,t)=>seam(t,section[j][1],section[j][0])
   for(let j=1;j<section.length;j++){
    const u=.1*rng(),v=.71*rng()
    trim.quad(p(j-1,start),p(j-1,end),p(j,end),p(j,start),tile(0,u,v,.73,.147),tint,[.71,.89,1,.91])
   }
  }
 }
 return [masonry.end(),trim.end()]
}
export function drivewayMesh(gates){
 const ground=batch(),plates=batch()
 for(const {s,side,number,point:p} of gates){
  const strips=[[-1,.61],[-.9,.84],[-.61,.71],[-.31,1],[.31,1],[.61,.71],[.9,.84],[1,.61]]
  const rows=[[3.328,2.371,.004],[3.58,2.187,.001],[4.53,1.732,-.005],[5.91,1.716,-.009],[7.49,1.676,-.017]]
  // Taper from the shoulder to the posts. The apron ends outside the road.
  const v=(i,j)=>{
   const [d,w,y]=rows[j],t=strips[i][0]
   const a=at(s-side*t*w,side*d)
   return [a.x,y,a.z]
  }
  for(let j=0;j<rows.length-1;j++)for(let i=0;i<strips.length-1;i++){
   const [t,c]=strips[i],[q,e]=strips[i+1]
   const mult=j>=2?.52:.696
   ground.quad(v(i,j),v(i+1,j),v(i+1,j+1),v(i,j+1),tile(2,.5+t*.5,.25*j,(q-t)*.5,.25),[.693,.634,.548],[c*mult,e*mult,e*mult,c*mult])
  }
  // Enamel number on the face of the other pier.
  const turn=-p.h-side*PI/2
  const corner=(x,y)=>[p.x+cos(turn)*x+sin(turn)*.274,y,p.z-sin(turn)*x+cos(turn)*.274]
  const u=(number%10)/10,r=1-(Math.floor(number/10)+1)/10
  plates.quad(corner(-2.056,1.209),corner(-1.824,1.209),corner(-1.824,1.389),corner(-2.056,1.389),
   [u+.002,r+.002,u+.098,r+.002,u+.098,r+.098,u+.002,r+.098],[1,1,1])
 }
 return [ground.end(),plates.end()]
}

// Short clumps of individual curled leaves spill down over the coping.
// Cross sections curve over the top and the tips hang towards the street.
export function ivy(variant){
 const mesh=batch(),rng=random(431+variant),green=[.211,.426,.089]
 const spread=.41+.28*variant
 for(let branch=0;branch<20;branch++){
  const start=(rng()-.5)*spread*2,fall=.32+.5*rng(),wave=.07+rng()*.06
  const side=rng()-.5,phase=PI*2*rng(),front=.263+.144*rng()
  for(let n=0;n<11;n++){
   const t=n/10,z=front-.56*Math.max(0,1-t*3.5)**2
   const x=start+wave*cos(phase+t*5)+side*t*.33
   const y=.122+.061*sin(t*4+phase)-fall*t*t
   const r=.026+rng()*.037,lum=(.59+rng()*.82)*(1.07-.38*t)
   const tip=(n%2===0?1:-1)*r
   const stalk=[x,y,z],centre=[x+tip*.62,y-.015,z+.052]
   const left=[x+tip*.39,y+.021,z+.033],right=[x+tip*.37,y-.046,z+.059]
   const end=[x+tip*1.42,y-.046,z+.069]
   const c=green.map((a,i)=>a*lum*(i===0?1+.7*rng():1))
   mesh.quad(stalk,left,end,centre,tile(0,.1,.2,.17,.22),c,[.58,1,.91,1])
   mesh.quad(stalk,centre,end,right,tile(0,.34,.2,.17,.22),c,[.58,1,.91,.72])
  }
 }
 return mesh.end()
}
