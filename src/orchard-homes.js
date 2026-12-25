import {homeDimensions} from './village-house.js'
import {zc} from './round.js'

// The arched front door is offset on the two four-bay houses.
// Keep the public footway straight through the gate, then meet that door.
export function orchardPlot({x,z,site,scale,angle,f,path}){
 const style=[1,3,2,0][site],s=1+(scale-1.30)*.4,a=angle+Math.PI
 const {W,D,doorX}=homeDimensions(style)
 const co=Math.cos(a),si=Math.sin(a)
 const front=v=>({x:x+s*(doorX*co+v*si),z:z+s*(v*co-doorX*si)})
 const door=front(D/2),step=front(D/2+.63)
 const aprons=[]
 function connect(p,q,width,y){
  const dx=q.x-p.x,dz=q.z-p.z
  aprons.push({x:(p.x+q.x)/2,z:(p.z+q.z)/2,length:Math.hypot(dx,dz)+.11,angle:Math.atan2(dx,dz),width,y})
 }
 if(Math.abs(path)<157){
  const elbow={x:path,z:zc+f*10.48}
  connect({x:path,z:zc+f*4.22},elbow,3.24,-.058)
  connect(elbow,step,1.58,-.047)
 }
 return {style,s,a,width:s*W,depth:s*D,door,step,aprons}
}

export function installOrchard(homes,facade,put){
 const stats={houses:homes.length,styleCounts:[0,0,0,0],gates:0}
 for(const h of homes){
  const {style,s,a,width,depth,step,aprons}=orchardPlot(h)
  stats.styleCounts[style]++
  put('estate'+style,facade,h.x,-.05,h.z,s,s,s,a)
  put('box',h.garage,h.x,-.142,h.z,width+.12,.24,depth+.12,a)
  put('box',h.porch,step.x,-.052,step.z,1.98*s,.17,.586*s,a)
  for(const p of aprons)put('box',h.gravel,p.x,p.y,p.z,p.width,.092,p.length,p.angle)
  if(aprons.length)stats.gates++
 }
 return stats
}
