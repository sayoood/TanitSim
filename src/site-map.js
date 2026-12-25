// Maps of the OpenDRIVE worlds: the small navigation map and the large one.
const {min,max,round,hypot,sin,cos,PI}=Math
const cache=new WeakMap()
// Everything is drawn once into paths, in metres around the origin of the map.
function paths(w){
 let p=cache.get(w);if(p)return p
 const net=w.net,o=net.origin,groups=new Map(),houses=new Path2D(),slots=new Path2D(),lines=new Path2D(),names=[]
 for(const l of net.lanes){
  let sum=0;for(let i=0;i<l.n;i++)sum+=l.W[i]
  const width=round(sum/l.n*2)/2+.35,dirt=l.road.name==='Forest trail',key=(dirt?'d':'a')+width
  if(!groups.has(key))groups.set(key,{width,dirt,path:new Path2D()})
  const q=groups.get(key).path
  for(let i=0;i<l.n;i+=3)q[i?'lineTo':'moveTo'](l.X[i]-o.x,l.Z[i]-o.z)
  q.lineTo(l.X[l.n-1]-o.x,l.Z[l.n-1]-o.z)
 }
 for(const s of w.solids??[]){
  if(s.r||min(s.w,s.l)<3)continue
  const c=cos(s.h),k=sin(s.h),a=s.w/2,b=s.l/2
  ;[[-a,-b],[a,-b],[a,b],[-a,b]].forEach(([x,z],i)=>houses[i?'lineTo':'moveTo'](s.x-o.x+x*c-z*k,s.z-o.z+x*k+z*c));houses.closePath()
 }
 for(const s of w.slots??[]){
  const c=cos(s.h),k=sin(s.h),a=s.w/2,b=s.l/2
  ;[[-a,-b],[a,-b],[a,b],[-a,b]].forEach(([x,z],i)=>slots[i?'lineTo':'moveTo'](s.x-o.x+x*c-z*k,s.z-o.z+x*k+z*c));slots.closePath()
 }
 const seen=new Set()
 if(w.hall){const q=w.hall;houses.rect(q.x0-o.x,q.z0-o.z,q.x1-q.x0,q.z1-q.z0);names.push({name:q.name,x:(q.x0+q.x1)/2-o.x,z:q.z0-o.z-9,l:9999})}
 for(const r of net.roads){if(!r.name||r.junction>=0&&r.junction!==-1||seen.has(r.name)||r.length<90)continue;seen.add(r.name);const i=r.X.length>>1;names.push({name:r.name,x:r.X[i]-o.x,z:r.Z[i]-o.z,l:r.length})}
 let a=1e9,b=1e9,c=-1e9,d=-1e9
 for(const l of net.lanes)for(let i=0;i<l.n;i+=8){a=min(a,l.X[i]);b=min(b,l.Z[i]);c=max(c,l.X[i]);d=max(d,l.Z[i])}
 cache.set(w,p={groups:[...groups.values()],houses,slots,lines,names,box:[a,b,c,d]});return p
}
export const siteBox=sim=>paths(sim.world).box
// Draw in the current transform: metres, centred on (x,z).
export function drawSite(c,sim,x,z,scale,detail=true){
 const w=sim.world,p=paths(w),o=w.net.origin,site=sim.site
 c.save();c.translate(o.x-x,o.z-z);c.lineCap='round';c.lineJoin='round'
 if(detail){c.fillStyle='#25313a';c.fill(p.houses)}
 for(const g of p.groups){c.strokeStyle=g.dirt?'#6a5a45':'#4e5e68';c.lineWidth=max(g.width,1.3/scale);c.stroke(g.path)}
 if(detail&&scale>1.2){c.strokeStyle='#a9bac4';c.lineWidth=.22;c.stroke(p.slots)}
 // The planned way of the car.
 const lane=w.net.lanes[sim.ego.site?.lane]
 if(lane){
  c.beginPath();let first=true
  for(const [l,from] of [[lane,sim.ego.site.m],...(site.path??[]).slice(0,6).map(i=>[w.net.lanes[i],0])])for(let i=0;i<l.n;i+=2){if(l.M[i]<from)continue;c[first?'moveTo':'lineTo'](l.X[i]-o.x,l.Z[i]-o.z);first=false}
  c.strokeStyle='#5bf0cd';c.lineWidth=max(1.5,2/scale);c.stroke()
 }
 if(sim.trip?.kind==='site'){
  const p=sim.trip.path;c.beginPath();p.forEach((q,i)=>c[i?'lineTo':'moveTo'](q.x-o.x,q.z-o.z));c.strokeStyle='#1d5f58';c.lineWidth=max(3,3.4/scale);c.stroke()
  const g=p.at(-1);c.beginPath();c.arc(g.x-o.x,g.z-o.z,max(3,7/scale),0,PI*2);c.fillStyle='#ffb26b';c.fill()
 }
 const bay=site.park?.slot!=null?w.slots?.[site.park.slot]:null
 if(bay){c.save();c.translate(bay.x-o.x,bay.z-o.z);c.rotate(bay.h);c.strokeStyle='#ffd166';c.lineWidth=.5;c.strokeRect(-bay.w/2,-bay.l/2,bay.w,bay.l);c.restore()}
 for(const a of sim.cars){if(!a.w)continue;c.save();c.translate(a.x-o.x,a.z-o.z);c.rotate(a.h);c.fillStyle=a.parked?'#7d909c':a.target?'#ffb35c':'#e3edf6';const k=max(1,2.2/(scale*a.w));c.fillRect(-a.w*k/2,-a.l*k/2,a.w*k,a.l*k);c.restore()}
 c.fillStyle='#ff9f78';for(const a of sim.people){c.beginPath();c.arc(a.x-o.x,a.z-o.z,max(.45,1.5/scale),0,PI*2);c.fill()}
 c.restore()
}
export function miniSite(c,sim){
 const e=sim.ego,scale=sim.site.pilot==='park'?7:/^(ring|race|offroad)$/.test(sim.site.region)?1.15:2.07
 c.fillStyle='#19232b';c.fillRect(0,0,510,272)
 c.save();c.translate(255,169);c.scale(scale,scale);c.rotate(-e.h);drawSite(c,sim,e.x,e.z,scale);c.restore()
}
export function siteNames(c,sim,X,Y,zoom){
 const p=paths(sim.world),o=sim.world.net.origin
 c.font='600 12px Segoe UI';c.textAlign='center'
 for(const n of p.names){if(n.l*zoom<110)continue;const x=X({x:n.x+o.x}),y=Y({z:n.z+o.z});c.lineWidth=4;c.strokeStyle='#18252ccc';c.strokeText(n.name,x,y);c.fillStyle='#c9d8df';c.fillText(n.name,x,y)}
}
