// An optional whole-vehicle acceleration bound for the rear-axle model.
// It limits commanded acceleration and curvature together. This does not
// estimate wheel slip, load transfer or the track's real surface friction.
const g=9.80665
export const validFriction=mu=>mu===undefined||mu===0||Number.isFinite(mu)&&mu>=.1&&mu<=1.2
export function availableGrip(v,free,curvature,mu,dt){
 if(!validFriction(mu)||!mu||!(dt>0))throw Error('Invalid tire grip configuration')
 const a=(free-v)/dt, budget=g*mu
 // Bound both end points of the step, including braking and reverse.
 const peak=Math.max(Math.abs(v),Math.abs(free))
 const requested=Math.hypot(a,peak*peak*curvature)
 const scale=requested>budget?budget/requested:1
 const speed=scale===1?free:v+(free-v)*scale
 return {speed,yaw:speed*curvature*scale,scale,requested}
}
