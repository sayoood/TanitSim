// The physical lamp stays on briefly as the braking demand clears. The
// semantic label, lens and new road lighting share this state.
export const brakeLights=a=>a.lamps>0||!!a.brake
export function rearIntensity(a,w){
 const modern=w.rearOptics===true&&w.coachwork===true&&w.fittedTrim===true&&a.kind==='car'
 return (modern?brakeLights(a):a.brake)?2:.47
}

// Keep every braking or gap restriction from the original controller.
// Only the onset of positive acceleration is rate limited. A standing
// start begins with zero tractive acceleration, even after hard braking.
export function accelerate(sim,a,target,dt){
 if(!sim.cfg.smoothTraffic)return target
 const bus=a.kind==='bus',truck=a.kind==='truck',bike=a.kind==='cyclist'
 const variation=((a.id*73+sim.cfg.seed)%17)/16
 const rate=(bus?1.86:truck?2.54:bike?5.84:4.83)*(1+variation*.35)
 const requested=Math.max(0,(target-a.v)/dt)
 const prior=a.v>0?(a.driveAcc??0):0
 a.driveAcc=Math.min(requested,prior+rate*dt)
 return Math.min(target,a.v+a.driveAcc*dt)
}
// Record the change at the physics clock. A short lamp release hold
// prevents flicker as a vehicle creeps forward in a stop-start queue.
export function response(sim,a,speed,heading,dt){
 if(!sim.cfg.smoothTraffic)return
 if(a.born===sim.tick){speed=a.v;heading=a.h;a.driveAcc=0;a.lamps=0}
 const turn=a.h-heading
 a.yawRate=Math.atan2(Math.sin(turn),Math.cos(turn))/dt
 a.longAcc=(a.v-speed)/dt
 if(a.longAcc<=0)a.driveAcc=0
 if(a.kind==='cyclist'){
  const distance=(speed+a.v)*dt/2
  a.pedal=(a.pedal??0)+distance*1.68
  const effort=Math.min(1,Math.max(0,(a.longAcc+.8)*.6))*Math.min(1,a.v/1.6)
  a.lean=(a.lean??0)*.86+.14*Math.sin(a.pedal)*.042*effort
 }else{
  a.lamps=a.brake?9:Math.max(0,(a.lamps??0)-1)
 }
}
