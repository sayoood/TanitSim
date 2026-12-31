// What the displays of the operation center show. Everything is drawn from the live state of the center and of the world, nothing is a stored picture.
// The page uses the same drawings for its panels, so hall and page always tell the same.
import {kinds,HOUR} from './ops-center.js'
import {events,proposals} from './ops-events.js'
import {tasks,study} from './ops-config.js'
import {cases,ruleTable,play} from './ops-cases.js'
import {analyse,sides,clock} from './ops-incident.js'
import {prove} from './ops-proof.js'
import {thirteen,reportable} from './ops-law.js'
import {versionName} from './ops-release.js'
const {min,max,abs,sin,cos,PI,floor,round,hypot,ceil,atan2,sqrt}=Math
export const ink={bg:'#08110f',panel:'#0d1a1b',line:'#1d3132',text:'#e6f4f0',soft:'#9db8b3',dim:'#6d8783',teal:'#3ff0c2',taxi:'#3987e5',bot:'#199e70',humanoid:'#9085e9',good:'#35c28a',warn:'#f0b13c',bad:'#f2564a',info:'#7fb2c9'}
export const kindName={taxi:'Robotaxi',bot:'TanitBot',humanoid:'Humanoid'}
const F=(s,w=500)=>`${w} ${s}px "Segoe UI",system-ui,Arial,sans-serif`
export const hm=t=>{const s=((t%86400)+86400)%86400;return String(floor(s/3600)).padStart(2,'0')+':'+String(floor(s/60)%60).padStart(2,'0')}
export const hms=t=>hm(t)+':'+String(floor(t%60)).padStart(2,'0')
export const secs=s=>s==null||!Number.isFinite(s)?'–':s<90?`${round(s)} s`:s<5400?`${round(s/60)} min`:`${(s/3600).toFixed(1)} h`
/** What a person can answer to a request: the text of the button and the choice for the engine. */
export function answers(t,s){
 if(!t)return []
 if(t.kind==='release')return proposals[s.kind].map(([text],i)=>({text,choice:i}))
 return ({confirm:['Confirm the mission'],question:['Yes, this way is right'],help:['Show another goal'],talk:['Talk to the person'],stop:['Talk to the guests, stay stopped'],medical:['Call 112 and talk to the guest'],contact:['Call 112, talk to the people'],cause:['Write down the cause'],off:['Switch off'],note:['Write the note'],round:['Everything is right']}[t.kind]??['Done']).map(text=>({text,choice:null}))
}
/** Words for the states of a system, with the level of attention they need. */
export const stateText={free:['Free',0],toStart:['On the way to the start',0],boarding:['Guest gets in',0],loading:['Goods are loaded',0],trip:['On the trip',0],leaving:['Guest gets out',0],handover:['Goods are handed over',0],home:['Drives home',0],parking:['Drives to a parking space',0],charging:['Charging',0],cleaning:['Sensors are cleaned',0],update:['Gets new software',0],confirm:['Waits for the go',1],asks:['Asks for help',1],mrc:['Safe stop',2],team:['Service team on the way',1],contact:['Contact',2],workshop:['Workshop',0],off:['Switched off',0],grounded:['Grounded',1]}
export const wordOf=s=>s.state==='asks'&&s.event?events[s.event.k].name:s.state==='toStart'&&s.kind!=='taxi'?'On the way to the pick-up':(stateText[s.state]??[s.state,0])[0]
export const levelOf=s=>s.event&&(events[s.event.k]?.red||events[s.event.k]?.mrc)?2:(stateText[s.state]??[0,0])[1]
const tint=l=>[ink.good,ink.warn,ink.bad][l]
// ------------------------------------------------------------------ small parts
const fit=(g,t,w)=>{t=String(t);if(g.measureText(t).width<=w)return t;while(t.length>1&&g.measureText(t+'…').width>w)t=t.slice(0,-1);return t+'…'}
/** Up to n lines. */
const rowsOf=(g,t,x,y,n,lead,o)=>{g.font=F(o.s??20,o.w??500);let row='',k=0;const words=t.split(' ');words.forEach((q,i)=>{if(k<n-1&&g.measureText(row+' '+q).width>o.m){say(g,row,x,y+k++*lead,o);row=q}else row=row?row+' '+q:q;void i});say(g,row,x,y+k*lead,o)}
const say=(g,t,x,y,{s=20,w=500,c=ink.text,a='left',m=1e9}={})=>{g.font=F(s,w);g.fillStyle=c;g.textAlign=a;g.textBaseline='alphabetic';g.fillText(fit(g,t,m),x,y)}
const lines=(g,t,x,y,w,o,n=3)=>{g.font=F(o.s,o.w??500);const out=[];let l='';for(const q of String(t).split(' ')){if(l&&g.measureText(l+' '+q).width>w){out.push(l);l=q}else l=l?l+' '+q:q}out.push(l);out.slice(0,n).forEach((q,i)=>say(g,q+(i===n-1&&out.length>n?' …':''),x,y+i*o.s*1.35,{...o,m:w}));return min(n,out.length)*o.s*1.35}
const box=(g,x,y,w,h,r=10,f=ink.panel,l=null)=>{g.beginPath();g.roundRect(x,y,w,h,r);if(f){g.fillStyle=f;g.fill()}if(l){g.strokeStyle=l;g.lineWidth=1.5;g.stroke()}}
const clear=(g,W,H)=>{const q=g.createLinearGradient(0,0,0,H);q.addColorStop(0,'#0a1615');q.addColorStop(1,ink.bg);g.fillStyle=q;g.fillRect(0,0,W,H)}
const head=(g,t,sub,x,y,W)=>{say(g,t,x,y,{s:34,w:650});if(sub)say(g,sub,x+W,y,{s:22,c:ink.soft,a:'right'})}
/** Mark of a kind of system: form and colour, so that nobody needs the colour alone. */
export function mark(g,kind,x,y,r,h=0,c=ink[kind]){g.save();g.translate(x,y);g.rotate(h);g.fillStyle=c;g.beginPath();if(kind==='taxi')g.roundRect(-r*.62,-r*1.15,r*1.24,r*2.3,r*.4);else if(kind==='bot')g.roundRect(-r*.8,-r*.8,r*1.6,r*1.6,r*.3);else{g.arc(0,0,r*.85,0,2*PI)}g.fill();if(kind!=='humanoid'||h){g.fillStyle='rgba(255,255,255,.92)';g.beginPath();g.moveTo(0,-r*.75);g.lineTo(r*.4,-r*.1);g.lineTo(-r*.4,-r*.1);g.fill()}g.restore()}
/** Sign for the level: circle, triangle, square with a cross. */
const sign=(g,l,x,y,r)=>{g.fillStyle=tint(l);g.beginPath();if(l===0)g.arc(x,y,r*.7,0,2*PI);else if(l===1){g.moveTo(x,y-r);g.lineTo(x+r,y+r*.8);g.lineTo(x-r,y+r*.8)}else g.rect(x-r*.85,y-r*.85,r*1.7,r*1.7);g.fill();if(l){say(g,'!',x,y+r*.62,{s:r*1.5,w:800,c:'#10100c',a:'center'})}}
const bar=(g,x,y,w,h,v,c,back='#16292a')=>{g.fillStyle=back;g.beginPath();g.roundRect(x,y,w,h,h/2);g.fill();if(v>0){g.fillStyle=c;g.beginPath();g.roundRect(x,y,max(h,w*min(1,v)),h,h/2);g.fill()}}
// ------------------------------------------------------------------ history for the curves (the engine keeps only sums)
export class History{
 constructor(){this.rows=[];this.at=-1e9}
 take(c){if(c!==this.c){this.c=c;this.rows.length=0;this.at=-1e9} // a new run starts with an empty history: it can have more operators
  if(this.at<=c.t&&c.t-this.at<60)return;if(c.t<this.at)this.rows.length=0;this.at=c.t;const n=c.k;this.rows.push({t:c.t,asked:c.numbers().asked,busy:c.crew.map(o=>o.busy+(o.task?c.t-o.since:0)),done:n.done.taxi+n.done.bot+n.done.humanoid,moving:c.systems.filter(s=>s.moving||s.leg).length,waiting:c.tasks.size});if(this.rows.length>240)this.rows.shift()}
 /** Share of time with work, per operator, over the last minutes. */
 busy(i,span=600){const b=this.rows.at(-1),a=this.rows.find(r=>r.t>=b?.t-span)??this.rows[0];return !b||b===a?null:max(0,min(1,(b.busy[i]-a.busy[i])/(b.t-a.t)))}
}
// ------------------------------------------------------------------ map
export class TownMap{
 constructor(w,town){
  this.w=w;this.town=town;const o=w.net.origin;this.o=o;this.box=[-1095,868,-585,1258] // x0,y0,x1,y1 in OpenDRIVE metres
  const X=v=>v-o.x,Y=v=>o.z-v;this.lanes=[];for(const l of w.net.lanes){const pts=[];for(let i=0;i<l.n;i+=2)pts.push([X(l.X[i]),Y(l.Z[i])]);pts.push([X(l.X[l.n-1]),Y(l.Z[l.n-1])]);if(pts.some(p=>this.has(p[0],p[1],60)))this.lanes.push({pts,ops:l.road?.district==='ops',j:!!l.junction})}
  this.houses=(w.buildings??[]).filter(b=>this.has(X(b.x),Y(b.z),40)).map(b=>[X(b.x),Y(b.z),b.w??12,b.d??b.l??10,b.h??0]);this.walks=w.ops.foot.edges.filter(e=>this.has(X(e.pts[0][0]),Y(e.pts[0][1]),40)).map(e=>({pts:e.pts.map(p=>[X(p[0]),Y(p[1])]),cross:e.cross}));this.cache=new Map()
 }
 has(x,y,r=0){const [a,b,c,d]=this.box;return x>a-r&&x<c+r&&y>b-r&&y<d+r}
 /** Picture coordinates for a frame: middle x, y (OpenDRIVE) and pixels per metre. */
 ground(W,H,view){
  const key=[W,H,...view.map(v=>v.toFixed(1))].join();let c=this.cache.get(key);if(c)return c
  if(this.cache.size>14)this.cache.delete(this.cache.keys().next().value)
  c=typeof OffscreenCanvas!=='undefined'?new OffscreenCanvas(W,H):Object.assign(document.createElement('canvas'),{width:W,height:H});const g=c.getContext('2d'),[cx,cy,k]=view,P=(x,y)=>[W/2+(x-cx)*k,H/2-(y-cy)*k];clear(g,W,H)
  g.fillStyle='#12211f';for(const [x,y,w,d,h] of this.houses){const [a,b]=P(x,y);g.save();g.translate(a,b);g.rotate(h);g.fillRect(-w*k/2,-d*k/2,w*k,d*k);g.restore()}
  const path=pts=>{g.beginPath();pts.forEach((p,i)=>{const [a,b]=P(...p);i?g.lineTo(a,b):g.moveTo(a,b)});g.stroke()}
  g.lineCap='round';g.lineJoin='round';g.strokeStyle='#1b2c2b';g.lineWidth=max(1,2.4*k);for(const e of this.walks)path(e.pts);g.strokeStyle='#24393a';g.lineWidth=max(1.5,3.5*k);for(const l of this.lanes)path(l.pts);g.strokeStyle='#31494a';g.lineWidth=max(1,.25*k);for(const l of this.lanes)if(!l.j)path(l.pts)
  {const p=this.w.ops.hall,[a,b]=P(p.x-this.o.x,this.o.z-p.z);g.fillStyle='#123a35';g.strokeStyle=ink.teal;g.lineWidth=2;g.beginPath();g.roundRect(a-p.w*k/2,b-p.d*k/2,p.w*k,p.d*k,3);g.fill();g.stroke()}
  this.cache.set(key,c);return c
 }
 draw(g,W,H,live,{view=null,focus=null,labels=true,small=false,only=null}={}){
  const [x0,y0,x1,y1]=this.box,v=view??[(x0+x1)/2,(y0+y1)/2,min(W/(x1-x0),H/(y1-y0))*.97],[cx,cy,k]=v,P=(x,z)=>[W/2+(x-this.o.x-cx)*k,H/2-(this.o.z-z-cy)*k];g.drawImage(this.ground(W,H,v),0,0,W,H)
  const units=live?.mover?.units;if(!units)return
  const size=max(small?5:7,2.3*k)
  // way of the chosen system
  const f=focus&&units.get(focus);if(f?.path){const p=f.path;g.strokeStyle=ink[f.kind];g.globalAlpha=.85;g.lineWidth=max(3,1.1*k);g.lineJoin='round';g.beginPath();let q=0;for(let i=0;i<p.X.length;i+=3){if(p.S[i]<f.S-1)continue;const [a,b]=P(p.X[i],p.Z[i]);q++?g.lineTo(a,b):g.moveTo(a,b)}g.stroke();g.globalAlpha=1}
  g.fillStyle='rgba(157,184,179,.35)';for(const c of live.sim?.cars??[])if(c.opsTown&&!c.parked){const [a,b]=P(c.x,c.z);g.fillRect(a-1.6,b-1.6,3.2,3.2)}
  for(const u of units.values()){
   if(only&&!only.has(u.s.id))continue
   const s=u.s,b=u.body,[a,d]=P(b.x,b.z),l=levelOf(s);if(a<-30||a>W+30||d<-30||d>H+30)continue
   if(l){g.strokeStyle=tint(l);g.lineWidth=3;g.beginPath();g.arc(a,d,size*(1.9+.25*sin(performance.now()/260)),0,2*PI);g.stroke()}
   if(u.at==='home'&&u.s.state==='free'&&!focus&&k<2.4){g.globalAlpha=.55}
   mark(g,s.kind,a,d,size,b.h);g.globalAlpha=1
   if(s.id===focus){g.strokeStyle='#fff';g.lineWidth=2;g.beginPath();g.arc(a,d,size*2.2,0,2*PI);g.stroke()}
   if(labels&&(l||s.id===focus||u.at!=='home')){const t=s.id;g.font=F(small?15:18,650);const w=g.measureText(t).width;g.fillStyle='rgba(8,17,15,.78)';g.fillRect(a+size*1.5,d-size*.4-14,w+8,20);say(g,t,a+size*1.5+4,d-size*.4+2,{s:small?15:18,w:650,c:l?tint(l):ink.text})}
  }
 }
}
// ------------------------------------------------------------------ the three parts of the wall
/** Left: the fleet and what guests get. */
export function drawFleet(g,W,H,c,h){
 clear(g,W,H);const n=c.numbers(),m=46;head(g,'Fleet',`${clock(c.t).replace(/ \d\d:\d\d$/,'')}`,m,64,W-2*m);say(g,hms(c.t),W-m,130,{s:58,w:300,a:'right'});say(g,{clear:'Clear',rain:'Rain',storm:'Storm',fog:'Fog',snow:'Snow'}[c.weather.kind]??c.weather.kind,W-m,164,{s:24,c:ink.soft,a:'right'})
 let y=140;const order=['trip','way','stop','ask','home','out'],name={trip:'On a trip',way:'On the way to the start',stop:'At a stop',ask:'Needs a person',home:'Free, charging or parked',out:'Not in service'},shade={trip:1,way:.72,stop:.52,home:.28,out:.12}
 const group=s=>levelOf(s)?'ask':s.state==='trip'?'trip':['toStart','home','parking'].includes(s.state)?'way':['boarding','loading','leaving','handover'].includes(s.state)?'stop':s.service===false||['workshop','off','grounded','update'].includes(s.state)?'out':'home'
 for(const k of ['taxi','bot','humanoid']){
  const l=c.systems.filter(s=>s.kind===k);if(!l.length)continue;mark(g,k,m+14,y+4,15);say(g,`${kinds[k].plural??kindName[k]+(k==='humanoid'?'s':'s')}`,m+42,y+12,{s:27,w:600});say(g,`${l.length}`,m+300,y+12,{s:27,w:650,c:ink.soft})
  const w=W-2*m,x0=m,by=y+30,cnt=Object.fromEntries(order.map(q=>[q,0]));for(const s of l)cnt[group(s)]++
  let x=x0;for(const q of order){const v=cnt[q];if(!v)continue;const ww=w*v/l.length;g.globalAlpha=q==='ask'?1:shade[q];g.fillStyle=q==='ask'?ink.warn:ink[k];g.beginPath();g.roundRect(x,by,max(3,ww-3),30,5);g.fill();g.globalAlpha=1;if(ww>44)say(g,v,x+ww/2-1,by+22,{s:20,w:700,a:'center',c:q==='ask'?'#1a1404':'#fff'});x+=ww}
  y+=104}
 // meaning of the shades
 {let x=m;const yy=y-18;for(const q of order){g.globalAlpha=q==='ask'?1:shade[q];g.fillStyle=q==='ask'?ink.warn:'#c9dcd8';g.fillRect(x,yy-13,16,16);g.globalAlpha=1;say(g,name[q],x+23,yy+1,{s:18,c:ink.soft});g.font=F(18);x+=g.measureText(name[q]).width+46}}
 y+=38
 const tiles=[['Missions done',n.done.taxi+n.done.bot+n.done.humanoid,''],['Distance',n.km<100?n.km.toFixed(1):round(n.km),'km'],['Pick-up, median',n.pickup?(n.pickup/60).toFixed(1):'–','min'],['Contacts',n.contacts,''],['Safe stops',n.mrc,''],['Solved alone',n.asked+n.alone?round(100*n.alone/(n.alone+n.asked)):'–','%']]
 const tw=(W-2*m-2*20)/3,th=116;tiles.forEach(([a,b,u],i)=>{const x=m+(i%3)*(tw+20),yy=y+floor(i/3)*(th+18);box(g,x,yy,tw,th);say(g,a,x+20,yy+34,{s:20,c:ink.soft});g.font=F(48,600);say(g,b,x+20,yy+92,{s:48,w:600});const w=g.measureText(String(b)).width;say(g,u,x+28+w,yy+92,{s:24,c:ink.soft})})
 y+=2*(th+18)+30
 // requests per minute over the last hour
 const rows=h?.rows??[];if(H-y>120){say(g,'Requests to the operators, per 5 minutes',m,y,{s:20,c:ink.soft});const X0=m,Y0=H-44,hh=Y0-y-18,w=W-2*m,N=24,end=c.t,B=[];for(let i=0;i<N;i++){const a=end-(N-i)*300,b=a+300,r1=rows.findLast(r=>r.t<=b),r0=rows.findLast(r=>r.t<=a)??rows[0];B.push(r1&&r0&&b>rows[0]?.t?max(0,r1.asked-r0.asked):0)}
  const top=max(4,...B);g.strokeStyle=ink.line;g.lineWidth=1;g.beginPath();g.moveTo(X0,Y0);g.lineTo(X0+w,Y0);g.stroke();B.forEach((v,i)=>{const bw=w/N-4,q=hh*v/top;if(!v)return;g.fillStyle=ink.info;g.beginPath();g.roundRect(X0+i*w/N,Y0-q,bw,q,[4,4,0,0]);g.fill()});const mi=B.indexOf(max(...B));if(B[mi])say(g,B[mi],X0+mi*w/N+w/N/2-2,Y0-hh*B[mi]/top-6,{s:18,a:'center',c:ink.soft});say(g,'2 h ago',X0,H-14,{s:17,c:ink.dim});say(g,'now',X0+w,H-14,{s:17,c:ink.dim,a:'right'})}
}
/** Middle: the live map with the news line. */
export function drawMap(g,W,H,live,map,focus=null){
 map.draw(g,W,H,live,{focus});const c=live.center
 g.fillStyle='rgba(8,17,15,.72)';g.fillRect(0,0,W,86);say(g,'Little Germany',40,58,{s:38,w:650});let x=330;for(const k of ['taxi','bot','humanoid']){mark(g,k,x,46,12);say(g,kindName[k],x+22,54,{s:22,c:ink.soft});x+=170}
 const l=c.systems.filter(s=>levelOf(s));say(g,l.length?`${l.length} ${l.length===1?'system needs':'systems need'} a person`:'All systems work alone',W-40,56,{s:26,w:600,a:'right',c:l.some(s=>levelOf(s)===2)?ink.bad:l.length?ink.warn:ink.good})
 const f=c.feed.filter(q=>q.level!=='info').slice(-3).reverse();g.fillStyle='rgba(8,17,15,.78)';g.fillRect(0,H-52*max(1,f.length)-14,W,52*max(1,f.length)+14);f.forEach((q,i)=>{const y=H-52*f.length+i*52+22;sign(g,q.level==='red'?2:1,44,y-8,11);say(g,hms(q.t),72,y,{s:22,c:ink.soft});say(g,(q.sys?q.sys+'  ':'')+q.text,190,y,{s:25,w:i?450:650,m:W-240})})
}
/** Right: the operators, their load and the open requests. */
export function drawCrew(g,W,H,c,h){
 clear(g,W,H);const m=46;head(g,'Technical supervision',`${c.crew.length} at the desks`,m,64,W-2*m);let y=112
 const N=c.crew.length,few=N<=8,rowH=min(88,(H*.56)/max(1,min(8,N)))
 // more than eight operators: small fields in two or three columns, so that nobody is missing
 if(!few){const cols=N>16?3:2,per=ceil(N/cols),w=(W-2*m-14*(cols-1))/cols,hh=min(76,H*.56/per),s=min(23,hh*.34);c.crew.forEach((o,i)=>{const b=h?.busy(i)??o.rate??0,x=m+floor(i/per)*(w+14),Y=y+(i%per)*hh;box(g,x,Y,w,hh-8,8);say(g,o.name,x+14,Y+hh*.38,{s,w:650,m:w*.42});say(g,o.human?'You':o.task?o.task.sys:o.free>c.t?'Break':`${o.group.length} systems`,x+w*.78,Y+hh*.38,{s:s*.84,a:'right',c:o.task&&tasks[o.task.kind].red?ink.bad:o.task?ink.warn:ink.soft});say(g,round(b*100)+' %',x+w-12,Y+hh*.38,{s,w:600,a:'right'});const bw=w-28,by=Y+hh*.58;bar(g,x+14,by,bw,max(6,hh*.13),b,b>study.busy?ink.warn:ink.info);g.strokeStyle=ink.text;g.lineWidth=2;g.beginPath();g.moveTo(x+14+bw*study.busy,by-4);g.lineTo(x+14+bw*study.busy,by+max(6,hh*.13)+4);g.stroke()});y+=per*hh}
 else c.crew.forEach((o,i)=>{const b=h?.busy(i)??o.rate??0,q=o.queue.length+(o.task?1:0);box(g,m,y,W-2*m,rowH-10,9);say(g,o.name,m+20,y+34,{s:25,w:650});say(g,o.human?'You are at this desk':o.task?(tasks[o.task.kind].name+' · '+o.task.sys):o.free>c.t?'Break':'Ready',m+20,y+62,{s:19,c:o.task&&tasks[o.task.kind].red?ink.bad:ink.soft,m:330});say(g,`${o.group.length} systems`,m+380,y+34,{s:21,c:ink.soft});say(g,q>1?`${q-1} waiting`:'',m+380,y+62,{s:19,c:ink.warn})
  const x=m+530,w=W-m-x-110;bar(g,x,y+30,w,16,b,b>study.busy?ink.warn:ink.info);g.strokeStyle=ink.text;g.lineWidth=2;g.beginPath();g.moveTo(x+w*study.busy,y+22);g.lineTo(x+w*study.busy,y+54);g.stroke();say(g,round(b*100)+' %',W-m-20,y+46,{s:25,w:600,a:'right'});y+=rowH})
 say(g,'Bar: share of the last 10 minutes with work. Line: our limit of 70 %',m,y+18,{s:18,c:ink.dim});y+=62
 const n=c.numbers();say(g,'Open requests',m,y,{s:27,w:650});say(g,`Red answered in 10 s: ${n.red.n?round(n.red.ok*100)+' %':'–'}    Amber in 30 s: ${n.amber.n?round(n.amber.ok*100)+' %':'–'}`,W-m,y,{s:20,c:ink.soft,a:'right'});y+=20
 const T=[...c.tasks.values()].filter(t=>t.kind!=='round').sort((a,b)=>a.rank-b.rank||a.t0-b.t0);if(!T.length){say(g,'No open request',m,y+44,{s:23,c:ink.dim})}
 for(const t of T.slice(0,floor((H-y-16)/46))){const wait=c.t-t.t0,late=t.first==null&&wait>t.limit;sign(g,t.red?2:t.rank<5?1:0,m+14,y+28,11);say(g,t.sys,m+42,y+36,{s:22,w:650});say(g,t.ev?events[t.ev.k]?.name??tasks[t.kind].name:tasks[t.kind].name,m+138,y+36,{s:22,m:W-2*m-460});say(g,c.crew.find(o=>o.id===t.op)?.name??'',W-m-150,y+36,{s:20,c:ink.soft,a:'right'});say(g,secs(wait),W-m,y+36,{s:22,a:'right',c:late?ink.bad:ink.soft});y+=46}
}
export const lawName={stvg:'StVG',afgbv:'AFGBV',r185:'UN R185',r158:'UN R158',fern:'StVFernLV'}
/** Law wall in the entrance: every duty with the proof of this moment. */
export function drawLaw(g,W,H,c,rows=null){
 clear(g,W,H);rows??=prove(c);const m=40,ok=rows.filter(r=>r.ok===true||r.ok==='design').length,wait=rows.filter(r=>r.ok===null).length,bad=rows.filter(r=>r.ok===false).length
 head(g,'What the law asks for, and the proof of this moment',`${ok} proven    ${wait} not needed yet    ${bad} open`,m,62,W-2*m);const cols=3,per=ceil(rows.length/cols),w=(W-2*m-40)/cols,hh=(H-110)/per
 rows.forEach((r,i)=>{const x=m+floor(i/per)*(w+20),y=96+(i%per)*hh,s=min(20,hh*.44);const cc=r.ok===false?ink.bad:r.ok===null?ink.dim:ink.good;g.strokeStyle=cc;g.lineWidth=3;g.beginPath();if(r.ok===false){g.moveTo(x,y+hh*.3);g.lineTo(x+14,y+hh*.3+14);g.moveTo(x+14,y+hh*.3);g.lineTo(x,y+hh*.3+14)}else if(r.ok===null)g.arc(x+7,y+hh*.3+7,6,0,2*PI);else{g.moveTo(x,y+hh*.3+7);g.lineTo(x+5,y+hh*.3+13);g.lineTo(x+16,y+hh*.3)}g.stroke();say(g,lawName[r.src]+' '+r.clause,x+28,y+hh*.42,{s:s*.95,w:650,c:ink.info,m:w-34});say(g,r.text,x+28,y+hh*.86,{s:s*.95,m:w-34,c:r.ok===null?ink.dim:ink.text})})
}
// ------------------------------------------------------------------ surroundings of one system from above, with the points of its scanner
const scan=new Float64Array(1440)
export function drawSense(g,W,H,live,id,{range=26,title=true}={}){
 clear(g,W,H);const u=live.mover?.units.get(id);if(!u)return;const b=u.body,sim=live.sim,k=min(W,H)/2/range,s=u.s,up=-b.h,R=(x,z)=>{const dx=x-b.x,dz=z-b.z;return [W/2+(dx*cos(up)-dz*sin(up))*k,H*.58+(dx*sin(up)+dz*cos(up))*k]}
 // lanes and pavements
 g.lineCap='butt';g.lineJoin='round';const o=live.sim.world.net.origin,map=live.map;if(map){const far=range*1.5;for(const [list,c,w] of [[map.walks,'#1a2a29',2.2],[map.lanes,'#223536',3.4]]){g.strokeStyle=c;g.lineWidth=w*k;for(const l of list){const p=l.pts;let on=false;g.beginPath();for(let i=0;i<p.length;i++){const x=p[i][0]+o.x,z=o.z-p[i][1];if(abs(x-b.x)>far||abs(z-b.z)>far){on=false;continue}const [a,d]=R(x,z);on?g.lineTo(a,d):g.moveTo(a,d);on=true}g.stroke()}}}
 for(const q of [10,20,30])if(q<range*1.2){g.strokeStyle='rgba(125,170,165,.16)';g.lineWidth=1;g.beginPath();g.arc(W/2,H*.58,q*k,0,2*PI);g.stroke()}
 // way
 if(u.path){const p=u.path;g.strokeStyle='rgba(63,240,194,.55)';g.lineWidth=(s.kind==='taxi'?1.7:.55)*k;g.beginPath();let n=0;for(let i=0;i<p.X.length;i++){if(p.S[i]<u.S)continue;if(p.S[i]>u.S+range*1.3)break;const [a,d]=R(p.X[i],p.Z[i]);n++?g.lineTo(a,d):g.moveTo(a,d)}g.stroke()}
 const near=[];for(const a of [...sim.cars,...sim.people,...(sim.objects??[])])if(a!==b&&abs(a.x-b.x)<range*1.2&&abs(a.z-b.z)<range*1.2)near.push({x:a.x,z:a.z,h:a.h??0,w:a.w??.5,l:a.l??.4,kind:a.kind,ops:a.ops,v:a.v??0});const walls=(live.solids??=sim.world.solids).filter(q=>abs(q.x-b.x)<range+20&&abs(q.z-b.z)<range+20)
 // the scanner: 720 rays, first surface
 const N=720;for(let i=0;i<N;i++)scan[i]=range*1.15;const ray=(q,w,l,h)=>{const dx=q.x-b.x,dz=q.z-b.z,d=hypot(dx,dz),r=hypot(w,l)/2;if(d<.4||d-r>range*1.15)return;const mid=atan2(dx,-dz),wide=d>r?Math.asin(min(1,r/d))+.01:PI,s0=sin(h),c0=cos(h);for(let i=ceil((mid-wide)/(2*PI)*N);i<=(mid+wide)/(2*PI)*N;i++){const j=((i%N)+N)%N,a=j/N*2*PI,ux=sin(a),uz=-cos(a),f=ux*s0-uz*c0,e=ux*c0+uz*s0,F0=dx*s0-dz*c0,E=dx*c0+dz*s0;let t0=0,t1=1e9;for(const [v,p,q2] of [[f,F0,l/2],[e,E,w/2]]){if(abs(v)<1e-9){if(abs(p)>q2)t1=-1;continue}const a1=(p-q2)/v,a2=(p+q2)/v;t0=max(t0,min(a1,a2));t1=min(t1,max(a1,a2))}if(t1>=t0&&t0>.2&&t0<scan[j])scan[j]=t0}}
 for(const q of walls)ray(q,q.r?q.r*2:q.w??1,q.r?q.r*2:q.l??1,q.h??0);for(const q of near)ray(q,q.w,q.l,q.h)
 for(let i=0;i<N;i++){const d=scan[i];if(d>range*1.1)continue;const a=i/N*2*PI+.0,[x,y]=R(b.x+sin(a)*d,b.z-cos(a)*d);g.fillStyle=d<6?'#9affe4':d<14?'#4fd3b4':'#2c8f7e';g.fillRect(x-1.4,y-1.4,2.8,2.8)}
 // found objects with speed
 for(const q of near){const [x,y]=R(q.x,q.z);if(x<-20||x>W+20||y<-20||y>H+20)continue;const c=q.kind==='person'?'#f3c15b':q.ops?ink[q.ops]:q.kind==='cyclist'?'#f08bd0':'#9fb4c8';g.save();g.translate(x,y);g.rotate(q.h+up);g.strokeStyle=c;g.lineWidth=2;g.strokeRect(-max(.6,q.w)*k/2,-max(.6,q.l)*k/2,max(.6,q.w)*k,max(.6,q.l)*k);if(q.v>.3){g.beginPath();g.moveTo(0,-q.l*k/2);g.lineTo(0,-q.l*k/2-q.v*1.2*k);g.stroke()}g.restore()}
 g.save();g.translate(W/2,H*.58);mark(g,s.kind,0,0,max(9,(s.kind==='taxi'?2.05:.6)*k),0);g.restore()
 if(title){g.fillStyle='rgba(8,17,15,.7)';g.fillRect(0,0,W,44);say(g,`${id}  ${wordOf(s)}`,16,30,{s:22,w:650,m:W-150});say(g,`${(b.v*3.6).toFixed(0)} km/h`,W-16,30,{s:22,w:650,a:'right',c:ink.teal})}
}
// ------------------------------------------------------------------ desk of one operator: one picture, four screens and the touch panel
export const DESK=[1536,1024]
export function drawDesk(g,c,i,live,h){
 const [W,H]=DESK,o=c.crew[i],w=W/3,hh=H/2;g.save();g.fillStyle=ink.bg;g.fillRect(0,0,W,H);const at=(x,y,ww,h2,f)=>{g.save();g.beginPath();g.rect(x,y,ww,h2);g.clip();g.translate(x,y);f(ww,h2);g.restore()}
 const ids=o.group,id=o.look_??(o.task?.sys&&o.task.sys)??ids[floor(c.t/9)%max(1,ids.length)]??c.systems[0]?.id,s=c.byId.get(id)
 // left: all systems of this desk
 at(0,0,w,hh,(W,H)=>{clear(g,W,H);say(g,`My systems (${ids.length})`,16,32,{s:22,w:650});say(g,o.name,W-16,32,{s:19,a:'right',c:ink.soft});const rh=min(34,(H-50)/max(1,ids.length));ids.slice(0,floor((H-46)/rh)).forEach((q,n)=>{const s=c.byId.get(q),y=46+n*rh,l=levelOf(s);if(q===id){g.fillStyle='#17302f';g.fillRect(6,y,W-12,rh-2)}mark(g,s.kind,24,y+rh/2-1,rh*.24);say(g,q,44,y+rh*.66,{s:rh*.52,w:650});say(g,wordOf(s),110,y+rh*.66,{s:rh*.5,m:W-250,c:l?tint(l):ink.soft});bar(g,W-92,y+rh*.36,54,rh*.24,s.soc,s.soc<.25?ink.warn:ink.good);say(g,round(s.soc*100),W-12,y+rh*.66,{s:rh*.46,a:'right',c:ink.dim})})})
 // middle: the system in its surroundings
 at(w,0,w,hh,(W,H)=>{if(live?.mover?.units)drawSense(g,W,H,live,id);else clear(g,W,H)})
 // right: state, mission and the data of § 1g
 at(2*w,0,w,hh,(W,H)=>{clear(g,W,H);if(!s)return;say(g,id+'  '+kindName[s.kind],16,32,{s:22,w:650});say(g,c.versions[s.version].id,W-16,32,{s:19,a:'right',c:ink.soft});const b=live?.mover?.units.get(id)?.body,m=s.mission,rows=[['State',wordOf(s)],['Mission',m?m.id+(s.kind==='taxi'?`, ${m.party} ${m.party===1?'guest':'guests'}`:''):'none'],['Speed',b?(b.v*3.6).toFixed(1)+' km/h':'–'],['Position',`${s.x?.toFixed(1)} / ${s.z?.toFixed(1)}`],['Radio link',s.link?'good':'lost'],['Sensors',s.degraded??'good'],['Energy',round(s.soc*100)+' %'],['Daily check',s.sign?`${s.sign.by}, ${hm(s.sign.t)}`:'–'],['Last look',(q=>q<-1e6?'not yet':secs(c.t-q)+' ago')(max(s.look,s.seen??-1e9))]];rows.forEach(([a,b2],n)=>{const y=66+n*27;say(g,a,16,y,{s:18,c:ink.soft});say(g,b2,150,y,{s:18,w:550,m:W-166,c:a==='Sensors'&&s.degraded||a==='Radio link'&&!s.link?ink.warn:ink.text})});say(g,'Data recorder',16,330,{s:18,w:650});s.record.slice(-6).reverse().forEach((e,n)=>{say(g,hms(e[2]),16,356+n*25,{s:16,c:ink.dim});say(g,`${e[3]}${e[4]?': '+e[4]:''}`,104,356+n*25,{s:16,c:ink.soft,m:W-116})})})
 // upper screen: map of the own systems
 at(W/4,hh,W/2,hh,(W,H)=>{if(live?.map)live.map.draw(g,W,H,live,{small:true,only:new Set(ids),focus:id});else clear(g,W,H);say(g,'Area of operation',16,30,{s:21,w:650})})
 // touch panel: the request with the proposals of the system
 at(W*3/4,hh,W/4,hh,(W,H)=>{clear(g,W,H);const t=o.task;if(!t){say(g,'No open request',20,50,{s:24,c:ink.dim});return}say(g,t.sys,20,46,{s:30,w:700});say(g,t.ev?events[t.ev.k]?.name??tasks[t.kind].name:tasks[t.kind].name,20,80,{s:20,c:t.red?ink.bad:ink.warn,m:W-40});answers(t,c.byId.get(t.sys)).slice(0,3).forEach((q,n)=>{const y=100+n*96;box(g,20,y,W-40,84,12,n?'#142626':'#15463c',n?ink.line:ink.teal);lines(g,q.text,38,y+(q.text.length>30?36:50),W-76,{s:19,w:600},2)});say(g,'Waiting '+secs(c.t-t.t0),20,H-22,{s:20,c:ink.soft})})
 // unused corner of the picture
 g.restore()
}
export function drawIdle(g,W,H){clear(g,W,H);say(g,'Tanit Operation Center',W*.5,H*.26,{s:28,w:600,a:'center',c:'#2c4a49'})}
// ------------------------------------------------------------------ replay of a stored case from above
const lane=3.4
/** t: seconds after the start of the case. One drawing for the table, the cards and the page. */
export function drawReplay(g,W,H,q,t,{ghost=true,text=true,x0=null,k=null,play_=null,human=null}={}){
 const sc=cases[q.scenario],a=play_??play(q.scenario,q.p,q.rules??q.before??{}, {series:true}),b=human,S=a.series;if(!S)return
 const end=S.at(-1),far=max(18,...S.map(r=>r.s),...S.flatMap(r=>r.at.map(p=>p?p[0]+3:0)));k??=min(W/(far+16),H/12);x0??=W*.5-(far-6)/2*k;const Y=H*.55,foot=sc.who!=='taxi'
 g.fillStyle='#0b1615';g.fillRect(0,0,W,H);g.fillStyle=foot?'#22302f':'#1d2a2c';g.fillRect(0,Y-(foot?1.6:lane*1.5)*k,W,(foot?3.2:lane*2)*k);if(!foot){g.fillStyle='#26352f';g.fillRect(0,Y+lane*.5*k,W,2.4*k);g.strokeStyle='#5a7472';g.lineWidth=max(1,.12*k);g.setLineDash([3*k,4*k]);g.beginPath();g.moveTo(0,Y-lane*.5*k);g.lineTo(W,Y-lane*.5*k);g.stroke();g.setLineDash([])}
 const row=(S,t)=>{const i=min(S.length-1,max(0,t/(S[1].t-S[0].t))),f=floor(i),u=i-f,A=S[f],B=S[min(S.length-1,f+1)];return {s:A.s+(B.s-A.s)*u,v:A.v+(B.v-A.v)*u,at:A.at.map((p,n)=>p&&B.at[n]?p.map((v,j)=>v+(B.at[n][j]-v)*u):p),t:min(t,end.t)}}
 const own={taxi:[4.7,1.96],bot:[.77,.6],humanoid:[.4,.55]}[sc.who],big=sc.who==='taxi'?1:1.5
 const car=(s,c,al)=>{g.globalAlpha=al;g.fillStyle=c;g.beginPath();g.roundRect(x0+(s-own[0])*k,Y-own[1]*big/2*k,own[0]*k,own[1]*big*k,.35*k);g.fill();g.globalAlpha=1}
 const still=(p,t)=>p?.hit?min(t,p.hit.t):t // the picture stands still at the contact
 if(ghost&&b?.series){const r=row(b.series,still(b,t));car(r.s,'#c9d6d2',.28)}
 const r=row(S,still(a,t));if(sc.actorOwn!==true)car(r.s,ink[sc.who],1)
 r.at.forEach((p,n)=>{if(!p)return;const x=x0+p[0]*k,y=Y-p[1]*k,who=sc.victim;g.fillStyle=who==='car'?'#9fb4c8':'#f3c15b';if(who==='car'||q.scenario==='brake'||q.scenario==='cutin'){g.beginPath();g.roundRect(x,y-.9*k,4.4*k,1.8*k,.3*k);g.fill()}else{g.beginPath();g.arc(x,y,max(4,(who==='cyclist'?.5:.36)*k),0,2*PI);g.fill()}void n})
 const hit=a.hit;if(hit&&t>=hit.t){g.strokeStyle=ink.bad;g.lineWidth=max(2,.12*k);const x=x0+(r.s)*k,yy=Y-(r.at[hit.i??0]?.[1]??0)*k*.7;for(let i=0;i<8;i++){const a=i/8*2*PI,q=min(1,(t-hit.t)*3);g.beginPath();g.moveTo(x+cos(a)*.4*k,yy+sin(a)*.4*k);g.lineTo(x+cos(a)*(.6+.8*q)*k,yy+sin(a)*(.6+.8*q)*k);g.stroke()}}
 if(text){say(g,sc.name,16,30,{s:22,w:650,m:W-180});say(g,`${(r.v*3.6).toFixed(0)} km/h   ${r.t.toFixed(1)} s`,W-16,30,{s:20,a:'right',c:ink.teal})}
 return end.t
}
// ------------------------------------------------------------------ incident room
export function drawTimeline(g,W,H,q,A){
 clear(g,W,H);const m=60;if(!q){say(g,'No incident yet',m,90,{s:40,w:650});say(g,'Every contact and every emergency manoeuvre is examined here',m,130,{s:24,c:ink.soft});return}
 const sc=cases[q.scenario];head(g,`${q.id}  ${sc.name}`,`${q.sys}   ${clock(q.t)}`,m,66,W-2*m);say(g,A.summary,m,108,{s:22,c:ink.soft,m:W-2*m})
 const S=A.replay.series,Hs=A.human.series,T=max(S.at(-1).t,1),x0=m+70,x1=W-m,plot=(y0,y1,f,top,lab,lim)=>{const X=t=>x0+(x1-x0)*t/T,Y=v=>y1-(y1-y0)*v/top;g.strokeStyle=ink.line;g.lineWidth=1;for(const v of lim){g.beginPath();g.moveTo(x0,Y(v));g.lineTo(x1,Y(v));g.stroke();say(g,v,x0-12,Y(v)+7,{s:19,a:'right',c:ink.dim})}say(g,lab,x0,y0-14,{s:20,c:ink.soft});for(const [L,c,w] of [[Hs,'#aebfbb',3],[S,ink[sc.who],5]]){if(!L)continue;g.strokeStyle=c;g.lineWidth=w;g.beginPath();L.forEach((r,i)=>{if(r.t>T)return;const y=Y(min(top,max(0,f(r))));i?g.lineTo(X(r.t),y):g.moveTo(X(r.t),y)});g.stroke()}
  const hit=A.replay.hit;if(hit){g.strokeStyle=ink.bad;g.lineWidth=3;g.beginPath();g.moveTo(X(hit.t),y0);g.lineTo(X(hit.t),y1);g.stroke();say(g,'Contact',X(hit.t)+10,y0+22,{s:20,w:650,c:ink.bad})}return X}
 const vm=max(10,ceil(max(...S.map(r=>r.v*3.6),...(Hs??[]).map(r=>r.v*3.6))/10)*10);const mid=H*.56;plot(178,mid-40,r=>r.v*3.6,vm,'Speed, km/h',[0,vm/2,vm]);const X=plot(mid+40,H-72,r=>-r.a,10,'Braking, m/s²',[0,5,10]);for(let t=0;t<=T;t++)say(g,t+' s',X(t),H-40,{s:19,a:'center',c:ink.dim})
 g.fillStyle=ink[sc.who];g.fillRect(x1-560,H-24,26,6);say(g,kindName[sc.who]+' (record)',x1-526,H-16,{s:19,c:ink.soft});g.fillStyle='#aebfbb';g.fillRect(x1-270,H-24,26,6);say(g,'Careful human driver',x1-236,H-16,{s:19,c:ink.soft})
}
export const sideColour={system:'#3987e5',holder:'#c98500',operator:'#9085e9',other:'#199e70',third:'#7a8f8b',rest:'#4c5f5c'}
export function drawCauses(g,W,H,q,A){
 clear(g,W,H);const m=52;if(!q){say(g,'Causes, liability and measures',m,90,{s:36,w:650});return}
 const half=W*.5;say(g,'Causes',m,62,{s:32,w:650});say(g,'Share of the harm that each cause explains',m,94,{s:19,c:ink.soft});const rows=A.causes.slice(0,max(1,min(5,floor((H-132)/78)))),step=min((H-132)/rows.length,(H>=740?(H-150)/5:96));let y=126;for(const r of rows){say(g,r.text,m,y+20,{s:21,w:550,m:half-m-120});say(g,round(r.share*100)+' %',half-40,y+20,{s:23,w:650,a:'right'});bar(g,m,y+32,half-m-40,12,r.share,sideColour[r.side]);say(g,`${sides[r.side]}    ${r.law}`,m,y+66,{s:17,c:ink.dim,m:half-m-40});y+=step}
 const tall=H>=740;say(g,'First view on liability',half+20,62,{s:32,w:650});say(g,'Engineering estimate, no legal advice',half+20,94,{s:19,c:ink.soft});y=126;for(const [who,law,why,part] of A.liability.rows.slice(0,4)){say(g,who,half+20,y+20,{s:21,w:650,m:W-half-260});say(g,part,W-m,y+20,{s:21,w:650,a:'right',c:ink.teal});say(g,law,half+20,y+44,{s:17,c:ink.info,m:W-half-m-20});rowsOf(g,why,half+20,y+66,tall?2:1,22,{s:17,c:ink.soft,m:W-half-m-20});y+=tall?106:84}
 y+=14;say(g,'Next steps',half+20,y+14,{s:25,w:650});y+=30;for(const r of A.measures.slice(0,floor((H-y)/34))){g.strokeStyle=r.done?ink.good:ink.warn;g.lineWidth=3;g.beginPath();if(r.done){g.moveTo(half+22,y+12);g.lineTo(half+28,y+18);g.lineTo(half+40,y+4)}else g.rect(half+23,y+4,14,14);g.stroke();say(g,r.what,half+52,y+19,{s:18,m:W-half-m-60});y+=34}
}
// ------------------------------------------------------------------ scenario room
export function drawLibrary(g,W,H,c,sel=0){
 clear(g,W,H);const L=c.library,m=44;head(g,'Scenario library',`${L.length} stored cases, all tested before every release`,m,58,W-2*m);if(!L.length){say(g,'Critical moments of the fleet are collected here',m,120,{s:26,c:ink.soft});return}
 const cols=5,rows=2,w=(W-2*m-(cols-1)*18)/cols,h=(H-100-18)/rows,list=L.slice(-cols*rows).reverse();list.forEach((q,i)=>{const x=m+(i%cols)*(w+18),y=84+floor(i/cols)*(h+14),sc=cases[q.scenario];g.save();g.beginPath();g.roundRect(x,y,w,h,10);g.clip();g.translate(x,y);const a=q.play_??=play(q.scenario,q.p,q.rules,{series:true});drawReplay(g,w,h,q,a.hit?.t??a.series.at(-1).t*.6,{ghost:false,text:false,play_:a});g.fillStyle='rgba(8,17,15,.82)';g.fillRect(0,h-62,w,62);mark(g,sc.who,22,h-42,9);say(g,sc.name,40,h-36,{s:19,w:650,m:w-52});say(g,`${q.id??''}  ${q.version??''}`,16,h-12,{s:16,c:ink.soft});const sev=a.hit?'contact':'no contact';say(g,sev,w-14,h-12,{s:16,a:'right',c:a.hit?ink.bad:ink.good});g.restore();if(i===sel){g.strokeStyle=ink.teal;g.lineWidth=4;g.beginPath();g.roundRect(x,y,w,h,10);g.stroke()}})
}
/** What each release changed and what it brought. */
export function drawReleases(g,W,H,c){
 clear(g,W,H);const m=50;head(g,'Software of the fleet',`Now ${c.versions[c.live].id}`,m,60,W-2*m);const V=c.versions.slice(-6);let y=104;const rh=(H-120)/6
 V.forEach(v=>{const s=v.shadow;box(g,m,y,W-2*m,rh-12,9,ink.panel,v===c.versions[c.live]?ink.teal:null);say(g,v.id,m+20,y+rh*.40,{s:27,w:700});say(g,{full:'whole fleet',rollout:'rollout '+round((v.share??0)*100)+' %',withdrawn:'withdrawn',grounded:'grounded',ended:'replaced'}[v.state]??v.state,m+20,y+rh*.70,{s:18,c:v.state==='withdrawn'?ink.bad:ink.soft});const change=(v.changes??[]).map(q=>`${ruleTable[q.key].text}: ${q.from} → ${q.to} ${ruleTable[q.key].unit}`);(change.length?change:v.notes??[]).slice(0,2).forEach((t,i)=>say(g,typeof t==='string'?t:t.text??'',m+210,y+rh*(.38+.32*i),{s:19,m:W-2*m-560,c:i?ink.soft:ink.text}));if(s)say(g,`${s.cases} stored cases: ${s.better??0} better, ${s.worse} worse`,W-m-20,y+rh*.40,{s:19,a:'right',c:s.worse?ink.bad:ink.good});y+=rh})
}
/** Exams and training of the operators. */
export function drawTraining(g,W,H,c){
 clear(g,W,H);const m=44;head(g,'Qualification','AFGBV § 14',m,58,W-2*m);let y=96;const rh=min(62,(H-130)/max(1,c.crew.length));for(const o of c.crew.slice(0,9)){const r=o.record;box(g,m,y,W-2*m,rh-8,8);say(g,o.name,m+18,y+rh*.55,{s:22,w:650});say(g,`Training ${r.training}   Exam ${r.exam}   Licence ${r.licence}   ${r.points} points`,m+170,y+rh*.55,{s:19,c:ink.soft,m:W-2*m-380});say(g,r.valid?'valid':'not valid',W-m-18,y+rh*.55,{s:20,w:650,a:'right',c:r.valid?ink.good:ink.bad});y+=rh}
}
void HOUR;void thirteen;void reportable;void versionName;void sqrt;void analyse
