import {variant} from './catalog.js'

// Metres in normalized body coordinates, +X right, -Z forward.
// Roll the average radius of each pair of axles. The scanned wagon's
// lower arc is flattened, so allow for its shoulder at the opening.
const spec=(front,rear,left,right,r,width,rim,spokes,split,alloy)=>({
 front,rear,left,right,r,width,rim,spokes,split,alloy,base:rear-front,arch:r+.033
})
export const axles={
 'realistic-modern-car':spec(-1.484,1.325,-.769,.757,.347,.249,.242,5,true,0xb7bdc3),
 'black-car':spec(-1.447,1.340,-.764,.755,.343,.253,.251,7,true,0x93999f),
 'luxury-station-wagon':spec(-1.556,1.329,-.779,.778,.335,.268,.239,5,true,0xc0c4c7),
 'cream-hatchback-car':spec(-1.193,1.379,-.754,.759,.332,.238,.214,9,false,0xb1b5b7),
 'brown-hatchback-car':spec(-1.186,1.350,-.721,.716,.326,.237,.213,6,true,0xb4b6bb),
 'white-delivery-van':spec(-1.707,1.570,-.758,.753,.320,.224,.205,7,false,0x9a9c9b)
}
export const restRoll=()=>[0,0,0,0,0]
export function validRoll(a){
 const p=a.roll
 return Array.isArray(p)&&p.length===5&&p.every(x=>Number.isFinite(x)&&Math.abs(x)<1e8)&&Math.abs(p[4])<=.61
}
// The final slot is a virtual centre steer angle. Turn inner and outer
// fronts to the same instantaneous centre, in the simulator's yaw convention.
export function steerAt(g,x,angle){
 const t=Math.tan(angle)
 return Math.atan2(g.base*t,g.base-x*t)
}
export function advanceRoll(c,x,z,h,dt,tick){
 if(c.kind!=='car')return
 const yaw=Math.atan2(Math.sin(c.h-h),Math.cos(c.h-h)),mid=h+.5*yaw
 const dx=c.x-x,dz=c.z-z
 if((tick!=null&&c.born===tick)||dx*dx+dz*dz>4||Math.abs(yaw)>.2){
  c.roll=restRoll()
  return
 }
 const a=c.roll??=restRoll()
 const travel=dx*Math.sin(mid)-dz*Math.cos(mid)
 // At rest never turn a pose correction into an extra wheel revolution.
 if(Math.abs(travel)<1e-6)return
 const g=axles[variant('car',c.id)],k=Math.sign(travel)
 const l=travel-g.left*yaw,r=travel-g.right*yaw
 a[0]+=k*Math.hypot(l,g.base*yaw)
 a[1]+=k*Math.hypot(r,g.base*yaw)
 a[2]+=l
 a[3]+=r
 const target=Math.max(-.61,Math.min(.61,Math.atan(g.base*yaw/travel)))
 a[4]+=Math.max(-1.55*dt,Math.min(1.55*dt,target-a[4]))
}
