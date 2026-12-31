// Places between the motorways of the large map, build 0.120: the old town of
// Altenau with one-way lanes three metres wide, single-track roads with passing
// places through fields and hills, and a business park. They bring new kinds of
// junction: priority that turns, a square with five arms, a mini roundabout,
// staggered side roads, lanes for turning left, one signal phase per arm.
import {profiles as P,lanes} from './net-build.js'
import {mixedCourse} from './mixed.js'
const {PI,floor,max}=Math
const half=PI/2,walk=w=>['sidewalk',w,'none',{height:.12}]
// One way, from the start of the road to its end.
export const oneWay=(w=3.1,s=1.3,o={})=>[[walk(s)],[['driving',w,'curb',o],walk(s)],'none']
export const NARROW=1.6,WIDE=2.75
// Single track: 3.2 m for both directions, places of 5.5 m to let others pass.
export function singleTrack(r,{every=150}={}){
 const L=r.length,parts=[],narrow=[],mouth=13,taper=9,bay=22,side=w=>[['driving',w,'none'],['shoulder',.45,'none']]
 const n=L<140?0:max(0,floor((L-2*(mouth+taper)-30)/every)),bays=Array.from({length:n},(_,i)=>(i+1)*L/(n+1))
 // One lane section for the whole road: only the width of the two lanes changes, in smooth tapers.
 const flat=(s,w)=>parts.push({sOffset:s,a:w,b:0,c:0,d:0}),bend=(s,p,q)=>parts.push({sOffset:s,a:p,b:0,c:3*(q-p)/taper**2,d:-2*(q-p)/taper**3})
 let from=mouth;flat(0,WIDE)
 for(const c of [...bays,null]){
  const a=c==null?L-mouth-taper:c-bay/2-taper
  bend(from,WIDE,NARROW);flat(from+taper,NARROW);bend(a,NARROW,WIDE);flat(a+taper,WIDE);narrow.push([from,a+taper])
  if(c!=null)from=c+bay/2
 }
 r.sections=[{s:0,lanes:lanes(side(WIDE),side(WIDE),'none',L)}];for(const l of r.sections[0].lanes)if(l.type==='driving')l.width=parts.map(w=>({...w}))
 r.single=true;r.way=true;r.narrow=narrow;r.bays=bays
 return r
}
// Room for turning left before the end of a road: own lane beside the middle line.
// at: 'end' or 'start', the end with the junction. lane, edge as in P.rural.
export function turnLeft(r,at,{lane=3.5,edge=1,turn=3.25,long=62,taper=48}={}){
 const L=r.length,here=[['driving',turn,'broken'],['driving',lane,'solid'],['shoulder',edge,'none']],plain=[['driving',lane,'solid'],['shoulder',edge,'none']]
 const open=w=>[['driving',w,'none'],...here.slice(1)],make=(side,s,end)=>({s,lanes:at==='end'?lanes(plain,side,'solid',end-s):lanes(side,plain,'solid',end-s)})
 const relink=(sec,key,map)=>{for(const l of sec.lanes)if(at==='end'?l.id<0:l.id>0)l.link[key]=map(l.id)}
 const one=at==='end'?-1:1,base=r.sections[0],normal=s=>({s,lanes:lanes(plain,plain,'broken',1)})
 if(at==='end'){
  const a=L-long-taper,b=L-long,A=normal(0),B=make(open([0,turn]),a,b),C=make(here,b,L)
  relink(A,'successor',i=>i+one);relink(B,'predecessor',i=>i===one?null:i-one);r.sections=[A,B,C]
 }else{
  const a=long,b=long+taper,A=make(here,0,a),B=make(open([turn,0]),a,b),C=normal(b)
  relink(C,'predecessor',i=>i+one);relink(B,'successor',i=>i===one?null:i-one);r.sections=[A,B,C]
 }
 r.turnLanes=[one];void base;return r
}
export function hamlets(b,made,{roundabout}){
 const n0=b.n;b.n=b.fresh
 const nodes={},edges=[],E=(a,c,o)=>edges.push([a,c,o]),node=(k,x,y,o={})=>{nodes[k]={x,y,district:'de',...o}}
 // -------------------------------------------------------------- old town
 const D={district:'de',speed:13.9,type:'town'},Q={...D,speed:8.3},ringRoad=P.street({lane:3.2,park:2.1,walk:2}),lane2=P.lane({lane:2.6,walk:1.4,centre:'none'}),one=oneWay()
 const T=made.tees.south
 node('T',T.x,T.y,{main:[1,2],district:'ring',arms:T.arms,name:'Abzweig Altenau'})
 node('V0',4300,-800,{main:[1,2],zebra:[0]});node('W1',4085,-880,{main:[0,1]});node('W2',4062,-1085,{main:[0,1],corner:11});node('S1',4180,-1235,{main:[0,1],corner:9});node('S2',4425,-1245,{main:[0,1]});node('E2',4545,-1090,{main:[0,1],corner:10});node('E1',4520,-880,{main:[0,1]})
 node('M',4300,-1012,{name:'Marktplatz Altenau',corner:7,material:'cobbles'});node('a',4188,-938);node('b',4412,-930);node('c',4178,-1122);node('d',4424,-1128)
 E('T','V0',{profile:P.rural({lane:3.25,edge:.9}),speed:16.7,type:'rural',district:'ring',name:'Altenauer Straße',half:4.2})
 for(const [p,q,name] of [['V0','W1','Oberer Stadtgraben'],['W1','W2','Westgraben'],['W2','S1','Mühlgraben'],['S1','S2','Unterer Stadtgraben'],['S2','E2','Ostgraben'],['E2','E1','Badgraben'],['E1','V0','Schlossgraben']])E(p,q,{profile:ringRoad,...D,name})
 E('V0','M',{profile:lane2,...Q,name:'Obere Gasse',material:'cobbles'})
 for(const [p,q,name] of [['W1','a','Weberstraße'],['a','M','Webergasse'],['M','b','Schmiedgasse'],['b','E1','Schmiedstraße'],['W2','c','Gerberstraße'],['c','M','Gerbergasse'],['M','d','Bäckergasse'],['d','E2','Bäckerstraße'],['a','c','Enge Gasse'],['d','b','Turmgasse'],['c','S1','Brückengasse'],['d','S2','Klostergasse']])E(p,q,{profile:one,...Q,name,material:'cobbles'})
 // ------------------------------------------------- single-track roads
 const way={district:'ring',speed:11.1,type:'rural',half:3.2,profile:[[['driving',WIDE,'none'],['shoulder',.45,'none']],[['driving',WIDE,'none'],['shoulder',.45,'none']],'none'],shape:singleTrack}
 const r=(k,x,y,z=0,o={})=>node(k,x,y,{z,district:'ring',corner:9,...o})
 r('R1',3700,-1130,1);r('R2',3250,-1300,6);r('R3',2700,-1200,8);r('R4',2350,-950,4);r('R5',2500,-650,1);r('R6',3000,-720,3);r('R7',3450,-810,2)
 r('Q1',5000,-1130,2);r('Q2',5500,-1010,4);r('Q3',6050,-1200,8);r('Q4',6250,-1560,5,{corner:14});r('Q5',5600,-1690,3);r('Q6',4950,-1560,2)
 // Bent ways: [from, to, name, turn at the start, turn at the end] in radians.
 for(const [p,q,name,u,v] of [['W2','R1','Rebweg',.12,-.2],['R1','R2','Rebweg',.3,.25],['R2','R3','Hangweg',-.35,.4],['R3','R4','Hangweg',.35,-.3],['R4','R5','Weiherweg',-.3,.45],['R5','R6','Weiherweg',.4,-.35],['R6','R7','Feldweg',.35,.3],['R7','W1','Feldweg',-.3,.15],['R3','R6','Hohlweg',.4,-.4],['R1','R7','Querweg',.35,-.6],
  ['E2','Q1','Lerchenweg',-.12,.3],['Q1','Q2','Lerchenweg',-.3,.35],['Q2','Q3','Birkenweg',.3,-.35],['Q3','Q4','Birkenweg',.35,.3],['Q4','Q5','Auweg',-.35,.4],['Q5','Q6','Auweg',.35,-.35],['Q6','S2','Kapellenweg',-.3,.12],['Q1','Q6','Eichenweg',.4,-.4],['Q2','Q5','Langer Weg',-.4,.4]]){
  const A=nodes[p],B=nodes[q],h=Math.atan2(B.y-A.y,B.x-A.x);E(p,q,{...way,name,curve:[h+u,h+v]})
 }
 // ------------------------------------------------------- business park
 const K=made.tees.north,wide={district:'works',speed:13.9,type:'town',profile:[...Array(2)].map(()=>[['driving',3.5,'broken'],['driving',3.5,'solid'],['biking',1.8,'curb'],walk(2.4)]).concat(['solid solid'])},plain={district:'works',speed:13.9,type:'town',profile:P.lane({lane:3.75,walk:2})}
 const g=(k,x,y,o={})=>node(k,x,y,{district:'works',...o})
 g('G1',K.x,K.y,{arms:K.arms,name:'Gewerbepark',district:'ring',signals:[[0],[1],[2]],green:11,corner:7})
 g('G2',5300,900,{signals:[[0],[1],[2],[3]],green:10,zebra:true,crossing:'bars',corner:8,name:'Große Kreuzung'});g('G3',5300,1190,{signals:true,green:12});g('G4',5640,900);g('G5',5640,1190,{corner:12});g('G6',4960,900);g('G7',4960,1190)
 // Two side roads, 55 m apart on opposite sides.
 g('X1',5440,900,{main:[0,1]});g('X2',5495,900,{main:[0,1]});g('X3',5495,760);g('X4',5640,765)
 E('G1','G2',{...wide,name:'Gewerbestraße'});E('G2','G3',{...wide,name:'Gewerbestraße'});E('G6','G2',{...wide,name:'Industriestraße West'});E('G2','X1',{...wide,name:'Industriestraße Ost'})
 E('X1','X2',{...plain,name:'Industriestraße Ost'});E('X2','G4',{...plain,name:'Industriestraße Ost'});E('X1','G5',{...plain,name:'Werkstraße',curve:[half,-.1+half*.5]});E('X3','X2',{...plain,name:'Hafenstraße'})
 E('X3','X4',{...plain,name:'Hafenstraße'});E('X4','G4',{...plain,name:'Ostring'});E('G4','G5',{...plain,name:'Ostring'});E('G5','G3',{...plain,name:'Nordring'});E('G3','G7',{...plain,name:'Nordring'});E('G7','G6',{...plain,name:'Westring'})
 // ------------------------------------------ mixed off-road course, see mixed.js
 const hub=[4470,1245],trail=mixedCourse(b,hub,2);nodes.G7.main=[0,1]
 node('H0',...hub,{z:2,district:'ring',corner:8,name:'Geländepark Altenau',arms:[[trail,'start',PI-.6,3.4],[trail,'end',PI+.6,3.4]]})
 E('G7','H0',{profile:P.rural({lane:3,edge:.7}),speed:13.9,type:'rural',district:'ring',name:'Zum Geländepark',curve:[PI-.05,PI-.14]})
 // Two roads into tunnels: the way to Ingo City and back, see ingo.js.
 const tube={district:'ring',speed:13.9,type:'town',profile:P.lane({lane:3.6,walk:1.8}),elev:L=>[[0,0,0],[L-122,4,0],[L,4,0]],shape:r=>{r.tunnel=[r.length-112,r.length]}}
 g('I1',5300,1440,{z:4});g('I2',5765,1440,{z:4});E('G3','I1',{...tube,name:'Ingo-City-Allee'});E('G5','I2',{...tube,name:'Lindenweg'})
 const town=b.graph(nodes,edges);b.fresh=b.n;b.n=n0;void roundabout
 made.pads.push({name:'de-altenau',x0:4050,x1:4555,y0:-1255,y1:-795,z:0},{name:'works',x0:4930,x1:5700,y0:740,y1:1240,z:0})
 return {...made,town,mixed:trail}
}
