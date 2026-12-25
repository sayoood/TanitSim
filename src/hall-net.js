// Roads of TanitRLGym. Added after all older roads, so their numbers, seeds and lanes stay as they were:
// Feldstraße is cut in two with the same curve, a T junction opens the way to the hall.
import {planPoint,polyAt,STEP,checkNet} from './net.js'
import {profiles as P} from './net-build.js'
import {FLOOR,FEED,COURT,LANE,SPEED_IN,SPEED_COURT,loopPlans} from './hall-plan.js'
const {PI,sin,cos,atan2,hypot}=Math
const wrap=a=>atan2(sin(a),cos(a))
export function gymRoads(b,feld){
 const g=feld.plan[0],L=feld.length,n0=Math.ceil(L/STEP)+1,d0=L/(n0-1)
 // the station of the old road that stands at the junction
 let sc=0;for(let s=0;s<L;s+=.25)if(planPoint(g,s).x>=FEED[0]){sc=s;break}
 const reach=9.5,m=Math.floor((sc-reach)/d0),s1=m*d0,s2=Math.ceil((sc+reach)/d0)*d0
 // first part: same polynomial, shorter range, the same metres at the same stations
 const k1=s1/L
 const q=feld.plan[0],first={...q,length:s1,bu:q.bu*k1,cu:q.cu*k1**2,du:q.du*k1**3,bv:q.bv*k1,cv:q.cv*k1**2,dv:q.dv*k1**3}
 // second part: the curve re-based at s2
 const p0=s2/L,k=1-p0,du1=q.bu+2*q.cu*p0+3*q.du*p0*p0,dv1=q.bv+2*q.cv*p0+3*q.dv*p0*p0,th=atan2(dv1,du1),C=cos(th),S=sin(th)
 const eu=[du1*k,(q.cu+3*q.du*p0)*k*k,q.du*k**3],ev=[dv1*k,(q.cv+3*q.dv*p0)*k*k,q.dv*k**3]
 const st=planPoint(g,s2),rot=(a,c2)=>[C*a[0]+S*c2[0],C*a[1]+S*c2[1],C*a[2]+S*c2[2]],rotv=(a,c2)=>[-S*a[0]+C*c2[0],-S*a[1]+C*c2[1],-S*a[2]+C*c2[2]]
 const [bu,cu,du]=rot(eu,ev),[bv,cv,dv]=rotv(eu,ev)
 const second={s:0,x:st.x,y:st.y,hdg:st.hdg,kind:'param',range:'normalized',au:0,bu,cu,du,av:0,bv,cv,dv,length:L-s2}
 const road2=structuredClone(feld);road2.id='g1';road2.length=L-s2;road2.plan=[second]
 const rebase=(list,at)=>{const out=[];for(const e of list){const end=list[list.indexOf(e)+1]?.s??Infinity;if(end<=at+1e-9)continue
  if(e.s<=at+1e-9){const u=at-e.s;out.push({s:0,a:e.a+u*(e.b+u*(e.c+u*e.d)),b:e.b+u*(2*e.c+3*u*e.d),c:e.c+3*u*e.d,d:e.d})}else out.push({...e,s:e.s-at})}return out}
 road2.elevation=rebase(feld.elevation,s2)
 // the old road ends before the junction
 feld.length=s1;feld.plan=[first];feld.cut=cutOf(g,m,n0-1,d0,1.75) // samples of traffic keep their old places on the westbound lane
 const e1=planPoint(first,s1),e2=planPoint(second,0)
 feld.end=[e1.x,e1.y,wrap(e1.hdg)];road2.start=[e2.x,e2.y,wrap(e2.hdg)]
 const oldEnd=feld.link.successor
 road2.link={successor:oldEnd}
 b.net.roads.push(road2);b.at.set('g1',road2)
 // the junction at the old end now belongs to the second part
 for(const j of b.net.junctions){
  if(!j.arms?.some(a=>a[0]===feld.id&&a[1]==='end'))continue
  for(const a of j.arms)if(a[0]===feld.id&&a[1]==='end')a[0]='g1'
  for(const c of j.connections)if(c.incoming===feld.id)c.incoming='g1'
 }
 for(const r of b.net.roads)for(const k of ['predecessor','successor'])if(r!==feld&&r.link?.[k]?.type==='road'&&r.link[k].id===feld.id&&r.link[k].contact==='end')r.link[k].id='g1'
 const z=polyAt(feld.elevation,s1),zc=z
 const T='town',oneWay=[[],[['driving',LANE,'none']],'none'],gp=loopPlans()
 const gym={profile:oneWay,district:'gym',type:T,elev:[[0,FLOOR,0]],offset:[{s:0,a:LANE/2,b:0,c:0,d:0}]}
 // the T junction: Feldstraße east and west, the access to the north
 const c=planPoint(g,sc),ya=c.y+9.3
 const access=b.road('Gym access',{id:'g2',start:[c.x,ya,PI/2],plan:[['L',COURT[1]-9-ya]],profile:P.rural({lane:3.5,edge:1}),speed:SPEED_COURT,type:T,district:'gym',elev:[[0,FLOOR,0]]})
 b.junction('Feldstraße T',[[feld,'end'],[road2,'start'],[access,'start']],{main:[0,1],district:'ring',signals:[[0],[1,2]],green:14})
 // forecourt and loop through the hall
 const gIn=b.road('Gym in',{id:'g3',...gp.inn,...gym,speed:SPEED_COURT/2}),gLoop=b.road('Gym loop',{id:'g4',...gp.loop,...gym,speed:SPEED_IN}),gOut=b.link('Gym out',gp.out.start,[...gp.out.end],{id:'g5',...gym,speed:SPEED_COURT})
 b.join(gIn,'end',gLoop,'start');b.join(gLoop,'end',gOut,'start')
 b.junction('Gym forecourt',[[access,'end'],[gIn,'start'],[gOut,'end']],{district:'gym',ban:[[2,1]]})
 return {feld,road2,access,gIn,gLoop,gOut,zc}
}
// Length of the lane polyline (offset t to the left) over the nodes i0..i1 of the old road
function cutOf(g,i0,i1,d,t){
 let n=0,p=null
 for(let i=i0;i<=i1;i++){const q=planPoint(g,Math.min(i*d,g.length)),x=q.x-t*sin(q.hdg),y=q.y+t*cos(q.hdg);if(p)n+=hypot(x-p[0],y-p[1]);p=[x,y]}
 return n
}
