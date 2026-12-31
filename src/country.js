// The large map of build 0.120: two new motorways, A 90 to the east and A 91
// around the south, with their junctions, exits and service areas. Everything is
// OpenDRIVE again. Roads made here have numbers from 5000 on.
// Coordinates as in net-build.js: x east, y north, headings counter-clockwise.
import {profiles as P,elevation} from './net-build.js'
import {polyAt,planPoint} from './net.js'
import {hamlets,turnLeft} from './hamlets.js'
const {PI,sin,cos,min,max,abs}=Math
const M=2.5,LANE=3.75,deg=PI/180,Z=6.8,half=PI/2
export const bounds=[-3750,-3000,9250,1760]
const gradeAt=(list,s)=>{let q=list[0];for(const p of list)if(p.s<=s+1e-9)q=p;const u=s-q.s;return q.b+u*(2*q.c+3*u*q.d)}
// A piece of a height profile that was written for the whole way.
const heights=(z,a,c)=>{if(!z)return undefined;const at=s=>[s-a,polyAt(z,s),gradeAt(z,s)];return [at(a),...z.filter(q=>q.s>a+1e-6&&q.s<c-1e-6).map(q=>at(q.s)),at(c)]}
const angle=a=>((a%(2*PI))+2*PI)%(2*PI)
// Position u ahead and v to the left of a pose, turned by h.
const from=([x,y,h0],u,v,h=0)=>[x+u*cos(h0)-v*sin(h0),y+u*sin(h0)+v*cos(h0),h0+h]
const turned=(a,[x,y,h])=>[x*cos(a)-y*sin(a),x*sin(a)+y*cos(a),h+a]
// An open carriageway, cut where ramps leave and join. rows [{kind,s,id}].
// head and tail replace the cross sections of the first and last piece.
export function way(b,name,start,plan,rows,{n=2,speed=36.1,z,head,tail,aux=250,taper=70,district='ring'}={}){
 const total=plan.reduce((q,p)=>q+p[1],0),cuts=[...rows].sort((p,q)=>p.s-q.s),out=[],zz=z&&elevation(z,total)
 const slice=(a,c)=>{const list=[];let s=0;for(const p of plan){const lo=max(a,s),hi=min(c,s+p[1]);if(hi-lo>1e-6)list.push([p[0],hi-lo,...p.slice(2)]);s+=p[1]}return list}
 const [left,right,centre]=P.motorway(n),plain=[left,right,centre]
 const more=(w,kind)=>[left,[...right.slice(0,n-1),['driving',LANE,'broken',{paint:.25}],[kind,w,'solid/standard/bold',{paint:.15}],['shoulder',2.75,'none']],centre]
 let pose=start
 for(let i=0;i<=cuts.length;i++){
  const from=cuts[i-1],to=cuts[i],a=from?.s??0,c=to?.s??total,L=c-a,parts=[]
  const closes=from?.kind==='merge',opens=to?.kind==='exit'
  if(closes&&opens&&L<2*aux+40)parts.push([0,more(LANE,'driving')])
  else{
   if(closes)parts.push([0,more(LANE,'entry')],[aux-taper,more([LANE,0],'entry')],[aux,plain]);else parts.push(...(i===0&&head?head:[[0,plain]]))
   if(opens)parts.push([L-aux,more([0,LANE],'exit')],[L-aux+taper,more(LANE,'exit')])
   if(i===cuts.length&&tail)parts.push(...tail(L))
  }
  const road=b.road(name+' '+(i+1),{id:b.fresh++,start:pose,plan:slice(a,c),sections:parts,speed,type:'motorway',district,elev:heights(zz,a,c)})
  road.motorway={n,name};pose=road.end;out.push({road,from,to})
 }
 return out
}
const mains=n=>[[1,1],...Array.from({length:n},(_,i)=>[-i-1,-i-1])]
const leave=(b,name,road,next,ramp,n)=>b.direct(name,[[road,'end',next,'start',mains(n)],[road,'end',ramp,'start',[[-n-1,-1]]]])
const enter=(b,name,road,next,ramp,n)=>b.direct(name,[[road,'end',next,'start',mains(n)],[ramp,'end',next,'start',[[-1,-n-1]]]])
// Line beside an axis of straights and arcs, d to the left.
const beside=(plan,d)=>plan.map(([k,l,c])=>k==='A'?['A',l*(1-c*d),c/(1-c*d)]:[k,l])
// The same way in the other direction.
const reversed=plan=>[...plan].reverse().map(([k,l,c])=>k==='A'?['A',l,-c]:[k,l])
const street=(b,name,start,end,o)=>b.road(name,{id:b.fresh++,start,plan:[['H',...end]],...o})
// The middle line of a motorway: poses by station, and stations of the lines beside it.
export function middle(start,plan){
 const length=plan.reduce((n,p)=>n+p[1],0)
 const frame=(s,t=0)=>{let p=start,left=s;for(const [k,l,c] of plan){const u=min(left,l),q=planPoint(k==='A'?{kind:'arc',x:p[0],y:p[1],hdg:p[2],k:c}:{kind:'line',x:p[0],y:p[1],hdg:p[2]},u);p=[q.x,q.y,q.hdg];left-=u;if(left<=1e-9)break}return from(p,0,t)}
 const along=(s,d)=>{let a=0,out=0;for(const [k,l,c] of plan){const u=max(0,min(s-a,l));out+=k==='A'?u*(1-c*d):u;a+=l}return out}
 return {plan,length,frame,along}
}
// Both carriageways of a motorway with two lanes each. cuts [[kind,station,id,kind in the other direction]].
function motorway(b,[there,back],axis,cuts,{z,head,tail}){
 const planE=beside(axis.plan,-M),planW=reversed(beside(axis.plan,M)),LW=planW.reduce((n,p)=>n+p[1],0),f=axis.frame(axis.length,M)
 const east=way(b,there,axis.frame(0,-M),planE,cuts.map(([kind,s,id])=>({kind,s:axis.along(s,-M),id})),{z:z.map(([s,...q])=>[axis.along(s,-M),...q]),head})
 const west=way(b,back,[f[0],f[1],f[2]+PI],planW,cuts.map(([,s,id,kind])=>({kind,s:LW-axis.along(s,M),id})),{z:[[0,z.at(-1)[1],0],...[...z].reverse().map(([s,h])=>[LW-axis.along(s,M),h,0])],tail})
 return {east,west,axis,names:[there,back]}
}
// The two pieces of a carriageway before and behind a cut.
const seg=(list,kind,id)=>{const i=list.findIndex(q=>q.to?.kind===kind&&q.to.id===id);if(i<0)throw Error('No '+kind+' '+id);return [list[i].road,list[i+1].road]}
// ---------------------------------------------------------------- roundabouts
// One-way arcs between small junctions, driven counter-clockwise. arms
// [[road,end,angle]] end at the distance r+w+gap from the centre.
export function roundabout(b,name,{x,y,z=0,r=15,w=5.5,n=1,speed=8.3,district='ring',material},arms){
 const rows=arms.map(a=>[a[0],a[1],angle(a[2])]).sort((p,q)=>p[2]-q[2]),cut=6/r,arcs=[]
 const lane=n===1?[['driving',w,'none']]:[['driving',w/2,'broken'],['driving',w/2,'none']]
 rows.forEach((a,i)=>{
  const q=rows[(i+1)%rows.length],a0=a[2]+cut,a1=(i+1<rows.length?q[2]:q[2]+2*PI)-cut
  if(a1-a0<.12)throw Error(name+': two arms stand too close, '+((a1-a0)/deg).toFixed(0)+' degrees')
  arcs.push(b.road(name,{id:b.fresh++,start:[x+r*cos(a0),y+r*sin(a0),a0+half],plan:[['A',(a1-a0)*r,1/r]],profile:[[],lane,'none'],speed,type:'town',district,material,elev:[[0,z]]}))
 })
 arcs.forEach(a=>a.circle={x,y,r,w,name})
 const made=rows.map((a,i)=>joint(b,name,[[arcs[(i+rows.length-1)%rows.length],'end'],[arcs[i],'start'],[a[0],a[1]]],{main:[0,1],speed:speed*.8,district}))
 return {arcs,joints:made,x,y,z,r,w,name}
}
// Connecting roads of the new junctions get new numbers too.
export function joint(b,name,arms,o){const n=b.n;b.n=b.fresh;const j=b.junction(name,arms,o);b.fresh=b.n;b.n=n;return j}
export function country(b,later){
 const ramp=P.ramp({lane:4}),fast={profile:ramp,type:'motorway',district:'ring'},rural=P.rural({lane:3.5,edge:1}),R0={profile:rural,type:'rural',district:'ring'},edge=n=>-n*LANE
 const made={exits:[],circles:[],services:[],ways:{},tees:{},pads:[],forks:[],crosses:[]}
 // One lane from the loop, the second one opens behind the bridge.
 const one=w=>[[['shoulder',.75,'none']],[['driving',LANE,'broken',{paint:.15}],['driving',w,'solid/standard/bold',{paint:.15}],['shoulder',2.75,'none']],'solid/standard/bold']
 const lone=w=>[[['shoulder',.75,'none']],[['driving',w,'solid/standard/bold',{paint:.15}],['shoulder',2.75,'none']],'solid/standard/bold']
 // ---------------------------------------------------- trumpet in a bend of the ring
 // a turns the junction of the east bend to its place. axis continues from the loop.
 function trumpet(id,a,names,plan,cuts,z){
  const find=(loop,kind)=>later.find(q=>q.loop===loop&&q.kind===kind&&q.id===id),here=p=>turned(-a,p),there=p=>turned(a,p),[no,near,far,home,back]=names
  const inX=find('inner','exit'),inM=find('inner','merge'),outX=find('outer','exit'),outM=find('outer','merge')
  // From the inner carriageway a loop of 256 degrees climbs over the ring. Its circle lies on the right, its highest point on the line of the new carriageway.
  const p=here(b.pose(inX.road,'end',edge(3))),h=p[2]-2*PI*Math.round((p[2]+half)/(2*PI)),ux=sin(h),uy=-cos(h),r=(-M-p[1])/(1+uy),cx=p[0]+ux*r,cy=p[1]+uy*r,on=q=>[cx+r*cos(q),cy+r*sin(q),q-half],a0=h+half,a1=half-2*PI
  const loop=b.road('Exit '+no+' loop',{id:b.fresh++,start:there(p),plan:[1,2,3].map(i=>['H',...there(on(a0+(a1-a0)*i/3))]),...fast,speed:13.9});loop.elevation=elevation([[0,0,0],[60,0,0],[loop.length,Z,0]],loop.length)
  const x0=here(loop.end)[0],axis=middle(there([x0,0,0]),plan),m=motorway(b,[near,far],axis,[['merge',742,'join','exit'],...cuts],{z:[[0,Z,0],[1745-x0,Z,0],[2120-x0,0,0],...z],head:[[0,lone([4,LANE])],[220,one([0,LANE])],[330,P.motorway(2)]],tail:L=>[[L-420,one([LANE,0])],[L-300,lone(LANE)]]}),{east,west}=m
  const over=[1666-x0,1734-x0],piers=[1670.5-x0,1700-x0,1729.5-x0],last=west.at(-1).road,flip=v=>last.length-v
  Object.assign(east[0].road,{bridge:over,piers:{at:piers,t:[-1.6,-5.4]}});Object.assign(last,{bridge:[flip(over[1]),flip(over[0])],piers:{at:piers.map(flip),t:[-1.6,-5.4]}})
  b.join(loop,'end',east[0].road,'start',i=>i===-1?-1:i===1?1:i===-2?-2:null);leave(b,'Junction '+no+' inner exit',inX.road,inX.next,loop,3)
  // Down again on the left, around the loop, and onto the inner carriageway.
  const around=b.road('Entry A 88 '+back,{id:b.fresh++,start:[last.end[0],last.end[1],a+PI],plan:[['H',...there([cx-r-26,cy-14,-half])],['H',...b.pose(inM.next,'start',edge(3))]],...fast,speed:16.7})
  around.elevation=elevation([[0,Z,0],[40,Z,0],[around.length-60,0,0],[around.length,0,0]],around.length)
  b.join(last,'end',around,'start',i=>i===-1?-1:i===1?1:i===-2?-2:null);enter(b,'Junction '+no+' inner entry',inM.road,inM.next,around,3)
  // The two right turns outside of the bend.
  const w=west.at(-2),outside=(name,p,q)=>b.road(name,{id:b.fresh++,start:p,plan:[['H',...q]],...fast,speed:25})
  const off=outside('Exit '+near,b.pose(outX.road,'end',edge(3)),b.pose(east[1].road,'start',edge(2)));leave(b,'Junction '+no+' outer exit',outX.road,outX.next,off,3);enter(b,'Junction '+no+' entry',east[0].road,east[1].road,off,2)
  const onto=outside('Entry A 88 '+home,b.pose(w.road,'end',edge(2)),b.pose(outM.next,'start',edge(3)));leave(b,'Junction '+no+' exit',w.road,last,onto,2);enter(b,'Junction '+no+' outer entry',outM.road,outM.next,onto,3)
  made.ways[no]=m;return m
 }
 // -------------------------------------------------------- where two motorways cross
 // A cloverleaf. The second one passes over the first. gore: right turns, w: loops.
 const G=480,w0=95,leaf=s=>[['exit',s-G,'K1','merge'],['merge',s-w0,'K2','exit'],['exit',s+w0,'K2','merge'],['merge',s+G,'K1','exit']]
 function cloverleaf(low,high,centre){
  const lists=[[low.east,0,false,low.names[0]],[high.east,half,true,high.names[0]],[low.west,PI,false,low.names[1]],[high.west,-half,true,high.names[1]]],m=180
  lists.forEach(([list,h,up,name],i)=>{
   const [right,,,rightName]=lists[(i+3)%4],[left,,,leftName]=lists[(i+1)%4]
   // To the right on the outside.
   {const [road,next]=seg(list,'exit','K1'),[road2,next2]=seg(right,'merge','K1'),q=from([...centre,h],-m,-m,-half/2)
    const r=b.road('Exit '+name+' to '+rightName,{id:b.fresh++,start:b.pose(road,'end',edge(2)),plan:[['H',...q],['H',...b.pose(next2,'start',edge(2))]],...fast,speed:22.2});leave(b,'Cross exit '+name,road,next,r,2);enter(b,'Cross entry '+rightName,road2,next2,r,2)}
   // To the left through three quarters of a circle.
   {const [road,next]=seg(list,'exit','K2'),[road2,next2]=seg(left,'merge','K2'),p=b.pose(road,'end',edge(2)),R=w0-M-2*LANE,c=from(p,0,-R),on=k=>{const q=p[2]+half-k*PI/2;return [c[0]+R*cos(q),c[1]+R*sin(q),q-half]}
    const r=b.road('Exit '+name+' loop '+leftName,{id:b.fresh++,start:p,plan:[['H',...on(1)],['H',...on(2)],['H',...b.pose(next2,'start',edge(2))]],...fast,speed:12.5}),a=up?Z:0,e=up?0:Z
    r.elevation=elevation([[0,a,0],[30,a,0],[r.length-30,e,0],[r.length,e,0]],r.length);leave(b,'Cross loop exit '+name,road,next,r,2);enter(b,'Cross loop entry '+leftName,road2,next2,r,2)}
   if(up){const r=seg(list,'exit','K2')[0],s=r.length/2;Object.assign(r,{bridge:[s-33,s+33],piers:{at:[s-20.5,s,s+20.5],t:[-2.2,-10.6]}})}
  })
  made.crosses.push({at:centre})
 }
 // ------------------------------------------------ exits with two roundabouts
 const cutsOf=(id,s,g=330)=>[['exit',s-g,id,'merge'],['merge',s+g,id,'exit']]
 function exit({east,west,axis},id,s,names,len){
  const zt=6.4,off=78,R=17,W=5.5,d=R+W+6,ends={},base=axis.frame(s),pose=(u,v,h)=>from(base,u,v,h)
  for(const [list,q,h] of [[east,-1,0],[west,1,PI]]){
   const [road,next]=seg(list,'exit',id),[road2,next2]=seg(list,'merge',id),c=cos(h),side=q<0?' east':' west'
   const a=street(b,'Exit '+id+side,b.pose(road,'end',edge(2)),pose(-c*d,q*off,h),{...fast,speed:19.4,elev:[[0,0,0],[40,0,0],[285,zt,0]]})
   const e=street(b,'Entry '+id+side,pose(c*d,q*off,h),b.pose(next2,'start',edge(2)),{...fast,speed:22.2,elev:[[0,zt,0],[250,0,0],[300,0,0]]})
   leave(b,'Exit '+id+side,road,next,a,2);enter(b,'Entry '+id+side,road2,next2,e,2);ends[q]={a,e,h}
  }
  const bridge=street(b,names[0],pose(0,-off+d,half),pose(0,off-d,half),{...R0,speed:13.9,elev:[[0,zt,0],[off-d,7.4,0],[2*(off-d),zt,0]]})
  Object.assign(bridge,{bridge:[16,bridge.length-16],piers:{at:[-17,0,17].map(u=>bridge.length/2+u),t:[-3,3]}})
  const roads=[-1,1].map((q,i)=>{
   const {a,e,h}=ends[q],[x,y]=pose(0,q*off,0),L=len[i],end=pose(0,q*(off+d+L),0)
   const out=street(b,names[i+1],pose(0,q*(off+d),q*half),[end[0],end[1],q*half],{...R0,speed:22.2,elev:[[0,zt,0],[30,zt,0],[min(L-20,230),0,0],[L,0,0]]})
   made.circles.push(roundabout(b,'Kreisel '+names[0]+(q<0?' Süd':' Nord'),{x,y,z:zt,r:R,w:W},[[a,'end',base[2]+h+PI],[e,'start',base[2]+h],[bridge,q<0?'start':'end',base[2]-q*half],[out,'start',base[2]+q*half]]))
   return out
  })
  made.exits.push({id,at:base,bridge,roads,ends});return roads
 }
 // ------------------------------------------------------------- service areas
 // On a straight that runs to the east.
 const restOf=s=>[['exit',s-270,'service','merge'],['merge',s+300,'service','exit']]
 function service({east,west,axis},s,place){
  for(const [list,q,side] of [[east,-1,'Süd'],[west,1,'Nord']]){
   const label=place+side,[road,next]=seg(list,'exit','service'),[road2,next2]=seg(list,'merge','service'),c=-q
   const a=b.pose(road,'end',edge(2)),e=b.pose(next2,'start',edge(2)),y=axis.frame(s)[1]+q*46,h=q<0?0:PI,o={profile:P.ramp(),speed:16.7,type:'motorway',district:'service'}
   const into=street(b,'Service exit '+label,a,[a[0]+c*140,y,h],o)
   const mid=b.road('Service road '+label,{id:b.fresh++,start:into.end,plan:[['L',abs(e[0]-a[0])-280]],speed:5.6,type:'town',district:'service',profile:[[['shoulder',.5,'none']],[['driving',4,'none'],['driving',4,'solid'],['parking',46,'curb',{material:'asphalt'}],['sidewalk',2.4,'none',{height:.13}]],'solid']})
   const out=street(b,'Service entry '+label,mid.end,e,o)
   b.join(into,'end',mid,'start',i=>i===-1?-1:i===1?1:null);b.join(mid,'end',out,'start',i=>i===-1?-1:i===1?1:null)
   leave(b,'Service exit '+label,road,next,into,2);enter(b,'Service entry '+label,road2,next2,out,2)
   made.services.push({label,road:mid,side:q});made.pads.push({name:'service'+label,x0:min(a[0],e[0])+130,x1:max(a[0],e[0])-130,y0:q<0?y-64:y-4,y1:q<0?y+4:y+64,z:0})
  }
 }
 // ------------------------------------ a motorway ends in a large roundabout
 function terminal({east,west,axis,names},no,name,sides){
  const end=axis.frame(axis.length),c=from(end,190,0),R=30,W=9,d=R+W+7,tilt=.32,two=[[['shoulder',.75,'none']],[['driving',LANE,'broken'],['driving',LANE,'solid'],['shoulder',1.5,'none']],'solid'],o={profile:two,type:'rural',district:'ring'},E=east.at(-1).road,F=west[0].road,keep=i=>abs(i)<4?i:null
  const A=street(b,no+' end',b.pose(E,'end'),from(c,-d*cos(tilt),-d*sin(tilt),tilt),{...o,speed:16.7}),B=street(b,no+' begin',from(c,-d*cos(tilt),d*sin(tilt),PI-tilt),b.pose(F,'start'),{...o,speed:22.2})
  b.join(E,'end',A,'start',keep);b.join(B,'end',F,'start',keep)
  const arms=sides.map(([label,u,v,h],i)=>{const q=i?-1:1;return street(b,label,from(c,0,q*d,q*half),from(c,u,v,h),{...R0,speed:22.2})})
  made.circles.push(roundabout(b,name,{x:c[0],y:c[1],r:R,w:W,n:2},[[A,'end',c[2]+PI+tilt],[B,'start',c[2]+PI-tilt],[arms[0],'start',c[2]+half],[arms[1],'start',c[2]-half]]));return arms
 }
 // ------------------------------------------------------------------ the network
 // Two long double bends between straights, as roads of this kind are laid out.
 const KA=5770,A90=trumpet('JE',0,['A 90','A 90 east','A 90 west','north','south'],[['L',1242],['A',680,1/1800],['A',680,-1/1800],['L',1000],['A',760,-1/1600],['A',760,1/1600],['L',1828]],
  [...cutsOf('A',1922),...restOf(3102),...cutsOf('B',4362),...leaf(KA)],[])
 const centre=A90.axis.frame(KA),x1=-A90.axis.frame(0)[0]
 // Around the south: half a circle, three double bends, then north across the A 90.
 const run=centre[0]-900-(x1-900),bend=(l,r)=>2*r*sin(l/r),straight=run-1000-bend(700,1700)-1300-bend(800,1800)-900-bend(760,2000),fall=2*(-1700*(1-cos(700/1700))+1800*(1-cos(800/1800))-2000*(1-cos(760/2000)))
 const south=[['L',900],['A',900*PI,1/900],['L',1000],['A',700,-1/1700],['A',700,1/1700],['L',1300],['A',800,1/1800],['A',800,-1/1800],['L',900],['A',760,-1/2000],['A',760,1/2000],['L',straight],['A',900*half,1/900]]
 const upto=n=>south.slice(0,n).reduce((q,p)=>q+p[1],0),rise=centre[1]-(-1800+fall+900),KB=upto(13)+rise;south.push(['L',rise+800])
 const A91=trumpet('JW',PI,['A 91','A 91 north','A 91 south','south','north'],south,[...cutsOf('C',upto(4)),...restOf(upto(5)+650),...cutsOf('D',upto(7)),...leaf(KB)],[[KB-470,0,0],[KB-130,Z,0],[KB+130,Z,0],[KB+470,0,0]])
 cloverleaf(A90,A91,centre.slice(0,2))
 const [southA,northA]=exit(A90,'A',1922,['Auwaldstraße','Moosweg','Seestraße'],[380,330]),[southB,northB]=exit(A90,'B',4362,['Hopfenstraße','Mühlbachstraße','Ziegeleistraße'],[330,420])
 const [southC,northC]=exit(A91,'C',upto(4),['Lehmweg','Weiherstraße','Schilfstraße'],[330,300]),[southD,northD]=exit(A91,'D',upto(7),['Mühlenweg','Talstraße','Heidestraße'],[330,330])
 service(A90,3102,'');service(A91,upto(5)+650,'Weiher ')
 const [N,Q]=terminal(A90,'A 90','Kreisel Ost',[['Donaustraße',-90,560,half+.5],['Paarstraße',-90,-420,-half-.5]])
 const [U,V]=terminal(A91,'A 91','Kreisel Nord',[['Angerstraße',60,420,half-.25],['Lohstraße',30,-420,-half]])
 made.end={N,Q,U,V}
 // ------------------------------------------------- country roads that join them
 const wave=(r,...rows)=>{r.elevation=elevation([[0,0,0],...rows.map(([u,z])=>[r.length*u,z]),[r.length,0,0]],r.length);return r}
 const land=(name,start,plan)=>b.road(name,{id:b.fresh++,start,plan:plan.map(q=>['H',...q]),...R0,speed:22.2}),facing=r=>[r.end[0],r.end[1],r.end[2]+PI]
 const links=(names,first,second,goal,s,tee,via=[])=>{
  const g=12,p=second.end,fork=[p[0]+g*cos(p[2]),p[1]+g*sin(p[2])],a=first.end,_=0
  // A side road in the middle, see hamlets.js. Drivers who turn left there get their own lane.
  const t=tee,side=s>0?'end':'start',A=wave(land(names[0],a,[[a[0]+190,a[1]+s*200,s*.35],[t[0]-15,t[1],0]]),[.3,3],[.65,.8]),one=wave(land(names[0],[t[0]+15,t[1],0],[[fork[0]-g,fork[1],0]]),[.45,2.4])
  turnLeft(s>0?A:one,side);made.tees[s>0?'north':'south']={x:t[0],y:t[1],arms:[[A,'end',PI,6.5],[one,'start',0,6.5]]}
  const two=wave(land(names[1],[fork[0]+g,fork[1],0],[...via,facing(goal)]),[.5,2.2]);b.join(first,'end',A,'start');b.join(two,'end',goal,'end')
  made.forks.push(joint(b,names[2],[[one,'end'],[two,'start'],[second,'end']],{main:[0,1],speed:13.9,district:'ring'}));return two
 }
 const between=(name,p,q,via,...rows)=>{const r=wave(land(name,p.end,[...via,facing(q)]),...rows);b.join(p,'end',r,'start');b.join(r,'end',q,'end');return r}
 links(['Kreisstraße 7','Kreisstraße 9','Abzweig Nord'],northA,northB,U,1,[5300,660]);between('Kreisstraße 10',V,N,[],[.5,2.4])
 // In the south the road passes over the A 91, square to it and clear of the ramps.
 const yc=centre[1]-900,k6=links(['Kreisstraße 4','Kreisstraße 6','Abzweig Süd'],southA,southB,Q,-1,[4300,-560],[[centre[0]-200,yc,0],[centre[0]+200,yc,0]])
 {const plan=k6.plan,s=plan[1].s+200;k6.elevation=elevation([[0,0,0],[s-330,.4],[s-45,7,0],[s+45,7,0],[s+330,.4],[k6.length,0,0]],k6.length);Object.assign(k6,{bridge:[s-31,s+31],piers:{at:[s-18,s,s+18],t:[-3,3]}})}
 between('Kreisstraße 11',northC,northD,[[northC.end[0]+160,northC.end[1]+105,0],[northD.end[0]-160,northD.end[1]+105,0]],[.3,2],[.6,.4])
 between('Kreisstraße 12',southC,southD,[[southC.end[0]+150,southC.end[1]-225,0],[southD.end[0]-150,southD.end[1]-225,0]],[.3,2.6],[.6,.8])
 return {...hamlets(b,made,{roundabout}),bounds}
}
