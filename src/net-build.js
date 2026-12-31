// Writes OpenDRIVE networks from short descriptions. Coordinates here are
// OpenDRIVE: x east, y north, hdg counter-clockwise from east, t to the left.
import {planPoint,polyAt} from './net.js'
const {sin,cos,PI,min,max,abs,hypot,tan,atan2}=Math
const wrap=a=>atan2(sin(a),cos(a))
export const deg=PI/180
const flat=a=>[{sOffset:0,a,b:0,c:0,d:0}]
// Smooth change from a to b over the length L.
export const blend=(a,b,L,s=0,key='s')=>({[key]:s,a,b:0,c:3*(b-a)/L**2,d:-2*(b-a)/L**3})
// One lane as [type, width, outer mark, options]. A width may be [from,to].
export function lanes(left,right,centre='none',length=0){
 const row=(id,[type,w,mark='none',o={}])=>({id,type,
  width:Array.isArray(w)?[blend(w[0],w[1],length,0,'sOffset')]:flat(w),
  marks:marks(mark,o),link:{predecessor:id,successor:id},...(o.speed?{speed:o.speed}:{}),...(o.material?{material:o.material}:{}),...(o.height?{height:o.height}:{})})
 return [...left.map((l,i)=>row(i+1,l)).reverse(),{id:0,type:'none',width:[],marks:marks(centre,{}),link:{}},...right.map((l,i)=>row(-i-1,l))]
}
const marks=(m,o)=>{
 if(m==='none')return []
 const [type,color='standard',weight='standard']=m.split('/')
 return [{sOffset:0,type,color,weight,width:weight==='bold'?.25:o.paint??.12}]
}
// Road templates per region. Widths in metres, curb lane first from the axis.
const walk=(w,material)=>['sidewalk',w,'none',{height:.15,material}]
export const profiles={
 street:(o={})=>{const s=[['driving',o.lane??3.25,'solid'],['parking',o.park??2.2,'curb'],walk(o.walk??3.2,o.pave)];return [s,s,'broken']},
 lane:(o={})=>{const s=[['driving',o.lane??3.1,'curb'],walk(o.walk??2.2,o.pave)];return [s,s,o.centre??'broken']},
 avenue:(o={})=>{const s=[['driving',3.25,'broken'],['driving',3.35,'solid'],['parking',2.3,'curb'],walk(o.walk??4,o.pave)];return [s,s,o.centre??'solid solid/yellow']},
 boulevardCn:(o={})=>{const s=[['median',1.2,'solid/yellow'],['driving',3.5,'broken'],['driving',3.5,'broken'],['driving',3.5,'solid'],['median',1.6,'curb'],['biking',3.2,'curb'],walk(o.walk??4.5,'paving')];return [s,s,'none']},
 cityUs:(o={})=>{const s=[['driving',3.5,'broken'],['driving',3.5,'solid'],['parking',2.45,'curb'],walk(o.walk??4.2,'concrete')];return [s,s,'solid solid/yellow']},
 rural:(o={})=>{const s=[['driving',o.lane??3.5,'solid'],['shoulder',o.edge??.75,'none']];return [s,s,o.centre??'broken']},
 motorway:(n=3,o={})=>[[['shoulder',.75,'none']],[...Array.from({length:n},(_,i)=>['driving',3.75,i===n-1?'solid/standard/bold':'broken',{paint:.15}]),['shoulder',o.shoulder??2.75,'none']],'solid/standard/bold'],
 ramp:(o={})=>[[['shoulder',.5,'none']],[['driving',o.lane??4,'solid'],['shoulder',1.5,'none']],'solid'],
 ramp2:()=>[[['shoulder',.5,'none']],[['driving',3.6,'broken'],['driving',3.6,'solid'],['shoulder',1.2,'none']],'solid'],
 track:(o={})=>[[['driving',o.half??6,'solid']].map(l=>['shoulder',l[1],'solid']),[['driving',o.half??6,'solid']],'none'],
 dirt:(o={})=>[[],[['driving',o.lane??4,'none',{material:o.material??'dirt'}]],'none']
}
// Half of the carriageway up to the kerb.
export const halfWidth=profile=>max(...[0,1].map(i=>profile[i].filter(l=>!['sidewalk','none'].includes(l[0])).reduce((n,l)=>n+(Array.isArray(l[1])?max(...l[1]):l[1]),0)))
export class Builder{
 constructor(name,origin={x:0,z:0}){this.net={name,origin,roads:[],junctions:[]};this.n=1;this.at=new Map()}
 // plan: [['L',len],['A',len,curvature],['S',len,k0,k1],['H',x,y,hdg]] (H ends at a pose)
 road(name,{start,plan,profile,sections,elev,speed=13.9,type='town',bank,id,offset,district,material}){
  let [x,y,hdg]=start,s=0
  const geometry=[]
  for(const p of plan){
   let g
   if(p[0]==='L')g={kind:'line',length:p[1]}
   else if(p[0]==='A')g={kind:'arc',length:p[1],k:p[2]}
   else if(p[0]==='S')g={kind:'spiral',length:p[1],k0:p[2],k1:p[3]}
   else g=hermite([x,y,hdg],p.slice(1))
   g={s,x,y,hdg,...g}
   const e=planPoint(g,g.length)
   geometry.push(g);({x,y}=e);hdg=e.hdg;s+=g.length
  }
  const r={id:String(id??this.n++),name,length:s,junction:'-1',link:{},type:[{s:0,type,speed}],plan:geometry,
   elevation:elevation(elev,s),superelevation:bank?elevation(bank,s):[],laneOffset:offset??[],sections:[],objects:[],signals:[],...(district?{district}:{}),...(material?{material}:{})}
  const parts=sections??[[0,profile]]
  parts.forEach(([at,q,edit],i)=>{const end=parts[i+1]?.[0]??s,list=lanes(...q,end-at);edit?.(list,end-at);r.sections.push({s:at,lanes:list})})
  r.end=[x,y,wrap(hdg)];r.start=start
  this.net.roads.push(r);this.at.set(r.id,r);return r
 }
 // A smooth connection between two poses.
 link(name,a,b,o){return this.road(name,{start:a,plan:[['H',...b]],...o})}
 pose(road,end='end',t=0){
  const [x,y,h]=end==='end'?road.end:road.start
  return [x-t*sin(h),y+t*cos(h),h]
 }
 height(road,end='end'){const s=end==='end'?road.length:0;return [polyAt(road.elevation,s),grade(road.elevation,s)]}
 // Join two road ends. Lanes keep their number, or change sides when the
 // reference lines run against each other.
 join(a,ea,b,eb,map=null){
  a.link[ea==='end'?'successor':'predecessor']={type:'road',id:b.id,contact:eb}
  b.link[eb==='end'?'successor':'predecessor']={type:'road',id:a.id,contact:ea}
  const flip=ea===eb?-1:1
  const set=(r,end,other,oe,f)=>{
   const sec=end==='end'?r.sections.at(-1):r.sections[0],to=oe==='end'?other.sections.at(-1):other.sections[0]
   for(const l of sec.lanes)if(l.id)l.link[end==='end'?'successor':'predecessor']=to.lanes.some(q=>q.id===f(l.id))?f(l.id):null
  }
  set(a,ea,b,eb,map??(i=>i*flip));set(b,eb,a,ea,map?(i=>{for(let k=-9;k<=9;k++)if(map(k)===i)return k;return null}):(i=>i*flip))
 }
 // Split or merge without connecting roads (OpenDRIVE direct junction).
 direct(name,rows){
  const id='D'+(this.net.junctions.length+1),j={id,name,type:'direct',connections:[]}
  for(const [from,fe,to,te,links] of rows){
   j.connections.push({id:String(j.connections.length),incoming:from.id,connecting:to.id,contact:te,links:links.map(([a,b])=>({from:a,to:b}))})
   from.link[fe==='end'?'successor':'predecessor']={type:'junction',id}
   to.link[te==='end'?'successor':'predecessor']={type:'junction',id}
  }
  this.net.junctions.push(j);return j
 }
 // arms: [[road,end],...]. options: signals, main (arm numbers with priority),
 // stop, speed, zebra (arm numbers or true), district.
 junction(name,arms,o={}){
  const id=String(this.net.junctions.length+1),j={id,name,connections:[],...(o.district?{district:o.district}:{}),...(o.material?{material:o.material}:{}),arms:arms.map(([r,e])=>[r.id,e])}
  const faces=arms.map(([road,end],i)=>{
   const p=this.pose(road,end),sec=end==='end'?road.sections.at(-1):road.sections[0],u=end==='end'?road.length-sec.s:0
   let t=polyAt(road.laneOffset,end==='end'?road.length:0);const off=t,table=[]
   for(const side of [1,-1]){t=off
    for(const l of sec.lanes.filter(l=>l.id*side>0).sort((a,b)=>abs(a.id)-abs(b.id))){const w=max(0,polyAt(l.width,u,'sOffset'));table.push({l,t:t+side*w/2,w});t+=side*w}}
   const drive=table.filter(r=>['driving','entry','exit','bus','taxi'].includes(r.l.type)&&r.w>1.2),inSign=end==='end'?-1:1
   const [z,g]=this.height(road,end)
   road.link[end==='end'?'successor':'predecessor']={type:'junction',id}
   return {i,road,end,out:wrap(end==='end'?p[2]+PI:p[2]),p,z,g:end==='end'?-g:g,
    inn:drive.filter(r=>r.l.id*inSign>0).sort((a,b)=>abs(a.l.id)-abs(b.l.id)),exit:drive.filter(r=>r.l.id*inSign<0).sort((a,b)=>abs(a.l.id)-abs(b.l.id))}
  })
  for(const a of faces)for(const b of faces){
   if(a===b||!a.inn.length||!b.exit.length)continue
   if(o.ban?.some(([p,q])=>p===a.i&&q===b.i))continue
   // Positive to the left in OpenDRIVE.
   const turn=wrap(b.out-(a.out+PI)),kind=abs(turn)<.6?'straight':turn>0?'left':'right'
   const n=a.inn.length,m=b.exit.length
   let pairs
   if(kind==='straight')pairs=a.inn.map((x,k)=>[x,b.exit[min(k,m-1)]]).filter((_,k)=>k<m)
   else if(kind==='right')pairs=[[a.inn[n-1],b.exit[m-1]]]
   else pairs=[[a.inn[0],b.exit[0]]]
   if(o.dual?.some(([p,q])=>p===a.i&&q===b.i)&&n>1&&m>1)pairs=[[a.inn[0],b.exit[0]],[a.inn[1],b.exit[1]]]
   // A middle lane without its own way joins the straight or the left turn.
   if(n>1){
    const outs=faces.filter(q=>q!==a&&q.exit.length&&!o.ban?.some(([p,r])=>p===a.i&&r===q.i)).map(q=>[q,wrap(q.out-(a.out+PI))])
    const ahead=outs.find(q=>abs(q[1])<.6)?.[0],mainWay=ahead??outs.find(q=>q[1]>=.6)?.[0]??outs[0]?.[0]
    if(mainWay===b)a.inn.forEach((x,k)=>{
     const right=k===n-1&&outs.some(q=>q[1]<=-.6),left=k===0&&outs.some(q=>q[1]>=.6)
     if(!right&&!left&&!pairs.some(p=>p[0]===x))pairs.push([x,b.exit[min(k,m-1)]])
    })
   }
   // Lanes that a filmed or measured crossing connects: {'0>1':[[lane in, lane out],...]}, counted from the middle line.
   if(o.pairs)pairs=(o.pairs[a.i+'>'+b.i]??[]).map(([p,q])=>[a.inn[p],b.exit[q]]).filter(([p,q])=>p&&q)
   for(const [x,y] of pairs){
    const A=this.pose(a.road,a.end,x.t),B=this.pose(b.road,b.end,y.t),h0=wrap(a.out+PI),h1=b.out
    const g=hermite([A[0],A[1],h0],[B[0],B[1],h1]),len=g.length
    const road={id:String(this.n++),name:name+' '+kind,length:len,junction:id,link:{predecessor:{type:'road',id:a.road.id,contact:a.end},successor:{type:'road',id:b.road.id,contact:b.end}},
     type:[{s:0,type:'town',speed:o.speed??(kind==='straight'?a.road.type.at(-1).speed:kind==='left'?7:5.6)}],plan:[{s:0,x:A[0],y:A[1],hdg:h0,...g}],
     elevation:[cubic(0,a.z,-a.g,b.z,b.g,len)],superelevation:[],laneOffset:[{...blend(x.w/2,y.w/2,len)}],
     sections:[{s:0,lanes:[{id:0,type:'none',width:[],marks:[],link:{}},{id:-1,type:'driving',width:[blend(x.w,y.w,len,0,'sOffset')],marks:[],link:{predecessor:x.l.id,successor:y.l.id}}]}],objects:[],signals:[],
     ...(a.road.district?{district:a.road.district}:{}),...(a.road.material?{material:a.road.material}:{})}
    this.net.roads.push(road);this.at.set(road.id,road)
    j.connections.push({id:String(j.connections.length),incoming:a.road.id,connecting:road.id,contact:'start',links:[{from:x.l.id,to:-1}]})
   }
  }
  // Two phases for opposite arms, or one phase per listed group.
  if(o.signals){
   const groups=o.signals===true?pairsOf(faces):o.signals,green=o.green??13,amber=3,red=o.red??1.6
   let t=o.shift??0;const rows=[]
   for(const g of groups){for(const i of g)rows.push({arm:i,from:t,to:t+green});t+=green+amber+red}
   j.program={cycle:t-(o.shift??0),amber,rows:rows.map(r=>({...r,from:r.from-(o.shift??0),to:r.to-(o.shift??0)})),shift:o.shift??0,redAmber:faces.some(f=>f.road.district==='us'||f.road.district==='cn')?0:1}
  }
  j.rule=o.signals?'signals':o.stop?'stop':o.main?'priority':'right'
  if(o.main)j.main=o.main
  // Stop lines, zebras and signal heads belong to the incoming roads.
  for(const f of faces){
   const s=d=>f.end==='end'?f.road.length-d:d,dir=f.end==='end'?1:-1
   const zebra=o.zebra===true||o.zebra?.includes?.(f.i)
   if(zebra)f.road.objects.push({id:'z'+id+'-'+f.i,type:'crosswalk',name:o.crossing??'zebra',s:s(3.6),t:0,zOffset:0,hdg:0,length:3.4,width:0})
   if(f.inn.length&&(o.signals||j.rule==='stop'||o.main&&!o.main.includes(f.i)))
    f.road.objects.push({id:'l'+id+'-'+f.i,type:'roadMark',name:o.main&&!o.signals&&j.rule!=='stop'?'giveWay':'stopLine',s:s(zebra?6.6:1.4),t:0,zOffset:0,hdg:0,length:.5,width:0})
   if(f.inn.length&&o.signals)f.road.signals.push({id:'S'+id+'-'+f.i,name:'signal',s:s(zebra?6.2:1),t:0,zOffset:0,dynamic:true,country:'OpenDRIVE',type:'1000001',subtype:'-1',value:-1,text:'',orientation:dir>0?'+':'-',junction:id,arm:f.i})
   else if(f.inn.length&&j.rule==='stop')f.road.signals.push(sign(this,f,s(zebra?8:2.5),dir,'stop'))
   else if(f.inn.length&&o.main)f.road.signals.push(sign(this,f,s(zebra?8.4:3.5),dir,o.main.includes(f.i)?'priority':'yield'))
  }
  this.net.junctions.push(j);return j
 }
 // Streets as a graph. nodes {name:{x,y,z,signals,main,arms:[[road,end,out]],...}},
 // edges [a,b,{profile,curve:[ha,hb],elev,...}]. Returns the roads by "a-b".
 graph(nodes,edges,base={}){
  const out={},of=(n,o)=>o.half??halfWidth(o.profile)
  const dirs=e=>{const [a,b,o={}]=e,A=nodes[a],B=nodes[b],h=atan2(B.y-A.y,B.x-A.x);return [o.curve?.[0]??h,o.curve?.[1]??h]}
  const inc={}
  for(const e of edges){const [ha,hb]=dirs(e),o={...base,...e[2]};(inc[e[0]]??=[]).push({e,end:'start',h:ha,half:of(e[0],o)});(inc[e[1]]??=[]).push({e,end:'end',h:hb+PI,half:of(e[1],o)})}
  // Trim each street behind the kerbs of the streets that cross it.
  const radius=(name,row)=>{
   const n=nodes[name];if(n.r)return n.r
   const others=[...inc[name].filter(q=>q!==row).map(q=>[q.h,q.half]),...(n.arms??[]).map(a=>[a[2],a[3]??5])]
   if(!others.length)return 0
   return max(...others.map(([h,w])=>{const d=abs(sin(h-row.h));return d<.35?6:w/max(.5,d)+(n.corner??5)}))
  }
  for(const e of edges){
   const [a,b,q={}]=e,o={...base,...q},A=nodes[a],B=nodes[b],[ha,hb]=dirs(e)
   const ra=radius(a,inc[a].find(r=>r.e===e)),rb=radius(b,inc[b].find(r=>r.e===e))
   const s=[A.x+cos(ha)*ra,A.y+sin(ha)*ra,ha],t=[B.x-cos(hb)*rb,B.y-sin(hb)*rb,hb],L=hypot(t[0]-s[0],t[1]-s[1])
   const elev=o.elev?(typeof o.elev==='function'?o.elev(L):o.elev):[[0,A.z??0,0],[L,B.z??0,0]]
   const {profile,speed,type,district,material}=o
   const r=this.road(o.name??a+' '+b,{id:o.id,start:s,plan:o.curve?[['H',...t]]:[['L',L]],profile,speed,type,district,material,elev:o.curve?elev.map(v=>v[0]===L?[1e9,...v.slice(1)]:v):elev})
   if(o.curve)r.elevation=elevation(elev.map(v=>v[0]===L?[r.length,...v.slice(1)]:v),r.length)
   if(o.shape)o.shape(r)
   if(o.bridge)r.bridge=o.bridge.map(v=>v<0?r.length+v:v)
   out[a+'-'+b]=r
  }
  const joints={}
  for(const [name,n] of Object.entries(nodes)){
   const arms=[...(inc[name]??[]).map(q=>[out[q.e[0]+'-'+q.e[1]],q.end]),...(n.arms??[]).map(a=>[a[0],a[1]])]
   if(arms.length<2)continue
   joints[name]=this.junction(n.name??name,arms,{district:base.district,...n})
  }
  return {roads:out,joints}
 }
 sign(road,s,t,name,o={}){const q={id:'g'+road.id+'-'+road.signals.length,name,s,t,zOffset:o.zOffset??2.1,dynamic:false,country:o.country??'DE',type:name,subtype:'-1',value:o.value??-1,text:o.text??'',orientation:o.orientation??(t<0?'+':'-')};road.signals.push(q);return q}
 object(road,type,name,s,t,o={}){const q={id:'o'+road.id+'-'+road.objects.length,type,name,s,t,zOffset:0,hdg:0,length:1,width:1,height:1,...o};road.objects.push(q);return q}
}
function sign(b,f,s,dir,name){
 const sec=f.end==='end'?f.road.sections.at(-1):f.road.sections[0],side=dir>0?-1:1
 let t=0;for(const l of sec.lanes)if(l.id*side>0&&!['sidewalk','none'].includes(l.type))t+=polyAt(l.width,0,'sOffset')
 const country=f.road.district==='us'?'US':f.road.district==='cn'?'CN':'DE',no={DE:{stop:'206',yield:'205',priority:'306'},US:{stop:'R1-1',yield:'R1-2'},CN:{stop:'GB5768-2.2',yield:'GB5768-2.3'}}[country]
 return {id:'g'+f.road.id+'-'+f.end,name,s,t:side*(t+.6),zOffset:2.1,dynamic:false,country,type:no[name]??name,subtype:'-1',value:-1,text:country==='US'&&name==='stop'?'ALL WAY':'',orientation:dir>0?'+':'-'}
}
const pairsOf=faces=>{
 const left=[...faces],out=[]
 while(left.length){
  const a=left.shift(),i=left.findIndex(b=>abs(wrap(b.out-a.out-PI))<.6)
  out.push(i>=0?[a.i,left.splice(i,1)[0].i]:[a.i])
 }
 return out
}
const grade=(list,s)=>{if(!list?.length)return 0;let q=list[0];for(const p of list)if(p.s<=s+1e-9)q=p;const u=s-q.s;return q.b+u*(2*q.c+3*u*q.d)}
const cubic=(s,z0,g0,z1,g1,L)=>({s,a:z0,b:g0,c:(3*(z1-z0)-L*(2*g0+g1))/L**2,d:(L*(g0+g1)-2*(z1-z0))/L**3})
// Heights as [[s,z],...] or [[s,z,grade],...] joined by cubics.
export function elevation(rows,length){
 if(!rows?.length)return [{s:0,a:0,b:0,c:0,d:0}]
 const p=rows.map(r=>[...r]).filter((r,i,a)=>!i||r[0]>a[i-1][0]+1e-6)
 const g=p.map((r,i)=>r[2]??(i&&i<p.length-1?(p[i+1][1]-p[i-1][1])/(p[i+1][0]-p[i-1][0]):0))
 // No overshoot at a crest or on a flat piece.
 for(let i=1;i<p.length-1;i++)if(p[i][2]==null&&((p[i+1][1]-p[i][1])*(p[i][1]-p[i-1][1])<=0))g[i]=0
 const out=p.slice(0,-1).map((r,i)=>cubic(r[0],r[1],g[i],p[i+1][1],g[i+1],p[i+1][0]-r[0]))
 if(p.length===1||p.at(-1)[0]<length-1e-6)out.push({s:p.at(-1)[0],a:p.at(-1)[1],b:g.at(-1),c:0,d:0})
 return out
}
// Cubic between two poses with the handles of a circular arc.
export function hermite([x0,y0,h0],[x1,y1,h1]){
 const dx=x1-x0,dy=y1-y0,D=hypot(dx,dy),turn=abs(wrap(h1-h0)),a=min(2.6,turn)
 const handle=a<.02?D/3:4/3*tan(a/4)*D/(2*sin(a/2))
 const c=cos(h0),n=sin(h0),U=dx*c+dy*n,V=-dx*n+dy*c,m0=3*handle,r=h1-h0,mu=3*handle*cos(r),mv=3*handle*sin(r)
 const g={kind:'param',range:'normalized',au:0,bu:m0,cu:3*U-2*m0-mu,du:m0+mu-2*U,av:0,bv:0,cv:3*V-mv,dv:mv-2*V}
 let len=0,px=0,py=0
 for(let i=1;i<=200;i++){const p=i/200,u=p*(g.bu+p*(g.cu+p*g.du)),v=p*p*(g.cv+p*g.dv);len+=hypot(u-px,v-py);px=u;py=v}
 return {...g,length:len}
}
