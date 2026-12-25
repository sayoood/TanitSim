// Data augmentation of recorded drives (0.111). Pure logic, Node and browser, no three import, no Math.random, no Date.now.
// A source manifest (meta with frames, no images) goes in; augmented manifests come out. Everything is derived from
// the recorded states, so an augmented frame is again a state the renderer can draw and the label code can read.
//
//   makeVariants(meta,{count,seed,ops,strength}) -> [{meta,applied,skipped}]
//   augment(meta,ops,seed,strength)              -> one variant
//   augmentations                                 -> catalogue {name:{group,label,help,params,apply}}
//   presets, diversity(meta), interpolateFrame(meta,t), audit(meta,source)
//
// Moving an actor never invents a path: the new state at time t is the recorded state at a warped time tau(t)
// (Catmull-Rom between frames, C1 in position), optionally pushed sideways by a smooth bounded offset. Speeds,
// accelerations, yaw rates and lamps are derived from tau' and tau''. Every operation is audited afterwards
// (overlaps, class limits, smoothness, known ground) and retried milder or skipped with a reason.
import {dimensions,variant,egoSize,kindIndex,vehicles} from './catalog.js'
import {outfit,wardrobe} from './pedestrians.js'
import {cast,byKey,castFor} from './people-cast.js'
import * as Sim from './sim.js'
import {laneGuide} from './lane-guide.js'

export const SCHEMA='tani.augment/1'
const {sin,cos,atan2,hypot,abs,min,max,PI,floor,ceil,sqrt,round}=Math
const clamp=(v,l,h)=>max(l,min(h,v))
const wrap=x=>atan2(sin(x),cos(x))
const lerp=(a,b,u)=>a+(b-a)*u
const smooth=u=>{u=clamp(u,0,1);return u*u*u*(u*(u*6-15)+10)}
const num=Number.isFinite
const clone=x=>structuredClone(x)
export class Skip extends Error{constructor(reason){super(reason);this.skip=reason}}

// ---------- random numbers and hashing
export function hashSeed(s){
 let h=2166136261>>>0
 for(const c of String(s)){h^=c.codePointAt(0);h=Math.imul(h,16777619)>>>0}
 return h>>>0
}
export function rng(seed){
 let a=(typeof seed==='string'?hashSeed(seed):seed>>>0)||1
 const f=()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return ((t^t>>>14)>>>0)/4294967296}
 f.range=(l,h)=>l+(h-l)*f()
 f.int=(l,h)=>floor(f.range(l,h+1))
 f.pick=list=>list[floor(f()*list.length)%list.length]
 f.shuffle=list=>{const o=list.slice();for(let i=o.length-1;i>0;i--){const j=floor(f()*(i+1));[o[i],o[j]]=[o[j],o[i]]};return o}
 f.fork=label=>rng(hashSeed(label)^(a>>>0))
 return f
}
const K=Uint32Array.from('428a2f9871374491b5c0fbcfe9b5dba53956c25b59f111f1923f82a4ab1c5ed5d807aa9812835b01243185be550c7dc372be5d7480deb1fe9bdc06a7c19bf174e49b69c1efbe47860fc19dc6240ca1cc2de92c6f4a7484aa5cb0a9dc76f988da983e5152a831c66db00327c8bf597fc7c6e00bf3d5a7914706ca63511429296727b70a852e1b21384d2c6dfc53380d13650a7354766a0abb81c2c92e92722c85a2bfe8a1a81a664bc24b8b70c76c51a3d192e819d6990624f40e3585106aa07019a4c1161e376c082748774c34b0bcb5391c0cb34ed8aa4a5b9cca4f682e6ff3748f82ee78a5636f84c878148cc7020890befffaa4506cebbef9a3f7c67178f2'.match(/.{8}/g),h=>parseInt(h,16))
export function sha256(text){
 const data=new TextEncoder().encode(text),n=data.length,padded=new Uint8Array(((n+9+63)>>6)<<6)
 padded.set(data);padded[n]=128
 new DataView(padded.buffer).setUint32(padded.length-4,(n*8)>>>0);new DataView(padded.buffer).setUint32(padded.length-8,floor(n/536870912))
 const H=Uint32Array.of(0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19),w=new Uint32Array(64),v=new DataView(padded.buffer)
 const rr=(x,k)=>(x>>>k)|(x<<(32-k))
 for(let o=0;o<padded.length;o+=64){
  for(let i=0;i<16;i++)w[i]=v.getUint32(o+4*i)
  for(let i=16;i<64;i++){const a=w[i-15],b=w[i-2];w[i]=(w[i-16]+(rr(a,7)^rr(a,18)^(a>>>3))+w[i-7]+(rr(b,17)^rr(b,19)^(b>>>10)))>>>0}
  let [a,b,c,d,e,f,g,h]=H
  for(let i=0;i<64;i++){
   const t1=(h+(rr(e,6)^rr(e,11)^rr(e,25))+((e&f)^(~e&g))+K[i]+w[i])>>>0,t2=((rr(a,2)^rr(a,13)^rr(a,22))+((a&b)^(a&c)^(b&c)))>>>0
   h=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0
  }
  H[0]+=a;H[1]+=b;H[2]+=c;H[3]+=d;H[4]+=e;H[5]+=f;H[6]+=g;H[7]+=h
 }
 return Array.from(H,x=>x.toString(16).padStart(8,'0')).join('')
}
export function stable(x){
 if(x===null||typeof x!=='object')return JSON.stringify(x)
 if(Array.isArray(x))return '['+x.map(stable).join(',')+']'
 return '{'+Object.keys(x).sort().filter(k=>x[k]!==undefined).map(k=>JSON.stringify(k)+':'+stable(x[k])).join(',')+'}'
}

// ---------- catalogues
// Linear reflectances of paint (the same table the photographic fleet uses, plus a few saturated colours).
export const paints={black:[.013,.013,.015],graphite:[.052,.055,.060],grey:[.105,.108,.112],silver:[.40,.41,.42],white:[.74,.74,.72],
 navy:[.014,.026,.066],blue:[.030,.085,.21],red:[.27,.014,.013],green:[.020,.045,.032],beige:[.25,.205,.145],lime:[.33,.40,.040],
 orange:[.42,.12,.010],yellow:[.55,.42,.020],teal:[.012,.17,.16],purple:[.10,.02,.16]}
// Shares of new registrations: most cars are white, black, grey or silver.
const usual=['white','white','white','black','black','graphite','grey','grey','silver','silver','silver','blue','navy','red','beige','green']
export const vehicleModels={car:vehicles.slice(0,5).map(v=>v[0]),van:[vehicles[5][0]],truck:['white-box-truck'],bus:['city-transit-bus']}
// Hook for extra catalogues (for example the 0.111 car catalogue): setVehicleModels({car:[...]}).
export const setVehicleModels=m=>Object.assign(vehicleModels,m)
const classOfKind=k=>k==='truck'?'truck':k==='bus'?'bus':k==='car'?'car':k==='cyclist'||k==='rider'?'bike':k==='robot'?'robot':k==='person'?'person':'other'
// Limits per class: speed m/s, longitudinal acceleration [brake, drive] m/s2, lateral acceleration m/s2, corridor margin to known ground (m).
export const limits={car:{v:46,a:[-9,4.5],lat:9,ground:1.1},truck:{v:28,a:[-6.5,2.8],lat:5,ground:1.1},bus:{v:24,a:[-5.5,2.2],lat:4,ground:1.1},
 bike:{v:14,a:[-6,3.2],lat:6,ground:1},person:{v:3.8,a:[-4.5,3.2],lat:5,ground:.9},robot:{v:2.2,a:[-2.5,1.6],lat:3,ground:.9},other:{v:60,a:[-12,8],lat:20,ground:2}}
// Render directives the renderer can draw. 'look' (vehicle paint and model), 'parked' (hide parked cars) and 'objects'
// (cones, barriers) need the view.js / fleet.js / hazard-mesh.js patch of docs/notes-111/augment.md; the others are carried
// in the file but not drawn yet, so the operations that need them say so instead of pretending.
export const renderSupport=['look','parked','objects']
const robotBox={g1:[.5,1.32,.32],h1:[.62,1.8,.38]}
const moto=[.8,1.6,2.1]
const kindName=a=>a.kind
// Box lookup the labels use: meta.variants[id] ?? a.variant ?? variant(kind,id), then meta.boxes ?? dimensions.
export function sizeName(meta,a){return meta.variants?.[a.id]??a.variant??variant(a.kind,a.id)}
export function boxOf(meta,a){
 if(Array.isArray(a.box)&&a.box.length===3&&a.box.every(v=>v>0))return a.box
 const n=sizeName(meta,a)
 return meta.boxes?.[n]??dimensions[n]??(a.kind==='robot'?robotBox[a.model]:null)??[1,1.6,1]
}
const groundClass=k=>k==='person'||k==='robot'?'walk':'road'
const isVehicle=k=>k==='car'||k==='truck'||k==='bus'

// ---------- geometry
// Footprint of an actor as an oriented rectangle. People and riders use a reduced footprint (limbs swing outside).
function foot(meta,a,ego){
 const [w,,l]=ego?egoSize(a):boxOf(meta,a),f=a.kind==='person'||a.kind==='robot'?.62:1
 return {x:a.x,z:a.z,h:a.h,hw:w*f/2,hl:l*f/2}
}
function overlap(p,q,m=0){
 if((p.x-q.x)**2+(p.z-q.z)**2>(hypot(p.hw,p.hl)+hypot(q.hw,q.hl)+m)**2)return false
 // Separating axis test on the four axes of two oriented rectangles (forward = (sin h, -cos h), right = (cos h, sin h)).
 const dx=q.x-p.x,dz=q.z-p.z
 for(const R of [p,q])for(const [ux,uz] of [[sin(R.h),-cos(R.h)],[cos(R.h),sin(R.h)]]){
  const rad=P=>P.hl*abs(ux*sin(P.h)-uz*cos(P.h))+P.hw*abs(ux*cos(P.h)+uz*sin(P.h))
  if(abs(dx*ux+dz*uz)>rad(p)+rad(q)+m)return false
 }
 return true
}
export const footprintOverlap=overlap

// ---------- working context
// A context owns a deep copy of the manifest and an index of tracks (one actor id over consecutive frames).
export function open(meta){
 if(!meta||!Array.isArray(meta.frames)||!meta.frames.length)throw Error('Invalid manifest')
 if(!meta.frames.every((f,i)=>num(f?.time)&&Number.isSafeInteger(f?.tick)&&Array.isArray(f.cars)&&Array.isArray(f.people)&&f.ego&&num(f.ego.x)&&num(f.ego.z)&&num(f.ego.h)&&f.weather&&(!i||f.time>meta.frames[i-1].time)))
  throw Error('Invalid manifest frames')
 const ctx={meta:clone(meta),touched:new Set(),log:[]}
 ctx.source=meta
 index(ctx)
 ctx.base=null
 return ctx
}
const LISTS=['cars','people']
function index(ctx){
 const {frames}=ctx.meta,open=new Map(),tracks=[]
 ctx.t=frames.map(f=>f.time)
 for(let i=0;i<frames.length;i++){
  const seen=new Set()
  for(const list of LISTS)for(const a of frames[i][list]){
   if(a.object)continue
   const key=a.id,tr=open.get(key)
   seen.add(key)
   if(tr&&tr.fi.at(-1)===i-1&&tr.list===list){tr.fi.push(i);tr.a.push(a)}
   else{const n={id:a.id,list,kind:a.kind,fi:[i],a:[a],seg:tracks.length};open.set(key,n);tracks.push(n)}
  }
 }
 ctx.tracks=tracks
 ctx.byId=new Map()
 for(const tr of tracks){if(!ctx.byId.has(tr.id))ctx.byId.set(tr.id,[]);ctx.byId.get(tr.id).push(tr)}
}
const allIds=ctx=>{const s=new Set();for(const f of ctx.meta.frames)for(const l of [f.cars,f.people,f.objects??[],f.elevated??[]])for(const a of l)s.add(a.id);for(const p of ctx.meta.parked??[])s.add(p.id);return s}
function freshId(ctx,kind,like){
 const used=ctx.used??=allIds(ctx)
 // Added actors live in 6000..6999; a car keeps the model its id selects, a person keeps the gait variant.
 let id=6000
 const want=kind==='car'&&like!=null?kindIndex(like):null
 while(id<7000&&(used.has(id)||kind==='person'&&like!=null&&id%2!==like%2||want!=null&&kindIndex(id)!==want))id++
 if(id>=7000)throw new Skip('no free actor id')
 used.add(id);return id
}

// Catmull-Rom sampling of one track at time t; numbers interpolate, flags follow the nearer frame.
function tangents(tr,t,key){
 const n=tr.fi.length,m=[]
 for(let k=0;k<n;k++){
  const a=max(0,k-1),b=min(n-1,k+1)
  m.push(b===a?0:(tr.a[b][key]-tr.a[a][key])/(t[tr.fi[b]]-t[tr.fi[a]]))
 }
 return m
}
function prepare(ctx,tr){
 if(tr.mx&&tr.stamp===ctx.stamp)return
 tr.mx=tangents(tr,ctx.t,'x');tr.mz=tangents(tr,ctx.t,'z');tr.stamp=ctx.stamp
 tr.t0=ctx.t[tr.fi[0]];tr.t1=ctx.t[tr.fi.at(-1)]
}
const hermite=(p0,p1,m0,m1,dt,u)=>{const u2=u*u,u3=u2*u;return (2*u3-3*u2+1)*p0+(u3-2*u2+u)*dt*m0+(-2*u3+3*u2)*p1+(u3-u2)*dt*m1}
export function sample(ctx,tr,t){
 prepare(ctx,tr)
 const n=tr.fi.length,T=ctx.t
 if(n===1)return clone(tr.a[0])
 let k
 if(t<=tr.t0)k=-1;else if(t>=tr.t1)k=n-1
 else{let lo=0,hi=n-1;while(hi-lo>1){const mid=(lo+hi)>>1;if(T[tr.fi[mid]]<=t)lo=mid;else hi=mid};k=lo}
 if(k<0||k===n-1){
  // Extrapolate on the tangent of the end frame, at the speed the actor had there.
  const e=k<0?0:n-1,a=clone(tr.a[e]),dt=t-T[tr.fi[e]],sp=hypot(tr.mx[e],tr.mz[e]),want=abs(a.v??sp)
  const s=sp>1e-6?min(1,want/sp):1
  a.x+=tr.mx[e]*s*dt;a.z+=tr.mz[e]*s*dt
  a.ext=abs(dt)
  return a
 }
 const A=tr.a[k],B=tr.a[k+1],t0=T[tr.fi[k]],t1=T[tr.fi[k+1]],dt=t1-t0,u=(t-t0)/dt,near=u<.5?A:B
 const o={}
 for(const key of Object.keys(near)){
  const a=A[key],b=B[key]
  if(num(a)&&num(b)&&key!=='id'&&key!=='trackId'&&key!=='instance')o[key]=lerp(a,b,u)
  else if(Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every(num)&&b.every(num)&&!key.startsWith('plant'))o[key]=a.map((x,i)=>lerp(x,b[i],u))
  else o[key]=clone(near[key])
 }
 o.x=hermite(A.x,B.x,tr.mx[k],tr.mx[k+1],dt,u);o.z=hermite(A.z,B.z,tr.mz[k],tr.mz[k+1],dt,u)
 o.h=A.h+wrap(B.h-A.h)*u
 return o
}
// Speed of the recorded actor along its own path at time t (central difference of the interpolant).
const speedAt=(ctx,tr,t)=>{const e=.02,a=sample(ctx,tr,t-e),b=sample(ctx,tr,t+e);return hypot(b.x-a.x,b.z-a.z)/(2*e)}

// ---------- known ground and baseline of the source
function ground(ctx){
 if(ctx.ground)return ctx.ground
 const cell=2.5,g={cell,road:new Map(),walk:new Map()}
 const put=(m,x,z)=>{const k=floor(x/cell)+','+floor(z/cell);if(!m.has(k))m.set(k,[]);m.get(k).push(x,z)}
 for(const f of ctx.source.frames){
  put(g.road,f.ego.x,f.ego.z)
  for(const a of f.cars)if(!a.object)put(a.kind==='cyclist'?g.walk:g.road,a.x,a.z),a.kind==='cyclist'&&put(g.road,a.x,a.z)
  for(const a of f.people)put(g.walk,a.x,a.z)
 }
 ctx.ground=g;return g
}
// Known ground: a point close to a recorded position of the same class, or (vehicles) between two recorded lanes,
// that is with recorded positions to its left and right within a lane width and the same stretch of road.
export function nearGround(ctx,kind,x,z,margin,h=null){
 const g=ground(ctx),m=groundClass(kind)==='walk'?g.walk:g.road,c=g.cell,between=m===g.road&&h!=null,reach=between?4.8:margin
 const cx=floor(x/c),cz=floor(z/c),r=ceil(reach/c)
 let left=false,right=false
 const fx=sin(h??0),fz=-cos(h??0),rx=cos(h??0),rz=sin(h??0)
 for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++){
  const p=m.get((cx+i)+','+(cz+j));if(!p)continue
  for(let k=0;k<p.length;k+=2){
   const dx=p[k]-x,dz=p[k+1]-z
   if(dx*dx+dz*dz<=margin*margin)return true
   if(between){
    const along=dx*fx+dz*fz,side=dx*rx+dz*rz
    if(abs(along)<=2.4){if(side>0.3&&side<=4.8)right=true;else if(side<-0.3&&side>=-4.8)left=true}
   }
  }
 }
 return left&&right
}
// Pairs that already overlapped in the source stay allowed (recorded contacts are not our doing).
function baseline(ctx){
 if(ctx.base)return ctx.base
 const set=new Set()
 for(const f of ctx.source.frames)pairs(ctx.source,f,null,(a,b)=>{set.add(pairKey(a.id??EGO,b.id??EGO))})
 return ctx.base=set
}
const pairKey=(a,b)=>a<b?a+'|'+b:b+'|'+a
const EGO=-1
function everyone(meta,f){
 const o=[{id:EGO,a:f.ego,ego:true}]
 for(const l of [f.cars,f.people,f.objects??[]])for(const a of l)if(!a.object||a.kind==='cone'||a.kind==='chicane')o.push({id:a.id,a})
 return o
}
function pairs(meta,f,only,cb,margin=.12){
 const all=everyone(meta,f),fp=all.map(e=>foot(meta,e.a,e.ego))
 for(let i=0;i<all.length;i++){
  const A=all[i]
  for(let j=i+1;j<all.length;j++){
   const B=all[j]
   if(only&&!only.has(A.id)&&!only.has(B.id))continue
   if(!overlap(fp[i],fp[j],margin))continue
   cb(A.a,B.a)
  }
 }
}
const FIELDS=['stride','walk','pivot','settle','longAcc','yawRate','pedal','lean','lamps','driveAcc','ground']
// Position second differences imply an acceleration (C1 position means it stays bounded).
function jerks(ctx,tr,out){
 const {fi,a}=tr
 for(let k=1;k<fi.length-1;k++){
  if(fi[k+1]-fi[k]!==1||fi[k]-fi[k-1]!==1)continue
  const d1=ctx.t[fi[k]]-ctx.t[fi[k-1]],d2=ctx.t[fi[k+1]]-ctx.t[fi[k]]
  out.set(tr.id+'@'+fi[k],hypot((a[k+1].x-a[k].x)/d2-(a[k].x-a[k-1].x)/d1,(a[k+1].z-a[k].z)/d2-(a[k].z-a[k-1].z)/d1)/((d1+d2)/2))
 }
}
// What the recording itself already contains (speed and acceleration extremes, jerks): never blamed on an operation.
function recorded(ctx){
 if(ctx.rec)return ctx.rec
 const r={stats:new Map(),jerk:new Map()},src={t:ctx.source.frames.map(f=>f.time)},tmp={t:src.t,source:ctx.source}
 const c2={meta:ctx.source,t:src.t}
 index(c2)
 for(const tr of c2.tracks){
  const st=r.stats.get(tr.id)??{v:0,lo:0,hi:0}
  for(const x of tr.a){st.v=max(st.v,abs(x.v??0));st.lo=min(st.lo,x.longAcc??0);st.hi=max(st.hi,x.longAcc??0)}
  r.stats.set(tr.id,st);jerks(c2,tr,r.jerk)
 }
 void tmp
 return ctx.rec=r
}
// First problem found for the touched actors, or null. Checks overlaps, class limits, smoothness and known ground.
// Only the frames in which these actors exist are examined.
export function audit(ctx,{ids=ctx.touched,allowEgo=false}={}){
 const only=new Set(ids)
 if(!only.size)return null
 const base=baseline(ctx),frames=ctx.meta.frames,rec=recorded(ctx),scope=new Set(),tracks=[]
 for(const id of only)for(const tr of ctx.byId.get(id)??[]){tracks.push(tr);for(const i of tr.fi)scope.add(i)}
 for(const i of [...scope].sort((p,q)=>p-q)){
  let bad=null
  pairs(ctx.meta,frames[i],only,(a,b)=>{
   if(bad||base.has(pairKey(a.id??EGO,b.id??EGO)))return
   if(allowEgo&&(a.id===undefined||b.id===undefined))return
   bad='overlap of '+(a.id??'ego')+' and '+b.id+' at '+(frames[i].time-frames[0].time).toFixed(2)+' s'
  })
  if(bad)return bad
 }
 for(const tr of tracks){
  const id=tr.id,cls=classOfKind(tr.kind),L=limits[cls],st=rec.stats.get(id)??{v:0,lo:0,hi:0}
  const {fi,a}=tr,vmax=max(L.v,st.v*1.05),amin=min(L.a[0],st.lo*1.05)-.5,amax=max(L.a[1],st.hi*1.05)+.5
  for(let k=0;k<fi.length;k++){
   const q=a[k]
   if(!num(q.x)||!num(q.z)||!num(q.h)||!num(q.v))return 'non-finite state of '+id
   if(abs(q.v)>vmax)return 'speed '+q.v.toFixed(1)+' m/s of '+id+' exceeds the limit of its class'
   if(num(q.longAcc)&&(q.longAcc<amin||q.longAcc>amax))return 'acceleration '+q.longAcc.toFixed(1)+' m/s2 of '+id+' exceeds the limit of its class'
   for(const key of FIELDS)if(key in q&&!num(q[key]))return 'non-finite '+key+' of '+id
   if(!nearGround(ctx,tr.kind,q.x,q.z,L.ground,isVehicle(tr.kind)?q.h:null))return 'actor '+id+' leaves known ground'
  }
  const now=new Map();jerks(ctx,tr,now)
  const cap=cls==='person'?10:cls==='robot'?6:max(L.a[1],-L.a[0])*1.4+L.lat
  for(const [key,acc] of now){const was=rec.jerk.get(key)??0;if(was>cap*3)continue;if(acc>max(cap,was*1.3+1))return 'jerk of '+id+' ('+acc.toFixed(1)+' m/s2)'}
 }
 return null
}

// ---------- primitives that change tracks
// Replace the states of a track by recorded states at warped times. tau(t) maps output time to source time.
// The derived fields follow: v*tau', longAcc*tau'^2+v*tau'', yaw rate*tau', lamps from the new acceleration.
function retime(ctx,tr,tau,{maxExt=1.5}={}){
 const T=ctx.t,src={...tr,a:tr.a.map(clone),mx:null}
 prepare(ctx,src)
 const n=tr.fi.length,rate=[],out=[]
 for(let k=0;k<n;k++){const t=T[tr.fi[k]],e=.05;rate.push((tau(t+e)-tau(t-e))/(2*e))}
 for(let k=0;k<n;k++){
  const t=T[tr.fi[k]],ts=tau(t)
  if(!num(ts)||ts<src.t0-maxExt||ts>src.t1+maxExt)throw new Skip('the warped time leaves the recorded span')
  const a=sample(ctx,src,ts),r=rate[k]
  const k0=max(0,k-1),k1=min(n-1,k+1),rr=k1>k0?(rate[k1]-rate[k0])/(T[tr.fi[k1]]-T[tr.fi[k0]]):0
  const v0=a.v??0,la=a.longAcc??0,plain=abs(r-1)<.02&&abs(rr)<.05
  a.v=v0*r
  if(num(a.longAcc))a.longAcc=la*r*r+v0*rr
  if(num(a.yawRate))a.yawRate=a.yawRate*r
  if(num(a.driveAcc))a.driveAcc=max(0,a.driveAcc*r*r)
  a.plain=plain
  if(a.kind==='person'||a.kind==='robot'){
   // A person who is held back stands: the gait energy follows the rate, the stride stays where it was.
   if(r<1&&num(a.walk))a.walk=a.walk*smooth(r/.5)
   if(r<.15){a.moving=false;a.v=0}
   delete a.plantA;delete a.plantB
  }
  out.push(a)
 }
 finish(ctx,tr,out,null)
 ctx.touched.add(tr.id)
}
// Write the new states into the frames (same list, same slot), add a lateral offset, set heading and lamps.
function finish(ctx,tr,out,offset){
 const T=ctx.t,{frames}=ctx.meta
 // Direction of travel from the path itself (people turn on the spot, their heading jumps); held while standing still.
 let hold=null
 const dir=offset?out.map((a,k)=>{
  const p=out[max(0,k-2)],q=out[min(out.length-1,k+2)],d=hypot(q.x-p.x,q.z-p.z)
  if(d>.25*(T[tr.fi[min(out.length-1,k+2)]]-T[tr.fi[max(0,k-2)]]))hold=atan2(q.x-p.x,-(q.z-p.z))
  return hold??a.h
 }):null
 if(dir&&hold!=null)for(let k=0;k<out.length&&dir[k]===out[k].h;k++)dir[k]=hold
 for(let k=0;k<out.length;k++){
  const a=out[k]
  if(offset){
   const t=T[tr.fi[k]],m=offset(t),e=.05,vel=(offset(t+e)-offset(t-e))/(2*e),hd=dir[k]
   a.x+=cos(hd)*m;a.z+=sin(hd)*m
   if(num(a.d))a.d+=m*(a.dir<0?-1:1)
   const sp=abs(a.v??0)
   if(sp>.8)a.h=wrap(a.h+atan2(vel,sp))
  }
  if(isVehicle(a.kind)&&a.plain===false&&num(a.longAcc)){
   const prev=k?out[k-1]:tr.a[0]
   const braking=a.longAcc<-.9||(abs(a.v)<.15&&tr.a[k].brake)
   a.brake=braking
   a.lamps=braking?9:max(0,(prev.lamps??0)-1)
  }
  delete a.ext;delete a.plain
  const list=frames[tr.fi[k]][tr.list],idx=list.indexOf(tr.a[k])
  if(idx<0)throw Error('track lost its slot')
  list[idx]=a;tr.a[k]=a
 }
}
// Pure sideways displacement of a track (smooth bounded offset in metres, right is positive).
function displace(ctx,tr,offset){
 const out=tr.a.map(clone)
 finish(ctx,tr,out,offset)
 ctx.touched.add(tr.id)
}
function removeId(ctx,id){
 for(const f of ctx.meta.frames)for(const l of LISTS)f[l]=f[l].filter(a=>a.id!==id)
 delete ctx.meta.variants?.[id]
 index(ctx);ctx.stamp=(ctx.stamp??0)+1
}
function addTrack(ctx,list,states,frameIdx){
 for(let k=0;k<states.length;k++)ctx.meta.frames[frameIdx[k]][list].push(states[k])
 ctx.stamp=(ctx.stamp??0)+1;index(ctx)
}

// tau(t)=t0+integral of the rate; before t0 the time is not warped. Midpoint rule, 25 ms steps.
const warp=(rate,t0)=>t=>{if(t<=t0)return t;const n=max(4,ceil((t-t0)/.025)),h=(t-t0)/n;let acc=t0;for(let i=0;i<n;i++)acc+=rate(t0+h*(i+.5))*h;return acc}
// Shallow snapshot of the actor lists (states are replaced, never edited in place, by retime and displace).
const snapshot=ctx=>({lists:ctx.meta.frames.map(f=>[f.cars.slice(),f.people.slice()]),touched:new Set(ctx.touched),variants:{...ctx.meta.variants},boxes:{...ctx.meta.boxes}})
function restore(ctx,s){ctx.meta.frames.forEach((f,i)=>{f.cars=s.lists[i][0];f.people=s.lists[i][1]});ctx.touched=s.touched;ctx.meta.variants=s.variants;ctx.meta.boxes=s.boxes;ctx.stamp=(ctx.stamp??0)+1;index(ctx)}
// Apply fn to each track on its own; keep the ones that pass the audit, report the others. Throws when none is left.
function perActor(ctx,list,fn,what){
 const done=[],why=[]
 for(const tr of list){
  const snap=snapshot(ctx)
  try{fn(mainTrack(ctx,tr.id)??tr)}catch(e){if(!e.skip)throw e;restore(ctx,snap);why.push(e.skip);continue}
  const bad=audit(ctx,{ids:[tr.id]})
  if(bad){restore(ctx,snap);why.push(bad);continue}
  done.push(tr.id)
 }
 for(const w of new Set(why))ctx.skips?.push({op:what,reason:w+(why.filter(x=>x===w).length>1?' ('+why.filter(x=>x===w).length+' actors)':'')})
 if(!done.length)throw new Skip(why[0]??'nothing could be applied')
 return done
}
// ---------- selection
const ids=ctx=>[...ctx.byId.keys()]
function mainTrack(ctx,id){return (ctx.byId.get(id)??[]).slice().sort((a,b)=>b.fi.length-a.fi.length)[0]}
function pickTracks(ctx,p,r,{kinds,filter=()=>true,minFrames=3}){
 let list=[...ctx.byId.keys()].map(id=>mainTrack(ctx,id)).filter(t=>kinds.includes(t.kind)&&t.fi.length>=minFrames&&filter(t))
 if(p.ids?.length)return list.filter(t=>p.ids.includes(t.id))
 const share=p.share??1,n=min(list.length,max(list.length?1:0,p.count??round(share*list.length)))
 return r.shuffle(list).slice(0,n)
}
function egoAhead(ctx,tr,k,{lateral=2.2,from=4,to=70}={}){
 const f=ctx.meta.frames[tr.fi[k]],e=f.ego,a=tr.a[k]
 const dx=a.x-e.x,dz=a.z-e.z,along=dx*sin(e.h)-dz*cos(e.h),side=dx*cos(e.h)+dz*sin(e.h)
 return along>from&&along<to&&abs(side)<lateral?{along,side}:null
}
const tOf=(ctx,i)=>ctx.t[i]-ctx.t[0]
const nearestIndex=(ctx,t)=>{let b=0;for(let i=0;i<ctx.t.length;i++)if(abs(ctx.t[i]-ctx.t[0]-t)<abs(ctx.t[b]-ctx.t[0]-t))b=i;return b}
const duration=ctx=>ctx.t.at(-1)-ctx.t[0]
const pickF=(list,r)=>list.length?r.pick(list):null

// A new actor on a polyline the caller gives. The path must stay on ground the recording knows for that class.
function alongPath(ctx,p,r){
 const pts=p.path
 if(!Array.isArray(pts)||pts.length<2||pts.length>200||!pts.every(q=>Array.isArray(q)&&q.length===2&&q.every(num)))throw new Skip('the path needs 2 to 200 points [x,z]')
 const kind=p.kind==='car'?'car':p.kind==='cyclist'?'cyclist':'person',L=limits[kind==='cyclist'?'bike':kind],v=min(p.speed,L.v*.8)
 // arc length table and a smooth start: the actor accelerates to v at 1.2 m/s2 (cars 2.5) from rest
 const cum=[0];for(let i=1;i<pts.length;i++)cum.push(cum[i-1]+hypot(pts[i][0]-pts[i-1][0],pts[i][1]-pts[i-1][1]))
 const total=cum.at(-1),acc=kind==='car'?2.5:1.2,at=u=>{let i=1;while(i<cum.length-1&&cum[i]<u)i++;const t=(u-cum[i-1])/max(1e-9,cum[i]-cum[i-1]);return {x:lerp(pts[i-1][0],pts[i][0],t),z:lerp(pts[i-1][1],pts[i][1],t),h:atan2(pts[i][0]-pts[i-1][0],-(pts[i][1]-pts[i-1][1]))}}
 const sample0=[...ctx.byId.keys()].map(id=>mainTrack(ctx,id)).find(t=>t.kind===kind)
 if(!sample0)throw new Skip('the clip holds no '+kind+' to copy the fields from')
 const id=freshId(ctx,kind,sample0.id),T=ctx.t,tail=v*v/(2*acc)
 const states=[],frames=[]
 const dist=t=>{const s=t-p.start;if(s<=0)return 0;const ta=v/acc;return s<ta?.5*acc*s*s:tail+v*(s-ta)}
 let walked=0,prev=null
 for(let i=0;i<T.length;i++){
  const u=dist(T[i]-T[0]);if(T[i]-T[0]<p.start||u>total)continue
  const q=at(u),a=clone(sample0.a[0]);Object.assign(a,{id,kind,x:q.x,z:q.z,h:q.h,v:u<tail?sqrt(2*acc*u):v})
  if(num(a.trackId))a.trackId=id
  for(const k of ['plantA','plantB','look','avatar','appearance','indicator','hazard','crossing','born'])delete a[k]
  walked=u;a.stride=u*2*PI/(id%2?1.16:1.32);a.walk=1;a.pivot=0;a.moving=true;a.settle=1.32;a.ground=.018
  if(kind==='car'){a.roll=[u,u,u,u,0];a.brake=false;a.lamps=0;a.longAcc=0;a.yawRate=0;delete a.driveAcc}
  if(kind==='cyclist')a.pedal=u*1.68
  if(prev)a.longAcc=(a.v-prev.v)/(T[i]-T[i-1])
  states.push(a);frames.push(i);prev=a
 }
 if(states.length<4)throw new Skip('the path is too short for the time left in the clip')
 for(const k of [0,states.length-1]){const e=ctx.meta.frames[frames[k]].ego;if(hypot(states[k].x-e.x,states[k].z-e.z)<(kind==='car'?28:10))throw new Skip('the actor would appear or vanish close to the ego')}
 const snap=snapshot(ctx),list=sample0.list
 for(let k=0;k<states.length;k++)ctx.meta.frames[frames[k]][list].push(states[k])
 ctx.stamp=(ctx.stamp??0)+1;index(ctx)
 const avatar=kind==='person'?r.pick(cast.filter(c=>c.roles.includes('ped'))):null
 if(avatar){for(const t of ctx.byId.get(id))rewrite(ctx,t,a=>{a.avatar=avatar.key});setAvatar(ctx,id,avatar)}else setVariant(ctx,id,kind==='car'?variant('car',id):variant('cyclist',id))
 ctx.touched.add(id)
 const bad=audit(ctx,{ids:[id]})
 if(bad){restore(ctx,snap);throw new Skip(bad)}
 void walked
 return {made:[{id,path:pts.length+' points',metres:+total.toFixed(1)}]}
}
// ---------- the catalogue
const P=(type,min,max,def,label,extra={})=>({type,min,max,default:def,label,...extra})
const S=(options,def,label)=>({type:'select',options,default:def,label})
const B=(def,label)=>({type:'bool',default:def,label})
const who={share:P('range',0,1,.5,'Share of actors',{step:.05})}
const colourOptions=['random',...Object.keys(paints)]
const modelName=a=>a.look?.model??variant(a.kind,a.id)

const needs=(ctx,name)=>{if(!ctx.caps.has(name))throw new Skip('the renderer cannot draw this yet ('+name+', see docs/notes-111/augment.md)')}
function setVariant(ctx,id,name,box){
 ctx.meta.variants??={}
 ctx.meta.variants[id]=name
 ctx.meta.boxes??={}
 if(!ctx.meta.boxes[name]){const b=box??dimensions[name];if(!b)throw new Skip('no box for '+name);ctx.meta.boxes[name]=[...b]}
}
const validRoll=a=>Array.isArray(a.roll)&&a.roll.length===5&&a.roll.every(x=>Number.isFinite(x)&&abs(x)<1e8)&&abs(a.roll[4])<=.61
const MOVERS=['car','truck','bus','person','cyclist','rider','robot']
// Edit states without touching the old objects: a clone goes into the same slot (so a snapshot can restore).
function rewrite(ctx,tr,fn,extra){const out=tr.a.map(clone);out.forEach((a,k)=>fn(a,k,extra));finish(ctx,tr,out,null)}
function rewriteAll(ctx,id,fn){for(const t of [...(ctx.byId.get(id)??[])])rewrite(ctx,t,fn)}
// Label size of an avatar: the 0.110 pedestrian box scaled to the stature of the cast member.
function setAvatar(ctx,id,c){const s=c.height/1.817;setVariant(ctx,id,'avatar-'+c.key,[.684*s,c.height,.818*s])}
// A twin of a recorded track: same path, p.delay seconds later, p.lateral metres to the right. Returns its id or null.
function spawnTwin(ctx,src,r,{delay,lateral,fresh=false}){
 const seed=ctx.meta.config?.seed??0,id=freshId(ctx,src.kind,src.id),T=ctx.t
 let avatar=null
 if(src.kind==='person'&&!src.a[0].appearance)avatar=fresh?r.pick(cast.filter(c=>c.roles.includes('ped'))):byKey.get(src.a[0].avatar??castFor(src.id,seed,'eu','ped').key)
 // The twin exists in the frames where the shifted time falls inside the recorded span. It appears and disappears where
 // the original did, so both ends must be far from the ego (nobody pops into view).
 const frames=[],s2={...src,a:src.a.map(clone),mx:null};prepare(ctx,s2)
 const states=[]
 for(let i=0;i<T.length;i++){
  const ts=T[i]-delay
  if(ts<s2.t0||ts>s2.t1)continue
  const a=sample(ctx,s2,ts);a.id=id
  if(num(a.trackId))a.trackId=id
  if(avatar)a.avatar=avatar.key
  delete a.plantA;delete a.plantB
  frames.push(i);states.push(a)
 }
 if(frames.length<4){ctx.skips?.push({op:'twin',reason:'the shifted path is outside the clip'});return null}
 const far=src.kind==='person'?10:28
 for(const k of [0,frames.length-1]){
  const i=frames[k],e=ctx.meta.frames[i].ego
  if(hypot(states[k].x-e.x,states[k].z-e.z)<far&&!(k===0&&i===0&&false)){ctx.skips?.push({op:'twin',reason:'it would appear or vanish within '+far+' m of the ego'});return null}
 }
 const snap=snapshot(ctx)
 for(let k=0;k<frames.length;k++)ctx.meta.frames[frames[k]][src.list].push(states[k])
 ctx.stamp=(ctx.stamp??0)+1;index(ctx)
 if(avatar)setAvatar(ctx,id,avatar);else setVariant(ctx,id,sizeName(ctx.meta,src.a[0]))
 try{
  if(lateral)displace(ctx,mainTrack(ctx,id),()=>lateral)
  ctx.touched.add(id)
  const bad=audit(ctx,{ids:[id]})
  if(bad)throw new Skip(bad)
 }catch(e){
  restore(ctx,snap)
  if(e.skip){ctx.skips?.push({op:'twin',reason:e.skip});return null}
  throw e
 }
 return id
}

export const augmentations={
 // ------------------------------------------------------------ appearance
 repaint:{group:'appearance',label:'Repaint vehicles',help:'New body colour for cars and vans. The car is drawn again, so pixels, depth and instance maps stay in step.',
  params:{...who,colour:S(colourOptions,'random','Colour')},
  apply(ctx,p,r){
   needs(ctx,'look')
   const list=pickTracks(ctx,p,r,{kinds:['car']})
   if(!list.length)throw new Skip('no cars in the clip')
   const named={}
   // Only the neutral scan models take a new colour. The three others change to the neutral model of the same size.
   const neutral={'black-car':'realistic-modern-car','luxury-station-wagon':'realistic-modern-car','brown-hatchback-car':'cream-hatchback-car'}
   const paint=tr=>{
    const name=p.colour&&p.colour!=='random'?p.colour:r()<.8?r.pick(usual):r.pick(Object.keys(paints)),to=neutral[sizeName(ctx.meta,tr.a[0])]
    rewriteAll(ctx,tr.id,a=>{a.look={...a.look,...(to?{model:to}:{}),paint:[...paints[name]],paintName:name}})
    if(to)setVariant(ctx,tr.id,to)
    named[tr.id]=name;ctx.touched.add(tr.id)
   }
   // A colour alone cannot make an overlap; only the cars that also change model are audited.
   const plain=list.filter(tr=>!neutral[sizeName(ctx.meta,tr.a[0])]),swapped=list.filter(tr=>neutral[sizeName(ctx.meta,tr.a[0])])
   plain.forEach(paint)
   if(swapped.length)try{perActor(ctx,swapped,paint,'repaint')}catch(e){if(!e.skip||!plain.length)throw e}
   return {actors:Object.keys(named).length,colours:named}
  }},
 modelSwap:{group:'appearance',label:'Swap vehicle model',help:'Another model of the same class, or of another class (van, truck, bus) with its own box. The box in the labels follows.',
  params:{...who,mode:S(['within class','any class'],'within class','Swap')},
  apply(ctx,p,r){
   needs(ctx,'look')
   const list=pickTracks(ctx,p,r,{kinds:['car','truck','bus']})
   if(!list.length)throw new Skip('no vehicles in the clip')
   const done=[],why=new Map()
   for(const tr of list){
    const cur=sizeName(ctx.meta,tr.a[0]),cls=tr.kind==='car'?(vehicleModels.van.includes(cur)?'van':'car'):tr.kind
    const classes=p.mode==='any class'?['car','van','truck','bus']:[cls==='van'?'car':cls]
    const options=r.shuffle(classes.flatMap(c=>vehicleModels[c].filter(n=>n!==cur).map(n=>[c,n])))
    let ok=false
    for(const [c,name] of options.slice(0,6)){
     const snap=snapshot(ctx),kind=c==='truck'?'truck':c==='bus'?'bus':'car'
     rewriteAll(ctx,tr.id,a=>{a.kind=kind;a.look={...a.look,model:name}});setVariant(ctx,tr.id,name)
     if(kind==='car')for(const t of ctx.byId.get(tr.id))rewrite(ctx,t,(a,k,run)=>{if(!validRoll(a))a.roll=[run[k],run[k],run[k],run[k],0]},(run=>{let d=0;return t.a.map((a,k)=>d+=k?hypot(a.x-t.a[k-1].x,a.z-t.a[k-1].z):0)})())
     const bad=audit(ctx,{ids:[tr.id]})
     if(!bad){done.push({id:tr.id,from:cur,to:name,class:c});ok=true;break}
     why.set(bad.replace(/\d+(\.\d+)?/g,'#'),bad);restore(ctx,snap)
    }
    if(!ok)ctx.skips?.push({op:'modelSwap',reason:'actor '+tr.id+' kept its model'+(why.size?': '+[...why.values()].at(-1):'')})
   }
   if(!done.length)throw new Skip('no other model of that class fits without overlap or limit violations')
   return {swaps:done}
  }},
 clothing:{group:'appearance',label:'Change clothing and avatar',help:'People get another avatar (photographic mode) or outfit (wardrobe mode). Box and height follow.',
  params:{...who,age:S(['any','adults only','keep age band'],'any','Avatars')},
  apply(ctx,p,r){
   const list=pickTracks(ctx,p,r,{kinds:['person']})
   if(!list.length)throw new Skip('no pedestrians in the clip')
   const seed=ctx.meta.config?.seed??0,done=[]
   for(const tr of list){
    const a0=tr.a[0],isOutfit=a0.appearance&&outfit.has(a0.appearance)
    if(isOutfit){
     const name=r.pick(wardrobe.map(w=>w[0]).filter(n=>n!==a0.appearance))
     rewriteAll(ctx,tr.id,a=>{a.appearance=name});setVariant(ctx,tr.id,name);done.push({id:tr.id,to:name})
    }else{
     const cur=a0.avatar??castFor(tr.id,seed,'eu','ped').key,now=byKey.get(cur)
     let pool=cast.filter(c=>c.roles.includes('ped')&&c.key!==cur)
     if(p.age==='adults only')pool=pool.filter(c=>c.age>=18)
     if(p.age==='keep age band')pool=pool.filter(c=>now&&(c.age<14)===(now.age<14))
     if(!pool.length)continue
     const c=r.pick(pool)
     rewriteAll(ctx,tr.id,a=>{a.avatar=c.key});setAvatar(ctx,tr.id,c);done.push({id:tr.id,to:c.key})
    }
    ctx.touched.add(tr.id)
   }
   if(!done.length)throw new Skip('no alternative avatar')
   return {changes:done}
  }},
 personToRobot:{group:'appearance',label:'Person to robot',help:'Pedestrians become humanoid robots (Unitree G1 or H1). Only people that walk slowly enough are converted.',
  params:{...who,model:S(['g1','h1','mixed'],'mixed','Robot')},
  apply(ctx,p,r){
   const list=pickTracks(ctx,p,r,{kinds:['person']}).filter(tr=>max(...tr.a.map(a=>abs(a.v??0)))<=limits.robot.v)
   if(!list.length)throw new Skip('no pedestrian walks slowly enough for a robot')
   const done=perActor(ctx,list,tr=>{
    const m=p.model==='mixed'?r.pick(['g1','h1']):p.model
    for(const t of ctx.byId.get(tr.id)){
     let walked=0
     rewrite(ctx,t,(a,k)=>{walked+=k?hypot(a.x-t.a[k-1].x,a.z-t.a[k-1].z):0;Object.assign(a,{kind:'robot',model:m,walked,phase:(a.stride??0)/(2*PI)});delete a.avatar;delete a.appearance;delete a.plantA;delete a.plantB})
    }
    setVariant(ctx,tr.id,'robot-'+m,robotBox[m]);ctx.touched.add(tr.id)
   },'personToRobot')
   return {converted:done}
  }},
 robotToPerson:{group:'appearance',label:'Robot to person',help:'Humanoid robots become pedestrians.',params:{...who},
  apply(ctx,p,r){
   const list=pickTracks(ctx,p,r,{kinds:['robot']}),seed=ctx.meta.config?.seed??0
   if(!list.length)throw new Skip('no robots in the clip')
   const done=perActor(ctx,list,tr=>{
    const c=castFor(tr.id,seed,'eu','ped')
    rewriteAll(ctx,tr.id,a=>{a.kind='person';a.avatar=c.key;delete a.model;delete a.walked;delete a.phase})
    setAvatar(ctx,tr.id,c);ctx.touched.add(tr.id)
   },'robotToPerson')
   return {converted:done}
  }},
 bikeSwap:{group:'appearance',label:'Bicycle and motorcycle',help:'Cyclists become motorcycle riders or the other way round. A motorcycle keeps the recorded speed; a bicycle needs a speed of at most 14 m/s.',
  params:{...who,to:S(['motorcycle','bicycle','toggle'],'toggle','Change to')},
  apply(ctx,p,r){
   const list=pickTracks(ctx,p,r,{kinds:['cyclist','rider']})
   if(!list.length)throw new Skip('no cyclists in the clip')
   const want=tr=>{const cur=tr.a[0].vehicle??'bicycle',to=p.to==='toggle'?(cur==='bicycle'?'motorcycle':'bicycle'):p.to;return to===cur||to==='bicycle'&&max(...tr.a.map(a=>abs(a.v)))>limits.bike.v?null:to}
   const todo=list.filter(want)
   if(!todo.length)throw new Skip('nothing to change (a bicycle cannot keep a speed above 14 m/s)')
   const done=perActor(ctx,todo,tr=>{
    const to=want(tr)
    rewriteAll(ctx,tr.id,a=>{a.vehicle=to})
    setVariant(ctx,tr.id,to==='motorcycle'?'motorcycle-rider':variant('cyclist',tr.id),to==='motorcycle'?moto:null);ctx.touched.add(tr.id)
   },'bikeSwap')
   return {changed:done}
  }},
 // ------------------------------------------------------------ behaviour
 timeShift:{group:'behaviour',label:'Time shift of an actor',help:'The actor does what it did, earlier or later. Positive is later.',
  params:{...who,seconds:P('range',-3,3,1,'Shift (s)',{step:.1})},shrink:'seconds',
  apply(ctx,p,r){
   const list=pickTracks(ctx,p,r,{kinds:MOVERS})
   if(!list.length)throw new Skip('no actors to shift')
   if(abs(p.seconds)<.05)throw new Skip('the shift is zero')
   return {actors:perActor(ctx,list,tr=>retime(ctx,tr,t=>t-p.seconds),'timeShift'),seconds:p.seconds}
  }},
 speedScale:{group:'behaviour',label:'Speed along its own path',help:'The actor drives or walks the same path faster or slower for a while. The change fades in and out smoothly, so the actor ends a little ahead or behind its recorded schedule.',
  params:{...who,factor:P('range',.5,1.6,1.3,'Speed factor',{step:.05}),duration:P('range',2,20,7,'Duration (s)',{step:.5}),ramp:P('range',.5,4,1.5,'Fade time (s)',{step:.5})},shrink:'factor',neutral:1,
  apply(ctx,p,r){
   const list=pickTracks(ctx,p,r,{kinds:MOVERS})
   if(!list.length)throw new Skip('no actors to scale')
   if(abs(p.factor-1)<.03)throw new Skip('the factor is one')
   const done=perActor(ctx,list,tr=>{
    const ts=ctx.t[tr.fi[0]]+r.range(0,1.5),te=ts+p.duration,rate=t=>1+(p.factor-1)*smooth((t-ts)/p.ramp)*(1-smooth((t-(te-p.ramp))/p.ramp))
    retime(ctx,tr,warp(rate,ctx.t[tr.fi[0]]))
   },'speedScale')
   return {actors:done,factor:p.factor,duration:p.duration}
  }},
 lateralOffset:{group:'behaviour',label:'Lateral offset',help:'The actor keeps its lane or path but moves sideways by up to the given distance. Right is positive.',
  params:{...who,metres:P('range',-.9,.9,.5,'Offset (m)',{step:.05}),ramp:P('range',.5,6,2,'Fade time (s)',{step:.5})},shrink:'metres',
  apply(ctx,p,r){
   const list=pickTracks(ctx,p,r,{kinds:MOVERS})
   if(!list.length)throw new Skip('no actors to offset')
   const done=perActor(ctx,list,tr=>{const ts=ctx.t[tr.fi[0]];displace(ctx,tr,t=>p.metres*smooth((t-ts)/p.ramp))},'lateralOffset')
   return {actors:done,metres:p.metres}
  }},
 hardBraking:{group:'behaviour',label:'Harder braking of the lead car',help:'The car ahead of the ego brakes harder at the chosen time and then drives on. The ego stays as recorded.',
  params:{at:P('range',0,30,4,'Start (s)',{step:.5}),decel:P('range',2,8,5,'Deceleration (m/s2)',{step:.5}),keep:P('range',0,.8,.2,'Speed kept (share)',{step:.05}),hold:P('range',0,4,.8,'Hold (s)',{step:.2}),auto:B(true,'Pick the moment automatically'),ids:{type:'ids',default:[],label:'Actor'}},shrink:'decel',neutral:1,
  apply(ctx,p,r){
   const best=[]
   for(const id of ctx.byId.keys()){
    const tr=mainTrack(ctx,id)
    if(!isVehicle(tr.kind)||p.ids?.length&&!p.ids.includes(tr.id))continue
    for(let k=0;k<tr.fi.length;k++){
     const at=egoAhead(ctx,tr,k,{lateral:1.9,from:6,to:45}),tt=tOf(ctx,tr.fi[k])
     if(!at||tr.a[k].v<4||!p.auto&&abs(tt-p.at)>.6)continue
     best.push({id,k,tt,score:at.along+(p.auto?r()*8:abs(tt-p.at)*10)})
    }
   }
   if(!best.length)throw new Skip('no moving car ahead of the ego in its lane')
   let reason='no candidate'
   for(const c of best.sort((a,b)=>a.score-b.score).slice(0,6)){
    const snap=snapshot(ctx),tr=mainTrack(ctx,c.id),ts=ctx.t[0]+c.tt,v0=tr.a[c.k].v,keep=p.keep
    const T=(1-keep)*v0/p.decel,up=(1-keep)*v0/2.4
    const rate=t=>t<ts?1:t<ts+T?1-(1-keep)*smooth((t-ts)/T):t<ts+T+p.hold?keep:t<ts+T+p.hold+up?keep+(1-keep)*smooth((t-ts-T-p.hold)/up):1
    try{retime(ctx,tr,warp(rate,ctx.t[tr.fi[0]]))}catch(e){if(!e.skip)throw e;restore(ctx,snap);reason=e.skip;continue}
    const bad=audit(ctx,{ids:[c.id]})
    if(!bad)return {actor:c.id,start:+c.tt.toFixed(2),decel:p.decel,keep}
    reason=bad;restore(ctx,snap)
   }
   throw new Skip(reason)
  }},
 crossingTiming:{group:'behaviour',label:'Earlier or later crossing',help:'Pedestrians that cross the road start earlier or later. Positive is later.',
  params:{...who,seconds:P('range',-2.5,3,1.2,'Shift (s)',{step:.1})},shrink:'seconds',
  apply(ctx,p,r){
   const list=pickTracks(ctx,p,r,{kinds:['person','robot'],filter:t=>t.a.some(a=>a.crossing&&abs(a.v)>.3)})
   if(!list.length)throw new Skip('no pedestrian crosses the road in this clip')
   return {actors:perActor(ctx,list,tr=>retime(ctx,tr,t=>t-p.seconds),'crossingTiming'),seconds:p.seconds}
  }},
 hesitate:{group:'behaviour',label:'Hesitating pedestrian',help:'A walking pedestrian stops for a moment and then goes on.',
  params:{...who,pause:P('range',.5,4,1.5,'Pause (s)',{step:.1}),share:P('range',0,1,.5,'Share of pedestrians',{step:.05})},shrink:'pause',
  apply(ctx,p,r){
   const list=pickTracks(ctx,p,r,{kinds:['person','robot'],filter:t=>t.a.some(a=>abs(a.v)>.8)})
   if(!list.length)throw new Skip('no walking pedestrian')
   const done=perActor(ctx,list,tr=>{
    const walking=tr.a.map((a,k)=>abs(a.v)>.8?k:-1).filter(k=>k>=0),k=walking[floor(walking.length*r.range(.2,.7))]??walking[0]
    const ts=ctx.t[tr.fi[k]],down=.6,up=.9
    const rate=t=>t<ts?1:t<ts+down?1-smooth((t-ts)/down):t<ts+down+p.pause?0:t<ts+down+p.pause+up?smooth((t-ts-down-p.pause)/up):1
    retime(ctx,tr,warp(rate,ctx.t[tr.fi[0]]))
   },'hesitate')
   return {actors:done,pause:p.pause}
  }},
 cutIn:{group:'behaviour',label:'Cut-in of a neighbour',help:'A car in the next lane moves into the ego lane ahead of the ego. The gap stays positive.',
  params:{duration:P('range',2,6,3.5,'Lane change (s)',{step:.5}),gap:P('range',.8,4,1.5,'Least gap (s)',{step:.1}),ids:{type:'ids',default:[],label:'Actor'}},
  apply(ctx,p,r){
   const cand=[]
   for(const id of ctx.byId.keys()){
    const tr=mainTrack(ctx,id)
    if(!isVehicle(tr.kind)||p.ids?.length&&!p.ids.includes(tr.id))continue
    for(let k=0;k<tr.fi.length-4;k++){
     const f=ctx.meta.frames[tr.fi[k]],e=f.ego,a=tr.a[k]
     const dx=a.x-e.x,dz=a.z-e.z,along=dx*sin(e.h)-dz*cos(e.h),side=dx*cos(e.h)+dz*sin(e.h)
     if(cos(wrap(a.h-e.h))<.9||abs(side)<2.4||abs(side)>5.6||along<10||along>50||a.v<3||e.v<3||along<p.gap*e.v+5.5)continue
     cand.push({id,k,side,score:r()})
    }
   }
   if(!cand.length)throw new Skip('no neighbour car with a safe gap ahead of the ego')
   let reason='no candidate'
   const seen=new Set()
   for(const c of cand.sort((a,b)=>b.score-a.score).filter(c=>!seen.has(c.id)&&seen.add(c.id)).slice(0,12)){
    const snap=snapshot(ctx),tr=mainTrack(ctx,c.id),ts=ctx.t[tr.fi[c.k]]
    displace(ctx,tr,t=>-c.side*smooth((t-ts)/p.duration))
    const sign=c.side>0?-1:1
    for(let q=0;q<tr.a.length;q++){const t=ctx.t[tr.fi[q]];if(t>=ts-.8&&t<ts+p.duration)tr.a[q].indicator=sign}
    const bad=audit(ctx,{ids:[c.id]})
    if(!bad)return {actor:c.id,from:+(ts-ctx.t[0]).toFixed(2),lateral:+(-c.side).toFixed(2)}
    reason=bad;restore(ctx,snap)
   }
   throw new Skip(reason)
  }},
 removeActors:{group:'behaviour',label:'Remove actors',help:'Chosen vehicles or people disappear from the whole clip.',
  params:{...who,share:P('range',0,1,.25,'Share of actors',{step:.05}),what:S(['vehicles','people','both'],'both','Remove')},
  apply(ctx,p,r){
   const kinds=p.what==='vehicles'?['car','truck','bus','cyclist']:p.what==='people'?['person','robot']:['car','truck','bus','cyclist','person','robot']
   const list=pickTracks(ctx,p,r,{kinds,minFrames:1})
   if(!list.length)throw new Skip('nothing to remove')
   for(const tr of list)removeId(ctx,tr.id)
   return {removed:list.map(t=>t.id)}
  }},
 duplicateActors:{group:'behaviour',label:'Duplicate actors',help:'Chosen actors get a twin that follows the same path a little later and beside the original.',
  params:{...who,share:P('range',0,1,.15,'Share of actors',{step:.05}),delay:P('range',-4,4,2,'Delay (s)',{step:.2}),lateral:P('range',-.9,.9,0,'Offset (m)',{step:.1}),what:S(['vehicles','people','both'],'people','Duplicate')},shrink:'delay',
  apply(ctx,p,r){
   const kinds=p.what==='vehicles'?['car','truck','bus','cyclist']:p.what==='people'?['person']:['car','truck','bus','cyclist','person']
   const list=pickTracks(ctx,p,r,{kinds,minFrames:4})
   if(!list.length)throw new Skip('nothing to duplicate')
   const made=[]
   for(const src of list){
    const id=spawnTwin(ctx,src,r,{delay:p.delay,lateral:p.lateral})
    if(id!=null)made.push({from:src.id,id})
   }
   if(!made.length)throw new Skip('every twin overlapped or left known ground')
   return {made}
  }},
 addActor:{group:'behaviour',label:'Add an actor on a path',help:'A new pedestrian, car or cyclist travels along a recorded path (or along the path of a chosen actor), starting at the given time. Through the API a path [[x,z],...] of your own can be given.',
  params:{kind:S(['person','car','cyclist'],'person','New actor'),follow:{type:'ids',default:[],label:'Follow actor'},start:P('range',0,20,0,'Start (s)',{step:.5}),lateral:P('range',-.9,.9,.4,'Offset (m)',{step:.1}),count:P('range',1,4,1,'How many',{step:1}),path:{type:'path',default:null,label:'Own path [[x,z],...] in world metres'},speed:P('range',.5,25,1.4,'Speed on an own path (m/s)',{step:.1})},shrink:'lateral',
  apply(ctx,p,r){
   if(p.path)return alongPath(ctx,p,r)
   const kinds=p.kind==='person'?['person']:p.kind==='cyclist'?['cyclist']:['car']
   const sources=[...ctx.byId.keys()].map(id=>mainTrack(ctx,id)).filter(t=>kinds.includes(t.kind)&&t.fi.length>=8&&(!p.follow?.length||p.follow.includes(t.id)))
   if(!sources.length)throw new Skip('no recorded path of that kind to follow')
   const made=[]
   for(let n=0;n<(p.count??1);n++){
    const src=r.pick(sources),delay=p.start+r.range(1.5,3.5)+n*1.2
    const id=spawnTwin(ctx,src,r,{delay,lateral:p.lateral*(n%2?-1:1),fresh:true})
    if(id!=null)made.push({id,follows:src.id,delay:+delay.toFixed(2)})
   }
   if(!made.length)throw new Skip('no new actor fits')
   return {made}
  }},
 // ------------------------------------------------------------ infrastructure (render directives, see docs/notes-111/augment.md)
 parkedCars:{group:'infrastructure',label:'Parked cars',help:'Parked cars along the kerb: none, fewer or the recorded ones.',
  params:{share:P('range',0,1,.5,'Share kept',{step:.05})},
  apply(ctx,p,r){
   const parked=ctx.meta.parked??[]
   if(!parked.length)throw new Skip('the recording lists no parked cars')
   const keep=parked.filter(()=>r()<p.share).map(c=>c.id)
   const hide=parked.map(c=>c.id).filter(id=>!keep.includes(id))
   // A hidden parked car must not be an instance in the maps: the renderer hides it, so the list keeps only what is drawn.
   needs(ctx,'parked')
   ctx.render({parked:{hide}})
   ctx.meta.parked=parked.filter(c=>keep.includes(c.id))
   return {kept:keep.length,hidden:hide.length}
  }},
 roadworks:{group:'infrastructure',label:'Roadworks',help:'Cones and barriers on the verge ahead of the ego. They stand outside every recorded lane of travel.',
  params:{count:P('range',3,16,8,'Pieces',{step:1}),barriers:B(true,'Include barriers'),side:S(['right','left'],'right','Side')},
  apply(ctx,p,r){
   needs(ctx,'objects')
   const room=20-max(0,...ctx.meta.frames.map(f=>(f.objects??[]).length)),count=min(p.count,room)
   if(count<2)throw new Skip('the frames already hold the most objects the format allows (20)')
   const f0=ctx.meta.frames[0],e=f0.ego,sgn=p.side==='right'?1:-1
   // Corridor of travel: every position of ego and vehicles, expanded by half a width and a clearance.
   const road=[];for(const f of ctx.meta.frames){road.push([f.ego.x,f.ego.z,1.4]);for(const a of f.cars)if(!a.object)road.push([a.x,a.z,boxOf(ctx.meta,a)[0]/2+.7])}
   const clear=(x,z)=>road.every(([px,pz,rad])=>(px-x)**2+(pz-z)**2>rad*rad)
   const objs=[];let tries=0
   // Walk along the ego path; the cone line sits 0.4 m outside the outermost recorded vehicle on that side.
   const path=ctx.meta.frames.map(f=>f.ego)
   const last=path.at(-1),lead=hypot(last.x-e.x,last.z-e.z)
   if(lead<25)throw new Skip('the ego path is too short for roadworks ahead')
   const ahead=path.filter(q=>hypot(q.x-e.x,q.z-e.z)>14)
   const pick=r.shuffle(ahead).slice(0,count*6)
   let id=9100
   for(const q of pick){
    if(objs.length>=count||tries++>400)break
    for(let off=2.4;off<=6;off+=.4){
     const x=q.x+cos(q.h)*sgn*off,z=q.z+sin(q.h)*sgn*off
     if(!clear(x,z))continue
     if(objs.some(o=>hypot(o.x-x,o.z-z)<1.6))break
     const barrier=p.barriers&&objs.length%4===3
     objs.push({object:true,id:id++,kind:barrier?'chicane':'cone',variant:barrier?'chicane':'cone',x,z,h:q.h+(barrier?PI/2:0),s:0,d:0,ground:0,spin:0,v:0,vd:0,vy:0})
     break
    }
   }
   if(objs.length<2)throw new Skip('no free verge position found ahead of the ego')
   for(const o of objs){setVariant(ctx,o.id,o.kind)}
   for(const f of ctx.meta.frames)f.objects=[...(f.objects??[]),...clone(objs)]
   ctx.render({objectsAdded:objs.length})
   return {pieces:objs.length}
  }},
 markings:{group:'infrastructure',label:'Lane markings',help:'Worn, faded or double lane markings.',
  params:{wear:P('range',0,1,.6,'Wear',{step:.05}),style:S(['recorded','solid','dashed','double'],'recorded','Style')},
  apply(ctx,p){needs(ctx,'markings');ctx.render({markings:{wear:p.wear,style:p.style}});return {wear:p.wear,style:p.style}}},
 speedSigns:{group:'infrastructure',label:'Speed limit signs',help:'Speed limit signs of the chosen value at the road side along the ego path.',
  params:{limit:S(['30','50','70','90','120'],'50','Limit (km/h)'),spacing:P('range',40,200,90,'Spacing (m)',{step:10})},
  apply(ctx,p){
   needs(ctx,'signs')
   const out=[];let run=0;const fr=ctx.meta.frames
   for(let i=1;i<fr.length;i++){run+=hypot(fr[i].ego.x-fr[i-1].ego.x,fr[i].ego.z-fr[i-1].ego.z);if(run>=p.spacing||!out.length&&run>12){run=0;const e=fr[i].ego;out.push({x:e.x+cos(e.h)*4.9,z:e.z+sin(e.h)*4.9,h:e.h,kmh:+p.limit})}}
   if(!out.length)throw new Skip('the ego path is too short')
   ctx.render({signs:out});return {signs:out.length,limit:+p.limit}
  }},
 streetLamps:{group:'infrastructure',label:'Street lamps',help:'Street lamps off, dimmed or at full power.',
  params:{level:P('range',0,1,0,'Brightness',{step:.1})},
  apply(ctx,p){needs(ctx,'lamps');ctx.render({lamps:{level:p.level}});return {level:p.level}}},
 trees:{group:'infrastructure',label:'Trees and season',help:'Foliage of the trees: summer, autumn, winter (bare).',
  params:{season:S(['summer','autumn','winter'],'autumn','Season')},
  apply(ctx,p){for(const f of ctx.meta.frames)f.weather.season=p.season;return {season:p.season}}},
 surface:{group:'infrastructure',label:'Road surface',help:'Dry, wet or snow-covered road. Wetness follows the rain value, snow follows the snow value.',
  params:{state:S(['dry','wet','snow'],'wet','Surface')},
  apply(ctx,p){
   const w={dry:{rain:0,snow:0},wet:{rain:.55,snow:0,clouds:.8},snow:{rain:0,snow:.8,clouds:.85,season:'winter'}}[p.state]
   for(const f of ctx.meta.frames)Object.assign(f.weather,w)
   return {state:p.state}
  }},
 signalProgram:{group:'infrastructure',label:'Traffic light program',help:'The lights of every crossing run with an offset. Applied only when nobody near a crossing sees a different state, otherwise skipped.',
  params:{offset:P('range',0,60,12,'Offset (s)',{step:1})},
  apply(ctx,p){
   const fr=ctx.meta.frames
   needs(ctx,'signalOffset')
   if(!fr.some(f=>f.signals?.length))throw new Skip('the recording has no signals')
   for(const f of fr)if(f.signals)for(const s of f.signals)if(s.state!==shiftState(s,p.offset))
    if(fr.some(g=>g.cars.some(a=>num(a.s)&&abs(a.s-s.s)<40&&abs(a.v)<5)||g.people.some(a=>num(a.s)&&abs(a.s-s.s)<20)))throw new Skip('a car or person near a crossing would see a different light')
   ctx.render({signalOffset:p.offset})
   for(const f of fr)if(f.signals)for(const s of f.signals){s.state=shiftState(s,p.offset)}
   return {offset:p.offset}
  }},
 // ------------------------------------------------------------ environment
 timeOfDay:{group:'environment',label:'Time of day',help:'Sun position and street lighting. Clock hour from 0 to 24.',
  params:{hour:P('range',0,24,21.5,'Hour',{step:.25}),mode:S(['set','shift'],'set','Mode')},
  apply(ctx,p){for(const f of ctx.meta.frames)f.weather.hour=((p.mode==='shift'?(f.weather.hour??12)+p.hour:p.hour)%24+24)%24;return {hour:p.hour,mode:p.mode}}},
 clouds:{group:'environment',label:'Clouds',help:'Cloud cover from clear to overcast.',params:{clouds:P('range',0,1,.9,'Clouds',{step:.05})},
  apply(ctx,p){for(const f of ctx.meta.frames)f.weather.clouds=p.clouds;return {clouds:p.clouds}}},
 rain:{group:'environment',label:'Rain',help:'Rain intensity. Wet road, spray and reflections follow.',params:{rain:P('range',0,1,.6,'Rain',{step:.05})},
  apply(ctx,p){for(const f of ctx.meta.frames){f.weather.rain=p.rain;if(p.rain>0){f.weather.snow=0;f.weather.clouds=max(f.weather.clouds??0,.6+.3*p.rain)}};return {rain:p.rain}}},
 fog:{group:'environment',label:'Fog',help:'Fog density.',params:{fog:P('range',0,1,.5,'Fog',{step:.05})},
  apply(ctx,p){for(const f of ctx.meta.frames)f.weather.fog=p.fog;return {fog:p.fog}}},
 snow:{group:'environment',label:'Snow',help:'Snowfall and snow cover.',params:{snow:P('range',0,1,.7,'Snow',{step:.05})},
  apply(ctx,p){for(const f of ctx.meta.frames){f.weather.snow=p.snow;if(p.snow>0){f.weather.rain=0;f.weather.season='winter';f.weather.clouds=max(f.weather.clouds??0,.75)}};return {snow:p.snow}}},
 season:{group:'environment',label:'Season',help:'Foliage and ground colour.',params:{season:S(['summer','autumn','winter'],'winter','Season')},
  apply(ctx,p){for(const f of ctx.meta.frames)f.weather.season=p.season;return {season:p.season}}},
 sodium:{group:'environment',label:'Sodium street lamps',help:'Orange high pressure sodium lamps instead of white ones.',params:{on:B(true,'Sodium lamps')},
  apply(ctx,p){ctx.meta.sodium=p.on;for(const f of ctx.meta.frames)f.weather.sodium=p.on;return {on:p.on}}},
 // ------------------------------------------------------------ sensor (applied by augment-run.js)
 exposure:{group:'sensor',label:'Exposure',help:'Exposure offset of every camera in stops. Applied inside the render.',params:{stops:P('range',-2,2,-.7,'Stops',{step:.1})},
  apply(ctx,p){ctx.sensor({exposureStops:p.stops});return {stops:p.stops}}},
 colourTemperature:{group:'sensor',label:'Colour temperature',help:'White balance shift of the sensor, warm or cool.',params:{kelvin:P('range',2800,9000,4200,'Kelvin',{step:100})},
  apply(ctx,p){ctx.sensor({kelvin:p.kelvin});return {kelvin:p.kelvin}}},
 noise:{group:'sensor',label:'Sensor noise',help:'Shot and read noise, stronger in the dark. Seeded per tick and camera.',params:{sigma:P('range',0,.08,.025,'Noise (sigma)',{step:.005})},
  apply(ctx,p){ctx.sensor({noise:p.sigma});return {sigma:p.sigma}}},
 jpegQuality:{group:'sensor',label:'JPEG quality',help:'Compression strength of the stored images.',params:{quality:P('range',.3,.95,.6,'Quality',{step:.05})},
  apply(ctx,p){ctx.sensor({jpeg:p.quality});return {quality:p.quality}}},
 motionBlur:{group:'sensor',label:'Motion blur',help:'Real blur from several renders spread over the exposure time.',params:{shutter:P('range',0,.05,.02,'Exposure (s)',{step:.005}),samples:P('range',2,6,4,'Renders',{step:1})},
  apply(ctx,p){ctx.sensor({shutter:p.shutter,samples:p.samples});return {shutter:p.shutter,samples:p.samples}}},
 lensDirt:{group:'sensor',label:'Lens dirt and drops',help:'Smudges and water drops on the lens, fixed for the clip.',params:{amount:P('range',0,1,.4,'Amount',{step:.05}),drops:B(true,'Water drops')},
  apply(ctx,p,r){ctx.sensor({dirt:p.amount,drops:p.drops,dirtSeed:r.int(1,1e9)});return {amount:p.amount}}},
 poseJitter:{group:'sensor',label:'Camera pose jitter',help:'Small random changes of camera angle and position per tick. The nominal calibration of the file stays unchanged.',params:{degrees:P('range',0,1.5,.3,'Angle (deg)',{step:.05}),metres:P('range',0,.1,.02,'Position (m)',{step:.005})},
  apply(ctx,p,r){ctx.sensor({jitterDeg:p.degrees,jitterM:p.metres,jitterSeed:r.int(1,1e9)});return {degrees:p.degrees,metres:p.metres}}},
 dropout:{group:'sensor',label:'Camera dropout',help:'A camera delivers black or frozen frames for a few ticks.',params:{share:P('range',0,.5,.1,'Share of frames',{step:.02}),mode:S(['black','freeze'],'freeze','Mode')},
  apply(ctx,p,r){ctx.sensor({dropout:p.share,dropoutMode:p.mode,dropoutSeed:r.int(1,1e9)});return {share:p.share,mode:p.mode}}}
}
for(const [name,op] of Object.entries(augmentations))op.name=name
// Traffic light state with a time offset: cycle through the recorded states in the sim order (green, amber, red, amber).
function shiftState(s,offset){
 const order=['green','amber','red','amber'],i=order.indexOf(s.state)
 return i<0?s.state:order[(i+round(offset/6))%4]
}

// ---------- running one operation (with retries and a rollback)
const defaults=op=>Object.fromEntries(Object.entries(op.params).map(([k,v])=>[k,v.default]))
export function paramsFor(name,given={},strength=1,r=null){
 const op=augmentations[name];if(!op)throw Error('Unknown operation '+name)
 const p={...defaults(op),...given}
 for(const [k,spec] of Object.entries(op.params)){
  if(spec.type==='range'){
   if(given[k]==null&&strength<1&&op.shrink===k)p[k]=lerp(op.neutral??0,p[k],strength)
   if(k==='share'&&strength<1)p[k]=p[k]*strength
   p[k]=clamp(num(+p[k])?+p[k]:spec.default,spec.min,spec.max)
  }else if(spec.type==='select'&&!spec.options.includes(p[k]))throw Error('Invalid value for '+k)
 }
 return p
}
function runOp(ctx,name,given,r,strength){
 const op=augmentations[name]
 const p=paramsFor(name,given,strength,r)
 let last='unknown'
 for(let attempt=0;attempt<5;attempt++){
  const backup=clone({m:ctx.meta,touched:[...ctx.touched]})
  ctx.skips=[];ctx.pendingRender=null
  try{
   const result=op.apply(ctx,p,r.fork(name+attempt))
   ctx.stamp=(ctx.stamp??0)+1;index(ctx)
   ctx.log.push({op:name,params:p,result,...(attempt?{retries:attempt}:{})})
   for(const s of ctx.skips??[])ctx.skipped.push(s)
   return true
  }catch(e){
   ctx.meta=backup.m;ctx.touched=new Set(backup.touched);ctx.stamp=(ctx.stamp??0)+1;index(ctx);ctx.ground=ctx.ground
   if(!e.skip)throw e
   last=e.skip+(ctx.skips?.length?' ('+[...new Set(ctx.skips.map(x=>x.reason))].slice(0,2).join('; ')+')':'')
   const key=op.shrink
   if(!key)break
   const spec=op.params[key],neutral=op.neutral??0
   p[key]=lerp(neutral,p[key],.7)
   if(abs(p[key]-neutral)<(spec.step??.05)){break}
  }
 }
 ctx.skipped.push({op:name,reason:last})
 return false
}
// The context hooks operations use for effects that are not actor states.
function bind(ctx,caps){
 ctx.skipped=[]
 ctx.caps=new Set(caps??renderSupport)
 ctx.render=patch=>{const m=ctx.meta.augment_render??={};for(const [k,v] of Object.entries(patch))m[k]=v}
 ctx.sensor=patch=>{const m=ctx.meta.augment_sensor??={};Object.assign(m,patch)}
}
export function augment(meta,ops,seed=1,strength=1,jitter=0,{caps}={}){
 const ctx=open(meta);bind(ctx,caps)
 const r=rng(hashSeed('augment/'+seed))
 const requested=[]
 for(const o of ops){
  const name=typeof o==='string'?o:o.op,given={...(typeof o==='string'?{}:(o.params??{}))}
  // A preset varies its numbers a little from variant to variant (seeded).
  if(jitter&&augmentations[name])for(const [k,v] of Object.entries(given)){const spec=augmentations[name].params[k];if(spec?.type==='range'&&num(v)&&k!=='share')given[k]=clamp(v*(1+jitter*(r()*2-1)),spec.min,spec.max)}
  if(!augmentations[name]){ctx.skipped.push({op:name,reason:'unknown operation'});continue}
  requested.push(name)
  try{runOp(ctx,name,given,r,strength)}catch(e){if(e.skip)ctx.skipped.push({op:name,reason:e.skip});else throw e}
 }
 const m=ctx.meta
 const render=m.augment_render,sensor=m.augment_sensor
 delete m.augment_render;delete m.augment_sensor
 m.augment={schema:SCHEMA,source:{created:meta.created??null,build:meta.build??null,sha256:sourceHash(meta)},seed,strength,ops:ctx.log,skipped:ctx.skipped,
  ...(render?{render}:{}),...(sensor?{sensor}:{})}
 // Render directives travel with every frame, so a replay state alone is enough to draw it.
 if(render)for(const f of m.frames)f.aug=clone(render)
 return {meta:m,applied:ctx.log,skipped:ctx.skipped}
}
const hashCache=new WeakMap()
export function sourceHash(meta){
 if(hashCache.has(meta))return hashCache.get(meta)
 const {augment:_,...rest}=meta;void _
 const h=sha256(stable(rest));hashCache.set(meta,h);return h
}

// ---------- presets
export const presets={
 'colour mix':{label:'Colour mix',help:'Every vehicle gets another colour; people change clothes.',ops:[{op:'repaint',params:{share:1}},{op:'clothing',params:{share:.7}}]},
 'other vehicles':{label:'Other vehicles',help:'Other models, other classes, other bikes.',ops:[{op:'modelSwap',params:{share:.5,mode:'any class'}},{op:'repaint',params:{share:.5}},{op:'bikeSwap',params:{share:.5}}]},
 'weather sweep':{label:'Weather sweep',help:'Rain, fog, snow, clouds and a wet or snowy road.',random:true,
  ops:[{op:'rain',params:{rain:.5}}],pool:[[{op:'rain',params:{rain:.7}},{op:'fog',params:{fog:.15}}],[{op:'fog',params:{fog:.6}},{op:'clouds',params:{clouds:.9}}],[{op:'snow',params:{snow:.7}},{op:'fog',params:{fog:.25}}],[{op:'clouds',params:{clouds:1}},{op:'rain',params:{rain:.25}}],[{op:'rain',params:{rain:.95}},{op:'clouds',params:{clouds:1}},{op:'timeOfDay',params:{hour:17.5}}]]},
 'day to night':{label:'Day to night',help:'Dusk, night, sodium lamps and a matching sensor.',random:true,ops:[{op:'timeOfDay',params:{hour:21.5}},{op:'exposure',params:{stops:-.3}}],
  pool:[[{op:'timeOfDay',params:{hour:19.2}}],[{op:'timeOfDay',params:{hour:21.5}},{op:'sodium',params:{on:true}}],[{op:'timeOfDay',params:{hour:23.5}},{op:'noise',params:{sigma:.03}}],[{op:'timeOfDay',params:{hour:5.2}},{op:'fog',params:{fog:.3}}],[{op:'timeOfDay',params:{hour:22.5}},{op:'rain',params:{rain:.5}}]]},
 'busy street':{label:'Busy street',help:'More people and cars, parked cars, roadworks.',ops:[{op:'duplicateActors',params:{what:'people',share:.4,delay:2.4,lateral:.3}},{op:'addActor',params:{kind:'person',count:2}},{op:'addActor',params:{kind:'car',count:1,lateral:.2}},{op:'roadworks',params:{count:8}}]},
 'risky behaviour':{label:'Risky behaviour',help:'Harder braking of the lead car, a cut-in, earlier crossings and hesitating pedestrians.',ops:[{op:'hardBraking',params:{decel:6}},{op:'cutIn',params:{}},{op:'crossingTiming',params:{seconds:-1.2,share:.7}},{op:'hesitate',params:{share:.5}}]},
 'domain randomisation':{label:'Domain randomisation',help:'A bit of everything, seeded.',random:true,
  ops:[{op:'repaint',params:{share:.8}},{op:'clothing',params:{share:.5}},{op:'timeOfDay',params:{hour:16}},{op:'clouds',params:{clouds:.5}}],
  pool:[[{op:'repaint',params:{share:.9}},{op:'modelSwap',params:{share:.4}},{op:'clothing',params:{share:.6}},{op:'rain',params:{rain:.4}},{op:'noise',params:{sigma:.015}}],
   [{op:'repaint',params:{share:.6}},{op:'timeOfDay',params:{hour:8}},{op:'fog',params:{fog:.4}},{op:'exposure',params:{stops:.4}}],
   [{op:'clothing',params:{share:.8}},{op:'bikeSwap',params:{share:.7}},{op:'timeOfDay',params:{hour:18.6}},{op:'colourTemperature',params:{kelvin:3600}},{op:'jpegQuality',params:{quality:.7}}],
   [{op:'repaint',params:{share:1}},{op:'speedScale',params:{share:.4,factor:1.15}},{op:'snow',params:{snow:.5}},{op:'lensDirt',params:{amount:.3}}],
   [{op:'modelSwap',params:{share:.6,mode:'any class'}},{op:'timeOfDay',params:{hour:20}},{op:'lateralOffset',params:{share:.5,metres:.4}},{op:'poseJitter',params:{degrees:.3}}]]}
}

// ---------- variants
// ops: a preset name, a list of names or {op,params}. strength 0..1 scales the amount of the operations that can scale.
export function makeVariants(meta,{count=4,seed=1,ops='domain randomisation',strength=1,caps,only=null}={}){
 if(!Number.isInteger(count)||count<1||count>64)throw Error('count must be an integer between 1 and 64')
 if(!num(seed))throw Error('seed must be a number')
 if(!num(strength)||strength<0||strength>1)throw Error('strength must be between 0 and 1')
 let base
 if(typeof ops==='string'){const p=presets[ops];if(!p)throw Error('Unknown preset '+ops);base=p}
 else if(Array.isArray(ops)&&ops.length&&ops.every(o=>typeof o==='string'||typeof o?.op==='string'))base={ops}
 else throw Error('ops must be a preset name or a list of operations')
 const out=[]
 for(let i=0;i<count;i++){
  const s=hashSeed(seed+'/'+i)
  // A preset with a pool of recipes cycles through it; a fixed preset runs in full and varies its numbers (seeded).
  let list=base.pool?base.pool[i%base.pool.length]:base.ops
  // only: ids of the actors the user picked. Every operation that can work on actors is limited to them.
  if(only?.length)list=list.map(o=>typeof o==='string'?{op:o,params:{ids:only}}:{...o,params:{...o.params,...(o.op==='addActor'?{follow:only}:{ids:only})}})
  const v=augment(meta,list,s,strength,base.pool?(i>=base.pool.length?.2:0):.15,{caps})
  v.meta.augment.index=i;v.meta.augment.preset=typeof ops==='string'?ops:null;v.meta.augment.seed=seed
  out.push(v)
 }
 return out
}

// ---------- diversity measures
export function paintOf(meta,a){
 if(a.look?.paintName)return a.look.paintName
 if(a.look?.paint)return nearestPaint(a.look.paint)
 if(a.kind!=='car')return a.kind==='bus'?'bus':a.kind==='truck'?'white':'other'
 const idx=a.look?.model?vehicles.findIndex(v=>v[0]===a.look.model):kindIndex(a.id)
 if(idx===0||idx===3||idx===5&&a.id%5<2)return nearestPaint(finishFor(a.id))
 return ['','black','silver','','brown','white'][idx]||'other'
}
// Deterministic colour of the scan-based fleet (the same share table and formula as fleet.js).
const finishes=[[20,.013,.013,.015],[15,.052,.055,.060],[8,.105,.108,.112],[7,.20,.205,.21],[9,.40,.41,.42],[19,.74,.74,.72],[7,.014,.026,.066],[4,.030,.085,.21],[5,.27,.014,.013],[2,.020,.045,.032],[2,.25,.205,.145],[1,.33,.40,.040]]
function finishFor(id){const total=finishes.reduce((n,f)=>n+f[0],0);let k=((id*7919+104729)%9973)/9973*total;return (finishes.find(f=>(k-=f[0])<0)??finishes[0]).slice(1)}
const nearestPaint=c=>Object.entries(paints).map(([n,v])=>[n,hypot(v[0]-c[0],v[1]-c[1],v[2]-c[2])]).sort((a,b)=>a[1]-b[1])[0][0]
export function colourHistogram(meta){
 const h={},seen=new Set()
 for(const f of meta.frames)for(const a of f.cars){if(a.object||seen.has(a.id))continue;seen.add(a.id);if(isVehicle(a.kind)){const n=paintOf(meta,a);h[n]=(h[n]??0)+1}}
 return h
}
const entropy=h=>{const n=Object.values(h).reduce((a,b)=>a+b,0);return n?-Object.values(h).reduce((s,c)=>s+c/n*Math.log2(c/n),0):0}
export function diversity(meta){
 const actors=new Set(),kinds={}
 let minGap=Infinity,minTTC=Infinity,vmax=0,amax=0
 for(const f of meta.frames){
  const e=f.ego
  for(const a of [...f.cars,...f.people]){
   if(a.object)continue
   if(!actors.has(a.id)){actors.add(a.id);kinds[a.kind]=(kinds[a.kind]??0)+1}
   vmax=max(vmax,abs(a.v??0));amax=max(amax,abs(a.longAcc??0))
  }
  for(const a of f.cars){
   if(a.object)continue
   const dx=a.x-e.x,dz=a.z-e.z,along=dx*sin(e.h)-dz*cos(e.h),side=dx*cos(e.h)+dz*sin(e.h)
   if(along<=0||abs(side)>1.9)continue
   const gap=along-egoSize(e)[2]/2-boxOf(meta,a)[2]/2,close=e.v-a.v*cos(wrap(a.h-e.h))
   if(gap<minGap)minGap=gap
   if(close>.1&&gap>0)minTTC=min(minTTC,gap/close)
  }
 }
 const w=meta.frames.map(f=>f.weather),mean=k=>w.reduce((s,x)=>s+(x[k]??0),0)/w.length
 const colours=colourHistogram(meta)
 return {actors:actors.size,kinds,colours,colourEntropy:+entropy(colours).toFixed(3),minGap:num(minGap)?+minGap.toFixed(2):null,minTTC:num(minTTC)?+minTTC.toFixed(2):null,vmax:+vmax.toFixed(2),amax:+amax.toFixed(2),
  weather:{hour:+mean('hour').toFixed(2),clouds:+mean('clouds').toFixed(3),rain:+mean('rain').toFixed(3),fog:+mean('fog').toFixed(3),snow:+mean('snow').toFixed(3)}}
}
// Distance of the weather of two clips (0 identical; the hour counts as an angle) and of the colour histograms (total variation).
export function weatherDistance(a,b){
 const m=(meta,k)=>meta.frames.reduce((s,f)=>s+(f.weather[k]??0),0)/meta.frames.length
 const hour=abs(wrap((m(a,'hour')-m(b,'hour'))*PI/12))/PI
 return +hypot(hour,m(a,'clouds')-m(b,'clouds'),m(a,'rain')-m(b,'rain'),m(a,'fog')-m(b,'fog'),m(a,'snow')-m(b,'snow')).toFixed(3)
}
export function colourDistance(a,b){
 const ha=colourHistogram(a),hb=colourHistogram(b),na=Object.values(ha).reduce((x,y)=>x+y,0)||1,nb=Object.values(hb).reduce((x,y)=>x+y,0)||1
 return +([...new Set([...Object.keys(ha),...Object.keys(hb)])].reduce((s,k)=>s+abs((ha[k]??0)/na-(hb[k]??0)/nb),0)/2).toFixed(3)
}
// Source against variants: the numbers that show what the augmentation added.
export function compare(source,variants){
 const metas=variants.map(v=>v.meta??v),pool={}
 for(const v of [source,...metas])for(const [k,c] of Object.entries(colourHistogram(v)))pool[k]=(pool[k]??0)+c
 const rows=metas.map(m=>({...diversity(m),weatherDistance:weatherDistance(source,m),colourDistance:colourDistance(source,m)}))
 const src=diversity(source)
 const ttc=[src.minTTC,...rows.map(r=>r.minTTC)].filter(num)
 return {source:src,sourceColourEntropy:src.colourEntropy,variants:rows,pooledColourEntropy:+entropy(pool).toFixed(3),minTTCRange:ttc.length?[min(...ttc),max(...ttc)]:null}
}

// ---------- interpolated state for motion blur and previews
// Frame state at time t between two frames: ego and actors follow a linear blend, everything else comes from the nearer frame.
export function interpolateFrame(meta,t){
 const fr=meta.frames
 if(t<=fr[0].time)return fr[0]
 if(t>=fr.at(-1).time)return fr.at(-1)
 let lo=0,hi=fr.length-1
 while(hi-lo>1){const m=(lo+hi)>>1;if(fr[m].time<=t)lo=m;else hi=m}
 const A=fr[lo],B=fr[hi],u=(t-A.time)/(B.time-A.time),near=u<.5?A:B
 const mix=(a,b)=>{
  const o={...a}
  for(const k of ['x','z','v','s','d','ground','stride','walk','pivot','pedal','lean','steer','yaw'])if(num(a[k])&&num(b[k]))o[k]=lerp(a[k],b[k],u)
  o.h=a.h+wrap(b.h-a.h)*u
  if(Array.isArray(a.roll)&&Array.isArray(b.roll)&&a.roll.length===b.roll.length)o.roll=a.roll.map((x,i)=>lerp(x,b.roll[i],u))
  return o
 }
 const blend=key=>{const next=new Map((B[key]??[]).map(a=>[a.id,a]));return (A[key]??[]).map(a=>next.has(a.id)?mix(a,next.get(a.id)):a)}
 return {...near,time:t,ego:mix(A.ego,B.ego),cars:blend('cars'),people:blend('people'),...(A.objects?{objects:A.objects}:{})}
}

// ---------- re-drive: continue from a recorded frame with the built-in pilot in control
// The frame, with the actors the other operations already changed, becomes the state of a fresh simulation of the
// same zone and settings. Frames after it are replaced by the new drive on the same tick grid.
function redrive(ctx,at,seconds){
 const meta=ctx.meta,fr=meta.frames,k=nearestIndex(ctx,at),f=fr[k]
 const why=meta.zone>=25||f.site||f.body?'the second world is not supported yet':f.encounter||f.incidents?'street events cannot be restarted':meta.config?.cityScan?'3DGS scenes cannot be restarted':meta.parking||meta.route||meta.driverHz||meta.engine?'only free route-pilot recordings can be restarted':null
 if(why)throw new Skip('re-drive: '+why)
 const sim=Sim.createSim(meta.zone,clone(meta.config??{}))
 const state=clone({ego:f.ego,cars:f.cars,people:f.people,elevated:f.elevated??sim.elevated,meters:f.meters??sim.meters,tick:f.tick,time:f.time})
 for(const key of Object.keys(state))sim[key]=state[key]
 const ticks=fr.slice(k).map(g=>g.tick),last=seconds>0?max(0,fr.slice(k).findLastIndex(g=>g.time<=f.time+seconds)):ticks.length-1
 const out=[]
 for(let i=0;i<=last;i++){
  while(sim.tick<ticks[i])Sim.step(sim,Sim.pilot(sim))
  const template=i===0?f:fr[k+i]
  const g=clone({...template,tick:sim.tick,time:sim.time,t_us:Math.round(sim.time*1e6),ego:sim.ego,cars:sim.cars,people:sim.people,elevated:sim.elevated,meters:sim.meters,contacts:sim.contacts,event:sim.event})
  for(const key of ['result','prediction','request','failure','imaging','rasters','actions','wheelInputs','guards','changes','impacts','imprints','resetImprints','wash'])delete g[key]
  g.paths=clone(template.paths??{})
  g.nav={...Sim.navigation(sim.ego.s,sim.ego),lanes:laneGuide(sim.ego)}
  if(g.signals?.length)g.signals=Sim.crosses.map(s=>({s,state:Sim.signal(s,sim.time),side:Sim.sideSignal(s,sim.time)}))
  out.push(g)
 }
 meta.frames=fr.slice(0,k).concat(out)
 ctx.stamp=(ctx.stamp??0)+1;index(ctx);ctx.ground=null;ctx.base=null
 ctx.touched=new Set(ctx.byId.keys())
 return {at:+(ctx.t[k]-ctx.t[0]).toFixed(2),frames:out.length}
}
augmentations.reDrive={group:'behaviour',label:'Re-drive from here',help:'Starts a fresh simulation at the chosen moment, with the actors as changed so far, and lets the built-in pilot drive. Put it after the other behaviour operations.',
 params:{at:P('range',0,60,4,'From (s)',{step:.5}),seconds:P('range',0,60,0,'Length (s, 0 = to the end)',{step:1})},name:'reDrive',
 apply(ctx,p){const r=redrive(ctx,p.at,p.seconds);return r}}
export const reDriveSupported=meta=>!(meta.zone>=25||meta.parking||meta.route||meta.driverHz||meta.engine||meta.config?.cityScan||meta.frames.some(f=>f.encounter||f.incidents||f.site||f.body))
