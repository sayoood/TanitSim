// Geometry shared by overhead road traffic and the visible deck.
// Station tangent points forward. The second local axis points backward.
import {variant} from './catalog.js'
// The steel is 2.124 m long at 2 m intervals. Include 23 mm clearance
// outside the 487 mm measured half-width of the median beam and bolts.
export const firstRail=656,railStep=2,beamLength=2.124,medianHalf=.51
export const railLast=end=>firstRail+railStep*(Math.ceil((end-firstRail)/railStep)-1)
export const crossings=[872,1570,2210]
export const deckY=7.21
export function anchor(p){
 const c=Math.cos(p.h),s=Math.sin(p.h)
 return (x,z)=>({x:p.x+x*c-z*s,z:p.z+x*s+z*c})
}
export function bridgeFleet(time,ego,cfg,at){
 const count=cfg.overhead??2,people=[]
 if(!count)return people
 for(const [k,s] of crossings.entries()){
  const p=at(s)
  if(Math.hypot(p.x-ego.x,p.z-ego.z)>360)continue
  const transform=anchor(p)
  for(const dir of [-1,1])for(let i=0;i<count;i++){
   const id=3000+k*12+(dir>0?6:0)+i
   const v=(14.17+1.24*k+dir*.87)*cfg.pace
   const total=i*196/count+v*time+17.735*k+(cfg.seed%31)+dir*19+37
   const lap=Math.floor(total/196)
   const d=(total-lap*196-98)*dir
   people.push({id,trackId:500000+id+lap*10000,variant:variant('car',id),kind:'car',s,d,
    ...transform(d,dir*2.016),h:p.h+dir*Math.PI/2,ground:deckY+.011,brake:false,v,elevated:true})
  }
 }
 return people
}
