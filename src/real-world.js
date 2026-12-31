// A real drive as a site: measured road surface, OpenDRIVE map, the recorded way of the car and of everybody else.
// Pure logic for the page, the workers and the tests. Data: public/real/<id>/scene.json and ground.bin (made by real/scene.py).
//
// sim.site.real  {t, replay, start, off, edits}   t: second of the recording
// edits (also in cfg.real, plain data): {look, mix, wet, actors:{id:{hide,paint,model,pace,stop,cut}}, add:[{kind,...}], lights:{arm:state}, remove:[...]}
import {compile,crossSection,paved} from './net.js'
import {prepare,size} from './traffic.js'
import {spec,quaternion,read,startBody} from './body.js'
import {rearOffset,wheelbase} from './catalog.js'
import {advanceRoll} from './axles.js'
import {movePhase} from './footfall.js'
const {sin,cos,abs,min,max,hypot,atan,atan2,floor,ceil,PI,sqrt,sign}=Math
const clamp=(v,l,h)=>max(l,min(h,v)),wrap=a=>atan2(sin(a),cos(a))
export const realZones=[
 {name:'Ingo City · Centre',site:'real:city',tag:'Filmed street · Follow, turn, or drive on alone',scenario:true,region:'real'},
 {name:'Ingo City · Winter Village',site:'real:village',tag:'Filmed street in white frost · Oncoming trucks',scenario:true,region:'real'}
]
export const SOIL=['none','asphalt','paving','grass','gravel']
const store=new Map(),waiting=new Map()
export const isReal=key=>typeof key==='string'&&key.startsWith('real:')
export const hasReal=id=>store.has(id)
/** Fetches a file of a filmed street. Not there (404): null. A slow or interrupted answer is asked again, because a street without its houses looks whole at first sight. */
export async function bring(url,tries=5,rest=400,get=fetch){
 for(let k=1;;k++){let why;try{const r=await get(url);if(r.status===404)return null;if(r.ok)return r;why=Error(`${url}: ${r.status}`)}catch(e){why=e}if(k>=tries)throw why;await new Promise(go=>setTimeout(go,rest*2**(k-1)))}
}
const web=async(path,kind)=>{const r=await bring(new URL('../public/real/'+path,import.meta.url));if(!r)throw Error('Real drive missing: '+path);return kind==='json'?r.json():r.arrayBuffer()}
export function loadReal(id,get=web){
 if(store.has(id))return Promise.resolve(store.get(id))
 if(!waiting.has(id))waiting.set(id,Promise.all([get(id+'/scene.json','json'),get(id+'/ground.bin','bin')]).then(([scene,ground])=>{store.set(id,ready(scene,ground));waiting.delete(id);return store.get(id)}))
 return waiting.get(id)
}
// Arc length and speed of a recorded way.
function way(p){
 const n=p.t.length,S=new Float64Array(n),V=new Float64Array(n);for(let i=1;i<n;i++)S[i]=S[i-1]+hypot(p.x[i]-p.x[i-1],p.z[i]-p.z[i-1])
 for(let i=0;i<n;i++){const a=max(0,i-3),b=min(n-1,i+3);V[i]=b>a?(S[b]-S[a])/(p.t[b]-p.t[a]):0}
 p.S=S;p.V=V;p.length=S[n-1];return p
}
const find=(A,v)=>{let a=0,b=A.length-1;if(v<=A[0])return 0;if(v>=A[b])return b-1;while(b-a>1){const m=(a+b)>>1;A[m]<=v?a=m:b=m}return a}
const mixAt=(p,i,u)=>{const j=min(i+1,p.t.length-1),q={x:p.x[i]+(p.x[j]-p.x[i])*u,y:p.y[i]+(p.y[j]-p.y[i])*u,z:p.z[i]+(p.z[j]-p.z[i])*u,h:p.h[i]+wrap(p.h[j]-p.h[i])*u,v:p.V[i]+(p.V[j]-p.V[i])*u,s:p.S[i]+(p.S[j]-p.S[i])*u,t:p.t[i]+(p.t[j]-p.t[i])*u};if(p.pitch){q.pitch=p.pitch[i]+(p.pitch[j]-p.pitch[i])*u;q.roll=p.roll[i]+(p.roll[j]-p.roll[i])*u}if(p.p)q.pitch=p.p[i]+(p.p[j]-p.p[i])*u;return q}
/** Where the glow of a lamp is drawn: a little nearer to the eye than the lamp, on the line between them, so that the lamp itself does not hide it. On a climbing street the eye climbs too. */
export const glowAt=(lamp,eye)=>{const t=min(.4,1.4/max(hypot(lamp.x-eye.x,lamp.y-eye.y,lamp.z-eye.z),.1));return {x:lamp.x+(eye.x-lamp.x)*t,y:lamp.y+(eye.y-lamp.y)*t,z:lamp.z+(eye.z-lamp.z)*t,size:1-t}}
export const atTime=(p,t)=>{const i=find(p.t,t),d=p.t[i+1]-p.t[i];return mixAt(p,i,p.t.length<2?0:clamp((t-p.t[i])/(d||1),0,1))}
export const atWay=(p,s)=>{const i=find(p.S,s),d=p.S[i+1]-p.S[i];return mixAt(p,i,p.t.length<2?0:clamp((s-p.S[i])/(d||1),0,1))}
function ready(scene,buf){
 const g=scene.ground,n=g.nx*g.ny,H=new Int16Array(buf,0,n),kind=new Uint8Array(buf,n*2,n)
 way(scene.ego);for(const a of scene.actors){if(a.path)way(a.path);if(a.calm)way(a.calm)}
 return {scene,H,kind}
}
// Height, slope and surface from the measured grid. x east, y north from the origin of the map.
function groundOf({scene:{ground:g},H,kind},o){
 const {x0,y0,step,nx,ny}=g
 const height=(x,z)=>{const u=clamp((x-o.x-x0)/step,0,nx-1.001),v=clamp((o.z-z-y0)/step,0,ny-1.001),i=floor(u),j=floor(v),a=u-i,b=v-j,k=j*nx+i;return ((H[k]*(1-a)+H[k+1]*a)*(1-b)+(H[k+nx]*(1-a)+H[k+nx+1]*a)*b)/500}
 const normal=(x,z,e=.6)=>{const dx=(height(x+e,z)-height(x-e,z))/(2*e),dz=(height(x,z+e)-height(x,z-e))/(2*e),l=hypot(dx,1,dz);return [-dx/l,1/l,-dz/l]}
 const at=(x,z)=>{const i=Math.round((x-o.x-x0)/step),j=Math.round((o.z-z-y0)/step);return i<0||j<0||i>=nx||j>=ny?0:kind[j*nx+i]}
 return {height,normal,kind:at,clear:()=>0,bounds:[x0,y0,x0+nx*step,y0+ny*step]}
}
/** Where the ground is paved after the road map: 1 for lanes, 2 for pavements, on the grid of the measured ground. The film measured a surface only where it saw enough of it, often the own lane alone; the map knows the whole width. */
export function pavedMap(net,g){
 const m=new Uint8Array(g.nx*g.ny),o=net.origin
 for(const road of net.roads)for(let s=.05;s<road.length;s+=.3)for(const r of crossSection(road,s).rows)if(paved.has(r.lane.type)&&r.w>.1)for(let k=0,n=ceil(r.w/.25);k<=n;k++){
  const p=net.pose(road,s,r.t0+(r.t1-r.t0)*k/n),i=Math.round((p.x-o.x-g.x0)/g.step),j=Math.round((o.z-p.z-g.y0)/g.step);if(i<0||j<0||i>=g.nx||j>=g.ny)continue
  const c=r.lane.type==='sidewalk'?2:1;if(m[j*g.nx+i]!==1)m[j*g.nx+i]=c}
 return m
}
export function realWorld(key,index){
 const id=key.slice(5),data=store.get(id);if(!data)throw Error('The real drive "'+id+'" is not loaded yet')
 const {scene}=data,net=compile(scene.net);for(const r of net.roads){r.closed=false;r.quiet=false}
 prepare(net)
 const land=groundOf(data,net.origin),solids=scene.solids.map(b=>({...b,x:net.origin.x+b.x,z:net.origin.z-b.y,y:b.base,event:b.event??'Contact with '+(b.kind??'a wall')}))
 const w={key,net,land,source:scene.net,pads:[],solids,buildings:[],trees:[],lamps:[],rails:[],props:[],slots:[],floors:[],areas:[],under:[],street:[],real:{...data,id,paved:data.paved??=pavedMap(net,scene.ground)}}
 lines=(scene.signals??[]).filter(s=>s.line);w.grid=index(solids);for(const a of scene.actors){if(a.path&&a.on===undefined)a.on=onward(a,w,scene.ego)
  // the same road user on its calm way (real/calm.py), with its true size: for everybody who does not look through the lens of the film
  if(a.calm&&!a.easy){a.easy={...a,path:a.calm,size:TRUE[a.kind]??TRUE[a.form]??a.size,calm:null,on:undefined};a.easy.on=onward(a.easy,w,scene.ego)}}
 return w
}
const TRUE={person:[.5,.6,1.72],bike:[1.8,.62,1.72],motorbike:[2.1,.8,1.5],van:[5.6,2,2.5],hatch:[4.2,1.78,1.47],small:[4,1.75,1.45],sedan:[4.7,1.83,1.45],wagon:[4.75,1.84,1.48]}
/** Height at which the model of a filmed road user stands. Its film points keep the measured height, but a new street has the smooth ground of real/evenroad.py: whoever drives there stands on the road that is drawn, and a parked car never sinks into it. */
export function floorFor(w,a,drawn=false){const h=w.land?.height(a.x,a.z);if(h==null||a.realId==null||a.loose||a.fall||abs(h-a.ground)>1.2)return a.ground;return a.still&&!drawn?max(a.ground,h-.02):h} // drawn: the street is drawn from its plan, so everybody stands exactly on it
export function realGround(w,x,z){const t=SOIL[w.land.kind(x,z)];return {y:w.land.height(x,z),n:w.land.normal(x,z),type:t==='none'?'grass':t,at:w.net.locate(x,z,null)?.lane?w.net.locate(x,z,null):null}}
// -------------------------------------------------------------- everybody else
const BASE=61000
export function startReal(sim){
 const {scene}=sim.world.real,cfg=sim.cfg.real??{},t=clamp(cfg.start??0,0,scene.duration-2)
 sim.site.real={t,start:t,replay:cfg.replay!==false,edits:cfg}
 const p=atTime(scene.ego,t);return {x:p.x,z:p.z,h:p.h,v:p.v}
}
/** 0 at the height of the filming car, 1 from 3.5 m above the ground: there the clean models take over from the film points for everything near. */
export function aloft(h){const u=max(0,min(1,(h-2.3)/1.2));return u*u*(3-2*u)}
/** 0 on the filmed way and in the lane beside it, 1 from 9 m to the side of it, as after a turn the film did not take: the points were never checked from there. Beyond the ends of the film only the way to the side counts. */
export function astray(ego,at,from=4,to=9){
 const {x,z,h}=ego;let k=0,best=1e18;for(let i=0;i<x.length;i++){const a=at.x-x[i],b=at.z-z[i],d=a*a+b*b;if(d<best){best=d;k=i}}
 const side=k>0&&k<x.length-1?Math.sqrt(best):abs((at.x-x[k])*cos(h[k])+(at.z-z[k])*sin(h[k])),u=max(0,min(1,(side-from)/(to-from)));return u*u*(3-2*u)
}
/** 1 when the eye looks another way than the film did at this place, 0 within half a right angle. */
export function turned(ego,at,heading){
 const {x,z,h}=ego;let k=0,best=1e18;for(let i=0;i<x.length;i++){const a=at.x-x[i],b=at.z-z[i],d=a*a+b*b;if(d<best){best=d;k=i}}
 const u=max(0,min(1,(abs(atan2(sin(heading-h[k]),cos(heading-h[k])))-.6)/.5));return u*u*(3-2*u)
}
/** 1 when the car leaves the filmed way for good, 0 in another lane beside it: some distance to the side and another direction than the film had at this place.
 *  There the film points have already lost their fine structure, so the clean models take over early. Driving against the film does not count, there every point knows its limits. */
export function parting(ego,at,heading){
 const {x,z,h}=ego;let k=0,best=1e18;for(let i=0;i<x.length;i++){const a=at.x-x[i],b=at.z-z[i],d=a*a+b*b;if(d<best){best=d;k=i}}
 const side=k>0&&k<x.length-1?Math.sqrt(best):abs((at.x-x[k])*cos(h[k])+(at.z-z[k])*sin(h[k])),turn=abs(atan2(sin(heading-h[k]),cos(heading-h[k]))),step=(v,a,b)=>{const u=max(0,min(1,(v-a)/(b-a)));return u*u*(3-2*u)}
 return step(side,1,3.5)*step(turn,.09,.26)*(1-step(turn,1.75,2.45))
}
/** 1 for a camera whose picture reaches far beyond what the film saw at this place (a side or rear camera, a very wide lens), 0 for one that looks along the filmed way.
 *  heading: where the camera looks, half: half its angle of view. Houses close beside the car smear in such pictures, so the clean models lead there. */
/** How much of the drawn street is shown. On the filmed way only a changed weather asks for it. Who takes the wheel gets it within .9 s, but never less than the weather had shown before: the old ground must not come back for a moment. */
export const cleanShare=(follows,air,{t=0,taken=null,replay=false}={})=>follows?air:taken!=null&&!replay?Math.max(air,Math.min(1,Math.max(0,(t-taken)/.9))):1
export function aside(ego,at,heading,half){
 const {x,z,h}=ego;let k=0,best=1e18;for(let i=0;i<x.length;i++){const a=at.x-x[i],b=at.z-z[i],d=a*a+b*b;if(d<best){best=d;k=i}}
 const u=max(0,min(1,(abs(atan2(sin(heading-h[k]),cos(heading-h[k])))+half-.87)/.14));return u*u*(3-2*u)
}
/** True when an eye looks at a road user from a side the film never saw (real/sides.py), from high above or from much nearer. Its points would show gaps there; a clean model stands in. strict: the eye is already above the street, where the smooth bodies of houses stand around it. */
export function unfilmed(a,eye,strict=false){
 const s=a.sides;if(!s)return false
 if(strict&&a.still)return true
 const dx=eye.x-a.x,dz=eye.z-a.z,d=hypot(dx,dz);if(d<s.soft)return true // its points stayed blurred
 const b=atan2(dx*cos(a.h)+dz*sin(a.h),dx*sin(a.h)-dz*cos(a.h)),mid=(s.view[0]+s.view[1])/2
 return abs(atan2(sin(b-mid),cos(b-mid)))-(s.view[1]-s.view[0])/2>(strict?.12:.24)||eye.y-(a.ground??0)-1.2>(strict?max(1,d*.12):max(2.2,d*.36))||d<max(s.near*.8,strict?30:0)
}
// people in clothes for the season of the films
const WINTER=['male-adult-10','female-adult-12','business-female-02','male-adult-12','male-adult-17','business-male-01','male-adult-05']
const KIND={van:'car',motorbike:'cyclist',bike:'cyclist',person:'person',car:'car',truck:'truck',bus:'bus'}
// which model stands for a filmed car, where it is seen from a side that the film never saw
const FORMS={sedan:'realistic-modern-car',wagon:'luxury-station-wagon',hatch:'cream-hatchback-car',small:'brown-hatchback-car',van:'white-delivery-van'}
/** The cars of this street for which a model can stand in: their models are loaded in advance, so that nobody sees a car without its model. */
export const standIns=sim=>sim.world.real.scene.actors.filter(a=>a.form&&!a.none).map(a=>appear(sim,a))
function appear(sim,a){
 const e=sim.site.real.edits.actors?.[a.id]??{},walker=a.kind==='person',o=walker?{id:BASE+a.id,kind:'person'}:size({id:BASE+a.id,kind:KIND[a.kind]??'car'})
 Object.assign(o,{w:a.size[1],height:a.size[2],l:a.size[0],label:a.kind,v:0,s:0,d:0,off:0,dir:1,track:0,style:.5,brake:false,indicator:0,scripted:true,pinned:true,real:a.n,realId:a.id,still:!!a.still,parked:!!a.still&&!walker,wait:0})
 if(o.kind==='car')o.roll=[0,0,0,0,0]
 if(a.view)o.sides={view:a.view,near:a.near,none:!!a.none,after:a.after,soft:a.soft??0}
 if(a.stand)o.stand=a.stand;if(a.stand2)o.stand2=a.stand2
 if(a.tone)o.tone=a.tone
 if(walker)o.avatar=WINTER[a.id%WINTER.length]
 if(o.kind==='car'&&a.form)o.look={model:FORMS[a.form],...(a.scan?{scan:a.scan}:{}),...(a.paint?{paint:a.paint}:{})}
 else if(o.kind==='truck'&&a.paint)o.look={paint:a.paint}
 return o
}
const linear=v=>.9*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
/** The model that stands in for a filmed vehicle has the paint of the film, or the one the user chose. */
export function dress(c,a,paint){if(!c.look||c.dressed===paint)return;c.dressed=paint;c.look={...c.look,paint:paint?paint.map(linear):a.paint}}
// The recorded place of an actor, or null while nobody has seen it yet. whole: also the part after it was behind our car (src/real-detail.js looks into film pictures of a little later).
export function recorded(a,t,whole=false){
 if(a.still)return {x:a.x,y:a.y,z:a.z,h:a.h,v:0,s:0}
 const p=a.path;if(t<p.t[0]||t>(whole?p.t[p.t.length-1]:a.on?.end??p.t[p.t.length-1]))return null
 return atTime(p,t)
}
/** Places of the road that a moving car covered whenever the film looked at them. If the car is removed or drives elsewhere, the filmed points there hold only its shadow, so the clean modelled road has to lead (real-splats.js, real-houses.js).
 *  Returns pieces of its way [x,z,x,z,y,half width], usually none: most of the road is seen again as soon as the car has moved on. */
export function covered(a,ego){
 if(a.covered)return a.covered;const p=a.path,out=[];if(a.still||!p||!/car|van|truck|bus/.test(a.kind))return a.covered=out
 const l=a.size[0]/2,last=min(p.t[p.t.length-1],ego.t[ego.t.length-1]),free=[]
 for(let i=0;i<p.t.length&&p.t[i]<=last;i++){
  // forward and to the right, seen from our car at another moment
  const view=(x,z,t)=>{const m=atTime(ego,t),s=sin(m.h),c=cos(m.h);return [(x-m.x)*s-(z-m.z)*c,(x-m.x)*c+(z-m.z)*s]},filmed=([f,r])=>f>6&&f<45&&abs(r)<.5*f
  let seen=filmed(view(p.x[i],p.z[i],p.t[i]))?0:3;for(let j=0;j<p.t.length&&p.t[j]<=last&&seen<3;j++){
   if(hypot(p.x[j]-p.x[i],p.z[j]-p.z[i])<l+1.5)continue;const [f,r]=view(p.x[i],p.z[i],p.t[j]);if(!filmed([f,r]))continue;const [F,Q]=view(p.x[j],p.z[j],p.t[j]);if(F>f||F<1||abs(Q/F-r/f)*F>a.size[1]/2+1)seen++}
  free.push(seen>=3)}
 for(let i=0;i<free.length;i++){if(free[i])continue;let k=i;while(k+1<free.length&&!free[k+1])k++
  // straight pieces, each as long as the way stays within 25 cm beside it
  let u=i;while(u<=k){let v=u;const off=w=>{const dx=p.x[w]-p.x[u],dz=p.z[w]-p.z[u],d=hypot(dx,dz);if(d<.3)return 0;let q=0;for(let g=u+1;g<w;g++)q=max(q,abs((p.x[g]-p.x[u])*dz-(p.z[g]-p.z[u])*dx)/d);return q};while(v<k&&off(v+1)<.25)v++
   const h=p.h[v];out.push([p.x[u]-sin(p.h[u])*l*.8,p.z[u]+cos(p.h[u])*l*.8,p.x[v]+sin(h)*l*.8,p.z[v]-cos(h)*l*.8,(p.y[u]+p.y[v])/2,a.size[1]/2+.4]);u=v+1}
  i=k}
 return a.covered=out}
/** What a filmed road user does after its last recorded second. The film loses a car when it passes the camera or drives out of sight, but the car does not vanish: it drives on along its lane, with the pace of that road.
 *  Cars come back to the middle of the lane, bicycles keep their side, people walk straight on and stop before a wall. Returns the recorded way with this part added (passed: it was beside or behind our car by then), or null when the map knows no way. */
export function onward(a,{net,land,solids},ego,reach=220){
 const p=a.path,N=p.t.length,lead=i=>{const m=atTime(ego,min(p.t[i],ego.t[ego.t.length-1]));return (p.x[i]-m.x)*sin(m.h)-(p.z[i]-m.z)*cos(m.h)};if(N<2)return null
 // Once a vehicle is completely behind our car the film knows nothing of it any more: what the recording still has there is a guess, so the added way begins
 let k=N-1;for(let i=1;i<N;i++)if(lead(i)<-a.size[0]/2-3){k=i;break}
 const n=k+1,end=p.t[k],v0=p.V[k],ahead=lead(k),kind=a.kind,foot=kind==='person'
 const q={};for(const key of Object.keys(p))if(p[key]?.length===N)q[key]=Array.from(p[key]).slice(0,n);q.length=q.S[k];q.end=end;q.passed=ahead<(kind==='truck'?25:20)
 const push=(x,y,z,h,v,d)=>{const j=q.t.length-1;q.x.push(x);q.y.push(y);q.z.push(z);q.h.push(h);q.p?.push(d>.01?atan2(y-q.y[j],d):q.p[j]);q.V.push(v);q.S.push(q.S[j]+d);q.t.push(q.t[j]+(d>.01?d/max(.3,(v+q.V[j])/2):60));q.length=q.S[j+1]}
 let x=p.x[k],z=p.z[k],h=p.h[k],y=p.y[k],v=v0
 // it stood when the film lost it, for example at a red light. wait: the light it waits for is known; it drives off that many seconds after green
 if(v<.6){push(x,y,z,h,0,0);const go=a.wait==null?null:greenOf(a);if(go==null)return q
  const j=q.t.length-1;q.t[j]=max(q.t[j-1]+.1,go+a.wait);v=.4}
 const wall=(x,z)=>solids.some(b=>{const dx=x-b.x,dz=z-b.z;if(abs(dx)+abs(dz)>60||b.height<.3)return false;return abs(dx*cos(b.h)+dz*sin(b.h))<b.w/2+.4&&abs(dx*sin(b.h)-dz*cos(b.h))<b.l/2+.4})
 const lift=p.y[k]-land.height(x,z),at=foot?null:net.nearestLane(x,z,h,kind==='bike'?4:3.5)
 // where the map ends or knows nothing: straight on, as far as no wall stands there. Who is on foot or on a bicycle waits then
 const straight=(far,raise)=>{for(let d=1;d<=far;d++){const X=x+sin(h),Z=z-cos(h),Y=land.height(X,Z)+raise;if(wall(X,Z)||abs(Y-y)>.3)break;x=X;z=Z;y=Y;push(x,y,z,h,v,1)}
  if(foot||kind==='bike'){q.V[q.V.length-1]=0;push(x,y,z,h,0,0)}return q.t.length>n?q:null}
 if(!at||abs(wrap(at.h-h))>.7)return straight(foot?60:90,lift)
 let {lane,m:s}=at,done=0;const c=atLane(lane,s),off=(x-c.x)*cos(c.h)+(z-c.z)*sin(c.h)
 while(done<reach){
  s+=1;done+=1;while(s>lane.length){const next=[...lane.next].sort((a,b)=>bend(a)-bend(b))[0];if(!next)return straight(90,0);s-=lane.length;lane=next}
  const c=atLane(lane,s),u=kind==='bike'?1:1-min(1,done/35)**2*(3-2*min(1,done/35)),half=kind==='truck'?1.12:.85,line=d=>{let l=lane,q=max(0,s+d);while(q>l.length){const n=[...l.next].sort((a,b)=>bend(a)-bend(b))[0];if(!n){q=l.length;break}q-=l.length;l=n}const p=atLane(l,q);return {x:p.x+off*u*cos(p.h),z:p.z+off*u*sin(p.h),h:p.h}},side=off*u+(kind==='bike'||kind==='motorbike'?0:kerbRoom(land,line,0,!!lane.junction,half,.2,20,true)*min(1,done/8)),X=c.x+side*cos(c.h),Z=c.z+side*sin(c.h),d=hypot(X-x,Z-z);if(d<.05)continue
  const f=atLane(lane,min(lane.length,s+6)),turn=abs(wrap(f.h-c.h))/6,pace=kind==='bike'?max(v0,4):min(max(lane.speed*.9,v0),sqrt(2.4/max(1e-4,turn)));v=max(1.5,sqrt(max(0,v*v+2*clamp((pace-v)*.6,-2.2,1.2)*d)))
  h+=clamp(wrap(atan2(X-x,z-Z)-h),-.12,.12);x=X;z=Z;y=land.height(X,Z)+(foot?lift:lift*max(0,1-done/10));push(x,y,z,h,v,d)
 }
 return q
}
const bend=l=>abs(l.H[l.n-1]-l.H[0])
/** The second at which the light turns green for a filmed car that waits for it: scene.signals with a line, the nearest one ahead. */
let lines=[];const greenOf=a=>{const p=a.path,i=p.t.length-1,s=lines.map(s=>({s,d:(s.line[0]-p.x[i])*sin(p.h[i])-(s.line[1]-p.z[i])*cos(p.h[i])})).filter(q=>q.d>-3).sort((a,b)=>a.d-b.d)[0];return s?s.s.film.find(q=>q[1]==='green'&&q[0]>=p.t[i]-1)?.[0]??null:null}
const atLane=(l,s)=>{const i=find(l.M,s),u=clamp((s-l.M[i])/((l.M[i+1]-l.M[i])||1),0,1);return {x:l.X[i]+(l.X[i+1]-l.X[i])*u,z:l.Z[i]+(l.Z[i+1]-l.Z[i])*u,h:l.H[i]+wrap(l.H[i+1]-l.H[i])*u}}
/** Its place after the recording, or null when nobody shall see it. In the exact replay only who has passed our car goes on, and only outside the picture of the film. */
export function further(a,sim,c){
 const w=a.on,R=sim.site.real,e=sim.ego;if(!w||R.t<=w.end||R.t>w.t[w.t.length-1])return null
 const q=atTime(w,R.t),dx=q.x-e.x,dz=q.z-e.z;if(hypot(dx,dz)>170)return null
 if(c&&(R.apart||c.late||c.changed))return q
 const tail=dx*sin(e.h)-dz*cos(e.h)+a.size[0]/2;return w.passed&&(tail<0||abs(dx*cos(e.h)+dz*sin(e.h))>.85*tail)?q:null
}
/** Do two road users stand in each other? long, wide: free space wanted around the first one (m). Works for every angle between them. */
export function overlap(a,b,long=0,wide=0){
 const dx=b.x-a.x,dz=b.z-a.z,al=a.l/2+long,aw=a.w/2+wide,bl=(b.l??.6)/2,bw=(b.w??.6)/2,C=abs(cos((b.h??0)-a.h)),S=abs(sin((b.h??0)-a.h)),h=b.h??0
 return abs(dx*sin(a.h)-dz*cos(a.h))<al+bl*C+bw*S&&abs(dx*cos(a.h)+dz*sin(a.h))<aw+bl*S+bw*C&&abs(dx*sin(h)-dz*cos(h))<bl+al*C+aw*S&&abs(dx*cos(h)+dz*sin(h))<bw+al*S+aw*C
}
const near=(o,x,z,r)=>abs(o.x-x)<r&&abs(o.z-z)<r
// ------------------------------------------------- driving around something that stands
// Where does o lie on the way ahead? pose(d): the way, d metres from here. s: along, side: to the right, long and wide: its half length and width as seen from the way.
function lies(o,pose,from,to){
 let best=1/0,s=0,q=null;for(let d=from;d<=to;d+=1){const p=pose(d),g=(o.x-p.x)**2+(o.z-p.z)**2;if(g<best){best=g;s=d;q=p}}
 const dx=o.x-q.x,dz=o.z-q.z,t=(o.h??0)-q.h,C=abs(cos(t)),S=abs(sin(t)),l=(o.l??.6)/2,w=(o.w??.6)/2
 return {o,s:s+dx*sin(q.h)-dz*cos(q.h),side:dx*cos(q.h)+dz*sin(q.h),long:C*l+S*w,wide:C*w+S*l,against:cos(t)<0}
}
const stuck=o=>(o.v??0)<.15&&(o.still||o.kind==='cone'||o.late||o.added),forGood=o=>o.still||o.kind==='cone'
/** Something stands in the lane and will not move (a broken-down car, cones, and whoever waits behind it): the way around it on the left, as a driver would take it. null: nothing to pass, or no room at all. free: nobody comes the other way for as long as it takes. */
export function passing(sim,me,pose,reach=62){
 const half=(me.w??1.96)/2,all=[...sim.cars,...(sim.objects??[])].filter(o=>o!==me&&!o.hidden&&abs(o.x-me.x)<170&&abs(o.z-me.z)<170)
 const list=all.filter(o=>stuck(o)&&hypot(o.x-me.x,o.z-me.z)<reach+8).map(o=>lies(o,pose,0,reach)).filter(q=>q.s-q.long>0&&abs(q.side)<half+q.wide+.35).sort((a,b)=>a.s-b.s)
 if(!list.length)return null
 const chain=[list[0]];for(const q of list.slice(1))if(q.s-q.long-chain.at(-1).s-chain.at(-1).long<27)chain.push(q) // no room to come back in between
 if(!forGood(chain.at(-1).o))return null // a queue at a light is not passed
 const s0=Math.min(...chain.map(q=>q.s-q.long)),s1=Math.max(...chain.map(q=>q.s+q.long)),off=Math.min(...chain.map(q=>q.side-q.wide))-half-.5
 if(off<-4.6||s1-s0>75)return null
 const {scene:{ground:g},paved:P}=sim.world.real,o=sim.world.net.origin,road=(x,z)=>{const i=Math.round((x-o.x-g.x0)/g.step),j=Math.round((o.z-z-g.y0)/g.step);return i>=0&&j>=0&&i<g.nx&&j<g.ny&&P[j*g.nx+i]===1}
 for(let d=s0-3;d<=s1+3;d+=2){const p=pose(d),m=off-half-.1;if(!road(p.x+m*cos(p.h),p.z+m*sin(p.h)))return null}
 const T=(s1+8)/max(me.v??0,4.5);let free=true
 for(const u of all){if(chain.some(q=>q.o===u))continue
  const v=u.v??0,q=lies(u,pose,-12,min(160,s1+20+v*T));if(abs(q.side-off)>half+q.wide+(v>=.3&&q.against?1.5:.4))continue // who comes round an island is further aside only for a moment
  if(v<.3){if(q.s+q.long>s0-6&&q.s-q.long<s1+6)return null}
  else if(q.against?q.s-q.long<s1+10+v*T&&q.s+q.long>-3:q.s-q.long<s1+6&&q.s+q.long>-v*1.5)free=false}
 for(const u of sim.people){const q=lies(u,pose,-2,s1+10);if(abs(q.side-off)<half+1.2&&q.s>-2&&q.s<s1+8)free=false}
 return {who:chain.map(q=>q.o),s0,s1,off,free}
}
const smooth=u=>{u=clamp(u,0,1);return u*u*(3-2*u)}
// How far to the side at d: out over R metres, along the standing things, and back.
const beside=(p,d)=>p.off*smooth((d-p.a)/(p.b-p.a))*(1-smooth((d-p.c)/(p.d-p.c)))
const shape=(q,l,v,at=0)=>{const b=q.s0-l/2-.8,R=clamp(v*1.6,8.5,20),c=q.s1+l/2+.6;return {off:q.off,a:at+max(min(0,b-3),b-R),b:at+b,c:at+c,d:at+c+R}}
/** For the pilot: the way around something that stands ahead, on a line that is fixed when it begins (beside the lane the car would count as being in the next lane). line: points to look along, aim(d): where to steer, wait: metres to stay away while somebody comes. */
export function steerAround(sim,me,pose){
 const site=sim.site;let p=site.around,at=0
 const on=d=>{const L=p.line,u=clamp(at+d+20,0,L.length-1.001),i=floor(u),f=u-i,a=L[i],b=L[i+1];return {x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f,h:a.h+wrap(b.h-a.h)*f}}
 if(p){let best=1/0;for(let i=0;i<p.line.length;i++){const q=p.line[i],g=(q.x-me.x)**2+(q.z-me.z)**2;if(g<best){best=g;at=i-20}}const q=p.line[at+20];at+=(me.x-q.x)*sin(q.h)-(me.z-q.z)*cos(q.h);if(at>p.d||best>64)p=site.around=null}
 if(!p||p.a>at+1){ // not begun: look again every time
  const q=passing(sim,me,pose);if(!q?.free){site.around=null;return q?{wait:8.5}:null}
  at=0;p=site.around={...shape(q,me.l,me.v),who:q.who,line:Array.from({length:171},(_,i)=>pose(i-20))}
 }else{const q=passing(sim,me,on);if(q?.free&&at+q.s0<p.d+6&&q.who.some(o=>!p.who.includes(o))){const s=shape(q,me.l,me.v,at);p.who=[...p.who,...q.who];p.off=Math.min(p.off,q.off);p.c=s.c;p.d=s.d}} // the next one stands right behind it
 const place=d=>{const q=on(d),m=beside(p,at+d);return {x:q.x+m*cos(q.h),z:q.z+m*sin(q.h),h:q.h}},line=[]
 for(let d=0;d<=max(16,me.v*2.4+me.v*me.v/5.4+10);d+=2.2){const q=place(d);line.push([q.x,q.z,q.h,d])}
 return {line,aim:place,slow:at>p.b-12&&at<p.c?8:1/0,dir:at>p.a-3&&at<p.b?-1:at>p.c-3&&at<p.d?1:0}
}
/** The line our car really drove, for the pilot: pose(d) is the place d metres ahead. The lanes only say who goes first. null when the car is somewhere else. It ends when the visitor chooses a turn or a lane, and where the film ends. */
export function filmedWay(sim){
 const site=sim.site,F=site.film,e=sim.ego,p=sim.world.real.scene.ego,net=sim.world.net,look=(a,b,by)=>{let best=1/0,at=a;for(let s=max(0,a);s<=min(p.length,b);s+=by){const q=atWay(p,s),g=(q.x-e.x)**2+(q.z-e.z)**2+(cos(q.h-e.h)<.3?400:0);if(g<best){best=g;at=s}}return [best,at]}
 if(site.wish){site.film=null;site.path.length=0;return null}
 let [best,at]=F.s==null?[1/0,0]:look(F.s-6,F.s+14,1);if(best>30)[best,at]=look(0,p.length,2);if(best>30){F.s=null;return null}
 const q=atWay(p,at);at+=(e.x-q.x)*sin(q.h)-(e.z-q.z)*cos(q.h);F.s=at
 if(at>p.length-4){site.film=null;site.path.length=0;return null}
 const here=net.lanes[e.site.lane];if(here&&F.from!==here.index){F.from=here.index;const r=here.index===F.goal?null:net.route(here,net.lanes[F.goal]);if(r)site.path=r.slice(1).filter(l=>l!==here.inner&&l!==here.outer).map(l=>l.index)}
 const end=atWay(p,p.length);return d=>{const s=at+d;if(s<=p.length)return atWay(p,max(0,s));const m=s-p.length;return {x:end.x+m*sin(end.h),z:end.z-m*cos(end.h),h:end.h}}
}
/** Metres to the side (right is positive) that keep the wheels of our car off kerbs and islands of a drawn street: `line(d)` is the planned way, `aim` the metres ahead at which the pilot looks.
 *  turning: on the way through a junction. islands: only ground with road on its other side counts, not the end of the drawn street. span: metres before and behind that count, more for a softer way. In a bend the rear wheels run inside the front ones and the look ahead cuts the corner, so the inner side gets more room there. */
export function kerbRoom(land,line,aim,turning=true,half=.80,margin=.32,span=7,islands=false){
 if(!land?.kind)return 0
 let right=0,left=0;const edge=(q,g,most)=>{for(let k=.2;k<=most;k+=.1)if(land.kind(q.x+g*k*cos(q.h),q.z+g*k*sin(q.h))!==1){if(islands){let on=false;for(let b=k+.4;b<k+3.5&&!on;b+=.3)on=land.kind(q.x+g*b*cos(q.h),q.z+g*b*sin(q.h))===1;if(!on)return most}return k}return most}
 for(let d=max(-1.5-span+7,aim-span);d<=aim+span;d+=1){const q=line(d);if(!q)continue;const w=1-abs(d-aim)/(span+3);if(land.kind(q.x,q.z)!==1){let there=0;for(let k=.1;k<=3&&!there;k+=.1){const on=g=>land.kind(q.x+g*k*cos(q.h),q.z+g*k*sin(q.h))===1&&(!islands||edge({x:q.x+g*(k+.2)*cos(q.h),z:q.z+g*(k+.2)*sin(q.h),h:q.h},-g,k+.6)<k+.6);if(on(1))there=k}if(there)right=max(right,w*(there+half+margin));continue} // the map lane runs over an island: it is passed on the right
  const n=line(d+3)??q,bend=turning?atan2(sin(n.h-q.h),cos(n.h-q.h))/3:0,a=half+margin+min(.9,max(0,-bend)*7),b=half+margin+min(.9,max(0,bend)*7),l=edge(q,-1,2.4),r=edge(q,1,2.4)
  if(l<a)right=max(right,w*min(a-l,max(0,r-half-.15)));if(r<b)left=max(left,w*min(b-r,max(0,l-half-.15)))}
 return clamp(right-left,-2,3)
}
/** Who turns off lets oncoming traffic pass first. pose(d): our way, d metres ahead. gap: metres to the place where the ways meet, 1/0 when nobody comes. */
export function oncoming(sim,me,pose){
 const end=pose(26),bent=abs(wrap(end.h-me.h));if(bent<.5)return {gap:1/0}
 const mine=[];for(let d=1;d<=26;d+=1)mine.push(pose(d));let gap=1/0,who=null
 for(const c of sim.cars){if(c.realId==null||c.still||c.hidden||(c.v??0)<.4||cos(c.h-me.h)>-.5||!near(c,me.x,me.z,75))continue
  const raw=sim.world.real.scene.actors.find(a=>a.id===c.realId),a=raw?.easy||raw,p=a?.on??a?.path;if(!p||c.way==null||abs(wrap(atWay(p,min(p.length,c.way+26)).h-c.h))>bent-.2)continue
  let at=null,its=0;for(let s=0;s<=60&&c.way+s<=p.length;s+=1.5){const q=atWay(p,c.way+s);for(let i=0;i<(at??mine.length+1)-1;i++)if((mine[i].x-q.x)**2+(mine[i].z-q.z)**2<((me.w+c.w)/2+.35)**2){at=i+1;its=s;break}}
  if(at==null||at-me.l/2<.3)continue // already on the crossing: clear it
  if(its-c.l/2<max(c.v,4.5)*((at+me.l)/max(me.v,3.2)+1.2)+3&&at-me.l/2-1.2<gap){gap=max(.05,at-me.l/2-1.2);who=c}}
 return {gap,who}
}
// Free way in front of an actor on its own recorded path.
function gapOn(p,s,me,others,reach,around=null){
 let best=1/0,who=null
 for(const o of others){
  if(o===me||!near(o,me.x,me.z,reach+12))continue
  const half=(me.w+(o.w??.6))/2+.25,ol=(o.l??.6)/2
  for(let d=0;d<reach;d+=1){const q=atWay(p,s+d);if(s+d>p.length)break
   const dx=o.x-q.x,dz=o.z-q.z,f=dx*sin(q.h)-dz*cos(q.h),r=dx*cos(q.h)+dz*sin(q.h)-(around?beside(around,s+d):0),turn=abs(sin((o.h??0)-q.h)),wide=half+turn*(ol-(o.w??.6)/2)
   if(abs(f)<=1&&abs(r)<wide){const g=d+f-me.l/2-(ol*(1-turn)+(o.w??.6)/2*turn);if(g<best){best=g;who=o}break}}
 }
 return {gap:best,who}
}
/** Where a recorded way crosses a stop line of a filmed crossing (metres along the way), or null. */
function stopOn(p,[x,z,h]){
 let best=6,s=null;for(let i=0;i<p.x.length;i++){const d=hypot(p.x[i]-x,p.z[i]-z);if(d<best&&cos(p.h[i]-h)>.8){const f=(p.x[i]-x)*sin(h)-(p.z[i]-z)*cos(h);best=d;s=p.S[i]-f}}return s
}
/** Free way to the next closed light. Only after the user changed the lights; in the film everybody drives as recorded. */
function lightGap(sim,c,p){
 if(!sim.site.real.edits.lights||sim.site.real.edits.lights==='film')return 1/0
 let g=1/0;for(const q of sim.world.real.scene.signals??[]){const now=sim.world.net.junctions.find(j=>j.name===q.junction)?.now;if(!now)continue
  q.arms.forEach((a,i)=>{if(!a.stop||now[i]==='green')return;const key=q.junction+i;c.stops??={};if(!(key in c.stops))c.stops[key]=stopOn(p,a.stop);const s=c.stops[key];if(s==null)return;const d=s-(c.way??0)-c.l/2;if(d>-.8&&(now[i]!=='amber'||c.v*c.v/6<d))g=min(g,max(.05,d+1.6))})}
 return g
}
export function realTraffic(sim,dt){
 const R=sim.site.real,{scene}=sim.world.real,E=R.edits,o=sim.world.net.origin
 R.t+=dt;if(R.t>scene.duration)R.over=true
 const ego=atTime(scene.ego,min(R.t,scene.duration)),e=sim.ego
 R.away=hypot(ego.x-e.x,ego.z-e.z);if(R.replay)R.apart=false;else if(R.away>1.2)R.apart=true // a jump in time is not a car that left the way
 // Whoever was changed or added, and the car itself once it left its recorded place, is somebody to react to.
 const foreign=[...(R.apart?[{...e,w:1.96,l:4.93,kind:'ego'}]:[]),...sim.cars.filter(c=>c.real==null||c.changed),...sim.people.filter(c=>c.real==null||c.changed),...(sim.objects??[])],late=sim.cars.filter(c=>c.late&&!c.changed&&c.realId!=null)
 for(const raw of scene.actors){
  const a=!R.replay&&raw.easy||raw,walker=a.kind==='person',list=walker?sim.people:sim.cars,ed=E.actors?.[a.id];let c=list.find(q=>q.realId===a.id)
  if(c&&(c.loose||c.fall))continue
  if(c&&!!c.calm!==(a!==raw)){c.calm=a!==raw;const s=recorded(a,R.t);const o=c.late&&recorded(a===raw?raw.easy:raw,R.t);if(s)c.way=max(0,s.s-(o?o.s-(c.way??0):0));/* whoever has already braked for something new stays as far behind its plan as it was */Object.assign(c,{l:a.size[0],w:a.size[1],height:a.size[2]})} // from the film to the calm way, seen from the car in the same direction
  const q=recorded(a,R.t)??further(a,sim,c)
  if(c&&!q&&c.late&&a.on&&(c.way>=a.on.length-.6||hypot(c.x-e.x,c.z-e.z)>170))c.late=false // out of sight, or at the end of the map
  if(ed?.hide||!q&&!(c&&c.late)){if(c)list.splice(list.indexOf(c),1);continue}
  if(!c){if(!q)continue;c=appear(sim,a);c.calm=a!==raw;Object.assign(c,{x:q.x,z:q.z,h:q.h,ground:q.y,v:q.v,way:q.s})
   // the film shows a car for the first time where a delayed or a new one stands now: it waits at the start of its way until there is room
   if(!walker&&!a.still&&(late.length||foreign.length)){const w=a.on??a.path,busy=()=>[...foreign,...late].some(o=>overlap(c,o,1.5,.3))||R.apart&&sudden()
    // It must not begin its life right before our car, which then has no chance to stop: also then it waits.
    const sudden=()=>{const s=sin(e.h),k=cos(e.h);if(!near(c,e.x,e.z,60))return false;for(let d=0;d<c.v*4+4;d+=2){const r=atWay(w,min(w.length,(c.way??0)+d));for(let f=-3;f<=8+max(0,e.v)*2.5;f+=2.5)if((r.x-e.x-s*f)**2+(r.z-e.z+k*f)**2<7.5)return true}return false}
    if(R.held?.has(a.id)){const r=atWay(w,0);Object.assign(c,{x:r.x,z:r.z,h:r.h,ground:r.y,way:0,late:true})}
    if(busy()){(R.held??=new Set).add(a.id);continue}}
   R.held?.delete(a.id);list.push(c)}
  c.changed=!!(ed&&(ed.pace!=null||ed.stop!=null||ed.cut));const paint=a.walled?null:ed?.paint;if(paint)c.paint=paint;dress(c,a,paint);if(ed?.model)c.swap=ed.model
  if(a.still){Object.assign(c,{x:a.x+(ed?.dx??0),z:a.z+(ed?.dz??0),h:a.h+(ed?.dh??0),ground:a.y,v:0,pitch:a.p??0});continue}
  const p=a.on??a.path,want=q?q.s:p.length,v=c.v,pace=ed?.pace??1,halt=ed?.stop!=null&&R.t>=ed.stop
  // filmed cars that had to change their plan are in the way of others, too. Of two side by side the one in front goes first, of two that cross each other the one with the lower number
  const others=late.length?[...foreign,...late.filter(o=>o!==c&&(cos(o.h-c.h)>.5?(o.x-c.x)*sin(c.h)-(o.z-c.z)*cos(c.h)>0:o.pass||!o.gives&&!c.pass&&o.realId<c.realId))]:foreign
  if(c.pass&&(c.way??0)>c.pass.d)c.pass=null
  let hit=others.length&&!walker?gapOn(p,c.way??0,c,others,clamp(v*2.4+v*v/7+8,12,70),c.pass):{gap:1/0}
  // the one ahead will not drive on: around it, when nobody comes
  if(hit.who&&!c.pass&&!halt&&!ed?.cut&&a.kind!=='bike'&&stuck(hit.who)&&hit.gap<45){const q=passing(sim,c,d=>atWay(p,(c.way??0)+d));if(q?.free){c.pass=shape(q,c.l,v,c.way??0);hit=gapOn(p,c.way??0,c,others,clamp(v*2.4+v*v/7+8,12,70),c.pass)}}
  // Face to face with our car on a filmed way that takes some of our lane: after three seconds the filmed car gives way to its right, slowly.
  if(hit.who?.kind==='ego'&&!c.pass&&!walker&&v<.05&&abs(e.v)<.2&&cos(c.h-e.h)<-.8&&hit.gap<14){
   c.face=(c.face??0)+dt;const side=(e.x-c.x)*cos(c.h)+(e.z-c.z)*sin(c.h),need=(1.96+c.w)/2+.45+side,at=c.way??0,far=hypot(e.x-c.x,e.z-c.z)
   if(c.face>3&&side<-.9&&need<1.2){c.pass={off:max(.3,need),a:at,b:at+max(2.5,min(far-1.5,7)),c:at+far+(c.l+4.93)/2,d:at+far+(c.l+4.93)/2+8};hit=gapOn(p,at,c,others,clamp(v*2.4+v*v/7+8,12,70),c.pass)}
  }else c.face=0
  const red=walker?1/0:lightGap(sim,c,p);if(red<hit.gap){hit.gap=red;hit.who=null}
  c.gives=false;if(c.late&&!walker&&!c.pass&&a.kind!=='bike'){const come=oncoming(sim,c,d=>atWay(p,min(p.length,(c.way??0)+d)));c.gives=!!come.who;if(come.who&&come.gap<hit.gap){hit.gap=come.gap;hit.who=null}} // a delayed car turns left: oncoming traffic first, as for our own car
  const plan=q?q.v:p.V[p.V.length-1],free=hit.gap>max(6,v*2.6)&&!c.changed&&!halt&&!c.pass
  if(free&&(!c.late||abs(want-(c.way??0)-plan*dt)<.08&&abs(v-plan)<1.5)){c.way=want;c.v=plan;c.late=false}
  else{
   // Behind its plan: catch up gently. Somebody in the way: follow or stop.
   const goal=halt?0:max(0,plan*pace+(c.changed?0:clamp((want-c.way)*.4,-3,2.5))),A=1.8,B=3,s0=hit.who&&forGood(hit.who)?9.5:2.2,dv=v-(hit.who?.v??0)*(hit.who?cos((hit.who.h??0)-c.h):1),need=s0+max(0,v*1.2+v*dv/(2*sqrt(A*B)))
   let acc=halt?-(ed.hard??3.5):goal>.1?A*(1-(v/goal)**4):-2.5;if(hit.gap<1/0)acc=min(acc,A*(1-(need/max(.3,hit.gap))**2));acc=clamp(acc,-8,A)
   c.v=max(0,v+acc*dt);c.way=min(p.length,(c.way??0)+c.v*dt);c.brake=acc<-.6||c.v<.05;c.late=true
  }
  const r=atWay(p,c.way),was=c.x,wasZ=c.z,wasH=c.h;let {x,z}=r
  if(ed?.cut){const k=clamp((R.t-ed.cut.at)/2.2,0,1),m=ed.cut.by*k*k*(3-2*k);x+=m*cos(r.h);z+=m*sin(r.h)}
  let turn=0;if(c.pass){const m=beside(c.pass,c.way);x+=m*cos(r.h);z+=m*sin(r.h);turn=atan2(beside(c.pass,c.way+.5)-beside(c.pass,c.way-.5),1)}
  const before=c.v;Object.assign(c,{x,z,h:r.h+turn,ground:r.y,pitch:r.pitch??0});if(free)c.brake=(r.v-(c.last??r.v))/dt<-.7||a.wait!=null&&c.v<.05;c.last=before
  // feet and wheels go with the way that was really made
  const made=hypot(c.x-was,c.z-wasZ);if(walker)strides(c,wasH,made<2?made:0,was,wasZ);else{if(made<2)c.dist=(c.dist??0)+made;advanceRoll(c,was,wasZ,wasH,dt,sim.tick)}
 }
 lights(sim);own(sim,dt);return R
}
/** One step of the clock for the legs: stride and weight of the walk, as in all other worlds (footfall.js). */
function strides(p,h,made,x,z){p.stride??=p.id%7;if(!(p.walk<=1))p.walk=min(1,(p.v??0)/.8);movePhase(p,h,made,x,z);p.moving=p.walk>.05}
// Traffic lights: as filmed (seconds and states per arm), or one state for the arm of the car chosen by the user; crossing arms then get the opposite.
const WORD={red:'red',redYellow:'red-amber',yellow:'amber',green:'green',off:null}
/** Traffic light of a free drive, seconds since its start. Group 0 begins with green. */
export function phase(t,group){
 const u=((t%50)+50)%50;return group===0?u<21?'green':u<24?'amber':u<49?'red':'red-amber':u<26?'red':u<27?'red-amber':u<44?'green':u<47?'amber':'red'
}
export function lights(sim){
 const R=sim.site.real,S=sim.world.real.scene.signals??[];if(!S.length)return
 for(const s of S)if(s.line){let v='red';for(const [t,q] of s.film)if(R.t>=t)v=q;s.now=v}
 // A red light of a random variation lets our car go after it has waited for a while.
 if(R.edits.release&&R.edits.lights==='red'){if(sim.ego.v>.3||R.waits>R.t)R.waits=R.t;if(R.go==null&&R.t-(R.waits??R.t)>R.edits.release)R.go=R.t;if(R.go>R.t)R.go=null}
 for(const s of S){
  const j=sim.world.net.junctions.find(j=>j.name===s.junction);if(!j)continue
  const pick=R.go!=null&&R.edits.release?'green':R.edits.lights,n=s.arms.length;if(pick==='off'){j.now=null;j.dark=true;continue}j.dark=false
  // The film knows its lights only for its own time and way. After it, and for a car that came in through a passage, they go on switching.
  if(!R.replay&&(!pick||pick==='film')&&(R.edits.gate||R.t>sim.world.real.scene.duration)){const t=R.edits.gate?R.t:R.t-sim.world.real.scene.duration;j.now=s.arms.map(a=>phase(t,a.group??0));continue}
  j.now=s.arms.map((a,i)=>{if(pick&&pick!=='film')return a.group===0?WORD[pick]:pick==='red'?'green':'red';let v='red';for(const [t,q] of a.film)if(R.t>=t)v=q;return v})
 }
}
/** Red lights without a crossing (scene.signals with a line [x, z, direction, width]), as something to stop at for the pilot. */
export const redLines=sim=>(sim.world.real?.scene.signals??[]).filter(s=>s.line&&s.now&&s.now!=='green').map(s=>({kind:'line',object:true,label:'Red light',id:-77,x:s.line[0],z:s.line[1],h:s.line[2],w:s.line[3]??6,l:.3,height:1,v:0,ground:sim.world.land.height(s.line[0],s.line[1])}))
// Things and people the user has put into the street. They live in the normal lists, so traffic, sensors, collisions and recordings know them.
const OWN=62000
// The scans that look like a photograph beside filmed cars (judged by eye in both streets, filmed light and sun).
export const LIFELIKE=['eclass','bmw3','rs6','astra']
function own(sim,dt){
 const R=sim.site.real,list=R.edits.add??[],net=sim.world.net,g=sim.world.land
 list.forEach((o,i)=>{
  const id=OWN+i;if(o.done||R.t<(o.at??0))return
  if(o.kind==='person'){
   let a=sim.people.find(p=>p.id===id);if(!a){if(o.gone)return;a={id,kind:'person',avatar:WINTER[(Math.abs(Math.round(o.x*7+o.z*13))+id)%WINTER.length],x:o.x,z:o.z,h:o.h,v:0,walk:0,stride:id%7,dir:1,off:0,scripted:true,pinned:true,ground:g.height(o.x,o.z)+.018,way:0,added:true};sim.people.push(a)}
   if(a.fall||a.way>(o.far??9))return
   // looks at the car and waits when it comes too fast
   const e=sim.ego,d=hypot(e.x-a.x,e.z-a.z),want=o.brave!==false||d>e.v*3+4||e.v<.5?1.35:0;const {x,z}=a;a.v+=clamp(want-a.v,-3*dt,2*dt);a.way+=a.v*dt;a.x+=a.v*sin(a.h)*dt;a.z-=a.v*cos(a.h)*dt;a.ground=g.height(a.x,a.z)+.018;strides(a,a.h,a.v*dt,x,z);if(a.way>(o.far??9))a.v=0
  }else if(o.kind==='cone'){if(!sim.objects.some(q=>q.id===id))sim.objects.push({id,kind:'cone',object:true,label:'Cone',x:o.x,z:o.z,h:0,v:0,w:.4,l:.4,height:.75,mass:4,ground:g.height(o.x,o.z)+.01,pinned:true,added:true})}
  else if(!sim.cars.some(c=>c.id===id)){
   const q=net.nearestLane(o.x,o.z,o.h,6,null),c=size({id,kind:o.kind==='truck'?'truck':'car'});Object.assign(c,{x:o.x,z:o.z,h:o.h,v:0,s:0,d:0,off:0,dir:1,track:0,path:[],style:.5,wait:0,since:0,brake:false,indicator:0,ground:g.height(o.x,o.z)+.018,pinned:true,added:true,...(o.kind==='truck'?{}:{roll:[0,0,0,0,0]})})
   if(o.kind!=='truck')c.look={scan:o.scan??LIFELIKE[Math.abs(Math.round(o.x*7+o.z*13)+i)%LIFELIKE.length],...(o.paint?{paint:o.paint}:{})}
   if(o.still||!q){
    // on its four wheels: one side can stand on the pavement
    const at=(f,r)=>{const P=[-.24,0,.24].map(k=>[o.x+f*sin(o.h)+(r+k)*cos(o.h),o.z-f*cos(o.h)+(r+k)*sin(o.h)]);if(!g.kind)return g.height(...P[1]);const on=g.kind(...P[1])===1,H=P.filter(p=>(g.kind(...p)===1)===on).map(p=>g.height(...p));return on?min(...H):max(...H)}, // beside a kerb the height map is a ramp: the wheel stands below or above, not on the ramp
    [a,b,d,e]=[at(1.4,-.78),at(1.4,.78),at(-1.4,-.78),at(-1.4,.78)],y=(a+b+d+e)/4
    Object.assign(c,{still:true,parked:!o.hazard,hazard:!!o.hazard,ground:y,stand:[y+.005,atan((a+b-d-e)/5.6),atan((b+e-a-d)/3.12)]})
   }else Object.assign(c,{lane:q.lane.index,m:q.m,v:min(sim.ego.v,q.lane.speed)*.9,ahead:true}) // stays on the filmed road: a turn through filmed cars that do not expect it ends with both waiting for each other
   sim.cars.push(c)
  }
 })
}
/** A place on the filmed way, d metres ahead of the car. */
export function place(sim,{d=20,side=0,kind}){
 const e=sim.ego,p=sim.world.real.scene.ego;let i=0,best=1e9;for(let k=0;k<p.t.length;k++){const q=Math.hypot(p.x[k]-e.x,p.z[k]-e.z);if(q<best){best=q;i=k}}
 const s=p.S[i]+d;let j=i;while(j<p.t.length-1&&p.S[j]<s)j++;const q=atTime(p,p.t[j]);if(kind==='person')side=3.4
 return {x:q.x+side*Math.cos(q.h),z:q.z+side*Math.sin(q.h),h:kind==='person'?q.h-Math.PI/2:q.h}
}
// ------------------------------------------------------------------- the car
export function replayEgo(sim,dt){
 const R=sim.site.real,{ego}=sim.world.real.scene,e=sim.ego,L=wheelbase(e),q=atTime(ego,min(R.t,ego.t[ego.t.length-1])),n=atTime(ego,min(R.t+.1,ego.t[ego.t.length-1])),b=atTime(ego,max(0,R.t-.1))
 const turn=wrap(n.h-b.h)/.2,acc=(n.v-b.v)/.2,p=spec(e)
 e.wheelTravel+=q.v*dt;sim.meters+=q.v*dt
 e.steer+=clamp((q.v>1?atan(L*turn/q.v):e.steer)-e.steer,-1.6*dt,1.6*dt);e.x=q.x;e.z=q.z;e.h=wrap(q.h)
 const B=e.body;B.y=q.y;B.pitch=q.pitch??0;B.roll=q.roll??0;B.q=quaternion(e.h,B.pitch,B.roll);B.v=[q.v*sin(q.h),(n.y-b.y)/.2,-q.v*cos(q.h)];B.w=[0,-turn,0];B.wheel=[0,0,0,0];B.load=Array(4).fill(p.m*2.45);B.slip=0
 read(e);e.vl=0;e.v=q.v;e.acc=acc;e.yaw=turn;e.throttle=clamp(acc/3.5+.12*sign(q.v),0,1)*(acc>-.25?1:0);e.braking=clamp(-acc/6,0,1);e.gear=1
 return e
}
// Hand the wheel over: from here the car drives with physics.
// The pilot then keeps to the filmed route, until the visitor chooses a turn.
export function followFilm(sim){const f=sim.world.real.scene.ego,k=f.t.length-1,goal=sim.world.net.nearestLane(f.x[k],f.z[k],f.h[k],4)?.lane.index;sim.site.film=goal==null?null:{goal,s:null};sim.site.path.length=0}
export function takeOver(sim,ground){const R=sim.site.real;if(!R?.replay)return false;followFilm(sim);R.replay=false;R.taken=R.t;const v=sim.ego.v,steer=sim.ego.steer;startBody(sim.ego,ground);sim.ego.steer=steer;sim.ego.v=v;return true}
/** The replay follows the film and cannot brake. Does something that was changed or added (or a filmed car that waits for it) stand or drive in the way of our car, nearer than a calm stop needs? Then somebody has to drive: the page gives the wheel to the pilot. */
export function blocked(sim){
 const R=sim.site?.real,red=R?.edits?.lights==='red';if(!R?.replay||!red&&!R.edits.add?.length&&!Object.values(R.edits.actors??{}).some(a=>a&&(a.pace!=null||a.stop!=null||a.cut||a.dx||a.dz)))return false
 const e=sim.ego,p=sim.world.real.scene.ego,q=atTime(p,R.t),me={...e,w:e.w??1.96,l:e.l??4.93},s=q.s??p.S[find(p.t,R.t)],v=max(e.v,1),calm=lead=>5+v+max(0,v*v-lead*lead)/5
 if(red&&lightGap(sim,{...me,way:s},p)<calm(0))return true
 const others=[...sim.cars.filter(c=>c.real==null||c.changed||c.late),...sim.people.filter(c=>c.real==null||c.changed),...(sim.objects??[])];if(!others.length)return false
 const hit=gapOn(p,s,me,others,calm(0)+6);if(hit.who&&hit.gap<calm(max(0,(hit.who.v??0)*cos((hit.who.h??0)-e.h))))return true
 // somebody on foot at the kerb who is about to cross
 for(const o of others)if(o.kind==='person'&&!o.fall)for(let d=2;d<calm(0)+4;d+=2){if(s+d>p.length)break;const a=atWay(p,s+d),dx=o.x-a.x,dz=o.z-a.z;if(abs(dx*sin(a.h)-dz*cos(a.h))<=1&&abs(dx*cos(a.h)+dz*sin(a.h))<4.2)return true}
 return false
}
/** Is there room for something new at this place? Every filmed vehicle that comes along here must be able to stop calmly before it: nobody can brake for a car that appears 15 metres ahead. r: half the width of the way that has to be free, v: speed of the new thing. */
export function room(sim,at,r,v=0){
 const R=sim.site.real;for(const a of sim.world.real.scene.actors){
  if(!a.path||a.kind==='person'||R.edits.actors?.[a.id]?.hide)continue
  const p=a.on??a.path,t=max(R.t,p.t[0]);if(t>p.t[p.t.length-1])continue
  const q=atTime(p,t),half=a.size[0]/2;let s=null,best=r+a.size[1]/2;for(let i=find(p.t,t);i<p.t.length;i++){const d=hypot(p.x[i]-at.x,p.z[i]-at.z);if(d<best){best=d;s=p.S[i]}else if(s!=null&&d>best+4)break}
  if(s==null)continue;const gap=s-q.s-half-2.5;if(gap>-half*2-6&&gap<4+q.v*1.2+max(0,q.v*q.v-v*v)/6)return false}
 return true
}
/** A random but repeatable variation of a filmed drive: the same number gives the same changes. looks: names of the looks this street has. */
export const PAINTS=[[.93,.94,.95],[.07,.07,.08],[.72,.05,.06],[.06,.18,.55],[.10,.38,.20],[.95,.72,.06],[.93,.38,.05],[.68,.70,.72]]
export function vary(sim,seed,looks=['filmed']){
 let a=(seed*2654435761+1013904223)>>>0;const next=()=>{a=(a+0x6D2B79F5)>>>0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296},pick=l=>l[next()*l.length|0],between=(l,h)=>l+(h-l)*next(),round=v=>+v.toFixed(3)
 const {scene}=sim.world.real,R=sim.site.real,look=pick(looks),weather={look,mix:round(between(.75,1)),light:round(between(-.35,.35)),warm:round(between(-.35,.35)),haze:next()<.25?round(between(.05,.35)):0},actors={},add=[]
 // a parked car is never taken away here: the film saw nothing of what is behind it
 for(const q of scene.actors){if(!q.n||q.kind==='person'||q.kind==='bike')continue;const r=next(),gone=next()<.08&&!q.still;if(gone)actors[q.id]={hide:true};else if(r<.45){const paint=pick(PAINTS);if(!q.walled)actors[q.id]={paint}}else if(!q.still&&r>.93)actors[q.id]={pace:round(between(.7,.9))}}
 // new things in front of the car, with room between them
 let d=between(28,45);for(let i=pick([0,1,1,2]);i>0;i--){const kind=pick(['cones','person','parked','broken','truck']),at=R.t,far=d+({broken:8,truck:12}[kind]??0),wide={cones:.6,person:6,parked:.9,broken:1,truck:1.3}[kind]
  // where a filmed car could not stop in time the new thing moves on, and stays away when there is no room at all
  let more=0;while(more<=60&&!room(sim,place(sim,{kind,d:far+more,side:kind==='parked'?2.7:kind==='cones'?1.5:0}),wide,kind==='truck'?sim.ego.v*.9:0))more+=5
  if(more>60)continue
  d+=more
  if(kind==='cones')for(let k=0;k<3;k++)add.push({kind:'cone',at,...place(sim,{kind:'cone',d:d+k*4,side:1.5+k*.12})})
  if(kind==='person')add.push({kind:'person',at,...place(sim,{kind:'person',d})})
  if(kind==='parked')add.push({kind:'car',still:true,at,...place(sim,{d,side:2.7})})
  if(kind==='broken')add.push({kind:'car',still:true,hazard:true,at,...place(sim,{d:d+8})})
  if(kind==='truck')add.push({kind:'truck',at,...place(sim,{kind:'truck',d:d+12})})
  d+=between(30,45)}
 const edits={actors,add};if(scene.signals?.length&&next()<.4){edits.lights=pick(['red','green']);if(edits.lights==='red')edits.release=8}
 const sun=/^(clear|gold|sun)$/.test(look);weather.sunTurn=sun?Math.round(between(0,360)):undefined;weather.sunHigh=sun?round(look==='gold'?between(4,12):between(15,50)):undefined
 return {seed,weather,edits}
}
// The camera of the phone in the car, for the view "As filmed".
export function filmed(real,t){const f=real.scene.camera,p=f.path,i=find(p.t,t),u=clamp((t-p.t[i])/((p.t[i+1]-p.t[i])||1),0,1),a=p.m[i],b=p.m[min(i+1,p.m.length-1)];return {i,u,a,b,f:f.f,w:f.w,h:f.h}}
