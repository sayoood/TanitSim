// Articulated lorries and motorcycles in the traffic of the large map, build 0.120. Pure data.
// A lorry stays one road user of 16.6 m for all others. Here it gets a tractor that follows the lane and a trailer that is
// pulled by its king pin: the middle axle rolls towards the pin and never sideways, so it cuts the corner like a real one.
const {sin,cos,atan2,hypot,PI,abs,min,max,sign}=Math
// Metres from the middle: tractor, king pin. From the pin to the rear: middle axle, end. Outline of the whole vehicle.
export const RIG={tug:5.3,pin:3.8,axle:7.7,tail:12.1,l:16.6,w:2.55,h:4.0}
export const TRAILERS=['curtain','reefer','box','tank','tipper'],share=[.42,.20,.16,.12,.10]
// Six invented companies: the order of the prints in trailer-prints.jpg and the colour of their tractors, linear.
export const FIRMS=['Alpkorn','Nordwind','Transvia','Waldquell','Kistner & Rau','Obsthof Lindau']
const tractors=[[.62,.62,.60],[.018,.050,.140],[.200,.014,.014],[.012,.075,.062],[.560,.330,.020],[.55,.55,.54]],others=[[.62,.62,.60],[.055,.058,.062],[.10,.16,.26],[.30,.02,.015],[.33,.34,.35]]
const boxes=[[.30,.055,.030],[.030,.085,.190],[.42,.42,.40],[.045,.120,.060],[.34,.140,.020],[.14,.030,.028]]
const h01=(n,k)=>{let x=(n|0)^Math.imul(k+1,0x9e3779b9);x=Math.imul(x^x>>>16,0x45d9f3b);x=Math.imul(x^x>>>16,0x45d9f3b);return ((x^x>>>16)>>>0)/4294967296}
/** What a lorry with this number pulls: always the same. */
export function rigOf(id){
 let u=h01(id,1),k=0;while(k<4&&u>=share[k])u-=share[k++]
 const kind=TRAILERS[k],firm=Math.floor(h01(id,2)*6),printed=kind==='curtain'||kind==='reefer'
 return {kind,firm:printed?firm:null,cab:printed?tractors[firm]:others[Math.floor(h01(id,3)*others.length)],box:kind==='box'?boxes[Math.floor(h01(id,4)*boxes.length)]:null}
}
export function makeRig(c){c.kind='truck';c.rig=rigOf(c.id);c.l=RIG.l;c.w=RIG.w;c.height=RIG.h;c.box=[RIG.w,RIG.h,RIG.l];return c}
export function makeBike(c,kind){c.kind='cyclist';c.vehicle=kind;c.l=kind==='scooter'?1.85:2.12;c.w=.84;c.height=1.62;c.box=[c.w,c.height,c.l];c.lean=0;c.dist=0;c.offside=(h01(c.id,5)-.5)*.9;return c}
/** Roads for a lorry of 16.6 m: motorways, country roads and the business park, no town. */
export const roomy=r=>r.type?.[0]?.type!=='town'||r.district==='works'||r.district==='service'
/** How much traffic of motorcycles this weather and season allow, 0..1. */
export function rideable(w={}){const t=w.temperature??18;return max(0,min(1,(t-3)/12))*(1-min(1,(w.rain??0)*2.2))*((w.snow??0)>.05?0:1)*(w.hour!=null&&(w.hour<5||w.hour>22.5)?.2:1)}
const place=(p,h)=>({x:p.x,z:p.z,y:p.y,h,pitch:p.pitch??0})
/** Stands straight, as in a parking place. */
export function straight(c,y=c.ground??0){
 const s=sin(c.h),k=cos(c.h),at=d=>({x:c.x+s*d,z:c.z-k*d,y,pitch:0});c.tug=place(at(RIG.tug),c.h);c.bed=place(at(RIG.pin),c.h);c.pull={x:at(RIG.pin-RIG.axle).x,z:at(RIG.pin-RIG.axle).z};return c
}
/** After every move. pose(c,d): point on the way of this driver, d metres ahead of its middle. */
export function articulate(c,pose){
 const t=pose(c,RIG.tug),pin={x:t.x-sin(t.h)*(RIG.tug-RIG.pin),z:t.z+cos(t.h)*(RIG.tug-RIG.pin)}
 if(!c.pull||hypot(c.pull.x-pin.x,c.pull.z-pin.z)>RIG.axle+6){const b=pose(c,RIG.pin-RIG.axle);c.pull={x:b.x,z:b.z}}
 const dx=pin.x-c.pull.x,dz=pin.z-c.pull.z,n=hypot(dx,dz)||1,h=atan2(dx,-dz),ground=pose(c,RIG.pin-RIG.axle).y
 c.pull.x=pin.x-dx/n*RIG.axle;c.pull.z=pin.z-dz/n*RIG.axle
 const y=t.y-Math.tan(t.pitch??0)*(RIG.tug-RIG.pin)*sign(1)
 c.tug=place(t,t.h);c.bed={x:pin.x,z:pin.z,y,h,pitch:atan2(y-ground,RIG.axle)}
 return c
}
/** Angle between tractor and trailer in radians. */
export const hinge=c=>atan2(sin(c.tug.h-c.bed.h),cos(c.tug.h-c.bed.h))
/** A motorcycle leans into the bend. */
export function lean(c,v,dt){const goal=max(-.75,min(.75,-atan2(v*v*(c.k??0),9.81)));c.lean+=(goal-c.lean)*min(1,dt*4);c.dist+=v*dt}
