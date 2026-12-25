// Signed velocities are along the deck. Gravity acts even in Drive, Reverse
// or at zero pedal. Friction limits tire force, never the gravity term.
import {driveGain,rollingLoss} from './progress.js'
const {abs,sin,cos,hypot,min,max,sign}=Math
export const gravity=9.80665
export const slopeForce=p=>-gravity*sin(p.grade)
export function gradeStep(e,throttle,brake,config,curvature,dt){
 const p=e.parking,v=e.v,normal=cos(p.grade)*cos(p.bank)
 const drag=-v*abs(v)*.00115
 const free=v+dt*(slopeForce(p)+drag)
 const motor=dt*e.gear*throttle*driveGain
 const coast=rollingLoss*normal*(config.rolling==='smooth'?Math.tanh(4*abs(v)):1)
 const applied=free+motor
 const target=sign(applied)*max(0,abs(applied)-dt*(9.5*brake+coast))
 const peak=max(abs(v),abs(target))
 const demand=hypot((target-free)/dt,peak*peak*curvature)
 const scale=config.friction&&demand?min(1,config.friction*normal*gravity/demand):1
 const speed=scale===1?target:free+(target-free)*scale
 return {speed:speed===0?0:speed,scale}
}
export function trackGrade(e,speed,cfg){
 const drag=e.v*abs(e.v)*.00115
 const coast=rollingLoss*cos(e.parking.grade)*(cfg.rolling==='smooth'?Math.tanh(4*abs(e.v)):1)
 const a=3.8*(speed-e.v)-slopeForce(e.parking)+drag+coast
 return {throttle:min(.72,max(0,a/driveGain)),brake:min(1,max(0,-a/9.5))}
}
