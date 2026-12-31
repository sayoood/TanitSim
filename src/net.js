// Road networks with OpenDRIVE semantics. Pure logic for the simulation, the
// renderer and the editor. The network itself is plain data (see SPEC below).
//
// net   {name, origin:{x,z}, roads:[road], junctions:[junction]}
// road  {id, name, length, junction:'-1'|id, link:{predecessor,successor}, type:[{s,type,speed}],
//        plan:[{s,x,y,hdg,length,kind:'line'|'arc'|'spiral'|'poly3'|'param',...}],
//        elevation, superelevation, laneOffset: [{s,a,b,c,d}],
//        sections:[{s, lanes:[{id,type,width:[{sOffset,a,b,c,d}],marks:[{sOffset,type,weight,color,width}],
//                              link:{predecessor,successor}, speed, height, material}]}],
//        objects:[{id,type,name,s,t,zOffset,hdg,length,width,height,radius}],
//        signals:[{id,name,s,t,zOffset,dynamic,country,type,subtype,value,text,orientation}]}
// link  {type:'road'|'junction', id, contact:'start'|'end'}
// junction {id, name, connections:[{id,incoming,connecting,contact,links:[{from,to}]}], program}
//
// OpenDRIVE: x east, y north, hdg counter-clockwise from east, t left of the
// reference line. World: X east, Z south, h clockwise from north.
const {sin,cos,PI,min,max,abs,hypot,floor,ceil,atan2,sqrt}=Math
const wrap=a=>atan2(sin(a),cos(a))
const clamp=(v,l,h)=>max(l,min(h,v))
export const STEP=.5
export const drivable=new Set(['driving','entry','exit','onRamp','offRamp','bidirectional','connectingRamp','bus','taxi','HOV'])
export const paved=new Set([...drivable,'shoulder','stop','parking','biking','restricted','border','median','sidewalk','curb'])
const poly=(list,s,key='s')=>{
 if(!list?.length)return 0
 let q=list[0]
 for(const p of list){if(p[key]<=s+1e-9)q=p;else break}
 const u=s-q[key]
 return q.a+u*(q.b+u*(q.c+u*q.d))
}
const slope=(list,s)=>{
 if(!list?.length)return 0
 let q=list[0]
 for(const p of list){if(p.s<=s+1e-9)q=p;else break}
 const u=s-q.s
 return q.b+u*(2*q.c+u*3*q.d)
}
export {poly as polyAt}
// One element of the reference line at the local distance u.
export function planPoint(g,u){
 const {x,y,hdg}=g,c=cos(hdg),n=sin(hdg)
 if(g.kind==='line')return {x:x+u*c,y:y+u*n,hdg,k:0}
 if(g.kind==='arc'){
  if(abs(g.k)<1e-9)return {x:x+u*c,y:y+u*n,hdg,k:0}
  const a=hdg+u*g.k
  return {x:x+(sin(a)-n)/g.k,y:y-(cos(a)-c)/g.k,hdg:a,k:g.k}
 }
 if(g.kind==='spiral'){
  // Gauss-Legendre on short pieces keeps the clothoid within a tenth of a millimetre.
  const rate=(g.k1-g.k0)/g.length,parts=max(1,ceil(u/8)),d=u/parts
  let X=0,Y=0
  for(let i=0;i<parts;i++)for(const [q,w] of [[.1127016653792583,.2777777777777778],[.5,.4444444444444444],[.8872983346207417,.2777777777777778]]){
   const v=(i+q)*d,a=hdg+v*(g.k0+.5*rate*v)
   X+=w*d*cos(a);Y+=w*d*sin(a)
  }
  return {x:x+X,y:y+Y,hdg:hdg+u*(g.k0+.5*rate*u),k:g.k0+rate*u}
 }
 const at=(U,V,dU,dV,ddU,ddV)=>{
  const m=hypot(dU,dV)||1
  return {x:x+U*c-V*n,y:y+U*n+V*c,hdg:hdg+atan2(dV,dU),k:(dU*ddV-dV*ddU)/m**3}
 }
 if(g.kind==='poly3')return at(u,g.a+u*(g.b+u*(g.c+u*g.d)),1,g.b+u*(2*g.c+3*u*g.d),0,2*g.c+6*u*g.d)
 const f=g.range==='normalized'?1/g.length:1,p=u*f
 return at(g.au+p*(g.bu+p*(g.cu+p*g.du)),g.av+p*(g.bv+p*(g.cv+p*g.dv)),
  g.bu+p*(2*g.cu+3*p*g.du),g.bv+p*(2*g.cv+3*p*g.dv),2*g.cu+6*p*g.du,2*g.cv+6*p*g.dv)
}
function sectionAt(road,s){
 let i=0
 while(i+1<road.sections.length&&road.sections[i+1].s<=s+1e-9)i++
 return i
}
// Lanes from left to right with their outer and inner lateral limits.
export function crossSection(road,s){
 const i=sectionAt(road,s),section=road.sections[i],u=s-section.s,t0=poly(road.laneOffset,s)
 const rows=[]
 let t=t0
 for(const l of section.left){const w=max(0,poly(l.width,u,'sOffset'));rows.unshift({lane:l,t0:t,t1:t+w,w});t+=w}
 const tMax=t
 t=t0
 for(const l of section.right){const w=max(0,poly(l.width,u,'sOffset'));rows.push({lane:l,t0:t,t1:t-w,w});t-=w}
 return {rows,tMax,tMin:t,t0,index:i}
}
export function speedAt(road,s,lane=null){
 if(lane?.speed)return lane.speed
 let v=13.9
 for(const r of road.type??[])if(r.s<=s+1e-9&&r.speed)v=r.speed
 return v
}
// Rectangular arms of a junction joined by fillets. Used by the surface test
// and the renderer, so both agree on what is asphalt.
export function junctionOutline(net,j){
 const arms=[]
 for(const a of j.arms){
  const {road,end}=a,s=end==='end'?road.length:0,p=net.pose(road,s),{rows}=crossSection(road,clamp(s,1e-6,road.length-1e-6))
  const drive=rows.filter(r=>r.w>.01&&!['sidewalk','none','curb'].includes(r.lane.type))
  if(!drive.length)continue
  const lo=min(...drive.map(r=>min(r.t0,r.t1))),hi=max(...drive.map(r=>max(r.t0,r.t1)))
  // Look out of the junction. "a" is the left kerb, "b" the right kerb.
  const out=end==='end'?p.h+PI:p.h,point=t=>({x:p.x-cos(p.h)*t,z:p.z-sin(p.h)*t})
  const [left,right]=end==='end'?[point(lo),point(hi)]:[point(hi),point(lo)]
  const walk=side=>rows.filter(r=>r.lane.type==='sidewalk'&&(side*(r.t0+r.t1)>0)).reduce((n,r)=>n+r.w,0)
  const wl=walk(end==='end'?-1:1),wr=walk(end==='end'?1:-1)
  arms.push({road,end,h:wrap(out),a:left,b:right,walkA:wl,walkB:wr,x:p.x,z:p.z,y:p.y})
 }
 if(!arms.length)return null
 const cx=arms.reduce((n,a)=>n+a.x,0)/arms.length,cz=arms.reduce((n,a)=>n+a.z,0)/arms.length
 // Clockwise order seen from above (x east, z south).
 arms.sort((p,q)=>atan2(p.z-cz,p.x-cx)-atan2(q.z-cz,q.x-cx))
 // The simulation uses the coarse line. The picture uses "fine", three times as
 // many points on the same curve, so that a kerb looks round.
 const outline=[],corners=[],fine={outline:[],corners:[]}
 for(let i=0;i<arms.length;i++){
  const p=arms[i],q=arms[(i+1)%arms.length]
  outline.push(p.a,p.b);fine.outline.push(p.a,p.b)
  const curve=arms.length>1?fillet(p.b,p.h,q.a,q.h):[],smooth=arms.length>1?fillet(p.b,p.h,q.a,q.h,3):[]
  corners.push({points:[p.b,...curve,q.a],walk:min(p.walkB,q.walkA),from:p,to:q})
  outline.push(...curve);fine.outline.push(...smooth);fine.corners.push({...corners.at(-1),points:[p.b,...smooth,q.a]})
 }
 return {arms,outline,corners,fine,y:arms.reduce((n,a)=>n+a.y,0)/arms.length}
}
// Quadratic corner between two kerbs that leave the junction along h1 and h2.
function fillet(p,h1,q,h2,dense=1){
 const ax=sin(h1),az=-cos(h1),bx=sin(h2),bz=-cos(h2),den=ax*bz-az*bx
 const gap=hypot(q.x-p.x,q.z-p.z)
 if(abs(den)<.08||gap<.4)return []
 // Intersection of the kerbs extended into the junction.
 const u=((q.x-p.x)*bz-(q.z-p.z)*bx)/den,v=((q.x-p.x)*az-(q.z-p.z)*ax)/den
 if(u>.01||v>.01||u<-60||v<-60)return []
 const cx=p.x+u*ax,cz=p.z+u*az,out=[]
 const n=max(4,min(16,ceil(gap/.9)))*dense
 for(let i=1;i<n;i++){const t=i/n,w=1-t;out.push({x:w*w*p.x+2*w*t*cx+t*t*q.x,z:w*w*p.z+2*w*t*cz+t*t*q.z})}
 return out
}
export function inside(poly,x,z){
 let hit=false
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const a=poly[i],b=poly[j]
  if((a.z>z)!==(b.z>z)&&x<(b.x-a.x)*(z-a.z)/(b.z-a.z)+a.x)hit=!hit
 }
 return hit
}
// Prepare tables, the lane graph and the spatial index. Returns the source
// data together with query functions. The source object is not modified.
export function compile(source){
 const origin=source.origin??{x:0,z:0},net={source,name:source.name,origin,roads:[],byId:new Map(),lanes:[],laneByKey:new Map(),junctions:[],junctionById:new Map()}
 for(const r of source.roads){
  const n=max(2,ceil(r.length/STEP)+1),d=r.length/(n-1)
  const X=new Float64Array(n),Z=new Float64Array(n),H=new Float64Array(n),K=new Float64Array(n),Y=new Float64Array(n)
  let g=0,last=null
  for(let i=0;i<n;i++){
   const s=min(r.length,i*d)
   while(g+1<r.plan.length&&r.plan[g+1].s<=s+1e-9)g++
   const p=planPoint(r.plan[g],min(s-r.plan[g].s,r.plan[g].length+1e-6))
   X[i]=origin.x+p.x;Z[i]=origin.z-p.y;K[i]=-p.k;Y[i]=poly(r.elevation,s)
   let h=PI/2-p.hdg
   if(last!=null)h=last+wrap(h-last)
   H[i]=last=h
  }
  const road={...r,n,d,X,Z,H,K,Y,index:net.roads.length,sections:r.sections.map((q,i)=>({
   s:q.s,end:r.sections[i+1]?.s??r.length,index:i,
   left:q.lanes.filter(l=>l.id>0).sort((a,b)=>a.id-b.id),right:q.lanes.filter(l=>l.id<0).sort((a,b)=>b.id-a.id),centre:q.lanes.find(l=>l.id===0)??{id:0,marks:[]}}))}
  net.roads.push(road);net.byId.set(String(r.id),road)
 }
 const pose=(road,s,t=0)=>{
  const f=clamp(s/road.d,0,road.n-1),i=min(road.n-2,floor(f)),u=f-i,{X,Z,H,K,Y}=road
  const h=H[i]+(H[i+1]-H[i])*u,bank=poly(road.superelevation,s)
  return {x:X[i]+(X[i+1]-X[i])*u-cos(h)*t,z:Z[i]+(Z[i+1]-Z[i])*u-sin(h)*t,h,k:K[i]+(K[i+1]-K[i])*u,
   y:Y[i]+(Y[i+1]-Y[i])*u+(bank?t*Math.tan(bank):0),grade:slope(road.elevation,s),bank}
 }
 net.pose=pose
 for(const j of source.junctions??[]){
  const arms=[]
  for(const road of net.roads)for(const [key,end] of [['predecessor','start'],['successor','end']]){
   const l=road.link?.[key]
   if(road.junction==='-1'&&l?.type==='junction'&&String(l.id)===String(j.id))arms.push({road,end})
  }
  const q={...j,arms,lanes:[]}
  q.shape=j.virtual||j.type==='direct'?null:junctionOutline(net,q)
  net.junctions.push(q);net.junctionById.set(String(j.id),q)
 }
 // ---------------------------------------------------------------- lanes
 for(const road of net.roads)for(const sec of road.sections){
  for(const l of [...sec.left,...sec.right]){
   if(!drivable.has(l.type))continue
   const dir=l.id<0?1:-1,L=sec.end-sec.s,n=max(2,ceil(L)+1)
   const lane={key:road.id+':'+sec.index+':'+l.id,road,sec,id:l.id,dir,type:l.type,data:l,junction:road.junction==='-1'?null:String(road.junction),
    n,X:new Float64Array(n),Z:new Float64Array(n),H:new Float64Array(n),Y:new Float64Array(n),W:new Float64Array(n),S:new Float64Array(n),M:new Float64Array(n),next:[],prev:[],conflicts:[],index:net.lanes.length}
   for(let i=0;i<n;i++){
    const u=i/(n-1)*L,s=dir>0?sec.s+u:sec.end-u,safe=clamp(s,sec.s+1e-6,sec.end-1e-6)
    const row=crossSection(road,safe).rows.find(r=>r.lane===l),p=pose(road,s,(row.t0+row.t1)/2)
    lane.X[i]=p.x;lane.Z[i]=p.z;lane.Y[i]=p.y;lane.W[i]=row.w;lane.S[i]=s
    // Single track: both directions drive in the middle, and apart where the road is wide enough.
    if(road.single){const t=(row.t0+row.t1)/2,u=max(0,min(1,(row.w-1.6)/1.0)),k=u*u*(3-2*u),q=pose(road,s,t*k);lane.X[i]=q.x;lane.Z[i]=q.z;lane.W[i]=row.w*(2-k)}
    lane.M[i]=i?lane.M[i-1]+hypot(p.x-lane.X[i-1],p.z-lane.Z[i-1]):0
   }
   for(let i=0;i<n;i++){
    const a=max(0,i-1),b=min(n-1,i+1),h=atan2(lane.X[b]-lane.X[a],lane.Z[a]-lane.Z[b])
    lane.H[i]=i?lane.H[i-1]+wrap(h-lane.H[i-1]):h
   }
   lane.length=lane.M[n-1];lane.speed=speedAt(road,sec.s+.01,l)
   net.lanes.push(lane);net.laneByKey.set(lane.key,lane)
  }
 }
 const laneOf=(road,section,id)=>road&&net.laneByKey.get(road.id+':'+section+':'+id)
 for(const lane of net.lanes){
  const {road,sec,dir}=lane,key=dir>0?'successor':'predecessor',link=lane.data.link?.[key]
  // Neighbours that travel the same way.
  const side=dir>0?sec.right:sec.left,i=side.indexOf(lane.data)
  lane.inner=i>0?laneOf(road,sec.index,side[i-1].id)??null:null
  lane.outer=i<side.length-1?laneOf(road,sec.index,side[i+1].id)??null:null
  const join=target=>{if(target&&target!==lane&&!lane.next.includes(target)){lane.next.push(target);target.prev.push(lane)}}
  const inner=dir>0?sec.index+1:sec.index-1
  if(inner>=0&&inner<road.sections.length){join(laneOf(road,inner,link??lane.id));continue}
  const out=road.link?.[key]
  if(!out)continue
  if(out.type==='road'){
   const to=net.byId.get(String(out.id))
   if(to&&link!=null)join(laneOf(to,out.contact==='end'?to.sections.length-1:0,link))
   continue
  }
  const j=net.junctionById.get(String(out.id)),end=dir>0?'end':'start'
  for(const c of j?.connections??[]){
   if(String(c.incoming)!==String(road.id))continue
   const via=net.byId.get(String(c.connecting))
   if(!via)continue
   const back=c.contact==='end'?via.link?.successor:via.link?.predecessor
   if(back&&back.contact&&String(back.id)===String(road.id)&&back.contact!==end)continue
   for(const m of c.links)if(m.from===lane.id)join(laneOf(via,c.contact==='end'?via.sections.length-1:0,m.to))
  }
 }
 for(const lane of net.lanes)if(lane.junction)net.junctionById.get(lane.junction)?.lanes.push(lane)
 for(const lane of net.lanes)lane.turn=lane.junction?turnOf(lane):null
 for(const j of net.junctions)crossings(j)
 // ---------------------------------------------------------------- index
 const cell=8,grid=new Map(),keyOf=(x,z)=>floor(x/cell)*100003+floor(z/cell)
 for(const road of net.roads){
  const stride=max(1,floor(4/road.d))
  for(let i=0;i<road.n;i+=stride){
   const s=min(road.length,i*road.d),{tMin,tMax}=crossSection(road,clamp(s,1e-6,road.length-1e-6)),h=road.H[i]
   const seen=new Set()
   for(let t=tMin-3;t<=tMax+3+cell/2;t+=cell/2){
    const v=min(t,tMax+3),x=road.X[i]-cos(h)*v,z=road.Z[i]-sin(h)*v
    for(const [a,b] of [[0,0],[3,0],[-3,0],[0,3],[0,-3]]){
     const k=keyOf(x+a,z+b)
     if(seen.has(k))continue
     seen.add(k)
     let list=grid.get(k);if(!list)grid.set(k,list=[])
     const row=list.find(r=>r[0]===road.index)
     if(!row)list.push([road.index,i,i]);else{row[1]=min(row[1],i);row[2]=max(row[2],i)}
    }
   }
  }
 }
 const projectOn=(road,x,z,from,to)=>{
  // Nearest of the coarse samples, then Newton along the curved line.
  let best=Infinity,at=from
  for(let i=from;i<=to;i+=2){const q=(road.X[i]-x)**2+(road.Z[i]-z)**2;if(q<best){best=q;at=i}}
  let s=at*road.d,p
  for(let n=0;n<4;n++){
   p=pose(road,s)
   const dx=x-p.x,dz=z-p.z,along=dx*sin(p.h)-dz*cos(p.h),t=-(dx*cos(p.h)+dz*sin(p.h))
   const next=clamp(s+along/max(.2,1+p.k*t),0,road.length)
   if(abs(next-s)<1e-4){s=next;break}
   s=next
  }
  p=pose(road,s)
  const dx=x-p.x,dz=z-p.z
  return {s,t:-(dx*cos(p.h)+dz*sin(p.h)),over:dx*sin(p.h)-dz*cos(p.h),p}
 }
 net.projectOn=(road,x,z)=>projectOn(road,x,z,0,road.n-1)
 // What lies under a point. A height selects the deck at a bridge.
 net.locate=(x,z,y=null)=>{
  const list=grid.get(keyOf(x,z))
  let best=null,score=Infinity
  if(list)for(const [index,i0,i1] of list){
   const road=net.roads[index],q=projectOn(road,x,z,max(0,i0-8),min(road.n-1,i1+8))
   if(abs(q.over)>.35)continue
   const c=crossSection(road,clamp(q.s,1e-6,road.length-1e-6))
   if(q.t>c.tMax+.02||q.t<c.tMin-.02)continue
   const row=c.rows.find(r=>q.t<=max(r.t0,r.t1)&&q.t>=min(r.t0,r.t1))
   if(!row||row.lane.type==='none')continue
   const deck=pose(road,q.s,q.t).y
   if(y!=null&&deck>y+1.6)continue
   const rank=(y==null?0:4*abs(deck-y))+(drivable.has(row.lane.type)?0:1)+(road.junction==='-1'?0:.2)+.05*abs(q.t-(row.t0+row.t1)/2)
   if(rank<score){score=rank;best={road,s:q.s,t:q.t,lane:row.lane,row,type:row.lane.type,y:deck,h:q.p.h,grade:q.p.grade,bank:q.p.bank,k:q.p.k,section:c.index}}
  }
  if(!best||!paved.has(best.type)||best.type==='sidewalk'){
   for(const j of net.junctions){
    const o=j.shape
    if(!o||abs(x-o.arms[0].x)>120||abs(z-o.arms[0].z)>120||y!=null&&abs(o.y-y)>1.6)continue
    if(inside(o.outline,x,z))return {road:null,junction:j,type:'driving',y:o.y,h:0,grade:0,bank:0,k:0,lane:null}
   }
  }
  return best
 }
 // Nearest lane for a vehicle that may stand anywhere, heading optional.
 net.nearestLane=(x,z,h=null,reach=14,y=null)=>{
  let best=null,score=Infinity
  const seen=new Set()
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const [index] of grid.get(keyOf(x+a*cell,z+b*cell))??[])seen.add(index)
  for(const index of seen)for(const lane of net.lanesOfRoad[index]){
   const q=net.onLane(lane,x,z)
   if(q.dist>reach)continue
   if(y!=null&&abs(q.y-y)>2.5)continue
   const turn=h==null?0:abs(wrap(h-q.h))
   const rank=q.dist+3.4*turn+(lane.junction?.4:0)
   if(rank<score){score=rank;best={lane,...q}}
  }
  return best
 }
 net.lanesOfRoad=net.roads.map(r=>net.lanes.filter(l=>l.road===r))
 net.onLane=(lane,x,z)=>{
  let best=Infinity,at=0
  for(let i=0;i<lane.n;i++){const q=(lane.X[i]-x)**2+(lane.Z[i]-z)**2;if(q<best){best=q;at=i}}
  let m=0,dist=Infinity,d=0
  for(const i of [at-1,at]){
   if(i<0||i>=lane.n-1)continue
   const ax=lane.X[i],az=lane.Z[i],bx=lane.X[i+1]-ax,bz=lane.Z[i+1]-az,l=bx*bx+bz*bz||1,u=clamp(((x-ax)*bx+(z-az)*bz)/l,0,1)
   const px=ax+u*bx,pz=az+u*bz,q=hypot(x-px,z-pz)
   if(q<dist){dist=q;m=lane.M[i]+u*(lane.M[i+1]-lane.M[i]);const h=atan2(bx,-bz);d=(x-px)*cos(h)+(z-pz)*sin(h)}
  }
  const p=net.along(lane,m)
  return {m,d,dist,h:p.h,y:p.y,w:p.w}
 }
 // Pose on a lane, metres from its beginning in travel direction, d to the right.
 net.along=(lane,m,d=0)=>{
  const f=clamp(m,0,lane.length),M=lane.M
  let lo=0,hi=lane.n-1
  while(hi-lo>1){const i=(lo+hi)>>1;if(M[i]<=f)lo=i;else hi=i}
  const u=(f-M[lo])/(M[hi]-M[lo]||1),h=lane.H[lo]+(lane.H[hi]-lane.H[lo])*u,over=m-f
  return {x:lane.X[lo]+(lane.X[hi]-lane.X[lo])*u+d*cos(h)+over*sin(h),z:lane.Z[lo]+(lane.Z[hi]-lane.Z[lo])*u+d*sin(h)-over*cos(h),h,
   y:lane.Y[lo]+(lane.Y[hi]-lane.Y[lo])*u,w:lane.W[lo]+(lane.W[hi]-lane.W[lo])*u,s:lane.S[lo]+(lane.S[hi]-lane.S[lo])*u,
   pitch:atan2(lane.Y[hi]-lane.Y[lo],M[hi]-M[lo]||1),k:wrap(lane.H[hi]-lane.H[lo])/(M[hi]-M[lo]||1)}
 }
 // Shortest route between two lanes, in lanes. Changing lanes costs a little.
 net.route=(from,to)=>{
  const cost=new Map([[from,0]]),back=new Map(),open=[[0,from]]
  while(open.length){
   let b=0
   for(let i=1;i<open.length;i++)if(open[i][0]<open[b][0])b=i
   const [c,lane]=open.splice(b,1)[0]
   if(lane===to){const path=[to];let q=to;while(back.has(q)){q=back.get(q);path.unshift(q)}return path}
   if(c>cost.get(lane)+1e-9)continue
   const add=(n,price)=>{if(n&&price<(cost.get(n)??Infinity)){cost.set(n,price);back.set(n,lane);open.push([price,n])}}
   for(const n of lane.next)add(n,c+lane.length+(n.turn&&n.turn!=='straight'?12:0))
   add(lane.inner,c+25);add(lane.outer,c+25)
  }
  return null
 }
 return net
}
export function turnOf(lane){
 const a=lane.H[0],b=lane.H[lane.n-1],d=wrap(b-a)
 return abs(d)<.5?'straight':abs(d)>2.6?'uturn':d>0?'right':'left'
}
// Pairs of connecting lanes that meet, with the metres where they do.
function crossings(j){
 const reach=2.7
 for(let a=0;a<j.lanes.length;a++)for(let b=a+1;b<j.lanes.length;b++){
  const p=j.lanes[a],q=j.lanes[b]
  if(p.prev[0]&&p.prev[0]===q.prev[0])continue
  let a0=Infinity,a1=-1,b0=Infinity,b1=-1
  for(let i=0;i<p.n;i++)for(let k=0;k<q.n;k++){
   if(abs(p.X[i]-q.X[k])>reach||abs(p.Z[i]-q.Z[k])>reach||hypot(p.X[i]-q.X[k],p.Z[i]-q.Z[k])>reach)continue
   a0=min(a0,p.M[i]);a1=max(a1,p.M[i]);b0=min(b0,q.M[k]);b1=max(b1,q.M[k])
  }
  if(a1<0)continue
  const merge=p.next[0]&&p.next[0]===q.next[0]
  p.conflicts.push({lane:q,from:a0,to:a1,otherFrom:b0,otherTo:b1,merge});q.conflicts.push({lane:p,from:b0,to:b1,otherFrom:a0,otherTo:a1,merge})
 }
}
// Structural errors that would break the simulation. An empty list is good.
export function checkNet(source){
 const errors=[],ids=new Set()
 if(!source?.roads?.length)return ['The network has no roads']
 for(const r of source.roads){
  if(ids.has(String(r.id)))errors.push('Road '+r.id+' exists twice');ids.add(String(r.id))
  if(!(r.length>0)||r.length>60000)errors.push('Road '+r.id+' has no valid length')
  if(!r.plan?.length)errors.push('Road '+r.id+' has no geometry')
  else{
   let end=0
   for(const [i,g] of r.plan.entries()){
    if(![g.s,g.x,g.y,g.hdg,g.length].every(Number.isFinite))errors.push('Road '+r.id+' has invalid numbers')
    if(abs(g.s-end)>.05)errors.push('Road '+r.id+' has a gap in s at '+g.s)
    end=g.s+g.length
    const n=r.plan[i+1]
    if(n){const p=planPoint(g,g.length);if(hypot(p.x-n.x,p.y-n.y)>.1)errors.push('Road '+r.id+' jumps at s '+end.toFixed(1))}
   }
   if(abs(end-r.length)>.1)errors.push('Road '+r.id+' length differs from its geometry')
  }
  if(!r.sections?.length||r.sections[0].s!==0)errors.push('Road '+r.id+' has no lane section at 0')
 }
 for(const r of source.roads)for(const k of ['predecessor','successor']){
  const l=r.link?.[k]
  if(l?.type==='road'&&!ids.has(String(l.id)))errors.push('Road '+r.id+' links to missing road '+l.id)
  if(l?.type==='junction'&&!source.junctions?.some(j=>String(j.id)===String(l.id)))errors.push('Road '+r.id+' links to missing junction '+l.id)
 }
 return errors
}
