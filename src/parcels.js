// Vineyard banks in the local road frame. A parcel contains a bank, a
// headland, individual rows and one short dry-stone boundary where marked.
import {at,width,random} from './sim.js'
const {abs,min,max,sin,cos,hypot}=Math
const ease=t=>t<=0?0:t>=1?1:t*t*(3-2*t)
// side, starting and ending station, bank rise, row skew, outer verge, wall.
export const parcels=[
 [-1,2554,2671,4.2,-.37,5.5,0],[1,2591,2749,7.8,.33,4.3,1],
 [-1,2743,2856,6.6,.19,4,1],[1,2814,2942,4.3,-.4,6.2,0],
 [-1,2920,3055,10.1,.14,4.9,1],[1,3008,3178,8.5,-.35,4.35,1],
 [-1,3068,3154,4.5,-.49,6.2,0],[-1,3217,3334,6.9,.37,4.2,1],
 [1,3246,3390,3.8,.29,5.3,0],[-1,3399,3455,3.5,-.21,4.1,1]
].map(([side,a,b,rise,skew,base,wall],i)=>({id:i,side,a,b,rise,skew,base,wall:!!wall,pitch:2.08+(i%3)*.07}))
export function parcel(s,side,pad=0){
 if(s<2500||s>3480)return
 return parcels.find(p=>p.side===side&&s>=p.a-pad&&s<=p.b+pad)
}
export function ridge(s,d,side){
 const p=parcel(s,side,10)
 if(!p||d<1.6||d>37)return 0
 const f=ease((s-p.a+10)/24)*ease((p.b+10-s)/24)
 const u=ease((d-1.6)/26)
 const teeth=.117*sin(.19*s+.3*d)+.136*cos(.7*d+.084*s)
 const sill=p.wall?.51*ease((d-1.86)/1.53):0
 return f*(sill+u*(p.rise*(.955+.093*cos(.084*s+p.id))+teeth))*(1-ease((d-27)/10))
}
export function rowPoint(p,s,d){
 const t=s+(d-p.base)*p.skew
 return {...at(t,p.side*(width(t)+d)),s:t,d}
}
export function furrow(s,d,side){
 const p=parcel(s,side,4)
 if(!p)return [0,-5,0,0]
 const lo=p.a+6+max(0,-p.skew*21),hi=p.b-6-max(0,p.skew*21)
 const station=s-(d-p.base)*p.skew
 const field=ease((station-lo+2)/2)*ease((hi+2-station)/2)
 return [(station-lo)/p.pitch,d-p.base,field,p.wall?side*ease((s-p.a-5)/2)*ease((p.b-5-s)/2):0]
}
export function rows(){
 const out=[],rand=random(821654)
 for(const p of parcels){
  const lo=p.a+6+max(0,-p.skew*21),hi=p.b-6-max(0,p.skew*21)
  for(let s=lo,i=0;s<hi;s+=p.pitch,i++){
   if(i%27===15||i%27===16)continue
   const first=p.base+.16*sin(.16*s)+.06*rand(),last=25.3+.73*cos(.183*s)+rand()*.45
   // Walk along each row in world metres. Keep the same vine spacing
   // even on curves, where the normal fans out or converges.
   const sites=[]
   let d=first
   for(let j=0;d<=last;j++){
    const a=rowPoint(p,s,d),b=rowPoint(p,s,d+.32)
    sites.push({...a,heading:Math.atan2(b.x-a.x,b.z-a.z)})
    d+=(.87+.047*rand())*.32/hypot(b.x-a.x,b.z-a.z)
   }
   out.push({p,s,sites})
  }
 }
 return out
}
export const bends=[
 {s:2650,side:-1,signs:false},{s:2908,side:1,signs:true},
 {s:3100,side:1,signs:true},{s:3310,side:-1,signs:true}
]
export function delineators(){
 const marks=[]
 for(const bend of bends){
  for(let n=-5;n<=5;n++){
   const s=bend.s+n*12.7
   const arrow=bend.signs&&abs(n)<=2&&n%2===0
   const side=bend.side
   const d=width(s)+(arrow?1.27:1.034)
   const pos=at(s,side*d)
   // Outside of each bend. Sign face turns slightly toward the
   // approaching lane. Reverse traffic sees the opposite arrow.
   marks.push({s,side,arrow,d,point:pos})
  }
 }
 return marks
}
export const farmsteads={'-1':[2521,2707,2888,3186,3368],1:[2553,2781,2975,3212,3421]}
