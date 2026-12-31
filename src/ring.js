// The second world of TaniWorld: a motorway ring with three interchanges.
// Around it lie Little Germany, Little America, Little China, NCAP City, a
// race track, an off-road park and a service area. Everything is written as
// OpenDRIVE roads, so the scenario editor can load and change it.
import {Builder,profiles as P,elevation} from './net-build.js'
import {hills} from './land.js'
import {planPoint} from './net.js'
import {gymRoads} from './hall-net.js'
import {FLOOR} from './hall-plan.js'
import {country} from './country.js'
const {PI,sin,cos,abs,min,max}=Math
export const origin={x:0,z:-9000}
const M=2.5,LANE=3.75,HALF=1100,R=600
// ------------------------------------------------------------- motorway
// A closed carriageway cut into roads at its exits and entries.
function carriageway(b,name,start,plan,cuts,aux=250,taper=70){
 const total=plan.reduce((n,p)=>n+p[1],0),rows=[...cuts].sort((p,q)=>p.s-q.s),out=[]
 let pose=start,old=0,sub=0
 const slice=(a,c)=>{const list=[];let s=0;for(const p of plan){const lo=max(a,s),hi=min(c,s+p[1]);if(hi-lo>1e-6)list.push([p[0],hi-lo,...p.slice(2)]);s+=p[1]}return list}
 const lane=(w,kind)=>[kind,w,'solid/standard/bold',{paint:.15}]
 const [left,right,centre]=P.motorway(3)
 const with4=(w,kind)=>[left,[...right.slice(0,2),['driving',LANE,'broken',{paint:.25}],lane(w,kind),['shoulder',2.75,'none']],centre]
 rows.forEach((cut,i)=>{
  const next=rows[(i+1)%rows.length],end=next.s>cut.s?next.s:next.s+total,parts=[]
  const before=i===0&&start===pose
  if(before&&cut.s>1e-6)throw Error('The carriageway must begin at a cut')
  const L=end-cut.s,opens=next.kind==='exit',closes=cut.kind==='merge'
  if(closes&&opens&&L<2*aux+40)parts.push([0,with4(LANE,'driving')])
  else{
   if(closes)parts.push([0,with4(LANE,'entry')],[aux-taper,with4([LANE,0],'entry')],[aux,[left,right,centre]])
   else parts.push([0,[left,right,centre]])
   if(opens)parts.push([L-aux,with4([0,LANE],'exit')],[L-aux+taper,with4(LANE,'exit')])
  }
  const plan2=end<=total?slice(cut.s,end):[...slice(cut.s,total),...slice(0,end-total)]
  // Pieces that only the large map has: 'Ring inner 4a'. Their numbers start at 5000, so all others keep theirs.
  if(cut.fresh)sub++;else{old++;sub=0}
  const r=b.road(name+' '+old+(sub?String.fromCharCode(96+sub):''),{id:cut.fresh?b.fresh++:undefined,start:pose,plan:plan2,sections:parts,speed:36.1,type:'motorway',district:'ring'})
  pose=r.end;out.push({road:r,from:cut,to:next})
 })
 return out
}
// wide: the large map of build 0.120. Without it every road, lane and number is that of 0.111.
export function ring({wide=false}={}){
 const b=new Builder('TaniWorld Ring',origin),later=[];b.fresh=5000
 // Interchanges at these stations of the two straights. x along the road.
 const X1=-760,X2=760,X3=0,gore=330,reach=68
 const N=R,S=-R,turn=PI*(R+M),turnIn=PI*(R-M),straight=2*HALF
 // The outer carriageway runs counter-clockwise. Its stations start on the
 // north straight at the east end and lead west.
 const oN=x=>HALF-x,oS=x=>straight+turn+(x+HALF)
 const outer=[['exit',oN(X2)-gore,'2N'],['merge',oN(X2)+gore,'2N'],['exit',oN(300),'service'],['merge',oN(-250),'service'],['exit',oN(X1)-gore+40,'1N'],['merge',oN(X1)+gore,'1N'],['exit',oS(X3)-gore,'3S'],['merge',oS(X3)+gore,'3S']]
 const iN=x=>x+HALF,iS=x=>straight+turnIn+(HALF-x)
 const inner=[['exit',iN(X1)-gore,'1S'],['merge',iN(X1)+gore,'1S'],['exit',iN(X2)-gore,'2S'],['merge',iN(X2)+gore,'2S'],['exit',iS(X3)-gore,'3N'],['merge',iS(X3)+gore,'3N']]
 if(wide){
  // Motorway junction in the east bend, see country.js. Angles from the centre of the bend, counter-clockwise from east.
  const oE=a=>2*straight+turn+(a+90)*PI/180*(R+M),iE=a=>straight+(90-a)*PI/180*(R-M)
  outer.push(['exit',oE(-38),'JE',1],['merge',oE(38),'JE',1]);inner.push(['exit',iE(-14),'JE',1],['merge',iE(-55),'JE',1])
  // The same in the west bend, turned by half a circle.
  const oW=a=>straight+(a-90)*PI/180*(R+M),iW=a=>2*straight+turnIn+(270-a)*PI/180*(R-M)
  outer.push(['exit',oW(142),'JW',1],['merge',oW(218),'JW',1]);inner.push(['exit',iW(166),'JW',1],['merge',iW(125),'JW',1])
 }
 const build=(name,rows,start,plan)=>{
  // Shift the stations so that the loop begins at its first cut.
  const s0=rows[0][1],L=plan.reduce((n,p)=>n+p[1],0),h=start[2]
  const head=plan[0],shifted=[[head[0],head[1]-s0],...plan.slice(1),[head[0],s0]]
  return carriageway(b,name,[start[0]+cos(h)*s0,start[1]+sin(h)*s0,h],shifted,rows.map(([kind,s,id,fresh])=>({kind,s:(s-s0+L)%L,id,fresh})))
 }
 const k=1/(R+M),ki=-1/(R-M)
 const out=build('Ring outer',outer,[HALF,N+M,PI],[['L',straight],['A',turn,k],['L',straight],['A',turn,k]])
 const inn=build('Ring inner',inner,[-HALF,N-M,0],[['L',straight],['A',turnIn,ki],['L',straight],['A',turnIn,ki]])
 // Terminals of the ramps on the crossing roads, 6.2 m above the motorway.
 const Z=6.2,side={'1N':[X1,N,1],'2N':[X2,N,1],'1S':[X1,N,-1],'2S':[X2,N,-1],'3S':[X3,S,-1],'3N':[X3,S,1]},ramps={}
 for(const chain of [out,inn])chain.forEach((c,i)=>{
  const {road,to}=c,next=chain[(i+1)%chain.length].road,id=to.id,edge=-3*LANE
  const main=[[1,1],[-1,-1],[-2,-2],[-3,-3]]
  if(to.fresh){later.push({kind:to.kind,road,next,id:to.id,main,loop:chain===out?'outer':'inner'});return}
  if(to.kind==='exit'){
   const a=b.pose(road,'end',edge)
   let r
   if(id==='service')r=ramps.serviceIn=b.link('Service exit',a,[a[0]-130,a[1]+30,a[2]],{profile:P.ramp(),speed:16.7,type:'motorway',district:'service'})
   else{
    const [x,y,s]=side[id],h=a[2]
    r=ramps['off'+id]=b.link('Exit '+id,a,[x-cos(h)*13,y+s*reach,h],{profile:P.ramp({lane:4}),speed:19.4,type:'motorway',district:'ring',elev:[[0,0,0],[40,0,0],[300,Z,0]]})
   }
   b.direct('Exit '+id,[[road,'end',next,'start',main],[road,'end',r,'start',[[-4,-1]]]])
  }else{
   const a=b.pose(next,'start',edge)
   let r
   if(id==='service')r=ramps.serviceOut={at:a}
   else{
    const [x,y,s]=side[id],h=a[2]
    r=ramps['on'+id]=b.link('Entry '+id,[x+cos(h)*13,y+s*reach,h],a,{profile:P.ramp({lane:4}),speed:22.2,type:'motorway',district:'ring',elev:[[0,Z,0],[265,0,0],[300,0,0]]})
    b.direct('Entry '+id,[[road,'end',next,'start',main],[r,'end',next,'start',[[-1,-4]]]])
   }
   if(id==='service')ramps.service={road,next,main}
  }
 })
 // Service area: one-way road past the pumps and the parking rows.
 {
  const s=ramps.serviceIn,e=b.pose(s,'end'),out2=ramps.serviceOut.at,{road,next,main}=ramps.service
  const len=e[0]-out2[0]-130
  const mid=b.road('Service road',{start:e,plan:[['L',len]],speed:5.6,type:'town',district:'service',
   profile:[[['shoulder',.5,'none']],[['driving',4,'none'],['driving',4,'solid'],['parking',46,'curb',{material:'asphalt'}],['sidewalk',2.4,'none',{height:.13}]],'solid']})
  const back=b.link('Service entry',mid.end,out2,{profile:P.ramp(),speed:16.7,type:'motorway',district:'service'})
  b.join(s,'end',mid,'start',i=>[0,1,-1,null][i]??(i===-1?-1:null));b.join(mid,'end',back,'start',i=>i===-1?-1:i===1?1:null)
  b.direct('Entry service',[[road,'end',next,'start',main],[back,'end',next,'start',[[-1,-4]]]])
  ramps.serviceRoad=mid
 }
 // ------------------------------------------------- crossing roads and towns
 const over=(L)=>[[0,Z,0],[L/2,7.5,0],[L,Z,0]],arm=(id)=>[[ramps['off'+id],'end',0,4.5],[ramps['on'+id],'start',0,4.5]]
 const arms=id=>{const h=ramps['off'+id].end[2];return [[ramps['off'+id],'end',h+PI,4.5],[ramps['on'+id],'start',h,4.5]]}
 const cross=P.rural({lane:3.6,edge:1.2}),term={r:13,signals:[[0,1],[2]],green:12,ban:[],district:'ring'}
 const down=(a,z=0)=>L=>[[0,a,0],[25,a,0],[190,z,0],[L,z,0]],up=(a,z=0)=>L=>[[0,z,0],[L-190,z,0],[L-25,a,0],[L,a,0]]
 const de=P.street({lane:3.2,park:2.1,walk:2.8}),alt=P.lane({lane:3,walk:2.6,centre:'none'}),us=P.cityUs(),usSide=P.street({lane:3.4,park:2.4,walk:3.6,pave:'concrete'}),cn=P.boulevardCn(),cnSide=P.street({lane:3.4,park:2.3,walk:3.6}),nc=P.rural({lane:3.5,edge:1.5}),nc3=P.avenue({walk:3})
 const nodes={
  T1N:{x:X1,y:N+reach,z:Z,arms:arms('1N'),...term},T1S:{x:X1,y:N-reach,z:Z,arms:arms('1S'),...term},
  T2N:{x:X2,y:N+reach,z:Z,arms:arms('2N'),...term},T2S:{x:X2,y:N-reach,z:Z,arms:arms('2S'),...term},
  T3N:{x:X3,y:S+reach,z:Z,arms:arms('3N'),...term},T3S:{x:X3,y:S-reach,z:Z,arms:arms('3S'),...term}
 }
 const T='town',C='rural',edges=[]
 const E=(a,c,o)=>edges.push([a,c,o])
 E('T1S','T1N',{profile:cross,elev:over,bridge:[18,-18],speed:19.4,type:C,district:'ring'})
 E('T2S','T2N',{profile:cross,elev:over,bridge:[18,-18],speed:19.4,type:C,district:'ring'})
 E('T3S','T3N',{profile:cross,elev:over,bridge:[18,-18],speed:19.4,type:C,district:'ring'})
 // Little Germany. Slightly bent streets around a market square.
 const g=(n,x,y,o={})=>{nodes[n]={x,y,district:'de',...o}}
 g('G0',-760,918,{main:[0,1],zebra:[1]});g('GM',-766,1064,{signals:true,zebra:true,green:11});g('GN',-752,1212,{zebra:[0]})
 g('GW',-902,1058,{main:[0,1]});g('GWS',-896,924);g('GWN',-894,1206);g('GE',-628,1076,{main:[0,1],zebra:[2]});g('GES',-634,912,{});g('GEN',-616,1220)
 const D={district:'de',speed:13.9,type:T},Q={...D,speed:8.3}
 E('T1N','G0',{profile:cross,elev:down(Z),speed:19.4,type:C,district:'de',name:'Landstraße'})
 E('G0','GM',{profile:de,...D,name:'Hauptstraße',curve:[PI/2+.05,PI/2+.03]});E('GM','GN',{profile:alt,...Q,name:'Marktplatz',material:'cobbles',curve:[PI/2-.02,PI/2-.14]})
 E('GWS','G0',{profile:de,...D,name:'Gartenstraße'});E('G0','GES',{profile:de,...D,name:'Schulstraße'})
 E('GW','GM',{profile:alt,...Q,name:'Marktstraße West',material:'cobbles'});E('GM','GE',{profile:alt,...Q,name:'Marktstraße Ost',material:'cobbles'})
 E('GWN','GN',{profile:de,...D,name:'Kirchgasse'});E('GN','GEN',{profile:de,...D,name:'Lindenstraße'})
 E('GWS','GW',{profile:de,...D,name:'Mühlweg',curve:[PI/2+.12,PI/2-.02]});E('GW','GWN',{profile:de,...D,name:'Bergstraße',curve:[PI/2-.02,PI/2-.12]})
 E('GES','GE',{profile:de,...D,name:'Bahnhofstraße',curve:[PI/2-.1,PI/2+.02]});E('GE','GEN',{profile:de,...D,name:'Ringstraße',curve:[PI/2+.02,PI/2-.16]})
 // Little America, inside the ring.
 const a=(n,x,y,o={})=>{nodes[n]={x,y,district:'us',...o}}
 const US={district:'us',speed:15.6,type:T},xs=[-920,-760,-590],ys=[290,140,-20,-190],nm=['Oak St','Main St','Pine St'],av=['1st Ave','2nd Ave','3rd Ave','4th Ave']
 xs.forEach((x,i)=>ys.forEach((y,j)=>a('A'+i+j,x,y,i===1?{signals:true,zebra:true,crossing:'bars',shift:j*7,green:13}:(j===0||j===3)?{}:{stop:true,zebra:[0,1,2],crossing:'bars'})))
 xs.forEach((x,i)=>{for(let j=0;j<3;j++)E('A'+i+j,'A'+i+(j+1),{profile:i===1?us:usSide,...US,name:nm[i]})})
 ys.forEach((y,j)=>{for(let i=0;i<2;i++)E('A'+i+j,'A'+(i+1)+j,{profile:j===1?us:usSide,...US,name:av[j]})})
 E('A10','T1S',{profile:cross,elev:up(Z),speed:19.4,type:C,district:'us',name:'Interstate access'})
 // Little China, south of the ring.
 const c=(n,x,y,o={})=>{nodes[n]={x,y,district:'cn',...o}}
 const CN={district:'cn',speed:16.7,type:T}
 c('C0',0,-880,{signals:true,zebra:true,crossing:'bars',green:15});c('C1',0,-1080,{signals:true,zebra:true,crossing:'bars',green:16,shift:9,corner:7});c('C2',0,-1290,{signals:true,zebra:true,crossing:'bars',green:14})
 c('CW0',-190,-880);c('CW1',-190,-1080,{signals:true,zebra:true,crossing:'bars'});c('CW2',-190,-1290);c('CE0',190,-880);c('CE1',190,-1080,{signals:true,zebra:true,crossing:'bars',shift:12});c('CE2',190,-1290)
 E('C0','T3S',{profile:cross,elev:up(Z),speed:19.4,type:C,district:'cn',name:'环城连接线'})
 E('C1','C0',{profile:cn,...CN,name:'中山大道'});E('C2','C1',{profile:cn,...CN,name:'中山大道'});E('CW1','C1',{profile:cn,...CN,name:'人民路'});E('C1','CE1',{profile:cn,...CN,name:'人民路'})
 E('CW0','C0',{profile:cnSide,...CN,speed:11.1,name:'和平街'});E('C0','CE0',{profile:cnSide,...CN,speed:11.1,name:'和平街'});E('CW2','C2',{profile:cnSide,...CN,speed:11.1,name:'建设路'});E('C2','CE2',{profile:cnSide,...CN,speed:11.1,name:'建设路'})
 E('CW1','CW0',{profile:cnSide,...CN,speed:11.1,name:'西街'});E('CW2','CW1',{profile:cnSide,...CN,speed:11.1,name:'西街'});E('CE1','CE0',{profile:cnSide,...CN,speed:11.1,name:'东街'});E('CE2','CE1',{profile:cnSide,...CN,speed:11.1,name:'东街'})
 // NCAP City. A closed proving ground behind a barrier.
 const n=(k,x,y,o={})=>{nodes[k]={x,y,district:'ncap',...o}}
 const NC={district:'ncap',speed:22.2,type:C}
 n('N0',760,330,{main:[0,1]});n('NW',370,330);n('NE',1170,330);n('NC',760,90,{corner:7});n('NCW',370,90);n('NCE',1170,90);n('NS',760,-150);n('NSW',370,-150);n('NSE',1170,-150)
 E('N0','T2S',{profile:cross,elev:up(Z),speed:19.4,type:C,district:'ncap',name:'Test gate'})
 E('NW','N0',{profile:nc,...NC,name:'Car-to-car straight'});E('N0','NE',{profile:nc,...NC,name:'Car-to-car straight'})
 E('NCW','NC',{profile:nc3,...NC,speed:13.9,type:T,name:'City street west'});E('NC','NCE',{profile:nc3,...NC,speed:13.9,type:T,name:'City street east'})
 E('NC','N0',{profile:nc3,...NC,speed:13.9,type:T,name:'City street north'});E('NS','NC',{profile:nc3,...NC,speed:13.9,type:T,name:'City street south'})
 E('NCW','NW',{profile:nc,...NC});E('NSW','NCW',{profile:nc,...NC});E('NCE','NE',{profile:nc,...NC});E('NSE','NCE',{profile:nc,...NC})
 E('NSW','NS',{profile:nc,...NC,name:'Lane support straight'});E('NS','NSE',{profile:nc,...NC,name:'Lane support straight'})
 // Country roads to the race track and the off-road park.
 g('RP',760,900,{main:[0,1]})
 E('T2N','RP',{profile:cross,elev:down(Z),speed:19.4,type:C,district:'race',name:'Paddock road'})
 E('GES','RP',{profile:P.rural(),speed:22.2,type:C,district:'ring',name:'Feldstraße',curve:[-.15,-.02],elev:L=>[[0,0,0],[L*.3,5,0],[L*.62,1.5,0],[L,0,0]]})
 E('OP','GW',{profile:P.rural({lane:3}),speed:19.4,type:C,district:'offroad',name:'Waldweg',curve:[.1,-.05],elev:L=>[[0,3,0],[L*.5,1,0],[L,0,0]]})
 // Off-road loop over the hills. Its height follows the terrain.
 const trail=b.road('Forest trail',{start:[-1312,1070,2.5],district:'offroad',material:'dirt',type:'rural',speed:8.3,plan:[
  ['H',-1480,1185,2.5],['H',-1620,1250,3.4],['H',-1765,1130,4.3],['H',-1720,950,-1.0],['H',-1590,895,.4],['H',-1500,1000,1.3],['H',-1400,1005,-.9],['H',-1312,1046,.6]],profile:P.dirt({lane:4.2}),elev:[[0,3]]})
 trail.trail=true
 g('OP',-1295,1060,{r:13,arms:[[trail,'start',2.5,3],[trail,'end',.6+PI,3]]});nodes.OP.z=3
 const made=b.graph(nodes,edges)
 // Race track, clockwise, 12 m wide with changing height.
 const track=b.road('Tanit Ring',{start:[860,1010,0],district:'race',material:'racing',type:'motorway',speed:69,plan:[
  ['L',420],['S',40,0,.02],['A',95,.02],['S',40,.02,0],['L',60],['S',30,0,-.028],['A',52,-.028],['S',30,-.028,0],['L',45],['S',30,0,.03],['A',74,.03],['S',30,.03,0],['L',170],['S',30,0,.016],['A',60,.016],['S',30,.016,0],
  ['H',460,1200,PI+.5],['H',375,1095,-PI/2],['H',490,1010,0],['L',370]],
  profile:P.track(),elev:[[0,0,0],[420,0,0],[640,5,0],[860,8,0],[1080,6.5],[1420,2.5],[1700,3.6],[1960,.8],[2140,0,0]]})
 b.join(track,'end',track,'start')
 const pit=b.road('Pit lane',{start:[800,975,0],district:'race',material:'asphalt',speed:16.7,plan:[['L',240]],profile:[[],[['driving',5,'solid'],['parking',9,'none',{material:'concrete'}]],'solid']})
 gymRoads(b,made.roads['GES-RP'])
 const more=wide?country(b,later):null
 // New roads stand behind the old ones, so the old lanes keep their index as well.
 if(wide)b.net.roads.sort((p,q)=>(+p.id>=5000)-(+q.id>=5000))
 return {net:b.net,roads:made.roads,joints:made.joints,ramps,track,pit,trail,pads:more?[...pads,...more.pads]:pads,...(more?{more,bounds:more.bounds}:{})}
}

// Level plots (x east, y north). Buildings and yards stand on them.
export const pads=[
 {name:'service',x0:-150,x1:190,y0:618,y1:716,z:0},
 {name:'de',x0:-920,x1:-600,y0:884,y1:1244,z:0},
 {name:'us',x0:-950,x1:-560,y0:-222,y1:322,z:0},
 {name:'cn',x0:-228,x1:228,y0:-1330,y1:-842,z:0},
 {name:'ncap',x0:330,x1:1210,y0:-190,y1:372,z:0},
 {name:'paddock',x0:790,x1:1190,y0:884,y1:1002,z:0},
 {name:'drift',x0:560,x1:742,y0:880,y1:1000,z:0},
 {name:'gym',x0:70,x1:230,y0:896,y1:1070,z:FLOOR}
]
// Heights of the trail follow the hills, smoothed over a car length.
export function trailRoads(base,net,land){
 const road=base.net.roads.find(r=>r.id===base.trail.id),rows=[],n=Math.round(road.length/14)
 const at=s=>{let g=road.plan[0];for(const p of road.plan)if(p.s<=s+1e-9)g=p;const p=planPoint(g,min(s-g.s,g.length));return p}
 const height=s=>{const p=at(max(0,min(road.length,s)));return hills(p.x,p.y)}
 for(let i=0;i<=n;i++){const s=i/n*road.length,k=min(1,min(s,road.length-s)/55),e=k*k*(3-2*k),h=(height(s-5)+2*height(s)+height(s+5))/4;rows.push([s,3+(h-3)*e])}
 road.elevation=elevation(rows,road.length)
}
