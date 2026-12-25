// Diagnostic for 5 Hz REFe plans. No route, pose, speed target or scene data.
const ramp=(x,lo,hi)=>Math.min(1,Math.max(0,(x-lo)/(hi-lo)))
export function curvatureSteer(path,ego,original,fuse=false){
 const {wheelbase_m:base,vx:v}=ego
 // A circular arc with yaw change h and chord length d has curvature
 // 2 sin(h / 2) / d. Use 1.0 through 1.6 s to reject single-step yaw noise.
 const angles=[]
 for(const [x,y,h] of path.slice(4,8)){
  const d=Math.hypot(x,y)
  if(x<=0||d<1.5||Math.abs(h)>Math.PI/2||!Number.isFinite(d+h))continue
  angles.push(-Math.atan2(2*base*Math.sin(h/2),d)/.57)
 }
 if(angles.length<4||v<=1.5)return original
 angles.sort((a,b)=>a-b)
 const mid=(angles[1]+angles[2])/2
 // The lateral term remains useful when the angular forecast shrinks.
 const trust=fuse ? .85*ramp(v,1.5,5.5):ramp(v,1.5,4)
 const gain=trust*ramp(Math.abs(mid),.06,.22)*(1-ramp(angles[2]-angles[1],.05,.2))
 return Math.min(.78,Math.max(-.78,original+gain*(mid-original)))
}

// Pure pursuit of independently observed markings. At slow speed the plan's
// yaw may vanish while the projected lane still requires a substantive turn.
export function paintSteer(lane,ego,steer){
 if(!lane||ego.vx<0)return steer
 const x=Math.min(10,6+Math.max(0,ego.vx)*.35)
 if(lane.near>x+3.5||lane.far<x||lane.n<7)return steer
 const y=lane.left_m+lane.slope*x
 const angle=-Math.atan2(2*ego.wheelbase_m*y,x*x+y*y)/.57
 const gain=.9*ramp(lane.n,6,11)
 return Math.max(-.78,Math.min(.78,steer+(angle-steer)*gain))
}

export function curveOptions(argv){
 const args=argv.filter(x=>x.startsWith('--curve108'))
 if(!args.length)return {}
 const experiment=args[0].slice('--curve108='.length)
 if(args.length!==1||!args[0].startsWith('--curve108=')||
   !['yaw','cue','both','fused','preview','paint','vision','mill'].includes(experiment)||
   argv.some(x=>['--orchard-107','--quick','--exit','--polyline','--temporal','--resume-106',
     '--continuous-106','--restart-106','--branch','--lateral','--heading'].includes(x)))
  throw Error('Choose a single --curve108 experiment')
 const paint=experiment==='paint'||experiment==='vision'||experiment==='mill'
 const extend=experiment==='preview'||experiment==='paint'||experiment==='mill'
 const fuse=experiment==='fused'||extend||paint
 return {experiment,paint,extend,fuse,useYaw:experiment!=='cue',cue:experiment==='yaw'?0:15}
}
