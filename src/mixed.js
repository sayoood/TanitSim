// Mixed off-road course of the large map, build 0.120: one way through the hills north of the A 90, where the surface
// changes from asphalt over broken asphalt, gravel, a twin track, rock, concrete wheel strips, mud, sand and a ford back
// to asphalt. Pure data: the tyres and the drawn ground read the same function, so what one sees is what the car feels.
import {lanes,elevation} from './net-build.js'
import {hills,noise} from './land.js'
import {planPoint} from './net.js'
const {abs,min,max,floor,hypot,exp,sin,PI}=Math
const smooth=(a,b,x)=>{const t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
const h01=(i,j)=>{let n=Math.imul(i,374761393)+Math.imul(j,668265263)|0;n=Math.imul(n^n>>>13,1274126177);return ((n^n>>>16)>>>0)/4294967296}
// Middle of the lane from the reference line, half width of the bed, reach of the shaped ground.
export const MID=-2.2,HALF=2.2,REACH=3
// base layer, what it is as a loose cover (earth, gravel, sand), speed in m/s
export const KINDS={asphalt:['asphalt',null,13.9],broken:['asphalt',null,9.7],split:['asphalt',null,9.7],gravel:['gravel','gravel',10],twin:['dirt','earth',7.5],rock:['dirt','earth',3.6],
 strips:['concrete',null,8.3],mud:['mud',null,4.6],ford:['gravel','gravel',3.4],sand:['sand','sand',6.2],cobbles:['cobbles',null,8.3]}
// The order follows the ground: rock on the ridge, wheel strips on the steep descent, mud in the hollow, water at the lowest point.
export const COURSE=[[0,'asphalt'],[170,'broken'],[430,'gravel'],[760,'twin'],[1060,'rock'],[1240,'strips'],[1560,'split'],[1760,'mud'],[1960,'sand'],[2130,'gravel'],[2228,'ford'],[2268,'cobbles'],[2480,'broken'],[2700,'asphalt']]
const BLEND=7
// Holes in broken asphalt: one possible place in every 2.1 m of each half. Returns how deep inside a hole a point lies, 0..1.
function holes(s,u){
 let q=0,deep=0,wet=0;const i0=floor(s/2.1),n=.35*(noise(s*2.1,u*2.1)-.5)
 for(let i=i0-1;i<=i0+1;i++)for(let j=0;j<2;j++){
  const k=i*2+j;if(h01(k,4)>.10+.62*smooth(.35,.75,noise(i/9,3.3)))continue
  const R=.30+.36*h01(k,3)**1.5,d=hypot((s-(i+.2+.6*h01(k,1))*2.1)*.85,u-((j-.5)*2.2+(h01(k,2)-.5)*1.1))/R+n,v=smooth(1.1,.55,d)
  if(v>q){q=v;deep=.030+.045*h01(k,5);wet=h01(k,6)<.38?1:0}
 }
 return [q,deep,wet]
}
const OPEN=new Set(['asphalt','broken','split','gravel','sand','ford'])
const out=()=>({dy:0,base:'asphalt',earth:0,gravel:0,sand:0,rock:0,grass:0,wet:0})
// One kind of ground at s metres along and u metres to the left of the middle.
function raw(kind,s,u){
 const o=out(),a=abs(u),rag=.5*noise(s/1.3+7,u*.9)+.5*noise(s/5.1,u*.4+9)-.5,rut=(w,c=.8)=>exp(-(((a-c)/w)**2)),fine=noise(s*1.7,u*1.7)-.5
 o.base=KINDS[kind][0];o.grass=smooth(2.45,3,a+.6*rag);
 // Gravel and sand run out into the meadow in tongues, without a line of grass.
 if(OPEN.has(kind))o.grass*=.85*smooth(.52,.74,noise(s/2.7+(u>0?0:40),a*.6)+.3*rag);const rim=smooth(1.95,2.5,a+.8*rag)
 if(kind==='asphalt'){o.dy=.010*(noise(s/6,u/3)-.5)-.02*rim;o.gravel=.9*rim}
 else if(kind==='broken'){
  const [q,deep,wet]=holes(s,u),edge=2.25-1.05*smooth(.45,.85,noise(s/8,u>0?4:14)),lost=smooth(.66,.74,noise(s/12+31,.5)+.10*rag),e=smooth(-.16,.16,a-edge+.35*rag)
  o.gravel=max(smooth(.12,.55,q),e,lost);o.dy=-deep*q-.035*max(e,lost)+.014*(noise(s/4,u/2)-.5)+.012*fine*o.gravel;o.wet=wet*smooth(.55,.95,q)
 }else if(kind==='split'){
  const b=.12*sin(s/9)+.45*(noise(s/6,2)-.5),e=smooth(.10,-.10,u-b+.25*rag);o.gravel=max(e,rim);o.dy=-.034*o.gravel+.010*fine*o.gravel-.018*(u<b?rut(.3,1.05):0)
 }else if(kind==='gravel'){
  o.dy=.011*sin(s*2*PI/1.1)*smooth(.35,.65,noise(s/23,1.5))-.022*rut(.34)+.016*fine;o.earth=.55*rut(.3)*smooth(.4,.7,noise(s/9,u>0?1:5))
 }else if(kind==='twin'){
  const k=.55+.9*noise(s/7,u>0?2:8);o.dy=-.075*k*rut(.27)+.03*exp(-a*a*4)+.02*fine;o.grass=max(o.grass,smooth(.50,.16,a+.3*rag),smooth(1.35,1.75,a+.6*rag));o.gravel=.55*rut(.25)*smooth(.55,.8,noise(s/5,3));o.wet=smooth(.80,.94,noise(s/6+50,u>0?1:7))*rut(.22)
 }else if(kind==='rock'){
  const n=noise(s*.95,u*.95),m=noise(s*.31+5,u*.31),r=1-abs(2*n-1);o.dy=.10*(r-.6)+.11*(smooth(.35,.65,m)-.5)+.02*fine;o.rock=smooth(.25,.6,.5*m+.5*r);o.gravel=.45*(1-o.rock);o.grass*=.8
 }else if(kind==='strips'){
  const t=abs(a-.8),in_=smooth(.43,.37,t+.012*rag);o.grass=max(1-in_-.35*smooth(.6,.9,noise(s/3,u)),0);o.earth=(1-in_)*smooth(.55,.8,noise(s/3,u));o.dy=in_>.5?.004*(floor(s/5)%2):a<.8?.012+.02*fine:-.05*smooth(1.2,1.7,a)+.02*fine
 }else if(kind==='mud'){
  const k=.7+.8*noise(s/6,u>0?3:9);o.dy=-.105*k*rut(.30)+.035*rut(.22,1.35)+.02*exp(-a*a*6)+.03*fine;o.wet=smooth(.35,.85,rut(.26)*k*(.55+.6*noise(s/11,7)));o.grass=max(o.grass,smooth(1.75,2.2,a+.6*rag));o.earth=.75*smooth(.52,.72,noise(s/4,u*.7+20))*(1-o.wet)
 }else if(kind==='sand'){o.dy=-.05*rut(.33)+.03*(noise(s*.8,u*.8)-.5)+.012*fine;o.gravel=0;o.earth=.4*smooth(.6,.85,noise(s/6,u+3))}
 else if(kind==='cobbles'){o.dy=.022*(noise(s/2.3,u/1.4)-.5)-.03*smooth(.68,.85,noise(s/5+9,u/2));o.earth=.8*rim+.7*smooth(.72,.86,noise(s/5+9,u/2));o.grass=max(o.grass,.8*smooth(1.9,2.3,a+rag))}
 else if(kind==='ford'){const m=(2228+2268)/2,d=smooth(18,10,abs(s-m)+3.2*(noise(u*.55+3,s>m?1:9)-.5)+1.1*rag)*smooth(3,2.2,a+.9*rag);o.dy=-.33*d+.05*fine;o.rock=.7*smooth(.6,.8,noise(s*.8,u*.8));o.grass*=1-d}
 return o
}
const LOOSE=['earth','gravel','sand'],meet=(a,b)=>KINDS[b][1]??KINDS[a][1]??'gravel'
export const partAt=s=>{let i=0;while(i<COURSE.length-1&&COURSE[i+1][0]<=s)i++;return i}
/** The ground of the course: height over the smooth road in metres, base layer, covers 0..1, water 0..1. part: which piece draws it. */
export function mixedAt(s,u,part=partAt(s)){
 const kind=COURSE[part][1],o=raw(kind,s,u),rag=noise(s*.9+3,u*.9)-.5
 for(const side of [-1,1]){
  const other=COURSE[part+side]?.[1];if(!other)continue
  const d=side<0?s-COURSE[part][0]:COURSE[part+1][0]-s;if(d>=BLEND)continue
  const k=max(0,d)/BLEND,w=smooth(0,1,1-k+.7*rag*4*k*(1-k)),M=side<0?meet(other,kind):meet(kind,other)
  o.dy=o.dy*(.5+.5*k)+raw(other,s,u).dy*(.5-.5*k)
  for(const c of LOOSE)o[c]=c===M?KINDS[kind][1]===M?o[c]:max(o[c],w):o[c]*(1-w)
  o.rock*=1-w;if(other!=='ford'&&kind!=='ford')o.wet*=1-w
  if(abs(u)<2)o.grass*=1-w
 }
 // Water keeps its level: it fills what lies below it.
 if(kind==='ford'||COURSE[part+1]?.[1]==='ford'||COURSE[part-1]?.[1]==='ford'){o.level=-.085;o.wet=max(o.wet,smooth(-.075,-.11,o.dy))}
 return o
}
/** What a tyre meets there. */
export function groundOf(o){
 if(o.level!=null&&o.dy<o.level-.03)return 'ford'
 let t=o.base,w=.5;for(const [k,n] of [['earth','dirt'],['gravel','gravel'],['sand','sand'],['rock','rock'],['grass','grass']])if(o[k]>w){w=o[k];t=n}
 return t==='dirt'&&o.wet>.6?'mud':t
}
const spot=(r,s)=>{let g=r.plan[0];for(const p of r.plan)if(p.s<=s+1e-9)g=p;return planPoint(g,min(s-g.s,g.length))}
/** Adds the course to the builder. hub: node [x,y] where it starts and ends, z: its height. */
export function mixedCourse(b,hub,z){
 const [x,y]=hub,R=14,out1=PI-.6,in1=PI+.6
 const P=[[x+R*Math.cos(out1),y+R*sin(out1),out1],[4230,1345],[4010,1400],[3790,1440],[3560,1530],[3330,1560],[3130,1460],[3160,1290],[3370,1225],[3590,1290],[3800,1235],[4010,1180],[4230,1165],[x+R*Math.cos(in1),y+R*sin(in1),in1-PI]]
  .map((p,i,a)=>p[2]!=null?p:[p[0],p[1],Math.atan2(a[i+1][1]-a[i-1][1],a[i+1][0]-a[i-1][0])])
 const side=m=>['shoulder',.8,'none',{material:m}]
 const r=b.road('Geländestrecke',{start:P[0],plan:P.slice(1).map(p=>['H',...p]),profile:[[side('dirt')],[['driving',4.4,'none'],side('dirt')],'none'],speed:8.3,type:'rural',district:'offroad'})
 r.sections=COURSE.map(([s,k],i)=>({s,lanes:lanes([side('dirt')],[['driving',4.4,'none',{material:KINDS[k][0],speed:KINDS[k][2]}],side('dirt')],'none',(COURSE[i+1]?.[0]??r.length)-s)}))
 // The bed follows the hills, smoothed over a car length and more. Both ends lie level at the height of the hub.
 const rows=[],n=Math.round(r.length/14),h=s=>{const p=spot(r,max(0,min(r.length,s)));return hills(p.x,p.y,true)}
 for(let i=0;i<=n;i++){const s=i/n*r.length,e=smooth(0,70,min(s,r.length-s));let q=0,w=0;for(let d=-45;d<=45;d+=9){const g=1-abs(d)/54;q+=g*h(s+d);w+=g}rows.push([s,z+(q/w-z)*e])}
 r.elevation=elevation(rows,r.length);r.mixed=true;r.look=8
 return r
}
