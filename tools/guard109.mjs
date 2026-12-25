import {brakeStep} from '../src/signal-assist.js'
import {previewController} from './preview106.mjs'

// A veto on *added* throttle, never a collision avoidance system.
// Use the original C1 controls for unknown roads. Independently enforce
// the optional paired signal brake from the unmodified front JPEG.
export function patchReason({lane:l,patch:p}){
 if(!l||![l.n,l.near,l.far,l.slope,l.left_m,l.width_m].every(Number.isFinite)||l.n<8||l.near>8||l.far<11||Math.abs(l.slope)>.30||
    Math.abs(l.left_m)>.95||l.width_m<3.05||l.width_m>4.2)return 'markings'
 if(!p||![p.valid,p.mean,p.contrast,p.bright,p.dark,p.edges,p.chroma].every(v=>Number.isFinite(v)&&v>=0)||p.total!==5335||p.valid<p.total*.98||p.mean<38||p.contrast<3)return 'coverage'
 if(p.dark>8||p.bright>6||p.edges>6||p.chroma>6)return 'structure'
 return 'supported'
}

export function guardedPreview(front,allow=true){
 let prior=null,last=null,red=false,streak=0,burst=0,used=0
 const propose=previewController()
 return (raw,ego,tick,probe,command)=>{
  if(!Number.isSafeInteger(tick)||tick<0||(last!==null&&tick!==last+6))throw Error('Missing observation')
  const {plan,steer,brake,throttle}=raw
  if(!probe?.signal||!['red','amber','green','unknown'].includes(probe.signal.color))throw Error('Missing signal scan')
  const {trace,applied}=brakeStep(prior,probe.signal,ego.vx,front,{steer,throttle,brake})
  prior=trace.state;last=tick
  // Only release the extra-throttle veto on associated green observations.
  if(trace.color==='red'||trace.color==='amber')red=true
  if(trace.action==='release')red=false
  const proposed=propose(raw,ego,tick)
  let reason=patchReason(probe)
  if(red||trace.state.active||plan.cameraBrake?.state?.active)reason='signal'
  else if(command!=='straight')reason='junction'
  else if(!allow)reason='disabled'
  const supported=reason==='supported'
  streak=supported?Math.min(streak+1,4):0
  if(ego.vx>=2.5)used=0
  if(streak<4||brake>0||!proposed.applied||ego.vx>=2.5)burst=0
  if(supported){
   if(streak<4)reason='confirm'
   else if(brake>0)reason='braking'
   else if(!proposed.applied)reason='tracking'
   else if(!burst&&ego.vx>.4)reason='moving'
   else if(used>=30)reason='limit'
   else {reason='add';burst++;used++}
  }
  const add=reason==='add'
  return {applied:add,throttle:add?proposed.throttle:applied.throttle,brake:applied.brake,
   proposed:proposed.applied,run:proposed.run,reason,streak,burst,used,red,trace}
 }
}
