// Rigid-body driving in the first world. The road edge is no wall any more:
// the car may leave the carriageway, climb a kerb, slide over grass and hits
// what really stands there. The solid cells were measured from the drawn
// scene (tools/bake-loop.mjs).
import {grid,parked} from './loop-map.js'
import {startBody,stepBody,read,spec,touch,strike,dent,slide} from './body.js'
import {egoSize,isAudi} from './catalog.js'
import {size} from './traffic.js'
import {collide,note,bodyOf} from './site.js'
import {hub,end,armLength,zc,inside,splitterHulls} from './round.js'
import {localize,halfWidth,divider,straight,radius,startZ,endZ} from './promenade.js'
import {endX} from './side-streets.js'
import {planBay,searchBay,free} from './kerb-park.js'
const {sin,cos,abs,min,max,hypot,floor,atan2,PI,round,sign}=Math
const clamp=(v,l,h)=>max(l,min(h,v)),wrap=a=>atan2(sin(a),cos(a)),ramp=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
// ------------------------------------------------------------ solid cells
let bits=null
function solid(i,j){
 if(!bits){
  bits=new Uint32Array(Math.ceil(grid.w*grid.h/32))
  const raw=typeof Buffer==='undefined'?Uint8Array.from(atob(grid.runs),c=>c.charCodeAt(0)):Buffer.from(grid.runs,'base64')
  let at=0,on=false;for(let p=0;p<raw.length;){let n=0,s=0,b;do{b=raw[p++];n|=(b&127)<<s;s+=7}while(b&128);if(on)for(let k=at;k<at+n;k++)bits[k>>>5]|=1<<(k&31);at+=n;on=!on}
 }
 if(i<0||j<0||i>=grid.w||j>=grid.h)return false
 const k=j*grid.w+i;return (bits[k>>>5]>>>(k&31)&1)===1
}
export const occupied=(x,z)=>solid(floor((x-grid.x)/grid.cell),floor((z-grid.z)/grid.cell))
// One contact that stands for all solid cells inside a box.
// The median barrier of the motorway is known exactly.
function median(L,a,e){
 const [from,to,half]=L.rails;if(e.s<from||e.s>to||abs(e.d)>4)return null
 const p=L.at(e.s),q=a.h-p.h,reach=a.w/2*abs(cos(q))+a.l/2*abs(sin(q)),d=(a.x-p.x)*cos(p.h)+(a.z-p.z)*sin(p.h),k=sign(d)||1,depth=half+reach-abs(d)
 if(depth<=0)return null
 // The corner that is closest to the barrier.
 const u=-k*(sign(cos(q))||1),v=-k*(sign(sin(q))||0),flat=abs(sin(q))<.02
 return {x:a.x+u*a.w/2*cos(a.h)+(flat?0:v)*a.l/2*sin(a.h),z:a.z+u*a.w/2*sin(a.h)-(flat?0:v)*a.l/2*cos(a.h),nx:k*cos(p.h),nz:k*sin(p.h),depth}
}
export function cellContact(a,L=null,near=0){
 const R=hypot(a.w,a.l)/2+.2,r=.02,i0=floor((a.x-R-grid.x)/grid.cell),i1=floor((a.x+R-grid.x)/grid.cell),j0=floor((a.z-R-grid.z)/grid.cell),j1=floor((a.z+R-grid.z)/grid.cell)
 let x=0,z=0,nx=0,nz=0,depth=0,sum=0
 for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){
  if(!solid(i,j))continue
  if(L){const s=near,[from,to]=L.rails;if(s>from&&s<to&&abs(L.project({x:grid.x+(i+.5)*grid.cell,z:grid.z+(j+.5)*grid.cell},s).d)<1.2)continue}
  const c=touch(a,{x:grid.x+(i+.5)*grid.cell,z:grid.z+(j+.5)*grid.cell,r});if(!c)continue
  const w=c.depth+.02;x+=c.x*w;z+=c.z*w;nx+=c.nx*w;nz+=c.nz*w;sum+=w;depth=max(depth,c.depth)
 }
 if(!sum)return null
 const l=hypot(nx,nz);if(l<1e-6)return null
 return {x:x/sum,z:z/sum,nx:nx/l,nz:nz/l,depth}
}
// ---------------------------------------------------------------- surface
const hull=(poly,x,z)=>{let s=0;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const [a,b]=poly[j],[c,d]=poly[i],q=(c-a)*(z-b)-(d-b)*(x-a);if(q){if(s&&sign(q)!==s)return false;s=sign(q)}}return true}
function surface(L,x,z,near){
 const kerb=(v,h=.154)=>({y:h*ramp(-.05,.09,v),type:v<.12?'curb':'paving'})
 // Roundabout with its two terminal loops.
 const dz=z-zc,ax=abs(x),az=abs(dz)
 if(ax<armLength+end.outer+14&&(az<17||ax<39&&az<39)){
  const rc=hypot(x,dz),re=hypot(ax-armLength,dz)
  if(rc<hub.inner+.3)return kerb(hub.inner-rc,.12)
  if(re<end.inner+.3)return kerb(end.inner-re,.12)
  if(max(ax,az)<38){const [u,v]=ax>az?[x>0?-dz:dz,ax]:[dz>0?x:-x,az];if(v>17&&abs(u)<4.4&&splitterHulls.some(h=>hull(h,u,v)))return {y:.12,type:'paving'}}
  if(inside(x,z))return {y:0,type:'asphalt'}
  if(ax>9)return {y:-.03,type:'grass'}
 }
 const p=L.project({x,z},near),d=abs(p.d),w=L.width(p.s),city=L.town(p.s)
 if(city){
  if(d<9.71)return {y:0,type:'asphalt'}
  // East Promenade, then the short arms of the crossings.
  if(x>9&&z<startZ+26&&z>endZ-26&&x<straight+radius+30){
   const q=localize(x,z),l=abs(q.lateral),h=halfWidth(q.u);if(l<h+7&&(x>16||l<h+4)){if(l>h-.1)return kerb(l-h,.146);const m=divider(q.u);if(m>.09&&l<m)return kerb(m-l,.12);return {y:0,type:'asphalt'}}
  }
  for(const s of L.crosses){const c=L.at(s).z,o=abs(z-c);if(o<7.55&&ax<endX+2&&(x<0||abs(c+60)<1))return {y:0,type:'asphalt'};if(o<15&&ax<endX+6&&(x<0||abs(c+60)<1))return kerb(o-7.5,.151)}
  if(d<16)return kerb(d-9.71)
  return {y:.12-.24*ramp(16,26,d),type:d<17?'paving':'grass'}
 }
 if(d<w)return {y:0,type:'asphalt'}
 // Hard shoulder, a gravel strip and then turf.
 if(d<w+.7)return {y:-.012*ramp(w,w+.7,d),type:'gravel'}
 return {y:-.012-.112*ramp(w+.7,w+5,d),type:'grass'}
}
// Heights repeat within a tick, so nearby samples share one look-up.
function sampler(L,near){
 const memo=new Map()
 return (x,z)=>{const k=round(x*8)*100003+round(z*8);let g=memo.get(k);if(!g)memo.set(k,g=surface(L,x,z,near));return g}
}
// ------------------------------------------------------------ parked cars
export const isFree=id=>((Math.imul(id,2654435761)>>>0)>>>7)%5===2
function kerbCars(){
 return parked.filter(p=>!isFree(p[0])).map(([id,s,x,z,h])=>Object.assign(size({id,kind:'car'}),{x,z,h,s,d:0,v:0,dir:1,track:0,still:true,parked:true,brake:false,ground:.018,kerb:true}))
}
export const bays=parked.filter(p=>isFree(p[0])).map(([id,s,x,z,h])=>({i:id,s,x,z,h,w:2.35,l:6.1,parallel:true,y:0}))
export function startLoop(sim,L){
 const e=sim.ego
 sim.kerb=kerbCars();sim.rigid={left:0,surface:'asphalt',off:false};delete e.ride
 startBody(e,sampler(L,e.s));Object.defineProperty(sim,'loop',{value:L,enumerable:false,writable:true,configurable:true})
 return sim
}
// ------------------------------------------------------------------- step
export function stepLoop(sim,cmd,dt,L){
 const e=sim.ego,R=sim.rigid,B=e.body,priorV=e.v,priorH=e.h
 const shift=cmd.reverse===undefined?e.gear:cmd.reverse?-1:1
 if(shift!==e.gear&&abs(e.v)<.15)e.gear=shift
 const changing=shift!==e.gear,throttle=changing?0:clamp(cmd.throttle,0,1),brake=changing?1:clamp(cmd.brake,0,1),lock=cmd.lock??.57,rate=cmd.lock?4.2:1.55
 e.steer+=clamp(lock*clamp(cmd.steer,-1,1)-e.steer,-rate*dt,rate*dt);e.throttle=throttle;e.braking=brake
 const ground=sampler(L,e.s)
 stepBody(e,{throttle,brake,handbrake:!!cmd.handbrake},ground,dt,{weather:sim.cfg.roadGrip===false?{}:R.weather??{},esc:cmd.esc??sim.cfg.esc!==false,drive:cmd.drive??sim.cfg.drive??(e.model==='q4'?'rwd':'awd'),boost:cmd.boost??1})
 // Buildings, trees, posts and barriers.
 const [w,,l]=egoSize(e),pose=()=>({x:e.x,z:e.z,h:e.h,w,l});let hit=false
 for(let n=0;n<2;n++){
  const c=median(L,pose(),e)??cellContact(pose(),L,e.s);if(!c)break
  const v=strike(e,null,c,{mu:.35,height:.5});e.x+=c.nx*c.depth*.9;e.z+=c.nz*c.depth*.9;hit=true;read(e)
  if(v>.35){dent(e,c,v);note(sim,L.motorway(e.s)?'Barrier contact':L.town(e.s)?'Street furniture contact':'Roadside contact',null,v)}
 }
 // Parked cars become free bodies when they are touched.
 for(let i=sim.kerb.length-1;i>=0;i--){const c=sim.kerb[i];if(abs(c.x-e.x)<9&&abs(c.z-e.z)<9&&touch({x:e.x,z:e.z,h:e.h,w:w+.06,l:l+.06},c)){sim.kerb.splice(i,1);sim.cars.push(c)}}
 sim.solids=[];hit=collide(sim,dt)||hit
 slideCars(sim,dt,L)
 e.acc=clamp((e.v-priorV)/dt,-400,400);e.yaw=wrap(e.h-priorH)/dt
 sim.meters+=hypot(B.v[0],B.v[2])*dt;e.wheelTravel+=e.v*dt
 const p=spec(e),sh=sin(e.h),ch=cos(e.h)
 for(let i=0;i<4;i++){const x=(i%2?1:-1)*p.track/2,z=i<2?-p.a:p.b,g=ground(e.x+x*ch-z*sh,e.z+x*sh+z*ch);B.wheel[i]=clamp(g.y-(B.y+x*sin(B.roll)-z*sin(B.pitch)),-.11,.09)}
 Object.assign(e,L.locate(e))
 const g=ground(e.x,e.z),paved=g.type==='asphalt';R.surface=B.ground;R.off=!paved
 R.left=paved?0:R.left+dt;if(R.left>.1&&R.left-dt<=.1)note(sim,'Left the road',null,priorV,false)
 sim.contact=hit;sim.event=hit?sim.lastEvent:R.left>.1?'Off road':''
}
function slideCars(sim,dt,L){
 for(const a of sim.cars){
  if(!a.loose)continue
  const mu=.68*(.55+.45*min(1,abs(sin(atan2(a.vx,-a.vz)-a.h))+.35)),alive=slide(a,mu,dt)
  a.brake=true;a.hazard=true;a.v=alive?a.v:0
  if(!alive)continue
  for(const b of sim.cars){
   if(b===a||abs(b.x-a.x)>9||abs(b.z-a.z)>9)continue
   if(b.w==null)size(b)
   const c=touch(a,b);if(!c)continue
   bodyOf(b);const v=strike(a,b,c);if(v>.6){b.loose=true;b.still=false}
   a.x+=c.nx*c.depth*.5;a.z+=c.nz*c.depth*.5;b.x-=c.nx*c.depth*.5;b.z-=c.nz*c.depth*.5
   if(v>.4){dent(a,c,v);dent(b,{...c,nx:-c.nx,nz:-c.nz},v)}
  }
  const c=cellContact(a,L,sim.ego.s);if(c){const v=strike(a,null,c);a.x+=c.nx*c.depth;a.z+=c.nz*c.depth;if(v>.4)dent(a,c,v)}
 }
}
// --------------------------------------------------------- roadside parking
// Obstacles around a bay: parked cars and the solid cells as small boxes.
function around(sim,slot){
 const out=[...sim.kerb,...sim.cars].filter(c=>hypot(c.x-slot.x,c.z-slot.z)<17).map(c=>({x:c.x,z:c.z,h:c.h,w:c.w??1.9,l:c.l??4.6}))
 for(let x=-9;x<=9;x+=grid.cell)for(let z=-9;z<=9;z+=grid.cell)if(occupied(slot.x+x,slot.z+z))out.push({x:slot.x+x,z:slot.z+z,h:0,w:grid.cell,l:grid.cell})
 for(const o of out)o.reach=hypot(o.w,o.l)/2
 return out
}
export function freeKerbBays(sim){
 const e=sim.ego
 return bays.filter(b=>{const f=(b.x-e.x)*sin(e.h)-(b.z-e.z)*cos(e.h),r=(b.x-e.x)*cos(e.h)+(b.z-e.z)*sin(e.h);return f>10&&f<170&&r>0&&r<12&&cos(b.h-e.h)>.8&&!sim.cars.some(c=>hypot(c.x-b.x,c.z-b.z)<4)}).sort((a,b)=>hypot(a.x-e.x,a.z-e.z)-hypot(b.x-e.x,b.z-e.z))
}
export function seekKerbParking(sim,slot=null){
 slot??=freeKerbBays(sim)[0];if(!slot)return null
 sim.parking={pending:true,slot:slot.i,t:0};return slot
}
// The normal driver keeps control up to the last metres before the bay.
export function nearBay(sim){
 const e=sim.ego,p=sim.parking,slot=bays.find(b=>b.i===p.slot),f=(slot.x-e.x)*sin(e.h)-(slot.z-e.z)*cos(e.h),L=sim.loop;p.t+=1/60;p.gap=f
 const free=!L.crosses.some(c=>{const q=L.at(c),g=(q.x-e.x)*sin(e.h)-(q.z-e.z)*cos(e.h);return g>-7&&g<f})
 if(f<66&&f>6&&free&&f>.9*e.v*e.v/3&&startKerbParking(sim,slot))return false
 if(f<6||p.t>150)sim.parking=null
 return true
}
export function startKerbParking(sim,slot=null){
 const e=sim.ego,L=sim.loop;slot??=freeKerbBays(sim)[0];if(!slot)return null
 const way=cos(slot.h-L.at(slot.s).h)>0?1:-1,d=way*5.35,pose=s=>{const p=L.at(s,d);return {x:p.x,z:p.z,h:way>0?p.h:wrap(p.h+PI)}}
 const lane=pose(slot.s),list=around(sim,slot)
 let plan=planBay(e,slot,lane,{reverse:true});if(!plan||!free(e,slot,lane,plan,list))plan=searchBay(e,slot,lane,list,{reverse:true});if(!plan)return null
 // Drive beside the parked cars to the start of the manoeuvre.
 const b=plan.start,s1=L.project({x:b.x,z:b.z},slot.s).s,span=abs(L.delta(s1,e.s));if(span<9)return null
 const pts=[],n=Math.ceil(span/.12),d0=e.d
 for(let i=12;i<n;i++){
  const u=i/n,k=ramp(0,.55,u),s=e.s+way*span*u,side=d0+(L.project({x:b.x,z:b.z},slot.s).d-d0)*k,p=L.at(s,side);pts.push([p.x,p.z,0,0])
 }
 for(let i=0;i<pts.length;i++){const a=pts[max(0,i-3)],c=pts[min(pts.length-1,i+3)];pts[i][2]=atan2(c[0]-a[0],a[1]-c[1])}
 for(let i=4;i<pts.length-4;i++)pts[i][3]=wrap(pts[i+4][2]-pts[i-4][2])/(.12*8)
 sim.parking={slot:slot.i,legs:[{dir:1,pts,cruise:true},...plan.legs],leg:0,state:{},goal:plan.goal,done:false,t:0}
 return slot
}
