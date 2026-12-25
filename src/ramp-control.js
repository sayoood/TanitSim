// Analytic speed regulation for straight ramps. No privileged lookahead.
// Speed and acceleration are signed along the uphill/downhill tangent.
import {gravity} from './grade.js'
import {driveGain,rollingLoss} from './progress.js'
const {abs,min,max,cos,sin,sqrt}=Math
const clip=(v,l,h)=>min(h,max(l,v))
export function rampPedal(v,acc,grade,remaining,limit,smooth=false){
 const dt=1/60,jerk=3,comfort=1.65,decel=1.05,tau=.78
 if(remaining<=.025&&abs(v)<.00065)return -.35
 // v²/(2a) + tau*v estimates stopping distance with a gradual finish.
 const gap=max(0,remaining-.055)
 const safe=sqrt((decel*tau)**2+2*decel*gap)-decel*tau
 const target=min(safe,max(0,limit-.025))
 const request=clip(2.4*(target-v),-comfort,comfort)
 const a=clip(request,acc-jerk*dt,acc+jerk*dt)
 const coast=rollingLoss*cos(grade)*(smooth?Math.tanh(4*abs(v)):1)
 const push=a+gravity*sin(grade)+v*abs(v)*.00115+coast
 return clip(push/(push>=0?driveGain:9.5),-1,1)
}
