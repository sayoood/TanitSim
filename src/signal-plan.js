// Where the traffic signals of the second world stand, how long a phase lasts and
// what must not stand in their way. Pure geometry: the simulation, the workers of
// Replay and RL Lab and the tests load it, so nothing here may import three.
// The 3D part is signals112.js.
import {crossSection,drivable} from './net.js'
import {edges} from './decor.js'
import {signal} from './traffic.js'
const {sin,cos,abs,min,max,hypot,PI,atan2,round}=Math
const wrap=a=>{while(a>PI)a-=2*PI;while(a<-PI)a+=2*PI;return a}
const dist=(r,end,s)=>end==='end'?r.length-s:s
const station=(r,end,d)=>end==='end'?r.length-d:d
// Lane centres (signed t) of the lanes that carry traffic on one side of a road.
const lanes=(r,s,side)=>crossSection(r,max(.01,min(r.length-.01,s))).rows.filter(q=>q.lane.id*side>0&&drivable.has(q.lane.type)&&q.w>1.2).map(q=>(q.t0+q.t1)/2).sort((a,b)=>abs(a)-abs(b))
// ------------------------------------------------------------------- plan
// One record per signalised arm. Positions are world x, y, z. Facing
// vectors point from the head towards the viewer.
export function signalPlan(net){
 const plan=[]
 for(const j of net.junctions){
  if(!j.program||!j.shape)continue
  const arms=j.shape.arms
  for(const a of arms){
   const r=a.road,end=a.end,o=r.signals?.find(q=>q.dynamic&&String(q.junction)===String(j.id)&&(q.orientation==='+')===(end==='end'));if(!o)continue
   const side=end==='end'?-1:1,h=net.pose(r,o.s).h+(end==='end'?0:PI),fwd=[sin(h),-cos(h)],right=[cos(h),sin(h)],face=[-fwd[0],-fwd[1]]
   const arm=j.armOf.get(r.id+':'+end),country=r.district==='us'?'us':r.district==='cn'?'cn':r.district==='de'?'de':'ring'
   const stop=r.objects.find(q=>q.type==='roadMark'&&String(q.id).startsWith('l'+j.id+'-')&&dist(r,end,q.s)<14),d0=stop?dist(r,end,stop.s):1.4
   const walk=r.objects.find(q=>q.type==='crosswalk'&&dist(r,end,q.s)<12),dw=walk?dist(r,end,walk.s):null
   const rec={j,arm,road:r,end,country,h,face,poles:[],bars:[],heads:[],peds:[],buttons:[],counts:[],solids:[]}
   const at=(road,d,end2,t)=>{const s=station(road,end2,d),p=net.pose(road,s,t);return {x:p.x,y:p.y,z:p.z,s,t,road}}
   const pole=(p,top,kind,rad=.09)=>{rec.poles.push({x:p.x,y:p.y,z:p.z,top,kind,rad});rec.solids.push({x:p.x,z:p.z,r:rad+.12,road:p.road,s:p.s,t:p.t,kind})}
   // ---- far side: the mast stands at the right-hand corner behind the
   // crosswalk of the opposite exit, its arm reaches over the exit lanes.
   const ahead=arms.filter(b=>b!==a).map(b=>[b,abs(wrap(b.h-h))]).filter(q=>q[1]<.6).sort((p,q)=>p[1]-q[1])[0]?.[0]
   const here=lanes(r,o.s,side),e=edges(r,o.s,side),kerbPole=side*(e.kerb+.55)
   const head=(p,dy,kind,extra={})=>rec.heads.push({x:p.x+face[0]*(extra.back??.3),y:p.y+dy,z:p.z+face[1]*(extra.back??.3),face,kind:kind==='ring'?'us':kind,...extra})
   const mastOver=(p0,p1s,top,armY,kind)=>{
    // p0: pole foot; p1s: head positions (world) under the arm
    pole(p0,top,'mast',.14)
    const far=p1s.reduce((m,q)=>hypot(q.x-p0.x,q.z-p0.z)>hypot(m.x-p0.x,m.z-p0.z)?q:m,p1s[0])
    rec.bars.push({a:[p0.x,p0.y+armY-.25,p0.z],b:[far.x,far.y+armY,far.z],r0:.1,r1:.055,mast:true})
    rec.bars.push({a:[p0.x,p0.y+armY-1.3,p0.z],b:[(p0.x*.35+far.x*.65),far.y+armY-.1,(p0.z*.35+far.z*.65)],r0:.04,r1:.03})
   }
   if(country!=='de'&&ahead){
    const side2=ahead.end==='start'?-1:1,r2=ahead.road,cw2=r2.objects.find(q=>q.type==='crosswalk'&&dist(r2,ahead.end,q.s)<12)
    const d2=(cw2?dist(r2,ahead.end,cw2.s)+1.7:3)+2.2,s2=station(r2,ahead.end,d2),e2=edges(r2,s2,side2)
    const foot=at(r2,d2,ahead.end,side2*(e2.kerb+.9)),ls=lanes(r2,s2,side2).slice(0,4)
    const hs=ls.map(t=>at(r2,d2,ahead.end,t))
    if(hs.length){
     const armY=6.35
     mastOver(foot,hs,armY+.35,armY)
     for(const p of hs)head({x:p.x,y:p.y,z:p.z},armY-.82,country==='cn'?'cn':country==='us'?'us':'de',{back:0,arm:true,far:true,lens:country==='cn'?.19:.135})
     if(country==='cn'){const p=hs[0],rt=[face[1],-face[0]];rec.counts.push({x:p.x+rt[0]*1.05,y:p.y+armY-.82,z:p.z+rt[1]*1.05,face})}
     rec.mast={x:foot.x,z:foot.z}
    }
   }else if(country!=='de'){
    // No exit straight ahead: stand beside the road, the heads hang on a short arm.
    const p=at(r,d0+1.6,end,kerbPole)
    pole(p,6.4,'mast',.13);rec.bars.push({a:[p.x,p.y+6.0,p.z],b:[p.x-right[0]*1.6,p.y+6.0,p.z-right[1]*1.6],r0:.07,r1:.05})
    head({x:p.x-right[0]*1.6,y:p.y,z:p.z-right[1]*1.6},5.2,country,{back:0,arm:true,lens:.135})
   }
   // ---- near side pole on the right with a head at eye level
   const near=at(r,d0+1.4,end,kerbPole)
   if(country==='de'&&here.length>=2){
    // Whip mast: the arm carries a head above each lane.
    pole(near,6.2,'mast',.12)
    const hs=here.slice(0,3).map(t=>at(r,d0+1.4,end,t))
    rec.bars.push({a:[near.x,near.y+5.9,near.z],b:[hs.at(-1).x,hs.at(-1).y+6.05,hs.at(-1).z],r0:.085,r1:.05,mast:true})
    for(const p of hs)head(p,5.2,'de',{back:0,arm:true,lens:.135})
    head(near,3.0,'de',{back:.3,lens:.135,pole:true})
   }else{
    pole(near,4.0,'pole',.07)
    head(near,3.05,country==='cn'?'cn':country==='us'?'us':'de',{back:.3,lens:.135,pole:true})
   }
   // ---- pedestrian signals and buttons at both ends of the crosswalk
   if(dw!=null){
    for(const sd of [side,-side]){
     const ee=sd===side?e:edges(r,o.s,-side),p=at(r,dw+1.7+.8,end,sd*(ee.kerb+.5)),toward=sd===side?[-right[0],-right[1]]:[right[0],right[1]]
     pole(p,2.9,'pole',.045)
     rec.peds.push({x:p.x+toward[0]*.14,y:p.y+2.35,z:p.z+toward[1]*.14,face:toward,kind:country==='us'?'usPed':'dePed'})
     rec.buttons.push({x:p.x+face[0]*.07,y:p.y+1.1,z:p.z+face[1]*.07,face})
    }
   }
   plan.push(rec)
  }
 }
 return plan
}
// Seconds until the state of this arm changes, as the countdown shows it.
export function remaining(j,arm,time){
 const p=j.program,t=((time+p.shift)%p.cycle+p.cycle)%p.cycle,r=p.rows.find(q=>q.arm===arm);if(!r)return 0
 if(t>=r.from&&t<r.to)return Math.ceil(r.to-t)
 if(t>=r.to&&t<r.to+p.amber)return Math.ceil(r.to+p.amber-t)
 return Math.min(99,Math.ceil(((r.from-t)%p.cycle+p.cycle)%p.cycle))
}

// ------------------------------------------------------------ sight lines
// Lines from 5 to 60 m before a signal head or a sign up to it. Trees and
// lamps closer than r to such a line are removed.
export function sightLines(net){
 const segs=[],plan=signalPlan(net)
 const add=(a,b,r)=>segs.push([a.x,a.z,b.x,b.z,r])
 for(const rec of plan){
  const r=rec.road,end=rec.end,side=end==='end'?-1:1
  for(const d of [7+5,7+60])if(d<r.length){const A=net.pose(r,station(r,end,d),side*1.8);for(const h of rec.heads)add(A,h,1.6)}
  for(const p of rec.solids)segs.push([p.x,p.z,p.x,p.z,2.4])
 }
 for(const r of net.roads){
  if(r.junction!=='-1')continue
  for(const s of r.signals){
   if(s.dynamic)continue
   const plus=s.orientation==='+',P=net.pose(r,s.s,s.t)
   for(const d of [5,60]){const sa=plus?s.s-d:s.s+d;if(sa<0||sa>r.length)continue;add(net.pose(r,sa,(plus?-1:1)*1.8),P,.55)}
  }
 }
 return segs
}
const near=(g,x,z,r)=>{const [ax,az,bx,bz,rr]=g,dx=bx-ax,dz=bz-az,l=dx*dx+dz*dz,t=l?Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/l)):0;return Math.hypot(x-ax-t*dx,z-az-t*dz)<rr+r}
export function clearSight(w){
 const segs=sightLines(w.net),bad=(x,z,r)=>segs.some(g=>near(g,x,z,r))
 const gone=new Set(),keepT=w.trees.filter(t=>{if(t.kind==='fir'||!bad(t.x,t.z,0)){return true}gone.add(t.x+','+t.z);return false}),keepL=w.lamps.filter(l=>{if(!bad(l.x,l.z,0))return true;gone.add(l.x+','+l.z);return false})
 w.trees.length=0;w.trees.push(...keepT);w.lamps.length=0;w.lamps.push(...keepL)
 for(let i=w.solids.length-1;i>=0;i--){const b=w.solids[i];if((b.kind==='tree'||b.kind==='pole')&&gone.has(b.x+','+b.z))w.solids.splice(i,1)}
 return gone.size
}
