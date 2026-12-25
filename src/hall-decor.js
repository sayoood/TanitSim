// What stands around and in the hall of TanitRLGym: walls and rows that cars can hit, forecourt, parking, lamps, trees.
// Plain data for the collision list, the maps and the pictures. No three.js.
import {boxes,CX,CY,FLOOR,W,D,Z0,Z1,GATE_B,info} from './hall-plan.js'
const {floor}=Math
function rng(seed){let a=seed|0;return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}
export function gymDecor({net,at,solid,lamps,props,slots,trees,floors,areas,land}){
 const R=rng(113),o=net.origin
 const hall=(x,z)=>at(CX+x,CY-z)                       // hall axes to world
 for(const [x,z,w,l,height,kind] of boxes()){
  const p=hall(x,z);solid({x:p.x,z:p.z,h:0,w,l,y:FLOOR-.3,height:height+.3,kind,event:kind==='robots'?'Robot place contact':'Building contact'})
 }
 // forecourt of asphalt, floor of the hall
 const f0=at(CX-52,935+34),f1=at(CX+52,895)
 floors.push({x0:f0.x,x1:f1.x,z0:f0.z,z1:f1.z,y:FLOOR-.04,type:'asphalt',kind:'forecourt'})
 const h0=hall(-W/2,Z0),h1=hall(W/2,Z1)
 floors.push({x0:h0.x,x1:h1.x,z0:h0.z,z1:h1.z,y:FLOOR-.02,type:'concrete',kind:'hall'})
 // parking: cars nose to the hall. West of the way in, east of the way out.
 const row=(x0,x1,y,n)=>{for(let k=0;k<n;k++){const x=x0+(x1-x0)*(k+.5)/n,p=at(x,y);slots.push({i:slots.length,x:p.x,z:p.z,y:FLOOR,h:0,w:2.6,l:5.2,parallel:false,car:R()<.55?'car':null,lane:null,m:0,road:'g3'})}}
 row(CX-50,CX-9,950,15);row(CX-50,CX-9,958,15);row(CX+32,CX+50,958,7)
 // chargers in front of a part of the bays
 const chargers=[]
 for(let x=CX-48;x<CX-10;x+=5.4){const p=at(x,953.7);chargers.push([p.x,p.z])}
 for(const [x,z] of chargers)solid({x,z,h:0,w:.5,l:.4,y:FLOOR,height:1.7,kind:'pump',event:'Charger contact'})
 // lamps along the access road and at the corners of the forecourt
 const lampAt=(x,y,side)=>{const p=at(x,y);lamps.push({x:p.x,z:p.z,y:FLOOR,h:side>0?Math.PI/2:-Math.PI/2,style:'ncap',high:9});solid({x:p.x,z:p.z,r:.12,y:FLOOR,height:6,kind:'pole',event:'Lamp post contact'})}
 for(const y of [908,926]){lampAt(CX-7.5,y,1);lampAt(CX+7.5,y,-1)}
 for(const x of [CX-40,CX-22,CX+34,CX+50])lampAt(x,946,x<CX?1:-1)
 lampAt(CX-32,972,1);lampAt(CX+36,972,-1)
 // planting at the borders and beside the road
 for(const [x,y] of [[CX-58,905],[CX-58,935],[CX-58,965],[CX+58,905],[CX+58,935],[CX+58,965],[CX-21,912],[CX+21,912],[CX-21,926],[CX+21,926]]){
  const p=at(x+(R()-.5)*3,y+(R()-.5)*3);if(net.locate(p.x,p.z))continue
  trees.push({x:p.x,z:p.z,y:FLOOR-.1,kind:'leaf',size:.55+R()*.25,seed:floor(R()*999)});solid({x:p.x,z:p.z,r:.22,y:FLOOR-.5,height:6,kind:'tree',event:'Tree contact'})
 }
 // trees in the kerbed beds
 for(const sx of [-1,1])for(const [z,x0,x1] of [[64,12,48],[76,14,46],[88,12,48],[100,16,44]])for(let x=x0+3;x<x1-1;x+=6){const p=hall(sx*x,z+1);trees.push({x:p.x,z:p.z,y:FLOOR-.1,kind:'leaf',size:.42+R()*.2,seed:floor(R()*999)})}
 {const p=hall(-13,Z1+36);solid({x:p.x,z:p.z,h:0,w:2.4,l:.7,y:FLOOR,height:8.5,kind:'pole',event:'Sign contact'})}
 const c=hall(0,0)
 props.push({kind:'gymhall',x:c.x,z:c.z,y:FLOOR,h:0,chargers})
 const q=at(CX,935);areas.push({kind:'forecourt',name:'gym',x:q.x,z:q.z})
 return {name:info.name,x:c.x,z:c.z,w:W,d:D,x0:h0.x,x1:h1.x,z0:h0.z,z1:h1.z,gate:[hall(0,Z1),hall(GATE_B,Z1)],stop:hall(0,-33)}
}
