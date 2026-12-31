// Everything that stands beside the roads. One list for the tyres, the
// lidars, the cameras and the collision tests, so they always agree.
import {crossSection,polyAt} from './net.js'
import {noise,fractal} from './land.js'
import {touch} from './body.js'
import {gymDecor} from './hall-decor.js'
const {sin,cos,abs,min,max,hypot,floor,ceil,PI,atan2,round,sqrt}=Math
const half=PI/2
function rng(seed){let a=seed|0;return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}
const hashText=s=>{let h=7;for(const c of s)h=Math.imul(h,31)+c.charCodeAt(0)|0;return h}
// Lateral limits of the carriageway and of the whole road.
export const edges=(road,s,side)=>{
 const c=crossSection(road,max(.01,min(road.length-.01,s)));let kerb=0,out=0,parkA=null,parkB=null
 for(const r of c.rows){if(r.lane.id*side<=0)continue;const lo=min(abs(r.t0),abs(r.t1)),hi=max(abs(r.t0),abs(r.t1));if(r.lane.type!=='sidewalk')kerb=max(kerb,hi);out=max(out,hi);if(r.lane.type==='parking'){parkA=lo;parkB=hi}}
 return {kerb,out,parkA,parkB}
}
const styles={
 de:{front:[8.5,14],depth:[10,13],floors:[2,3],gap:[0,0,0,1.6,3.4],setback:[.2,.2,1.4],floorHeight:2.95},
 us:{front:[14,27],depth:[18,24],floors:[2,5],gap:[0,0,2.5],setback:[.1],floorHeight:3.7},
 works:{front:[30,62],depth:[22,36],floors:[1,1],gap:[9,14,24],setback:[7,10,14],floorHeight:9},
 cn:{front:[20,38],depth:[17,22],floors:[6,19],gap:[4,7,11],setback:[4,6],floorHeight:3.15}
}
// The proving ground has a real town at its crossing: one arm per country.
const armSkin={north:'us',south:'us',east:'de',west:'cn'}
const cityStyle={us:{...styles.us,floors:[2,4],setback:[.3]},de:{...styles.de,gap:[0,0,0,2.2],setback:[.3,.3,1]},cn:{...styles.cn,front:[18,28],floors:[5,9],setback:[1.5,3]}}
export function decorate(w,base){
 const {net,land}=w,{origin}=net,solids=[],buildings=[],trees=[],lamps=[],rails=[],props=[],slots=[],floors=[],areas=[]
 const at=(x,y)=>({x:origin.x+x,z:origin.z-y})
 const solid=o=>{solids.push(o);return o}
 const free=(b,pad=.4)=>{
  if(buildings.some(q=>abs(q.x-b.x)<60&&abs(q.z-b.z)<60&&touch({...b,w:b.w+pad,l:b.l+pad},q)))return false
  const c=cos(b.h),s=sin(b.h),nx=ceil(b.w/4),nz=ceil(b.l/4)
  for(let i=0;i<=nx;i++)for(let j=0;j<=nz;j++){const u=(i/nx-.5)*b.w,v=(j/nz-.5)*b.l;if(net.locate(b.x+u*c-v*s,b.z+u*s+v*c))return false}
  return true
 }
 const building=(style,b,o)=>{const q={...b,style,...o};buildings.push(q);solid({x:b.x,z:b.z,h:b.h,w:b.w,l:b.l,y:b.y-1,height:o.height+1,kind:'building',event:'Building contact'});return q}
 for(const road of net.roads){
  if(road.junction!=='-1'||road.trail)continue
  const arm=/^City street (\w+)$/.exec(road.name)?.[1],skin=arm?armSkin[arm]:road.district,S=arm?cityStyle[skin]:styles[skin],R=rng(hashText(road.name+road.id))
  const town=road.sections[0].left.concat(road.sections[0].right).some(l=>l.type==='sidewalk')
  for(const side of [1,-1]){
   // ---------------------------------------------------------- buildings
   if(S&&town&&road.length>30){
    let s=-2
    while(s<road.length+4){
     const front=S.front[0]+R()*(S.front[1]-S.front[0]),deep=S.depth[0]+R()*(S.depth[1]-S.depth[0]),mid=s+front/2,set=S.setback[floor(R()*S.setback.length)]
     const e=edges(road,mid,side),p=net.pose(road,max(0,min(road.length,mid)),side*(e.out+set+deep/2)),over=mid<0?mid:mid>road.length?mid-road.length:0
     // l runs across the street, w along the front. h points at the street.
     const b={x:p.x+over*sin(p.h),z:p.z-over*cos(p.h),h:Math.atan2(sin(p.h+side*half),cos(p.h+side*half)),w:front,l:deep,y:p.y}
     const floorsN=S.floors[0]+floor(R()*(S.floors[1]-S.floors[0]+1)),seed=floor(R()*1e6)
     if(free(b)){building(skin==='works'?'hall':skin,b,{floors:floorsN,height:skin==='works'?6.5+(seed%50)/10:floorsN*S.floorHeight+(skin==='us'?1.1:.4),seed,shop:skin!=='works'&&R()<(skin==='de'?.42:.85),road:road.id});s+=front+S.gap[floor(R()*S.gap.length)]}
     else s+=3
    }
   }
   // -------------------------------------------------------------- lamps
   if(road.tunnel&&side>0)for(let s=road.tunnel[0]+5;s<road.tunnel[1]-3;s+=10){const c=edges(road,s,1),d=edges(road,s,-1),p=net.pose(road,s,0);for(const t of [c.kerb-1.4,1.4-d.kerb]){const q=net.pose(road,s,t);lamps.push({x:q.x,z:q.z,y:q.y,h:p.h,style:'tube',high:5.3})}}
   if(town||road.district==='ncap'){
    for(let s=side>0?14:28;s<road.length-9;s+=28){
     if(road.tunnel&&s>road.tunnel[0]-3)break
     // On narrow footpaths the lamps stand at the walls.
     const e=edges(road,s,side),slim=town&&e.out-e.kerb>.5&&e.out-e.kerb<1.7&&!road.district?.startsWith('works'),p=net.pose(road,s,side*(slim?e.out-.13:e.kerb+(town?.55:1.6)))
     lamps.push({x:p.x,z:p.z,y:p.y+(town?.15:0),h:p.h+(side>0?half:-half),style:road.district,high:road.district==='cn'?9.5:road.district==='us'?8:road.district==='ncap'?9:5.2})
     solid({x:p.x,z:p.z,r:.10,y:p.y,height:6,kind:'pole',event:'Lamp post contact'})
    }
   }
   // --------------------------------------------------------------- trees
   if(S&&town){
    const step=skin==='cn'?9:skin==='us'?14:19,clear=arm?27:9
    for(let s=clear;s<road.length-clear;s+=step){
     if(skin==='de'&&R()<.45)continue
     const e=edges(road,s,side);if(e.out-e.kerb<1.7||e.out-e.kerb===0)continue
     const p=net.pose(road,s,side*(e.kerb+(skin==='de'?.7:.95)))
     if(lamps.some(l=>hypot(l.x-p.x,l.z-p.z)<3.2))continue
     trees.push({x:p.x,z:p.z,y:p.y+.12,kind:'street',size:.75+R()*.35,seed:floor(R()*999)})
     solid({x:p.x,z:p.z,r:.16,y:p.y,height:5,kind:'tree',event:'Tree contact'})
    }
   }
   // ------------------------------------------------------------- parking
   const e0=edges(road,road.length/2,side)
   if(e0.parkA!=null){
    const deep=e0.parkB-e0.parkA,rows=deep>12
    if(rows)serviceBays(w,road,side,e0,R)
    else{
     const L=6.3,from=road.junction==='-1'?11:0,n=floor((road.length-2*from)/L)
     const lanes=net.lanesOfRoad[road.index].filter(l=>l.dir===(side<0?1:-1)&&l.type==='driving'),lane=lanes.at(-1)??lanes[0]
     for(let i=0;i<n;i++){
      const s=from+(i+.5)*L,p=net.pose(road,s,side*(e0.parkA+deep/2)),taken=R()<(road.district==='us'?.62:.7)
      slots.push({i:slots.length,x:p.x,z:p.z,y:p.y,h:Math.atan2(sin(p.h+(side<0?0:PI)),cos(p.h+(side<0?0:PI))),w:deep,l:L,parallel:true,car:taken?'car':null,lane:lane?.index??null,m:lane?net.onLane(lane,p.x,p.z).m:0,road:road.id})
     }
    }
   }
   // -------------------------------------------------------- guard rails
   const span=s=>road.piers?s>road.bridge[0]-8&&s<road.bridge[1]+8:!!road.bridge // only the bridge itself on the long roads of the large map
   if(road.type?.[0]?.type==='motorway'&&road.district==='ring'&&side<0||road.bridge||road.name.startsWith('Kreisstra')||(/Paddock road|Landstraße|Test gate|Interstate|环城/.test(road.name))){
    const pts=[];let over=span(0);const flush=()=>{if(pts.length>2)rail(pts.splice(0),over?'parapet':'guard');pts.length=0}
    for(let s=0;s<=road.length;s+=4){
     if(span(s)!==over){flush();over=span(s)}
     const e=edges(road,s,side),p=net.pose(road,s,side*(e.out+.55)),drop=p.y-land.height(net.pose(road,s,side*(e.out+7)).x,net.pose(road,s,side*(e.out+7)).z)
     const clear=!net.locate(p.x,p.z,p.y),need=over||drop>1.4||road.district==='ring'&&(side<0&&!!road.motorway||/^Ring/.test(road.name))
     if(clear&&need)pts.push([p.x,p.y,p.z]);else flush()
    }
    flush()
   }
  }
 }
 function rail(pts,kind){
  rails.push({kind,pts})
  const height=kind==='fence'?2.4:kind==='jersey'?.9:kind==='parapet'?1.1:.75
  for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],L=hypot(b[0]-a[0],b[2]-a[2]);solid({x:(a[0]+b[0])/2,z:(a[2]+b[2])/2,h:atan2(b[0]-a[0],a[2]-b[2]),w:kind==='jersey'?.6:.32,l:L+.02,y:min(a[1],b[1])-.05,height,kind,mu:kind==='jersey'?.25:.32,event:kind==='fence'?'Fence contact':kind==='tyres'?'Tyre wall contact':'Barrier contact',bounce:kind==='tyres'?.12:null})}
 }
 // Median barrier of the motorway between both carriageways.
 for(const road of net.roads)if(/^Ring outer|^A 90 east|^A 91 north/.test(road.name)){
  // The two decks of a bridge stand apart, there the parapets take over.
  let pts=[];const flush=()=>{if(pts.length>2)rail(pts,'jersey');pts=[]}
  for(let s=0;s<=road.length+.01;s+=4){if(road.piers&&s>road.bridge[0]-8&&s<road.bridge[1]+8){flush();continue}const p=net.pose(road,min(s,road.length),2.5);pts.push([p.x,p.y,p.z])}
  flush()
 }
 const poly=(list,kind,step=4)=>{
  const pts=[];for(let i=1;i<list.length;i++){const a=list[i-1],b=list[i],L=hypot(b[0]-a[0],b[1]-a[1]),n=max(1,round(L/step));for(let k=i===1?0:1;k<=n;k++){const x=a[0]+(b[0]-a[0])*k/n,y=a[1]+(b[1]-a[1])*k/n,p=at(x,y);pts.push([p.x,land.height(p.x,p.z),p.z])}}
  rail(pts,kind)
 }
 if(base.trail)ringSites()
 const hall=base.trail?gymDecor({net,at,solid,lamps,props,slots,trees,floors,areas,land}):null
 function ringSites(){
  // ------------------------------------------------------------ NCAP City
  poly([[754,358],[338,358],[338,-178],[1182,-178],[1182,358],[766,358]],'jersey');poly([[754,361],[335,361],[335,-181],[1185,-181],[1185,361],[766,361]],'fence')
  props.push({kind:'gate',...at(760,360),y:land.height(at(760,360).x,at(760,360).z),h:0,text:'NCAP CITY'})
  const hall=(x,y,ww,l,height,o={})=>{const p=at(x,y),b={...p,h:o.h??0,w:ww,l,y:0};building(o.style??'hall',b,{floors:1,height,seed:floor(abs(x*7+y)),shop:false,...o})}
  hall(420,292,42,26,9,{text:'TANIT SAFETY LAB'});hall(1080,292,54,24,8);hall(660,-120,30,18,7);hall(900,-120,26,18,7)
  // Workshops, a control tower, tents and containers of the test teams.
  for(const [x,y,a,b,h] of [[486,296,38,22,7],[552,290,30,24,10],[966,296,44,22,7.5],[1144,288,34,28,11],[428,-128,36,20,8],[1094,-126,46,20,8],[1150,150,20,44,9],[366,150,20,38,8]]){
   const p=at(x,y),q={...p,h:0,w:a,l:b,y:0};if(free(q,3))building('hall',q,{floors:1,height:h,seed:x,shop:false})
  }
  {const p=at(722,300);props.push({kind:'tower',...p,y:0,h:0});solid({x:p.x,z:p.z,h:0,w:6.4,l:6.4,y:0,height:21,kind:'building',event:'Tower contact'})}
  {const T=rng(9);for(const [x,y,n] of [[610,306,5],[846,304,6],[1000,-122,7],[540,-122,6]])for(let i=0;i<n;i++){const p=at(x+i*3.1,y+(T()-.5)*.5),two=T()<.4;props.push({kind:'container',...p,y:0,h:0,two,seed:floor(T()*99)});solid({x:p.x,z:p.z,h:0,w:2.5,l:6.1,y:0,height:two?5.2:2.6,kind:'box',event:'Container contact'})}}
  // Wind breaks around the fence: three staggered rows.
  {const T=rng(21),row=(x0,y0,x1,y1,nx,ny)=>{const L=hypot(x1-x0,y1-y0),n=round(L/7.5);for(let i=0;i<=n;i++)for(let k=0;k<3;k++){
    if(T()<.13)continue
    const u=(i+(k%2)*.5+(T()-.5)*.5)/n,d=11+k*7.5+(T()-.5)*3,p=at(x0+(x1-x0)*u+nx*d,y0+(y1-y0)*u+ny*d)
    if(land.clear(p.x,p.z)<5||net.locate(p.x,p.z))continue
    const size=.8+T()*.6,g=land.height(p.x,p.z);trees.push({x:p.x,z:p.z,y:g-.1,kind:T()<.45?'fir':'leaf',size,seed:floor(T()*999)});solid({x:p.x,z:p.z,r:.2+.1*size,y:g-.5,height:6,kind:'tree',event:'Tree contact'})
   }}
   row(335,361,1185,361,0,1);row(335,-181,1185,-181,0,-1);row(335,-181,335,361,-1,0);row(1185,-181,1185,361,1,0)
   // A screen of trees behind the lorry park of the service area.
   for(const [a,b] of [[-140,185]])row(a,722,b,722,0,1)
  }
  // ------------------------------------------------------------- service
  for(const road of net.roads.filter(r=>/^Service road/.test(r.name))){
  const mid=net.pose(road,road.length*.5,0)
  areas.push({kind:'forecourt',name:'service',x:mid.x,z:mid.z})
  const cx=net.pose(road,road.length-58,-30)
  props.push({kind:'station',x:cx.x,z:cx.z,y:.0,h:cx.h})
  for(const i of [-1,0,1])for(const k of [-1,1]){const p=net.pose(road,road.length-58+k*6.5,-30+i*7.6);solid({x:p.x,z:p.z,r:.24,y:0,height:5.4,kind:'column',event:'Column contact'})}
  for(const i of [-1,0,1]){const p=net.pose(road,road.length-58,-30+i*7.6);props.push({kind:'pump',x:p.x,z:p.z,y:0,h:p.h});solid({x:p.x,z:p.z,h:p.h,w:.9,l:4.6,y:0,height:1.8,kind:'pump',event:'Pump contact'})}
  {const p=net.pose(road,road.length-62,-62);building('shop',{x:p.x,z:p.z,h:p.h-half,w:34,l:13,y:0},{floors:1,height:4.6,seed:9,shop:true,text:'TANIT · Shop · Café'})}
  props.push({kind:'pylon',...(({x,z})=>({x,z}))(net.pose(road,8,-6.5-49)),y:0,h:mid.h})
  }
  // ---------------------------------------------------------- race track
  const track=net.roads.find(r=>r.name==='Tanit Ring')
  for(const side of [1,-1]){
   let pts=[],tyres=[]
   for(let s=0;s<=track.length;s+=4){
    const p=net.pose(track,s,0),k=p.k,outer=k*side>0?1:0,wide=6+(abs(k)>.008&&outer?17:side<0&&(s<400||s>2300)?7:11)
    const q=net.pose(track,s,side*wide),near=net.projectOn(track,q.x,q.z)
    const ok=abs(near.t)>=wide-1.2&&!net.locate(q.x,q.z)&&!(side<0&&(s<60||s>2540||s>160&&s<175))
    if(ok)pts.push([q.x,land.height(q.x,q.z),q.z]);if(!ok&&pts.length){if(pts.length>2)rail(pts,'guard');pts=[]}
    const u=net.pose(track,s,side*(wide-1));if(ok&&abs(k)>.012&&outer)tyres.push([u.x,land.height(u.x,u.z),u.z]);else if(tyres.length){if(tyres.length>2)rail(tyres,'tyres');tyres=[]}
   }
   if(pts.length>2)rail(pts,'guard');if(tyres.length>2)rail(tyres,'tyres')
  }
  hall(960,944,96,13,8.5,{style:'pits',h:PI,text:'TANIT RING'})
  {const p=at(1000,1036);props.push({kind:'stand',...p,y:land.height(p.x,p.z),h:PI,length:110});solid({x:p.x,z:p.z,h:0,w:110,l:11,y:0,height:9,kind:'building',event:'Stand contact'})}
  // More stands at the corners and boards of the sponsors along the straight.
  for(const [s,side,L] of [[455,1,64],[1010,1,56]]){const p=net.pose(track,s,side*24),o={x:p.x,z:p.z,h:Math.atan2(sin(p.h+(side>0?-half:half)),cos(p.h+(side>0?-half:half))),w:L,l:11};if(free(o,2)){props.push({kind:'stand',...o,y:land.height(p.x,p.z),length:L});solid({...o,y:land.height(p.x,p.z)-1,height:10,kind:'building',event:'Stand contact'})}}
  for(let s=196;s<400;s+=6.4){const p=net.pose(track,s,11.7);if(!net.locate(p.x,p.z))props.push({kind:'banner',x:p.x,z:p.z,y:land.height(p.x,p.z),h:p.h-half,seed:floor(s/6.4)})}
  {const p=net.pose(track,150,0);props.push({kind:'gantry',x:p.x,z:p.z,y:p.y,h:p.h,span:17,text:'START · FINISH'})}
  const pad=at(651,940);floors.push({x0:pad.x-84,x1:pad.x+84,z0:pad.z-54,z1:pad.z+54,y:.0,type:'asphalt',kind:'pad'});areas.push({kind:'drift',...pad,r:24})
  for(let i=0;i<28;i++){const a=i/28*2*PI;props.push({kind:'cone',x:pad.x+15*cos(a),z:pad.z+15*sin(a),y:0,h:0})}
  const lot=at(1010,934);floors.push({x0:lot.x-210,x1:lot.x+170,z0:lot.z-34,z1:lot.z+44,y:-.01,type:'asphalt',kind:'paddock'})
  // ------------------------------------------------------- off-road park
  const R=rng(77),c=at(-1545,1075);w.pond={x:c.x-10,z:c.z+95,r:21,y:land.height(c.x-10,c.z+95)+1.15}
  const trail=net.byId.get(base.trail.id)
  for(let i=0;i<260;i++){
   const a=R()*2*PI,r=40+sqrt(R())*225,x=c.x+cos(a)*r,z=c.z+sin(a)*r*.9,q=net.projectOn(trail,x,z)
   if(abs(q.t)<4.6||net.locate(x,z)||hypot(x-w.pond.x,z-w.pond.z)<w.pond.r)continue
   const size=.35+R()**3*1.7;props.push({kind:'rock',x,z,y:land.height(x,z)-size*.18,h:R()*6.28,size,seed:floor(R()*9)});if(size>.5)solid({x,z,r:size*.62,y:land.height(x,z)-.5,height:size+.5,kind:'rock',event:'Rock contact'})
  }
 }
 function serviceBays(w,road,side,e,R){
  // Two rows of bays at right angles, one for cars, one for lorries.
  const lanes=net.lanesOfRoad[road.index].filter(l=>l.type==='driving'),lane=lanes.at(-1)
  for(let s=14;s<road.length-96;s+=2.75){
   const p=net.pose(road,s,side*(e.parkA+2.75)),taken=R()<.58
   slots.push({i:slots.length,x:p.x,z:p.z,y:p.y,h:Math.atan2(sin(p.h-side*half),cos(p.h-side*half)),w:2.75,l:5.4,parallel:false,car:taken?'car':null,lane:lane.index,m:net.onLane(lane,p.x,p.z).m,road:road.id,reverse:floor(s/2.75)%2===0})
  }
  for(let s=22;s<road.length-104;s+=4.6){const p=net.pose(road,s,side*(e.parkA+32));slots.push({i:slots.length,x:p.x,z:p.z,y:p.y,h:p.h-side*half+.0,w:4.1,l:17,parallel:false,car:R()<.55?'truck':null,lane:null,m:0,road:road.id})}
 }
 // Rows of trees beside the country roads.
 if(base.trail)for(const road of net.roads){
  if(road.junction!=='-1'||road.trail||!/Feldstraße|Waldweg|Paddock road|Landstraße|Interstate|环城|Test gate|Altenauer/.test(road.name)&&!road.way)continue
  const R=rng(hashText(road.name))
  for(const side of [1,-1])for(let s=20+(side>0?0:9);s<road.length-20;s+=road.way?8+R()*34:15+R()*7){
   const e=edges(road,s,side),p=net.pose(road,s,side*(e.out+4.6+R()*1.2)),g=land.height(p.x,p.z)
   if(R()<.22||abs(g-p.y)>1.6||net.locate(p.x,p.z)||land.clear(p.x,p.z)<1)continue
   trees.push({x:p.x,z:p.z,y:g-.1,kind:'leaf',size:.75+R()*.4,seed:floor(R()*999)});solid({x:p.x,z:p.z,r:.24,y:g-.5,height:6,kind:'tree',event:'Tree contact'})
  }
 }
 // -------------------------------------------------------------- forests
 {
  const R=rng(1234),b=land.bounds,step=base.trail?13:16
  const park=base.trail?at(-1545,1075):null,tubes=net.roads.filter(r=>r.tunnel)
  for(let y=b[1]+10;y<b[3]-10;y+=step)for(let x=b[0]+10;x<b[2]-10;x+=step){
   const u=R(),v=R(),t=R(),p=at(x+u*step,y+v*step),clear=land.clear(p.x,p.z)
   if(clear<9||tubes.some(r=>{const q=net.projectOn(r,p.x,p.z);return abs(q.t)<14&&q.s>r.tunnel[0]-6&&q.s<r.tunnel[0]+26}))continue
   const inPark=park&&hypot(p.x-park.x,p.z-park.z)<285,edge=max(abs(x)-1500,abs(y)-1050)
   const wood=fractal(x/210+9,y/210,3);let dense=smooth(.05,.13,wood)*(edge>0?1:.92)+(inPark?.42:0)+.012
   if(base.pads?.some(q=>x>q.x0-14&&x<q.x1+14&&y>q.y0-14&&y<q.y1+14))dense=0
   if(clear>420)dense*=.55
   if(t>dense)continue
   if(inPark&&hypot(p.x-w.pond.x,p.z-w.pond.z)<w.pond.r+4)continue
   const n=land.normal(p.x,p.z)[1];if(n<.72)continue
   const g=land.height(p.x,p.z),size=.7+R()*.75
   trees.push({x:p.x,z:p.z,y:g-.1,kind:noise(x/170,y/170+5)>.52||g>42?'fir':'leaf',size,seed:floor(R()*999)})
   if(clear<70||inPark)solid({x:p.x,z:p.z,r:.17+.12*size,y:g-.5,height:6,kind:'tree',event:'Tree contact'})
  }
 }
 // Nothing grows through a building or a stand.
 {
  const big=solids.filter(b=>b.kind==='building'),keep=t=>!big.some(b=>{if(abs(b.x-t.x)>90||abs(b.z-t.z)>90)return false;const c=cos(b.h),s=sin(b.h),dx=t.x-b.x,dz=t.z-b.z,r=t.kind==='street'?.4:3.4;return abs(dx*c+dz*s)<b.w/2+r&&abs(-dx*s+dz*c)<b.l/2+r})
  const gone=new Set();for(let i=trees.length-1;i>=0;i--)if(!keep(trees[i]))gone.add(trees.splice(i,1)[0])
  const spot=new Set([...gone].map(t=>t.x+','+t.z));for(let i=solids.length-1;i>=0;i--)if(solids[i].kind==='tree'&&spot.has(solids[i].x+','+solids[i].z))solids.splice(i,1)
 }
 const park=base.trail?at(-1545,1075):null
 const soil=(x,z)=>{
  if(!park)return 'grass'
  const d=hypot(x-park.x,z-park.z)
  if(d<300){if(hypot(x-w.pond.x,z-w.pond.z)<w.pond.r+5)return 'mud';const n=fractal(x/38,z/38+3,3);return n>.16?'gravel':n<-.17?'sand':n<-.03?'dirt':'grass'}
  const track=w.trackNear?.(x,z);if(track)return 'gravel'
  return 'grass'
 }
 // The same ground as weights, so that its borders follow the noise and not the grid.
 const step=(a,b,v)=>{const t=max(0,min(1,(v-a)/(b-a)));return t*t*(3-2*t)}
 const soilMix=(x,z)=>{
  if(!park)return null;const d=hypot(x-park.x,z-park.z);if(d>=300||hypot(x-w.pond.x,z-w.pond.z)<w.pond.r+5)return null
  const n=fractal(x/38,z/38+3,3),rim=step(300,262,d);return {dirt:step(.015,-.075,n)*(1-.7*step(-.13,-.20,n))*rim,loose:(n>0?step(.09,.23,n):-step(-.10,-.24,n))*rim}
 }
 if(base.trail){
  const track=net.roads.find(r=>r.name==='Tanit Ring')
  // Gravel traps outside the corners.
  w.trackNear=(x,z)=>{if(z>origin.z-930||abs(x-origin.x-900)>620)return false;const q=net.projectOn(track,x,z);return abs(q.t)>7.4&&abs(q.t)<24&&abs(q.p.k)>.012&&q.p.k*q.t>0}
 }
 return {solids,buildings,trees,lamps,rails,props,slots,floors,areas,soil,soilMix,hall}
}
const smooth=(a,b,x)=>{const t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
