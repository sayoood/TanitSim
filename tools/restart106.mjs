import {previewController} from './preview106.mjs'

// Offline test only. Reject early movement, braking and active camera holds.
// Allow at most one 100 ms pulse until the car drives away. No signal,
// pedestrian or occupancy data is inferred from a long-range trajectory.
export function restartController(){
 let used=false,quiet=0,last=null
 const preview=previewController()
 return (answer,ego,tick)=>{
  const {throttle,brake,plan}=answer
  const support=preview(answer,ego,tick)
  if(ego.vx>1)used=false
  if(last==null||tick!==last+6)quiet=0
  last=tick
  const still=ego.vx>=0&&ego.vx<.001&&throttle<.13/4.3&&brake===0&&
   !plan.cameraBrake?.state?.active&&plan.trajectory[4][0]<=0&&support.run>0
  quiet=still?quiet+1:0
  const applied=!used&&quiet>=12&&support.applied
  if(applied)used=true
  return {run:support.run,quiet,applied,throttle:applied?support.throttle:throttle,brake}
 }
}
