import {variant,rearOffset} from './catalog.js'
import {axles} from './axles.js'
import {spacing,capacity} from './imprints.js'

const {min,max,sin,cos,hypot}=Math
const saturate=x=>min(1,max(0,x))
export const lifeTicks=78
export const maxPackets=capacity*(lifeTicks/2+1)*2
// Sample at a fixed 30 Hz inside each measured 10 Hz axle segment. The last
// partial segment ends at the current vehicle pose, also available on seek.
export function sprayPackets(s,w,emit){
 if(w.tyreSpray!==true||w.roadWeather!==true||!s.snowTracks?.length)return 0
 const snow=w.snow>w.rain
 const wet=saturate(snow?w.snow:w.rain)
 if(!(wet>.03))return 0
 const start=s.tick-lifeTicks,list=s.snowTracks
 const fleet=new Map([[-1,s.ego]])
 for(const c of s.cars)if(!c.elevated&&['car','truck','bus'].includes(c.kind))fleet.set(c.trackId??c.id,c)
 let previous,prior,n=0
 for(let j=0;j<=list.length;j++){
  const row=list[j],tick=row?.tick??s.tick
  if(tick<start-spacing||tick>s.tick)continue
  if(!row&&(!previous||prior===tick))break
  let next=new Map()
  const records=row?row.tracks:previous.values()
  for(const entry of records){
   const id=row?entry[0]:entry.id
   const c=fleet.get(id)
   if(!c||Number.isFinite(c.born)&&c.born>tick)continue
   const old=previous?.get(id)
   const heavy=c.kind==='truck'||c.kind==='bus'
   const g=id!==-1&&c.kind==='car'?axles[variant('car',c.id)]:null
   const base=heavy?(c.kind==='truck'?1.775:3.02):rearOffset(c)
   const axle=g?.rear??base
   const h=row?entry[3]*.001:c.h
   const x=row?entry[1]*.01-(axle-base)*sin(h):c.x-axle*sin(h)
   const z=row?entry[2]*.01+(axle-base)*cos(h):c.z+axle*cos(h)
   next.set(id,{id,x,z,h})
   if(!old||tick<=prior||tick-prior>spacing)continue
   const dx=x-old.x,dz=z-old.z
   const dt=(tick-prior)/60,yaw=Math.atan2(sin(h-old.h),cos(h-old.h))
   const speed=hypot(dx,dz)/dt
   if(speed<=2.4||speed>56||Math.abs(yaw)>.35||c.born>prior)continue
   const distance=hypot(x-s.ego.x,z-s.ego.z)
   if(distance>67)continue
   const fwd=dx*sin(old.h+.5*yaw)-dz*cos(old.h+.5*yaw)
   if(fwd<speed*dt*.75)continue
   const f=saturate((speed-2.4)/6)
   const scale=f*f*(3-2*f)*wet*wet*(heavy?1.32:1)*saturate((67-distance)/14)
   for(let birth=prior+2;birth<=tick;birth+=2){
    if(birth<=start)continue
    const a=(birth-prior)/(tick-prior),angle=old.h+a*yaw
    const sn=sin(angle),cs=cos(angle)
    for(const side of [-1,1]){
     // The ego uses the recorded tread band (27.5 mm outboard of the
     // Q4 rear hub). Fitted traffic meshes have individual rear offsets.
     const offset=g?(side<0?g.left:g.right):side*(heavy?.98:.81)
     const wx=old.x+dx*a+cs*offset,wz=old.z+dz*a+sn*offset
     // The same wheel and birth tick use the same release noise in
     // every view. No wall clock, draw order or PRNG cursor is involved.
     let seed=(Math.imul(id,1597334677)^Math.imul(birth,3812015801)^side)>>>0
     seed=Math.imul(seed^(seed>>>16),2246822507)>>>0
     seed=Math.imul(seed^(seed>>>13),3266489909)>>>0
     emit(wx,wz,sn,cs,side,speed,scale,(s.tick-birth)/60,seed,snow,id)
     n++
    }
   }
  }
  prior=tick;previous=next
 }
 return n
}
