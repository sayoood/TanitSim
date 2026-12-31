// Ways of the fleet in TaniWorld. A way is a list of points every half metre with everything a driver needs: place, body heading,
// travel heading, speed limit, lane for the others, junctions. Taxis use lanes, bots and humanoids use pavements and crossings.
import {pointOn} from './traffic.js'
import {onPath} from './ops-site.js'
const {max,min,abs,hypot,sqrt,atan,atan2,sin,cos,floor,ceil,PI,sign}=Math
export const wrap=a=>atan2(sin(a),cos(a)),STEP=.5
const smooth=u=>{u=max(0,min(1,u));return u*u*(3-2*u)}
// ------------------------------------------------------------ search with a heap
export function search(start,next,goal){ // next(id) gives [[id,cost]], returns {cost,list}
 const D=new Map([[start,0]]),P=new Map(),done=new Set(),H=[[0,start]]
 const push=e=>{let i=H.length;H.push(e);while(i>0){const p=i-1>>1;if(H[p][0]<=e[0])break;H[i]=H[p];i=p}H[i]=e}
 const pop=()=>{const top=H[0],e=H.pop();if(H.length){let i=0;for(;;){let c=2*i+1;if(c>=H.length)break;if(c+1<H.length&&H[c+1][0]<H[c][0])c++;if(e[0]<=H[c][0])break;H[i]=H[c];i=c}H[i]=e}return top}
 while(H.length){const [d,i]=pop();if(done.has(i))continue;done.add(i);if(i===goal){const list=[i];let k=i;while(P.has(k)){k=P.get(k);list.unshift(k)}return {cost:d,list}}for(const [q,c] of next(i)){const n=d+c;if(n<(D.get(q)??Infinity)){D.set(q,n);P.set(q,i);push([n,q])}}}
 return goal==null?D:null
}
// ------------------------------------------------------------ lanes
export function laneRoute(w,from,m,to,tm){
 const net=w.net,O=w.ops
 if(from===to&&tm>m+9)return {cost:tm-m,list:[from]}
 // The first lane counts from m on. The goal gets an own number, so that a round trip on the same lane works.
 const cost=l=>l.length+(l.turn&&l.turn!=='straight'?6:0)
 const next=i=>{const l=net.lanes[i==='start'?from:i];if(i==='goal')return [];const out=[];for(const q of O.follow(l))out.push([q.index===to?'goal':q.index,i==='start'?l.length-m+(q.index===to?tm:cost(q)):q.index===to?tm:cost(q)]);return out}
 const r=search('start',next,'goal');if(!r)return null
 r.list=r.list.map(i=>i==='start'?from:i==='goal'?to:i);return r
}
/** Points of a taxi way. from {lane,m,d} or {bay}, to {stop} or {bay}. */
export function taxiPath(w,from,to){
 const net=w.net,O=w.ops,R=5.6,pts=[] // x z y body lane m limit reverse
 const bay=b=>{const q=net.onLane(O.loop,b.x,b.z),m0=q.m-R,p=net.along(O.loop,m0),line=[],h0=p.h
  // quarter circle to the left, then straight into the bay
  const n=ceil(R*PI/2/STEP);for(let i=0;i<=n;i++){const a=i/n*PI/2,fx=sin(h0),fz=-cos(h0),lx=-cos(h0),lz=-sin(h0);line.push([p.x+fx*R*sin(a)+lx*R*(1-cos(a)),p.z+fz*R*sin(a)+lz*R*(1-cos(a)),p.y,h0-a])}
  const e=line.at(-1),L=hypot(b.x-e[0],b.z-e[1]),k=max(1,ceil(L/STEP));for(let i=1;i<=k;i++)line.push([e[0]+(b.x-e[0])*i/k,e[1]+(b.z-e[1])*i/k,p.y,h0-PI/2])
  return {m0,line}}
 let l0,m0,d0=0,target,tm,td=0,dock=null
 if(from.bay){const q=bay(from.bay);for(const p of [...q.line].reverse())pts.push([p[0],p[1],p[2],p[3],-1,0,1.15,1]);l0=O.loop.index;m0=q.m0}else{l0=from.lane;m0=from.m;d0=from.d??0}
 const cusp=pts.length?pts.length-1:-1
 if(to.bay){dock=bay(to.bay);target=O.loop.index;tm=dock.m0}else{target=to.stop.lane;tm=to.stop.m;td=to.stop.d}
 const route=laneRoute(w,l0,m0,target,tm);if(!route)return null
 const seq=[],gates=[],in0=abs(d0)>1.3?5.3:8,in1=abs(td)>1.3?5.3:8
 let done=0;const total=route.list.reduce((s,i,k)=>s+(k===route.list.length-1?tm:net.lanes[i].length)-(k===0?m0:0),0)
 route.list.forEach((i,k)=>{
  const l=net.lanes[i],a=k===0?m0:0,b=k===route.list.length-1?tm:l.length;if(k>0&&l.junction)gates.push({i:pts.length,via:i,stop:net.lanes[route.list[k-1]].stopBack??1});seq.push({i:pts.length,lane:i})
  const n=max(1,ceil((b-a)/STEP))
  for(let j=k===0?0:1;j<=n;j++){
   const m=a+(b-a)*j/n,s=done+m-a,off=u=>{const x=done+u-a;return d0*(1-smooth(x/in0))+td*smooth(1-(total-x)/in1)},d=off(m),slope=(off(m+.25)-off(m-.25))/.5,p=net.along(l,m,d)
   const lim=l.speed*(l.road.district==='ops'?1:.95),near=max(abs(d0)*(1-smooth(s/in0)),abs(td)*smooth(1-(total-s)/in1))
   pts.push([p.x,p.z,p.y,p.h+.35*atan(slope),i,m,near>.15?min(lim,2.6):lim,0])}
  done+=b-a})
 if(dock)for(const p of dock.line.slice(1))pts.push([p[0],p[1],p[2],p[3],-1,0,1.5,0])
 const P=finish(pts,{gates,seq,cusp,kind:'taxi',side:1.7,dec:1.35})
 // Zebra crossings on the way: a taxi waits before them, never on them (§ 26 StVO). front: last place of the front bumper.
 P.walks=crossings(O,P,pts);for(const g of gates){const S=P.S[g.i];for(const q of P.walks)if(q.s<S&&q.s>S-13)g.stop=max(g.stop,S-q.front)}
 return P
}
function crossings(O,P,pts){
 const F=O.foot,out=[],n=pts.length;let x0=1e9,x1=-1e9,z0=1e9,z1=-1e9;for(const p of pts){x0=min(x0,p[0]);x1=max(x1,p[0]);z0=min(z0,p[1]);z1=max(z1,p[1])}
 for(const e of F.edges){
  if(!e.cross)continue;const a=onPath(e,0),b=onPath(e,e.length);if(max(a.x,b.x)<x0-2||min(a.x,b.x)>x1+2||max(a.z,b.z)<z0-2||min(a.z,b.z)>z1+2)continue
  const dx=b.x-a.x,dz=b.z-a.z,L=hypot(dx,dz)||1;let was=null
  for(let i=0;i<n;i++){const p=pts[i],t=((p[0]-a.x)*dx+(p[1]-a.z)*dz)/L,d=((p[0]-a.x)*dz-(p[1]-a.z)*dx)/L
   if(was!=null&&was*d<=0&&t>-.5&&t<L+.5&&abs(was-d)<2){const s=P.S[i],w=(e.w??1.6)/2;if(!out.length||abs(out.at(-1).s-s)>1)out.push({s,front:s-w-.7,back:s+w+.4,lane:p[4]})}
   was=d}
 }
 return out.sort((a,b)=>a.s-b.s)
}
function finish(pts,o){
 const n=pts.length,F=()=>new Float64Array(n),P={n,X:F(),Z:F(),Y:F(),H:F(),T:F(),K:F(),V:F(),S:F(),M:F(),L:new Int32Array(n),R:new Uint8Array(n),...o}
 pts.forEach((p,i)=>{P.X[i]=p[0];P.Z[i]=p[1];P.Y[i]=p[2];P.H[i]=p[3];P.L[i]=p[4];P.M[i]=p[5];P.V[i]=p[6];P.R[i]=p[7];P.S[i]=i?P.S[i-1]+hypot(p[0]-pts[i-1][0],p[1]-pts[i-1][1]):0})
 for(let i=0;i<n;i++)P.T[i]=P.H[i]+(P.R[i]&&i<=(o.cusp??-1)?PI:0)
 for(let i=1;i<n;i++){P.H[i]=P.H[i-1]+wrap(P.H[i]-P.H[i-1]);P.T[i]=i-1===o.cusp?P.T[i]:P.T[i-1]+wrap(P.T[i]-P.T[i-1])}
 for(let i=0;i<n;i++){const a=max(0,i-3),b=min(n-1,i+3);if(o.cusp>=0&&a<=o.cusp&&b>o.cusp){P.K[i]=0;continue}P.K[i]=abs(P.T[b]-P.T[a])/max(.5,P.S[b]-P.S[a])}
 for(let i=0;i<n;i++)P.V[i]=min(P.V[i],sqrt(o.side/max(1e-4,P.K[i])))
 P.free=P.V.slice()
 P.V[n-1]=0;if(o.cusp>=0)P.V[o.cusp]=.12
 for(let i=n-2;i>=0;i--)P.V[i]=min(P.V[i],sqrt(P.V[i+1]**2+2*o.dec*(P.S[i+1]-P.S[i])))
 P.length=P.S[n-1];return P
}
/** Everything at the way length s. */
export function at(P,s,out={}){
 s=max(0,min(P.length,s));let i=out.i??0;if(i>=P.n-1||P.S[i]>s)i=0;while(i<P.n-2&&P.S[i+1]<s)i++
 const l=P.S[i+1]-P.S[i]||1,u=(s-P.S[i])/l;out.i=i
 out.x=P.X[i]+(P.X[i+1]-P.X[i])*u;out.z=P.Z[i]+(P.Z[i+1]-P.Z[i])*u;out.y=P.Y[i]+(P.Y[i+1]-P.Y[i])*u;out.h=P.H[i]+(P.H[i+1]-P.H[i])*u
 const jump=i===(P.cusp??-9);out.t=jump?P.T[i]:P.T[i]+(P.T[i+1]-P.T[i])*u;out.v=P.V[i]+(P.V[i+1]-P.V[i])*u;out.lane=P.L[i];out.m=P.M[i]+(P.L[i]===P.L[i+1]?(P.M[i+1]-P.M[i])*u:0);out.rev=P.R[i];out.k=P.K[i];out.pitch=atan((P.Y[i+1]-P.Y[i])/l);return out
}
// ------------------------------------------------------------ pavements
export function footRoute(F,from,fm,to,tm){
 const E=F.edges
 if(from===to)return {cost:abs(tm-fm),list:[{e:from,a:fm,b:tm}]}
 const A=E[from],B=E[to],next=i=>{
  if(i==='start')return [['n'+A.a,fm],['n'+A.b,A.length-fm]]
  const k=+i.slice(1),out=[];for(const e of F.nodes[k].links){const q=E[e];if(e===to)out.push(['goal'+(q.a===k?'a':'b'),q.a===k?tm:q.length-tm]);else out.push(['n'+(q.a===k?q.b:q.a),q.length+(q.cross?9:0)])}return out}
 let best=null;const D=new Map([['start',0]]),P=new Map(),done=new Set(),open=[[0,'start']]
 while(open.length){let b=0;for(let i=1;i<open.length;i++)if(open[i][0]<open[b][0])b=i;const [d,i]=open.splice(b,1)[0];if(done.has(i))continue;done.add(i);if(i.startsWith('goal')){best=[d,i];break}for(const [q,c] of next(i))if(d+c<(D.get(q)??1e9)){D.set(q,d+c);P.set(q,i);open.push([d+c,q])}}
 if(!best)return null
 const chain=[best[1]];while(P.has(chain[0]))chain.unshift(P.get(chain[0]))
 const list=[];let node=null
 chain.slice(1).forEach((q,i)=>{
  if(i===0){node=+q.slice(1)||0;if(q.startsWith('goal'))return;list.push({e:from,a:fm,b:A.a===node?0:A.length});return}
  if(q.startsWith('goal')){list.push({e:to,a:B.a===node&&q.endsWith('a')?0:B.length,b:tm});return}
  const k=+q.slice(1),e=F.nodes[node].links.filter(l=>l!==to||true).filter(l=>(E[l].a===node&&E[l].b===k)||(E[l].b===node&&E[l].a===k)).sort((x,y)=>E[x].length-E[y].length)[0];list.push({e,a:E[e].a===node?0:E[e].length,b:E[e].a===node?E[e].length:0});node=k})
 return {cost:best[0],list}
}
/** Points of a way on pavements. before / after: points of the yard in front of or behind the pavement. */
export function footPath(F,route,o={}){
 const pts=[],X=[],W=[];let cross=null;const zones=[]
 const put=(x,z,y,w,e)=>{const l=pts.at(-1);if(l&&hypot(l[0]-x,l[1]-z)<.08)return;pts.push([x,z,y,0,e,0,9,0]);W.push(w)}
 const line=(a,b,w)=>{const n=max(1,ceil(hypot(b[0]-a[0],b[1]-a[1])/STEP));for(let i=0;i<=n;i++)put(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n,a[2]+(b[2]-a[2])*i/n,w,-1)}
 const join=(p,w)=>{const l=pts.at(-1);if(l&&hypot(l[0]-p[0],l[1]-p[1])>STEP*1.5)line(l,p,w)}
 for(let i=1;i<(o.before?.length??0);i++)line(o.before[i-1],o.before[i],.12)
 for(const q of route.list){
  const e=F.edges[q.e],L=abs(q.b-q.a),n=max(1,ceil(L/STEP)),first=onPath(e,q.a),i0=pts.length
  join([first.x,first.z,first.y],.35)
  const start=pts.length
  for(let i=0;i<=n;i++){const m=q.a+(q.b-q.a)*i/n,p=onPath(e,m);let y=p.y;if(e.cross&&e.flat!=null){const c=e.curb??[1,1];y=e.flat+.012+.15*max(0,min(1,1-min(m-c[0],e.length-m-c[1])/.3))}put(p.x,p.z,y,(e.w??1)/2,q.e)}
  if(e.cross)zones.push({i0:max(0,start-1),i1:pts.length-1,e:q.e});void i0
 }
 if(o.after?.length){join(o.after[0],.3);for(let i=1;i<o.after.length;i++)line(o.after[i-1],o.after[i],.12)}
 if(pts.length<2)return null
 void X;void cross
 // Heading from the points, soft over 1.5 m so that corners are round
 for(let i=0;i<pts.length;i++){const a=max(0,i-2),b=min(pts.length-1,i+2);pts[i][3]=atan2(pts[b][0]-pts[a][0],pts[a][1]-pts[b][1])}
 const P=finish(pts,{gates:[],seq:[],cusp:-1,kind:'foot',side:1.1,dec:.8});P.W=Float64Array.from(W);P.zones=zones.map(z=>({...z,s0:P.S[z.i0],s1:P.S[z.i1]}));return P
}
// ------------------------------------------------------------ table of the service area
export function worldTown(w,area='de'){
 const O=w.ops,F=O.foot,inArea=r=>r==='de'||area==='all'&&r==='us'
 // taxi
 const depot={name:'Operation center',bay:O.bays[0],x:O.bays[0].x,z:O.bays[0].z,y:O.bays[0].y,region:'ops'},loop=O.loop.index
 const list=[depot,...O.stops.filter(s=>inArea(s.region)&&laneRoute(w,loop,30,s.lane,s.m)&&laneRoute(w,s.lane,s.m,loop,60)).map(s=>({...s,name:s.label}))]
 const node=s=>s.bay?[loop,60]:[s.lane,s.m]
 const dist=list.map((a,i)=>list.map((b,j)=>i===j?0:Math.round(laneRoute(w,...node(a),...node(b)).cost)))
 // Median of 500 measured trips in the world mode (seeds 121 to 125): start, stop and lights cost 38 s, then 10 m/s, and 14 s more in the yard.
 // The spread is large, because some trips meet every red light and a queue.
 const slow=(i,j)=>dist[i][j]/10+38+(list[i].bay||list[j].bay?14:0)
 const taxi={stops:list,dist,time:dist.map((r,i)=>r.map((d,j)=>d?slow(i,j):0)),depot:0,charge:0,spread:.48}
 // pavements: 20 places far from each other
 const own=F.edges.at(-1),reach=new Set([F.home]),st=[F.home];while(st.length){const n=st.pop();for(const e of F.nodes[n].links){const q=F.edges[e],b=q.a===n?q.b:q.a;if(!reach.has(b)){reach.add(b);st.push(b)}}}
 const all=F.stops.filter(s=>inArea(s.region)&&reach.has(F.edges[s.edge].a)),pick=[];let next=all[0];const N=min(20,all.length)
 while(next&&pick.length<N){pick.push(next);let best=-1;next=null;for(const s of all){if(pick.includes(s))continue;const d=min(...pick.map(p=>hypot(p.x-s.x,p.z-s.z)));if(d>best){best=d;next=s}}}
 const fd={name:'Operation center',edge:own.i,m:own.length,x:F.nodes[F.home].x,z:F.nodes[F.home].z,y:F.nodes[F.home].y,region:'ops',home:true},fl=[fd,...pick.map(s=>({...s,name:s.label}))]
 const fdist=fl.map((a,i)=>fl.map((b,j)=>i===j?0:Math.round(footRoute(F,a.edge,a.m,b.edge,b.m).cost)))
 return {name:'TaniWorld',taxi,foot:{stops:fl,dist:fdist,time:fdist.map(r=>r.map(d=>d?d/1.22+12:0)),depot:0,charge:0,pace:{bot:.82},spread:.14}}
}
/** The same as plain data: names, places, distances and seconds. */
export function tableOf(w){
 const t=worldTown(w),one=q=>({stops:q.stops.map(s=>({name:s.name,x:+s.x.toFixed(1),z:+s.z.toFixed(1),region:s.region})),dist:q.dist,time:q.time.map(r=>r.map(v=>+v.toFixed(1))),depot:q.depot,charge:q.charge,...(q.pace?{pace:q.pace}:{}),spread:q.spread})
 return {name:t.name,taxi:one(t.taxi),foot:one(t.foot)}
}
void pointOn;void sign;void floor
