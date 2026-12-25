// Standalone diagnostic in simulation only. This estimator looks farther ahead
// after a persistent low-speed prediction. It has no obstacle or light sensor.
export function previewController(){
 let run=0,last=null
 return (result,ego,tick)=>{
  const {plan,throttle,brake}=result,v=ego.vx
  if(last==null||tick!==last+6)run=0
  last=tick
  const p=plan.trajectory,x=i=>p[i][0]
  const supported=v<2.5&&v>=0&&plan.ddc>.8&&plan.predicted_score>.6&&
   x(9)>.52&&x(14)>2&&x(19)>4.8&&x(14)>x(9)&&x(19)>x(14)&&
   Math.abs(p[9][1])<1.6&&x(7)>x(4)+.09&&brake<.08
  run=supported?run+1:0
  if(run<12)return {run,applied:false,throttle,brake}
  // Estimate progress from the predicted 1.0 to 1.8 s segment.
  const forward=(x(8)-x(4))/.8
  const desired=Math.min(2.5,forward)
  if(desired<=v||brake>.001)return {run,applied:false,throttle,brake}
  const signal=Math.min(.18,(.13+.00115*v*v+1.6*(desired-v))/4.3)
  return {run,applied:signal>throttle,throttle:Math.max(throttle,signal),brake}
 }
}
