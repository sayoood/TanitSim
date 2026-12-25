// Promenade is a bidirectional link between Market and the north junction.
// u follows its centreline east, then north and west. Positive lateral is right.
// The two circular arcs have continuous tangents. Use true travel distance on
// parallel lanes by correcting du/dt for the radius and the taper derivative.
const {PI,abs,sin,cos,min,max,sqrt}=Math
export const startZ=92,endZ=-186,radius=69,straight=476
const arc=PI*.5*radius,vertical=startZ-endZ-2*radius
export const span=2*(straight+arc)+vertical
const ramp=x=>{x=max(0,min(1,x));return x*x*(3-2*x)}
export const spread=u=>ramp((min(u,span-u)-76)/89)
export const halfWidth=u=>7.5+5.88*spread(u)
export const divider=u=>2.08*spread(u)
export const laneCentre=(u,lane=0)=>1.864+lane*3.7+divider(u)
export const inArc=u=>u>straight&&u<straight+arc||u>span-straight-arc&&u<span-straight
export function boulevard(u,l=0){
 if(u<=straight)return {x:u,z:startZ+l,h:PI/2}
 if(u>=span-straight)return {x:span-u,z:endZ-l,h:-PI/2}
 if(u<straight+arc){
  const a=(u-straight)/radius
  return {x:straight+sin(a)*(radius+l),z:startZ-radius+cos(a)*(radius+l),h:PI/2-a}
 }
 if(u<=straight+arc+vertical)return {x:straight+radius+l,z:startZ-radius-(u-straight-arc),h:0}
 const a=(u-(straight+arc+vertical))/radius
 return {x:straight+cos(a)*(radius+l),z:endZ+radius-sin(a)*(radius+l),h:-a}
}
export function localize(x,z){
 let u
 if(x<=straight)u=z>(startZ+endZ)/2?x:span-x
 else if(z>startZ-radius)u=straight+radius*Math.atan2(x-straight,z-startZ+radius)
 else if(z<endZ+radius)u=span-straight-radius*Math.atan2(x-straight,endZ+radius-z)
 else u=straight+arc+startZ-radius-z
 const p=boulevard(u)
 return {u,lateral:(x-p.x)*cos(p.h)+(z-p.z)*sin(p.h),tangent:p.h}
}
export function along(u,flow,lane,v,dt){
 const l=flow*laneCentre(u,lane)
 const dl=flow*(divider(u+.1)-divider(u-.1))*5
 const k=inArc(u)?1+l/radius:1
 const next=u+flow*v*dt/sqrt(k*k+dl*dl)
 const lateral=flow*laneCentre(next,lane)
 const a=boulevard(next,lateral)
 a.h+=Math.atan2(dl,k)+(flow<0?PI:0)
 return {...a,u:next,lateral}
}
export function direction(e){
 if(e.leaving)return Math.sign(e.leaving)
 if(e.enter||e.u==null)return 1
 return cos(e.h-boulevard(e.u).h)>=0?1:-1
}
export function progress(e,dir=direction(e)){
 return dir<0?span-e.u:e.u
}
export function guidance(e){
 const dir=direction(e),u=progress(e,dir),next=dir>0?'North Gate':'Market junction'
 const distance=max(0,span-u)
 if(distance<76)return {next,distance,command:'right',text:'Turn right at the lights',limit:50}
 const curve=[straight,span-straight-arc].find(b=>u<b+arc-6)
 const bend=curve!==undefined&&u>curve-60
 const turn=dir>0?'left':'right'
 return {next,distance,command:bend&&!e.junctionsOnly?turn:'straight',text:bend?'Follow the bend '+turn:'Continue on Promenade',limit:50}
}
// Right-turn trajectories tangent to the two near lanes. The driver's target
// transitions to the local far lane at each end of the yield curve.
export const turnR=6.87,near=5.12,corner=near+turnR,quarter=turnR*PI/2
export function entryPath(t){
 if(t<0)return {x:near,z:startZ+corner-t}
 if(t>quarter)return boulevard(t-quarter+corner,near)
 return {x:corner-turnR*cos(t/turnR),z:startZ+corner-turnR*sin(t/turnR)}
}
export function exitPath(t,dir=1){
 if(dir<0){const p=exitPath(t);return {...p,z:p.z+startZ-endZ}}
 if(t<0)return boulevard(span-corner+t,near)
 if(t>quarter)return {x:near,z:endZ-corner-(t-quarter)}
 return {x:corner-turnR*sin(t/turnR),z:endZ-corner+turnR*cos(t/turnR)}
}
export function turnDistance(e,entry,dir=1){
 if(!entry&&dir<0)return turnDistance({x:e.x,z:e.z-startZ+endZ},false,1)
 if(entry){
  if(e.z>startZ+corner)return startZ+corner-e.z
  if(e.x>corner)return quarter+e.x-corner
  return turnR*Math.atan2(startZ+corner-e.z,corner-e.x)
 }
 if(e.x>corner)return corner-e.x
 if(e.z<endZ-corner)return quarter+endZ-corner-e.z
 return turnR*Math.atan2(corner-e.x,e.z-endZ+corner)
}

