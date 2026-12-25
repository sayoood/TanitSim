// One complete out-and-back stroke. Speed changes are latched at park,
// including a request to stop part-way through a stroke.
export const amplitude=1.052
export const wiperModes=['auto','off','interval','low','high']
export function schedule(w){
 const wet=Math.max(w.rain??0,(w.snow??0)*.62)
 const setting=w.wipers||'auto'
 const mode=setting==='auto'?(wet<.035?'off':wet<.35?'interval':wet<.76?'low':'high'):setting
 if(mode==='high')return {stroke:53,dwell:1}
 if(mode==='low')return {stroke:79,dwell:5}
 if(mode==='interval')return {stroke:86,dwell:Math.round(198-119*wet)}
 return null
}
export function wipe(sim,w){
 const now=sim.tick
 let a=sim.wash
 if(a?.start!=null&&now>=a.start+a.stroke){
  a.lastEnd=a.start+a.stroke;a.lastStroke=a.stroke
  a.start=null
 }
 if(a?.start!=null)return
 const mode=schedule(w)
 if(!mode){
  if(a&&now-a.lastEnd>480)delete sim.wash
  return
 }
 if(!a)a=sim.wash={start:null,stroke:0,lastEnd:-600,lastStroke:0}
 if(now-a.lastEnd>=mode.dwell){a.stroke=mode.stroke;a.start=now}
}
export function bladeState(sim){
 const a=sim.wash
 const motion=a?.start!=null
 const phase=motion?Math.min(1,Math.max(0,(sim.tick-a.start)/a.stroke)):0
 const duration=motion?a.stroke/60:0
 const since=a?.lastStroke?(sim.tick-a.lastEnd)/60:120
 return {angle:amplitude*.5*(1-Math.cos(2*Math.PI*phase)),phase,duration,since,last:(a?.lastStroke??0)/60}
}
export function validateWash(f,previous){
 const a=f.wash,b=previous?.wash
 const fail=()=>{throw Error('Inconsistent windshield clock')}
 if(f.weather?.wipers!==undefined&&!wiperModes.includes(f.weather.wipers))fail()
 if(b&&f.tick-previous.tick<53){
  const active=b.start!=null,end=active?b.start+b.stroke:b.lastEnd
  if(active&&end>f.tick){
   if(a?.start!==b.start||a.stroke!==b.stroke||a.lastStroke!==b.lastStroke||a.lastEnd!==b.lastEnd)fail()
  }else if(a){
   const expired=!active&&f.tick-end>481&&a.lastEnd===-600
   if(!expired&&(a.lastEnd!==end||a.lastStroke!==(active?b.stroke:b.lastStroke))||a.start!=null&&a.start<=previous.tick)fail()
  }else if(f.tick-end<=480)fail()
 }
 if(a==null)return
 const legal=n=>[53,79,86].includes(n)
 if(!Number.isSafeInteger(a.lastEnd)||a.lastEnd>f.tick||!legal(a.stroke)||
  !(a.lastStroke===0?a.lastEnd===-600:legal(a.lastStroke)&&a.lastEnd>=a.lastStroke)||
  (a.start===null?a.lastStroke!==a.stroke:!Number.isSafeInteger(a.start)||a.start<0||a.start>f.tick||a.start<=a.lastEnd||f.tick>=a.start+a.stroke))fail()
}
// Height of the curved outer pane in the source model, before scene scaling.
export function heightOnGlass(x,z){
 return 1.14401+z*(.01581+z*(-.25628+z*(-.1314-z*.02554)))+
  x*(-.00002+z*(-.00285+z*(-.00743-.00374*z))+x*(-.019202+z*(.10367+.06704*z)+x*(-.00078-.00155*z-.03387*x)))
}
export function bladePoint(x,y,z,theta){
 const a=x+.68154,b=(z+1.42722)*1.03,s=Math.sin(theta),c=Math.cos(theta)
 const X=a*c-b*s-.68154,Z=(a*s+b*c)/1.03-1.42722
 const dy=heightOnGlass(X,Z)-heightOnGlass(x,z)
 return [X,y+dy,Z]
}
