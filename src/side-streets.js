import {tireAtCorner} from './market-contact.js'
import {egoSize} from './catalog.js'
import {cornerOutline} from './corner.js'
import {overlap} from './contact.js'

// Street lengths and the collision boundary have the same source. Only
// Central has a short east arm. The two other east arms join the Promenade.
export const endX=125.5,roadHalf=7.5
export const eastJoin=60.5
export const streetEnd=z=>z===-60?endX:eastJoin
const {abs,sin,cos}=Math
export function shortArm(p){
 if(p.u!=null||abs(p.x)<4.8)return null
 if(abs(p.z+60)<15)return -60
 if(p.x<0){
  if(abs(p.z+186)<15)return -186
  if(abs(p.z-92)<15)return 92
 }
 return null
}
// Each corner tile is convex. Extend its two straight edges through the
// bordering sidewalk. The curved part is identical to the rendered mesh.
// Parking starts 15 m from a junction centre. Allow for the long van.
const curb=cornerOutline().map(([x,z])=>[x===Math.fround(15.8)?endX+6:x,z===Math.fround(11.65)?22:z])
const bay=[[7.6,12.46],[15,12.46],[15,22],[7.6,22]]
export function armContact(p,z0){
 const x=abs(p.x),dz=p.z-z0,c=cos(p.h),s=sin(p.h)
 const [w,,l]=egoSize(p),u=w/2,v=l/2
 if(x+u*abs(c)+v*abs(s)>endX)return 'End of side street'
 if(abs(dz)+u*abs(s)+v*abs(c)<=roadHalf)return ''
 if(x+u*abs(c)+v*abs(s)<=7.6)return ''
 if(x>13)return 'Side street curb'
 const right=Math.sign(p.x),south=Math.sign(dz)
 const shell=[[-u,-v],[u,-v],[u,v],[-u,v]].map(([i,j])=>[x+right*(i*c-j*s),abs(dz)+south*(i*s+j*c)])
 if(right!==south)shell.reverse()
 if(overlap(shell,bay))return 'Parking lane'
 return overlap(shell,curb)?'Side street curb':''
}
export function armGuidance(p){
 const z=shortArm(p)
 if(z==null||abs(p.x)<9)return null
 const out=p.x*sin(p.h)>0
 const distance=Math.max(0,out?endX-abs(p.x)-egoSize(p)[2]/2:abs(p.x)-7.6)
 const next=out?'End of side street':'Central Boulevard'
 const text=out?(distance>31?'Street ends in '+Math.round(distance)+' m':'Turn back when clear'):'Return to boulevard'
 return {next,distance,command:out&&distance<=31?'unknown':'straight',text,limit:50}
}

// Apply the measured 151 mm clearance only on the rounded paving tile.
// Keep the full vehicle envelope at gates, parking, upright furniture,
// and the straight sidewalk beyond the edge of the profiled mesh.
const outerSidewalk=[[15.8,7.5],[endX+6,7.5],[endX+6,22],[15.8,22]]
const outerCorner=[[9.71,11.65],[15.8,11.65],[15.8,22],[9.71,22]]
const mast=[[9.768,10.702],[10.192,10.702],[10.192,11.118],[9.768,11.118]]
const crossMast=[[13.44,8.388],[13.62,8.388],[13.62,8.568],[13.44,8.568]]
export function armHit(p,z0,steer=0){
 const event=armContact(p,z0)
 const box=event?{event}:null
 const x=abs(p.x),dz=p.z-z0
 if(p.model!=='q4'||x<7||x>18.6||abs(dz)<4.8||abs(dz)>14.4||event&&event!=='Side street curb')return box
 const side=Math.sign(p.x),sign=Math.sign(dz)
 const [w,,l]=egoSize(p),s=sin(p.h),c=cos(p.h)
 const u=w/2,v=l/2
 const shell=[[-u,-v],[u,-v],[u,v],[-u,v]].map(([i,j])=>[x+side*(i*c-j*s),abs(dz)+sign*(i*s+j*c)])
 if(side!==sign)shell.reverse()
 if(overlap(shell,outerSidewalk)||overlap(shell,outerCorner))return {event:'Side street curb'}
 if((side===sign&&overlap(shell,mast))||(side!==sign&&z0!==-60&&overlap(shell,crossMast)))
  return {event:'Signal post',feature:'sign',part:'body'}
 const part=tireAtCorner(p,steer,{z0,sign,side})
 return part?{event:'Side street curb',part,feature:'curb'}:null
}
