// The operation center in TaniWorld: roads, level ground, walls, stops, footpaths. Runs after the old world is finished:
// it adds roads and lanes behind the old ones and never draws a random number, so nothing old changes (tools/ops-worldcheck.mjs).
// The access joins the Waldweg as a virtual junction, the OpenDRIVE form for an entrance beside a road that is not cut.
import {compile,planPoint} from './net.js'
import {Builder,profiles as P} from './net-build.js'
import {prepare} from './traffic.js'
import {Walls} from './ops-walls.js'
import {X0,FLOOR,ROAD,HALL,hallBox,PLAZA,CANOPY,bays,docks,walls} from './ops-plan.js'
const {PI,abs,min,max,hypot,ceil,floor,atan2,sin,cos,round}=Math
const smooth=(a,b,x)=>{const t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
const ROADNAME='Waldweg'
export function opsWorld(w){
 const net=w.net,o=net.origin,at=(x,y)=>({x:o.x+x,z:o.z-y}),wald=net.roads.find(r=>r.name===ROADNAME)
 if(!wald)return null
 // Station of the old road in front of the hall
 const s0=net.projectOn(wald,o.x+X0,o.z-1066).s,c=net.pose(wald,s0),yW=o.z-c.z,zW=c.y,hW=PI/2-c.h
 const edge=yW+3.75
 // ------------------------------------------------------------ roads
 const b=new Builder('ops',o),T='town'
 const access=b.road('Ops access',{id:'o1',start:[X0,edge+.2,PI/2],plan:[['L',ROAD.y-edge-.2]],profile:P.lane({lane:3.25,walk:2.2,pave:'paving'}),speed:5.6,type:T,district:'ops',elev:[[0,zW-.02,0],[ROAD.y-edge-.2,FLOOR,0]]})
 const L=ROAD,k=L.half,side=L.north-L.south-2*L.r,one=[[],[['driving',L.lane,'none']],'none']
 const loop=b.road('Ops yard',{id:'o2',start:[X0+8,L.south,0],plan:[['L',k-8-L.r],['A',L.r*PI/2,1/L.r],['L',side],['A',L.r*PI/2,1/L.r],['L',2*k-2*L.r],['A',L.r*PI/2,1/L.r],['L',side],['A',L.r*PI/2,1/L.r],['L',k-8-L.r]],profile:one,offset:[{s:0,a:L.lane/2,b:0,c:0,d:0}],speed:4.2,type:T,district:'ops',elev:[[0,FLOOR,0]]})
 b.junction('Ops yard gate',[[access,'end'],[loop,'start'],[loop,'end']],{district:'ops'})
 const id='V1',v={id,name:'Ops entrance',type:'virtual',virtual:true,district:'ops',connections:[],arms:[[access.id,'start']],mainRoad:wald.id,sStart:s0-14,sEnd:s0+14};b.net.junctions.push(v)
 access.link.predecessor={type:'junction',id}
 // Four turning ways. a: pose on the Waldweg lane, right hand traffic
 const pose=(s,t,flip)=>{const p=net.pose(wald,s,t),h=PI/2-p.h;return [p.x-o.x,o.z-p.z,flip?h+PI:h]},w1=1.5,gate=[X0+1.625,edge+.2,PI/2],back=[X0-1.625,edge+.2,-PI/2],R=11
 const single=[[],[['driving',3.2,'none']],'none'],turn=(i,name,from,to,toRoad)=>{const r=b.road(name,{id:'o1'+i,start:from,plan:[['H',...to]],profile:single,offset:[{s:0,a:1.6,b:0,c:0,d:0}],speed:4.5,type:T,district:'ops',elev:[[0,zW-.01,0]]});r.junction=id;if(toRoad)r.link={successor:{type:'road',id:access.id,contact:'start'}},r.sections[0].lanes.forEach(l=>{if(l.id)l.link.successor=-1});else{r.link={predecessor:{type:'road',id:access.id,contact:'start'}};v.connections.push({id:String(v.connections.length),incoming:access.id,connecting:r.id,contact:'start',links:[{from:1,to:-1}]})}return r}
 const ways=[turn(1,'Ops in from town',pose(s0+R,w1,true),gate,true),turn(2,'Ops in from forest',pose(s0-R,-w1,false),gate,true),turn(3,'Ops out to forest',back,pose(s0-R,w1,true),false),turn(4,'Ops out to town',back,pose(s0+R,-w1,false),false)]
 const extra=compile(b.net);for(const r of extra.roads){r.closed=true;r.quiet=true}
 prepare(extra)
 // ------------------------------------------------------------ join: old numbers stay, new ones follow
 const nr=net.roads.length,nl=net.lanes.length
 for(const r of extra.roads){r.index+=nr;net.roads.push(r);net.byId.set(String(r.id),r)}
 for(const l of extra.lanes){l.index+=nl;net.lanes.push(l);net.laneByKey.set(l.key,l)}
 for(const j of extra.junctions){net.junctions.push(j);net.junctionById.set(String(j.id),j)}
 net.lanesOfRoad.push(...extra.lanesOfRoad)
 for(const r of b.net.roads)net.source.roads.push(r);for(const j of b.net.junctions)net.source.junctions.push(j)
 const box=[o.x+X0-75,o.x+X0+75,o.z-HALL.y-40,o.z-yW+12],near=(x,z)=>x>box[0]&&x<box[1]&&z>box[2]&&z<box[3]
 const locate=net.locate,nearest=net.nearestLane
 net.locate=(x,z,y=null)=>{const q=locate(x,z,y);if(q?.lane&&q.type!=='shoulder'||!near(x,z))return q;const e=extra.locate(x,z,y);return e&&(e.type!=='none')&&(!q||e.type!=='sidewalk')?e:q??e}
 net.nearestLane=(x,z,h=null,reach=14,y=null)=>{const q=nearest(x,z,h,reach,y);if(!near(x,z))return q;const e=extra.nearestLane(x,z,h,reach,y);if(!e||e.lane.junction===id)return q;return !q||e.dist+.6<q.dist?e:q}
 // The old lanes of the Waldweg cut into parts, only for the ways of the fleet: a part before the turn, a part after it
 const part=(lane,m0,m1,next,tail)=>{const n=max(2,ceil(m1-m0)+1),q={...lane,key:lane.key+':ops'+net.lanes.length,index:net.lanes.length,alias:lane.index,from:m0,n,next,prev:[],conflicts:[],outer:null,inner:null};for(const f of ['X','Z','H','Y','W','S','M'])q[f]=new Float64Array(n);for(let i=0;i<n;i++){const m=m0+(m1-m0)*i/(n-1),p=net.along(lane,m);q.X[i]=p.x;q.Z[i]=p.z;q.Y[i]=p.y;q.H[i]=i?q.H[i-1]+atan2(sin(p.h-q.H[i-1]),cos(p.h-q.H[i-1])):p.h;q.W[i]=p.w??3;q.S[i]=lane.S[min(lane.n-1,round(m))];q.M[i]=i?q.M[i-1]+hypot(q.X[i]-q.X[i-1],q.Z[i]-q.Z[i-1]):0}
  q.length=q.M[n-1];if(!tail){q.gate=null;q.stopBack=0}net.lanes.push(q);return q}
 const lane=i=>net.lanesOfRoad[wald.index].find(l=>l.dir===i),west=lane(-1),east=lane(1),way=i=>net.lanes.find(l=>l.road===extra.roads.find(r=>r.id==='o1'+i)),mOf=(l,q,end)=>net.onLane(l,q.X[end?q.n-1:0],q.Z[end?q.n-1:0]).m
 const fromTown=part(west,0,mOf(west,way(1),false),[way(1)],false),fromForest=part(east,0,mOf(east,way(2),false),[way(2)],false),toForest=part(west,mOf(west,way(3),true),west.length,west.next,true),toTown=part(east,mOf(east,way(4),true),east.length,east.next,true)
 way(3).next=[toForest];way(4).next=[toTown]
 const enter=new Map([[west.index,fromTown],[east.index,fromForest]])
 // Lanes after a lane, for ways of the fleet
 const follow=l=>{const out=[];for(const n of l.next){if(n.road.closed&&n.road.district!=='ops')continue;out.push(n);const e=enter.get(n.index);if(e)out.push(e)}return out}
 // ------------------------------------------------------------ level ground
 {
  const g=w.land,C=2,{W,H,x0,y0,field}=g,cx=(g.bounds[2]-x0)/(W-1),cy=(g.bounds[3]-y0)/(H-1),rect=[[X0-61,X0+63,ROAD.y+2,hallBox.y1+6,FLOOR],[X0-6.5,X0+6.5,edge+1,ROAD.y+4,null]];void C
  for(let j=floor((edge-20-y0)/cy);j<=ceil((hallBox.y1+26-y0)/cy);j++)for(let i=floor((X0-82-x0)/cx);i<=ceil((X0+84-x0)/cx);i++){
   const x=x0+i*cx,y=y0+j*cy,kk=j*W+i;let best=1e9,z=FLOOR
   for(const [a,b2,c2,d,l] of rect){const q=hypot(max(0,a-x,x-b2),max(0,c2-y,y-d));if(q<best){best=q;z=l??zW+(FLOOR-zW)*max(0,min(1,(y-edge)/(ROAD.y-edge)))}}
   if(best>18||y<edge+1.2)continue
   field[kk]=(z-.07)+(field[kk]-(z-.07))*smooth(1,18,best);g.near[kk]=min(g.near[kk],best)
  }
 }
 // ------------------------------------------------------------ footpath to the town
 const town=net.foot.nodes.filter(n=>n.links.length===1).sort((a,b)=>hypot(a.x-o.x-X0-121,a.z-o.z+1071)-hypot(b.x-o.x-X0-121,b.z-o.z+1071))[0]
 const path=[];{const s1=net.projectOn(wald,town.x,town.z).s;const sA=min(s1-3,wald.length-2);for(let s=sA;s>s0+6.5;s-=4){const p=net.pose(wald,s,5.45-.7*max(0,1-(sA-s)/12));path.push([p.x,p.z,p.y+.02])}
  const add=(x,y,z=FLOOR+.02)=>{const p=at(x,y);path.push([p.x,p.z,z])};add(X0+5.9,edge+2.6,zW+.1);add(X0+4.9,edge+5,zW+.13);add(X0+4.9,ROAD.y-2.5,FLOOR+.15);add(X0+8,ROAD.y+2.6);const cx=X0+k-L.r,cy=L.south+L.r;for(let i=0;i<=6;i++){const a=-PI/2+i/6*PI/2;add(cx+11.4*cos(a),cy+11.4*sin(a))}add(cx+11.4,L.north-6);add(X0+k+1.5,PLAZA.y0+3.4);add(X0+30,PLAZA.y0+3.4);add(X0,PLAZA.y0+3.4)}
 // round the house at the corner, not through it
 {const b=path[0],y=k=>town.y+(b[2]-town.y)*k;path.unshift([town.x,town.z,town.y],[town.x-.1,town.z+3.3,y(.35)],[town.x-.8,town.z+6.1,y(.65)],[town.x-2.1,town.z+7.1,y(.8)],[town.x-4,town.z+7.3,y(.9)])}
 // ------------------------------------------------------------ nothing grows on the new ground
 const onPath=(x,z,r)=>path.some((p,i)=>{const q=path[i+1];if(!q)return false;const dx=q[0]-p[0],dz=q[1]-p[1],u=max(0,min(1,((x-p[0])*dx+(z-p[1])*dz)/(dx*dx+dz*dz||1)));return hypot(x-p[0]-u*dx,z-p[1]-u*dz)<r})
 const inside=(q,r=0)=>{const x=q.x-o.x,y=o.z-q.z;return x>X0-64-r&&x<X0+66+r&&y>edge+.5-r&&y<hallBox.y1+10+r||onPath(q.x,q.z,2.2+r)&&x<X0+118}
 const removed={};for(const key of ['trees','under','street','props']){const list=w[key],stay=list.filter(q=>!inside(q,key==='trees'?2.5:0));removed[key]=list.length-stay.length;if(stay.length!==list.length){list.length=0;list.push(...stay)}}
 {const stay=w.solids.filter(q=>!(['tree','rock','stump','furniture','bush'].includes(q.kind)&&inside(q,q.kind==='tree'?2.5:0)));removed.solids=w.solids.length-stay.length;w.solids.length=0;w.solids.push(...stay)}
 for(const t of w.trees){const x=t.x-o.x,y=o.z-t.z;if(abs(x-X0)<88&&y>edge-1&&y<hallBox.y1+30)t.y=w.land.height(t.x,t.z)-.1}
 // ------------------------------------------------------------ walls, floors, lamps
 for(const [x,y,ww,l,height,kind] of walls()){const p=at(x,y);w.solids.push({x:p.x,z:p.z,h:0,w:ww,l,y:FLOOR-.3,height:height+.3,kind,event:kind==='building'?'Building contact':kind==='pump'?'Charger contact':'Column contact'})}
 const floorOf=(x0,x1,y0,y1,type,kind,y=FLOOR-.02)=>{const a=at(x0,y1),b2=at(x1,y0);w.floors.push({x0:a.x,x1:b2.x,z0:a.z,z1:b2.z,y,type,kind})}
 floorOf(X0-k-L.lane/2-1,X0+k+L.lane/2+1,ROAD.south-L.lane/2-1.5,PLAZA.y0,'asphalt','ops yard');floorOf(PLAZA.x0,PLAZA.x1,PLAZA.y0,PLAZA.y1,'paving','ops plaza',FLOOR);floorOf(hallBox.x0,hallBox.x1,hallBox.y0,hallBox.y1,'concrete','ops hall',FLOOR)
 const lamps=[[X0-5.8,edge+9,0],[X0+7.2,edge+17,PI],[X0-k-3.6,L.south+4,0],[X0-k-3.6,L.north-4,0],[X0+k+6,L.south+4,PI],[X0+k+6,L.north-4,PI]]
 for(const [x,y,h] of lamps){const p=at(x,y);w.solids.push({x:p.x,z:p.z,r:.1,y:FLOOR,height:6,kind:'pole',event:'Lamp post contact'});void h}
 // ------------------------------------------------------------ stops
 const wh=h=>PI/2-h,bay=bays.map((q,i)=>{const p=at(q.x,q.y);return {i,x:p.x,z:p.z,y:FLOOR,h:wh(q.h),row:q.row,tight:q.tight}}),dock=kind=>docks[kind].map((q,i)=>{const p=at(q.x,q.y);return {i,x:p.x,z:p.z,y:FLOOR+.0,h:wh(q.h)}})
 const ops={net:extra,s0,edge,zW,access:net.lanesOfRoad[net.roads.indexOf(extra.roads[0])],loop:net.lanes.find(l=>l.road.id==='o2'),ways:[1,2,3,4].map(way),parts:{fromTown,fromForest,toForest,toTown},follow,path,town,removed,lamps,at,bays:bay,homes:bay.filter(q=>!q.tight),docks:{bot:dock('bot'),humanoid:dock('humanoid')},road:wald,yW,
  hall:{x:at(HALL.x,HALL.y).x,z:at(HALL.x,HALL.y).z,y:FLOOR,w:HALL.w,d:HALL.d,h:HALL.h},canopy:CANOPY}
 ops.stops=taxiStops(w,ops);ops.foot=footGraph(w,ops);w.ops=ops
 void planPoint
 return ops
}
// Stops of the taxis. Two free parking spaces in a row are enough: the taxi steers all four wheels and moves in sideways.
// Streets without parking: at the right edge of the lane, away from crossings; stopping for passengers is allowed there.
const townOf=(x,y)=>x>-930&&x<-590&&y>880&&y<1250?'de':x>-950&&x<-560&&y>-222&&y<322?'us':x>-240&&x<240&&y>-1340&&y<-830?'cn':null
export const TAXIW=1.96
export function taxiStops(w,ops){
 const net=w.net,o=net.origin,rows=new Map(),out=[]
 // The door must open to free ground: the place moves along the kerb until no bench, bin or post stands where guests get out
 const walls=new Walls(w,(x,z)=>!!townOf(x-o.x,o.z-z))
 const open=(lane,m,d)=>{const p=net.along(lane,m,d),c=cos(p.h),s=sin(p.h);let g=9;for(const a of [-.75,0,.75])for(const r of [1.35,1.75,2.15,2.6])g=min(g,walls.gap(p.x+c*r+s*a,p.z+s*r-c*a,p.h,.5,.5,p.y+.15));return g}
 const free=(lane,m,d,reach)=>{let best=m,g=-9;for(let k=0;k*.4<=reach+.01;k++)for(const q of k?[m+k*.4,m-k*.4]:[m]){const a=open(lane,q,d);if(a>.12)return q;if(a>g+.05){g=a;best=q}}return best}
 for(const s of w.slots){if(!s.parallel||s.lane==null)continue;const k=s.lane;let l=rows.get(k);if(!l)rows.set(k,l=[]);l.push(s)}
 const put=(lane,m,d,o2)=>{const p=net.along(lane,m,d),region=townOf(p.x-o.x,o.z-p.z);if(region)out.push({name:lane.road.name,region,lane:lane.index,m,d,x:p.x,z:p.z,y:p.y,h:p.h,...o2})}
 for(const [index,list] of rows){
  const lane=net.lanes[index];if(!lane||lane.junction||lane.road.closed||lane.outer&&lane.outer.type==='driving')continue
  list.sort((a,b)=>a.m-b.m);const picks=[]
  for(let i=0;i<list.length;){
   if(list[i].car){i++;continue}
   let k=i;while(k+1<list.length&&!list[k+1].car&&abs(list[k+1].m-list[k].m-list[k].l)<1.2)k++
   if(k>i){const a=list[i],b=list[k],m0=a.m-a.l/2,m1=b.m+b.l/2;if(m0>13&&m1<lane.length-12)picks.push({m0,m1,a})}
   i=k+1
  }
  for(const q of picks){const e=net.onLane(lane,q.a.x,q.a.z);if(abs(e.d)>4.5||e.d<1)continue;put(lane,free(lane,(q.m0+q.m1)/2,e.d-.06,max(0,(q.m1-q.m0-5.6)/2-1)),e.d-.06,{kind:'bay',m0:q.m0,m1:q.m1})}
 }
 for(const l of net.lanes)if(l.type==='driving'&&!l.junction&&l.alias==null&&!l.road.closed&&!rows.has(l.index)&&!l.outer&&l.speed<9.5&&l.length>90){const d=max(.2,(l.W?.[l.n>>1]??3.2)/2-TAXIW/2-.12);put(l,free(l,l.length*.55,d,14),d,{kind:'kerb'})}
 // at most two stops for one side of a street, far from each other
 const keep=[];for(const s of out)if(keep.filter(k=>k.lane===s.lane).every(k=>abs(k.m-s.m)>40))keep.push(s)
 const count={};for(const s of keep){count[s.name]=(count[s.name]??0)+1;s.no=count[s.name]}
 return keep.map((s,i)=>({...s,i,label:s.name+(count[s.name]>1?' '+s.no:'')}))
}
// The pavements of the town and the path of the hall as one graph. The old graph stays untouched: random walkers do not know the path.
export function footGraph(w,ops){
 const old=w.net.foot,nodes=old.nodes.map(n=>({x:n.x,z:n.z,y:n.y,links:[]})),edges=[]
 const add=(a,b,pts,o={})=>{const M=[0];for(let i=1;i<pts.length;i++)M.push(M[i-1]+hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]));const e={i:edges.length,a,b,pts,M,length:M.at(-1),...o};edges.push(e);nodes[a].links.push(e.i);nodes[b].links.push(e.i);return e}
 for(const e of old.edges)add(e.a,e.b,e.pts,{w:e.w,cross:!!e.cross,old:e.i,arm:e.arm,junction:e.junction,road:e.road?.name,flat:e.flat,curb:e.curb})
 const from=old.nodes.indexOf(ops.town),end=nodes.length;nodes.push({x:ops.path.at(-1)[0],z:ops.path.at(-1)[1],y:ops.path.at(-1)[2],links:[]})
 add(from,end,ops.path,{w:1.7,cross:false,road:'Path to the operation center',own:true})
 // Stops: in the middle of pavements of the town
 const o=w.net.origin,stops=[];for(const e of edges){if(e.cross||e.own||e.length<26)continue;const n=e.length>85?2:1;for(let k=0;k<n;k++){const m=e.length*(k+1)/(n+1),p=onPath(e,m),region=townOf(p.x-o.x,o.z-p.z);if(region)stops.push({i:stops.length,edge:e.i,m,x:p.x,z:p.z,y:p.y,region,name:e.road??'Pavement'})}}
 const count={},no={};for(const s of stops)count[s.name]=(count[s.name]??0)+1;for(const s of stops){no[s.name]=(no[s.name]??0)+1;s.label=s.name+(count[s.name]>1?' '+no[s.name]:'')}
 return {nodes,edges,stops,home:end}
}
export function onPath(e,m,off=0){
 let i=0;while(i<e.M.length-2&&e.M[i+1]<m)i++
 const a=e.pts[i],b=e.pts[i+1],l=e.M[i+1]-e.M[i]||1,u=max(0,min(1,(m-e.M[i])/l)),dx=(b[0]-a[0])/l,dz=(b[1]-a[1])/l
 return {x:a[0]+(b[0]-a[0])*u-dz*off,z:a[1]+(b[1]-a[1])*u+dx*off,y:a[2]+(b[2]-a[2])*u,h:atan2(dx,-dz)}
}
