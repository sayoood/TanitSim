// Road markings of the second world. Every line lies on the same facets as
// the asphalt below it, so nothing has to be pulled in front of it: shoes and
// tyres stay in front of the paint.
import {crossSection} from './net.js'
import {glyphs,arrowOf} from './road-glyphs.js'
const {sin,cos,abs,min,max,hypot,floor,ceil,PI,round,tan}=Math
const clamp=(v,l,h)=>max(l,min(h,v))
export const LIFT=.004
const WHITE=[.60,.595,.565],YELLOW=[.60,.375,.040],RED=[.36,.035,.03],BLUE=[.05,.12,.33]
const dashes={de:[3,6],us:[3,9],cn:[6,9],motorway:[6,12]}
const wears={de:.42,us:.60,cn:.36,ring:.36,ncap:.14,race:.2,service:.36}
// Length of the solid line before a stop line, and width of the stop line.
const approach={de:20,us:24,cn:40},stopWidth={de:.5,us:.45,cn:.4}
const hash=(a,b)=>{const v=sin(a*127.1+b*311.7)*43758.5453;return v-floor(v)}
export function roadMarks(kitchen){
 const net=()=>kitchen.W.net
 // -------------------------------------------------- strips on the facets
 function frame(r,i){const q=(r.frames??=[]);return q[i]??=(p=>({x:p.x,y:p.y,z:p.z,c:cos(p.h),s:sin(p.h),b:tan(p.bank||0),g:p.grade}))(net().pose(r,r.stations[i]))}
 const place=(f,t)=>[f.x-f.c*t,f.y+t*f.b,f.z-f.s*t]
 function rows(r,s0,s1){
  const S=r.stations,out=[];let i=0,j=S.length-1
  while(j-i>1){const m=(i+j)>>1;if(S[m]<=s0)i=m;else j=m}
  const at=s=>{while(i<S.length-2&&S[i+1]<=s)i++;return [i,clamp((s-S[i])/(S[i+1]-S[i]),0,1),s]}
  out.push(at(s0));for(let k=i+1;k<S.length&&S[k]<s1-1e-4;k++)if(S[k]>s0+1e-4)out.push([k-1,1,S[k]])
  out.push(at(s1));return out
 }
 // left(s), right(s): offsets. data(s, side, n) gives ink and mark of a corner.
 function strip(k,r,s0,s1,left,right,data){
  if(s1-s0<.01)return;let p=null
  for(const [i,f,s] of rows(r,s0,s1)){
   const A=frame(r,i),B=frame(r,i+1),up=[-(A.g*A.s-A.b*A.c),1,A.g*A.c+A.b*A.s],row=[left(s),right(s)].map((t,side)=>{const a=place(A,t),b=place(B,t);return k.v(a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f+LIFT,a[2]+(b[2]-a[2])*f,...up,data(s,side))})
   if(p)k.strip(p[0],p[1],row[0],row[1]);p=row
  }
 }
 const fn=t=>typeof t==='function'?t:()=>t,SOFT=.02
 // A line of width w. Its border is softened inside the shader.
 function band(k,r,s0,s1,t,w,ink){const c=fn(t),h=w/2+SOFT;strip(k,r,s0,s1,s=>c(s)+h,s=>c(s)-h,(s,side)=>({ink,mark:[side?-h:h,w/2,0,0]}))}
 // A symbol. dir = +1 when the traffic runs along s. m = middle, base = nearest edge.
 function glyph(k,r,q,base,t,dir,ink){
  const a=base,b=base+dir*q.h,lo=min(a,b),hi=max(a,b);if(lo<0||hi>r.length)return
  const v=s=>q.v0+(q.v1-q.v0)*(dir>0?(s-a)/q.h:(a-s)/q.h)
  strip(k,r,lo,hi,()=>t+q.w/2,()=>t-q.w/2,(s,side)=>({ink,mark:[(side===0)===(dir>0)?q.u0:q.u1,v(s),0,1]}))
 }
 // Wheels take the paint off first where they run.
 const wheel=(lanes,t)=>{let d=9;for(const q of lanes){const m=(q.t0+q.t1)/2;d=min(d,abs(abs(t-m)-.8))}return Math.exp(-d*d*9)}
 // A bar across lanes, split so that its wear can follow the wheel paths.
 function across(k,r,s0,s1,t0,t1,ink,lanes){
  const n=max(1,ceil((t1-t0)/.45)),h=(s1-s0)/2
  for(let i=0;i<n;i++){const a=t0+(t1-t0)*i/n,b=t0+(t1-t0)*(i+1)/n,W=[b,a].map(t=>[...ink.slice(0,3),min(1,ink[3]+.42*wheel(lanes,t))]);strip(k,r,s0,s1,()=>b,()=>a,(s,side)=>({ink:W[side],mark:[0,h,0,0]}))}
 }
 // ---------------------------------------------------- what ends a line
 // Lines stop at the stop line. Nothing runs through a crossing.
 function ends(r){
  if(r.ends)return r.ends
  const q={start:0,end:0,stopStart:false,stopEnd:false,furt:new Set()}
  for(const o of r.objects??[]){
   const back=o.s>r.length/2,d=back?r.length-o.s:o.s,reach=o.type==='crosswalk'?d+2.1:o.type==='roadMark'?d+.25:0
   if(!reach||d>20)continue
   if(back)q.end=max(q.end,reach);else q.start=max(q.start,reach)
   if(o.type==='roadMark')q[back?'stopEnd':'stopStart']=true
   // German crossings with lights have two broken lines instead of bars.
   if(o.type==='crosswalk'&&!['us','cn'].includes(r.district)&&r.signals?.some(g=>g.dynamic&&abs(g.s-o.s)<9))q.furt.add(o)
  }
  return r.ends=q
 }
 function marks({k},r,a,b,index){
  const region=['us','cn'].includes(r.district)?r.district:'de',fast=r.type?.[0]?.type==='motorway'
  const wear=wears[r.district]??.4,[dash,gap]=fast?dashes.motorway:dashes[region],E=ends(r),zone=r.length>70?approach[region]:min(10,r.length*.2)
  const sec=r.sections[index],safe=s=>clamp(s,sec.s+1e-5,sec.end-1e-5),lo=E.start,hi=r.length-E.end
  for(const l of [...sec.left,sec.centre,...sec.right])for(const m of l.marks??[]){
   if(['none','curb','grass'].includes(m.type))continue
   const row=s=>crossSection(r,safe(s)).rows.find(v=>v.lane===l),at=s=>l.id===0?crossSection(r,safe(s)).t0:row(s)?.t1??0,thin=s=>l.id!==0&&!(row(s)?.w>=.4)
   const w=m.width||.12,types=m.type.split(' '),block=m.type==='broken'&&w>.2,ink=[...(m.color==='yellow'?YELLOW:m.color==='blue'?BLUE:m.color==='red'?RED:WHITE),wear]
   const A=max(a,lo),B=min(b,hi);if(B-A<.05)continue
   const draw=(type,off)=>{
    const c=s=>at(s)+off
    if(type==='solid'){if(!thin((A+B)/2))band(k,r,A,B,c,w,ink);return}
    // Solid before a stop line: nobody changes lanes there.
    const s0=!fast&&E.stopStart&&l.id>=0?lo+zone:-1,s1=!fast&&E.stopEnd&&l.id<=0?hi-zone:1e9
    if(s0>A&&!thin(A))band(k,r,A,min(B,s0),c,w,ink)
    if(s1<B&&!thin(B))band(k,r,max(A,s1),B,c,w,ink)
    const on=block?6:dash,cycle=block?12:dash+gap
    for(let s=floor(a/cycle)*cycle;s<B;s+=cycle){const u=max(A,s,s0),v=min(B,s+on,s1);if(v-u>.1&&!thin(u)&&!thin(v))band(k,r,u,v,c,w,ink)}
   }
   if(types.length>1){draw(types[0],w*.95);draw(types[1],-w*.95)}else draw(m.type,l.id===0?0:l.id>0?-w/2-.03:w/2+.03)
  }
  for(const o of r.objects??[]){
   if(!(o.s>=a&&o.s<b))continue
   const c=crossSection(r,o.s),open=c.rows.filter(q=>!['sidewalk','none'].includes(q.lane.type)),L=max(...open.map(q=>max(q.t0,q.t1))),R=min(...open.map(q=>min(q.t0,q.t1)))
   const drive=c.rows.filter(q=>['driving','entry','exit'].includes(q.lane.type))
   if(o.type==='crosswalk'){
    if(E.furt.has(o))for(const d of [-1.9,1.9])for(let t=R+.3;t<L-.4;t+=.7)across(k,r,o.s+d-.06,o.s+d+.06,t,t+.5,[...WHITE,wear],drive)
    else{
     const [step,wide,half]=region==='us'?[1.2,.6,1.5]:region==='cn'?[1.05,.45,2.1]:[1,.5,2],cob=r.material==='cobbles'?.3:0,n=max(1,floor((L-R-.5)/step)),t0=(L+R)/2-(n-1)*step/2
     // Bars avoid medians, which are higher than the road.
     for(let i=0;i<n;i++){const t=t0+i*step,q=c.rows.find(v=>t<=max(v.t0,v.t1)&&t>=min(v.t0,v.t1));if(q&&((q.lane.height??0)>.05||q.lane.type==='median'&&q.w>1))continue;band(k,r,max(0,o.s-half),min(r.length,o.s+half),t,wide,[...WHITE,min(1,wear*.8+cob+.42*wheel(drive,t))])}
    }
   }else if(o.type==='roadMark'){
    const side=o.s>r.length/2?-1:1,lanes=c.rows.filter(q=>q.lane.id*side>0&&['driving','entry','exit','biking'].includes(q.lane.type));if(!lanes.length)continue
    const t0=min(...lanes.map(q=>min(q.t0,q.t1))),t1=max(...lanes.map(q=>max(q.t0,q.t1))),ink=[...WHITE,wear*.8]
    if(o.name==='giveWay'){
     if(region==='us')for(let t=t0+.35;t<t1-.25;t+=.78)glyph(k,r,glyphs.tooth,o.s+side*.45,t,-side,ink)
     else if(region==='cn')for(const d of [-.25,.25])for(let t=t0+.1;t<t1-.3;t+=.9)across(k,r,o.s+d-.1,o.s+d+.1,t,t+.6,ink,drive)
     else for(let t=t0+.1;t<t1-.3;t+=.75)across(k,r,o.s-.25,o.s+.25,t,t+.5,ink,drive)
    }else{const h=stopWidth[region]/2;for(const q of joined(lanes))across(k,r,o.s-h,o.s+h,q[0]+.08,q[1]-.08,ink,drive)}
   }
  }
  symbols(k,r,a,b,wear,region,E,fast)
  for(const s of kitchen.W.slots)if(s.road===r.id)bay(k,s,r,a,b)
  if(r.material==='racing')racing(k,r,a,b)
 }
 // Neighbouring lanes share one stop line, a median parts it.
 function joined(lanes){
  const s=lanes.map(q=>[min(q.t0,q.t1),max(q.t0,q.t1)]).sort((a,b)=>a[0]-b[0]),out=[]
  for(const q of s)if(out.length&&q[0]-out.at(-1)[1]<.2)out.at(-1)[1]=q[1];else out.push(q)
  return out
 }
 // ------------------------------------------------------ arrows and words
 function symbols(k,r,a,b,wear,region,E,fast){
  if(fast)return
  const lanes=net().lanesOfRoad[r.index],centre=(l,s)=>{const q=crossSection(r,clamp(s,1e-4,r.length-1e-4)).rows.find(v=>v.lane.id===l.id);return q?(q.t0+q.t1)/2:null}
  const put=(name,l,back,ink)=>{
   // back = metres between the stop line and the tip of the symbol.
   const q=typeof name==='string'?glyphs[name]:name;if(!q)return
   const dir=l.id<0?1:-1,line=dir>0?r.length-E.end:E.start,base=line-dir*(back+q.h);if(base<2||base>r.length-2||!(base>=a&&base<b))return
   const t=centre(l,base);if(t!=null)glyph(k,r,q,base,t,dir,ink)
  }
  for(const l of lanes){
   const same=lanes.filter(q=>q.type==='driving'&&Math.sign(q.id)===Math.sign(l.id)).length,ink=[...WHITE,min(1,wear+.12)]
   if(l.type==='biking'){for(let s=18;s<r.length-12;s+=55)put('bike',l,s,[...WHITE,wear]);continue}
   if(l.type!=='driving')continue
   const stop=l.id<0?E.stopEnd:E.stopStart
   if(l.gate?.program&&r.length>=70&&same>1){
    const turns=[...new Set(l.next.map(n=>n.turn))].filter(t=>['straight','left','right'].includes(t))
    if(turns.length){
     const g=arrowOf(region,turns),only=region==='us'&&turns.length===1&&turns[0]!=='straight'
     for(const d of region==='cn'?[9,36]:region==='us'?[5,17]:[6,24])put(g,l,d,ink)
     if(only)put('only',l,11,ink)
    }
   }
   if(region==='cn'&&!stop&&r.length>120&&E[l.id<0?'end':'start']>3)for(const d of [30,45])put('diamond',l,d,ink)
   if(region==='cn'&&r.length>170&&l.outer?.type!=='driving')put('60',l,r.length*.5,ink)
   if(region==='de'&&r.speed<9&&r.length>60&&same===1)put('30',l,r.length-16-(l.id<0?E.end:E.start),ink)
  }
 }
 // ------------------------------------------------------------- parking
 function bay(k,s,r,a,b){
  s.along??=net().projectOn(r,s.x,s.z).s;if(!(s.along>=a&&s.along<b))return
  const ink=[...WHITE,.45],sh=sin(s.h),ch=cos(s.h),y=s.y+LIFT+.002,H=.05+SOFT
  const line=(u0,v0,u1,v1)=>{const A=[s.x+u0*ch+v0*sh,s.z+u0*sh-v0*ch],B=[s.x+u1*ch+v1*sh,s.z+u1*sh-v1*ch],l=hypot(B[0]-A[0],B[1]-A[1]),nx=(B[1]-A[1])/l*H,nz=-(B[0]-A[0])/l*H,v=[[A[0]-nx,A[1]-nz,-H],[A[0]+nx,A[1]+nz,H],[B[0]-nx,B[1]-nz,-H],[B[0]+nx,B[1]+nz,H]].map(p=>k.v(p[0],y,p[1],0,1,0,{ink,mark:[p[2],.05,0,0]}));k.strip(...v);k.strip(v[1],v[0],v[3],v[2])}
  if(s.parallel)for(const e of [-1,1]){
   line(-s.w/2+.05,e*s.l/2,s.w/2-.2,e*s.l/2)
  }else for(const e of [-1,1])line(e*s.w/2,-s.l/2,e*s.w/2,s.l/2)
 }
 // Red and white kerbs at the corners, checkered line and grid slots.
 function racing(k,r,a,b){
  const col=(c,w)=>[...c,w]
  if(150>=a&&150<b)for(let i=0;i<2;i++)for(let t=-6;t<6;t+=.5)strip(k,r,150+i*.5,150.5+i*.5,()=>t+.5,()=>t,()=>({ink:(round(t*2)+i)%2?col([.62,.62,.60],.2):col([.012,.012,.012],.1),mark:[0,.25,0,0]}))
  for(let i=0;i<10;i++){const s=143-i*8;if(s<a||s>=b)continue;const c=i%2?2.6:-2.6,ink=[...WHITE,.3];band(k,r,s-.6,s,c-1.15,.12,ink);band(k,r,s-.6,s,c+1.15,.12,ink);across(k,r,s,s+.13,c-1.2,c+1.2,ink,[])}
 }
 return {marks,band,strip,glyph,ends,place,frame}
}
