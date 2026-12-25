// Lane numbers increase from the centre line towards the right shoulder.
// These are simulator lane targets, independent of the four C1 commands.
import {direction,divider,span,progress,spread} from './promenade.js'
import {shortArm} from './side-streets.js'
import {width,motorway,zones,at} from './sim.js'
export function laneGuide(e){
 if(!e||e.parking||e.gear<0||e.route&&e.route.status!=='driving')return null
 const s=e.s
 let n=1,goal=1,across=e.d,reason='Single lane',turn=false
 if(e.u!=null&&!e.enter&&!e.leaving){
  const dir=direction(e),ahead=span-progress(e,dir)
  across=e.lateral*dir-divider(e.u)
  n=spread(e.u)>.86?3:2
  goal=2
  turn=ahead<105
  reason=turn?'Right turn':n===3?'Through lane':'Promenade'
 }else if(e.enter||e.route?.toEntry!=null){
  if(e.x>7.6)return null
  n=2;goal=2;reason='Market turn';turn=true
 }else if(e.spur||s>430&&s<602){
  const arm=e.route?.arm??e.route?.exitArm
  if(arm&&(e.route.toCircle!=null||e.route.toExit>3))reason=['','First exit','Second exit','Third exit'][arm]
  if(e.spur)across=1.85+e.spur.d
 }else if(e.leaving||shortArm(e)!=null&&Math.abs(e.x)>9)return null
 else{
  const side=Math.cos(e.h-at(s).h)<0?-1:1
  across*=side
  const works=side>0&&s>214&&s<415
  n=width(s)>=7.08&&!(works&&s>=298)?2:1
  if(works)reason='Roadworks'
  else if(n===2){
   const merge=side>0&&motorway(s)&&zones[4].s-90-s<181
   reason=merge?'Lane ends':'Through lanes'
   if(!merge)goal=null
  }
 }
 if(!Number.isFinite(across))return null
 const lane=across>0&&across<3.7*n+.28?Math.min(n,Math.floor(across/3.7)+1):0
 const names=['','Left','Right']
 const text=n===1?reason:goal==null?'Either lane':(n===3?'Middle':names[goal])+' lane'
 return {lanes:n,current:lane,target:goal,turn,reason,text}
}
