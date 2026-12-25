// The displays on the walls of hall 3, the integration hall: the mission with one robot live, every robot, new skills without forgetting (measured), learning curves, the network with its new nodes, numbers.
// Placement and refresh are those of hall 1 (gym-board.js).
import {Dashboards,text,box,ground,ink,clamp,clock} from './gym-board.js'
import {skills,runs} from './charge-log.js'
import {mission,missionOf,doing,service,serviceOf,stages,stageOf,OBS,ACT} from './rig-core.js'
import {chargeWords,chargeState} from './charge-stations.js'
const {PI,min,max,abs,sin,cos,round,floor,sqrt}=Math
const soft='#93a4ac',mid='#c9d6d9',mint='#57e0bd',blue='#7fb4ff',amber='#f2b04c',red='#ff6f61',green='#4ade80',grid='rgba(255,255,255,.10)'
const int=n=>round(n).toLocaleString('en-US'),big=n=>n>=1e6?(n/1e6).toFixed(n>=1e7?1:2)+' million':int(n),spoken=s=>s<100?round(s)+' s':(s/60).toFixed(s<600?1:0)+' min',pc=v=>v==null?'–':v.toFixed(v>99.95||v<.05?0:1)+' %'
const states={run:['Learning now',mint],boot:['Getting ready',amber],stop:['Pausing',amber],paused:['Training paused',amber]},shownAs={trained:['All skills',mint],half:['Trip and plug in',amber],beginner:['Trip only',blue],own:['Own policy',mint],library:['Policy from the library',mint]}
const status=d=>states[d.state]??shownAs[d.shown]??shownAs.trained
export function look(d){
 const r=d.robots,o={n:r?.n??0,at:Array(6).fill(0),fallen:0,done:Array(5).fill(0),falls:0,m:new Float32Array(r?.n??0)};if(!r)return o
 for(let i=0;i<r.n;i++){const q=r.info(i),m=q[13]>.5?-1:missionOf(q);o.m[i]=m;if(m<0)o.fallen++;else o.at[min(5,floor(m))]++;[20,22,21,41,42].forEach((k,j)=>o.done[j]+=q[k]);o.falls+=q[23]}
 return o
}
const chip=(g,d)=>{const [s,c]=status(d);g.font='600 36px "Segoe UI Variable Display","Segoe UI",Arial';const w=g.measureText(s).width;box(g,1540-w-86,58,w+86,58,29,'rgba(255,255,255,.07)');g.fillStyle=c;g.beginPath();g.arc(1540-w-52,87,10+(d.state==='run'?3*sin(d.now*.006):0),0,7);g.fill();text(g,s,1512,100,36,{a:'right'})}
// ---------------------------------------------------------------- the mission, with one robot live
const icon=[(g,s)=>{g.strokeRect(-s*.5,-s*.75,s,s*1.5);g.beginPath();g.moveTo(-s*1.3,0);g.lineTo(-s*.05,0);g.moveTo(-s*.4,-s*.35);g.lineTo(-s*.05,0);g.lineTo(-s*.4,s*.35);g.stroke()},(g,s)=>{g.beginPath();g.arc(0,0,s*.85,0,7);g.moveTo(-s*.85,0);g.lineTo(s*.85,0);g.moveTo(0,0);g.lineTo(0,s*.85);g.stroke()},(g,s)=>{g.strokeRect(-s*.5,-s*.75,s,s*1.5);g.beginPath();g.moveTo(.05*s,0);g.lineTo(s*1.3,0);g.moveTo(s*.95,-s*.35);g.lineTo(s*1.3,0);g.lineTo(s*.95,s*.35);g.stroke()},(g,s)=>{g.beginPath();g.moveTo(-s*.45,-s*.9);g.lineTo(-s*.45,-s*.35);g.moveTo(s*.45,-s*.9);g.lineTo(s*.45,-s*.35);g.moveTo(-s*.75,-s*.35);g.lineTo(s*.75,-s*.35);g.lineTo(s*.75,s*.05);g.arc(0,s*.05,s*.75,0,PI);g.closePath();g.moveTo(0,s*.8);g.lineTo(0,s*1.2);g.stroke()},(g,s)=>{g.beginPath();g.moveTo(s*.2,-s);g.lineTo(-s*.5,s*.15);g.lineTo(0,s*.15);g.lineTo(-s*.2,s);g.lineTo(s*.5,-s*.15);g.lineTo(0,-s*.15);g.closePath();g.stroke()},(g,s)=>{g.beginPath();g.moveTo(-s*.75,0);g.lineTo(-s*.15,s*.6);g.lineTo(s*.8,-s*.6);g.stroke()}]
function battery(g,x,y,w,h,v,on,now){g.strokeStyle='#4a5a61';g.lineWidth=8;g.beginPath();g.roundRect(x,y,w,h,h*.2);g.stroke();box(g,x+w+10,y+h*.3,h*.13,h*.4,6,'#4a5a61');const f=max(h*.12,(w-28)*v);box(g,x+14,y+14,f,h-28,h*.12,v>=.999?green:'#2fbf71');if(on&&v<1){const q=(now*.0007)%1;g.save();g.beginPath();g.roundRect(x+14,y+14,f,h-28,h*.12);g.clip();const s=g.createLinearGradient(x+f*q-60,0,x+f*q+60,0);s.addColorStop(0,'rgba(255,255,255,0)');s.addColorStop(.5,'rgba(255,255,255,.45)');s.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=s;g.fillRect(x+14,y+14,f,h-28);g.restore()}}
function task(g,d,o){
 ground(g,'One mission, one policy');chip(g,d);const r=d.robots,i=d.focus;if(!r||i==null)return
 const q=r.info(i),fell=q[13]>.5,m=missionOf(q),k=min(5,floor(m)),tone=fell?red:mint
 text(g,'Robot '+String(i+1).padStart(3,'0'),62,212,40,{c:soft,w:560});text(g,doing(q),60,320,110,{w:650,c:fell?'#ffb0a6':ink,fit:1480})
 // the six steps of the mission
 for(let s=0;s<6;s++){const x=60+s*250,done=s<k,now=s===k;box(g,x,384,230,214,24,now?'rgba(87,224,189,.16)':'rgba(255,255,255,.045)');if(now){g.strokeStyle=tone;g.lineWidth=5;g.globalAlpha=.6+.4*sin(d.now*.005);g.beginPath();g.roundRect(x,384,230,214,24);g.stroke();g.globalAlpha=1}
  g.save();g.translate(x+115,456);g.strokeStyle=done?mint:now?'#fff':'#6d8088';g.lineWidth=7;g.lineCap=g.lineJoin='round';icon[s](g,32);g.restore();text(g,mission[s],x+115,546,38,{a:'center',w:600,c:now?ink:done?mid:soft,fit:210});box(g,x+22,568,186,12,6,'rgba(255,255,255,.10)');const f=done?1:now?m-k:0;if(f>.02)box(g,x+22,568,max(12,186*f),12,6,done?mint:tone)}
 // battery and what the station says
 text(g,'Battery',62,692,38,{c:soft,w:500});battery(g,64,724,520,150,q[35],q[33]>.5&&q[36]<.5,d.now);text(g,round(q[35]*100)+' %',640,842,132,{w:640});text(g,chargeWords[chargeState(q)],62,938,42,{c:mid,w:560,fit:860})
 ;[['Plug',q[32]>1.5?q[33]>.5?'locked in the car':'in the socket':q[32]>.5?'in the station':'in the hand'],['Flap',max(0,round(q[24]*57.2958))+'°'],['Door',max(0,round(q[3]*57.2958))+'°'],['Hand on the plug',round(q[37])+' N'],['Motors',round(q[15])+' W']].forEach(([n,v],j)=>{const y=690+j*62;text(g,n,1010,y,36,{c:soft,w:500});text(g,v,1540,y,40,{a:'right',w:620,fit:330})})
}
// ---------------------------------------------------------------- new skills, and what happens to the old ones
function learn(g,d){
 ground(g,'New skills, nothing forgotten');const S=skills;if(!S){text(g,'Measured after the training',60,300,44,{c:soft,w:500});return}
 text(g,'Tries that succeed, from the very start, '+int(S.tries)+' tries for each number',60,196,38,{c:soft,w:500,fit:1480});const x0=520,cw=204,y0=300
 S.names.forEach((n,j)=>text(g,n,x0+j*cw+cw/2,y0-34,34,{a:'center',c:mid,w:560,fit:cw-16}))
 S.stages.forEach((s,i)=>{const y=y0+i*132;text(g,s.name,60,y+52,40,{w:600,fit:430});text(g,s.note,60,y+94,30,{c:soft,w:500,fit:430});s.values.forEach((v,j)=>{const x=x0+j*cw,isNew=s.fresh===j;box(g,x+6,y,cw-12,112,18,v==null?'rgba(255,255,255,.025)':isNew?'rgba(87,224,189,.30)':`rgba(87,224,189,${.05+.10*v/100})`);if(isNew){g.strokeStyle=mint;g.lineWidth=4;g.beginPath();g.roundRect(x+6,y,cw-12,112,18);g.stroke()}text(g,v==null?'not yet':pc(v),x+cw/2,y+(v==null?68:72),v==null?28:46,{a:'center',w:v==null?500:640,c:v==null?'#61727a':ink})})})
 const y=y0+S.stages.length*132+58;text(g,'"Plug in", learned in three ways',60,y,44,{w:620});text(g,'old skills now',870,y,30,{c:soft,w:500,a:'right'});text(g,'the weakest of them',1190,y,30,{c:soft,w:500,a:'right'});text(g,'new skill, 60 M steps',1540,y,30,{c:soft,w:500,a:'right'})
 S.ways.forEach((w,i)=>{const q=y+64+i*62;text(g,w.name,62,q,37,{c:i?mid:ink,w:i?500:620,fit:560});[[w.old,870],[w.worst,1190],[w.fresh,1540]].forEach(([v,x])=>text(g,pc(v),x,q,42,{a:'right',w:620,c:v==null?soft:x<1500&&v<80?'#ff9d92':ink}))})
}
// ---------------------------------------------------------------- learning curves of the shown policy, or of the training in the browser
function curve(g,d){
 const own=d.state!=='idle'||d.shown==='own',R=d.shown==='beginner'||d.shown==='half'?runs[0]:runs.at(-1),L=own?d.log.map(q=>[q.s,q.rate*100,100-q.fail]):R?.curve??[],end=L.at(-1)?.[0]??60,x=150,y=300,w=1390,h=470,names=own?['Speed of the plan','Tries without a fall']:R?.names??[],col=[mint,blue];ground(g,own?'Your training':'How fast a new skill is learned');text(g,own?d.name:R?.title??'',60,196,54,{w:620,fit:1480})
 names.forEach((n,i)=>{const q=60+i*520;box(g,q,232,40,14,7,col[i]);text(g,n,q+56,250,36,{c:mid,w:560})});g.lineWidth=2;for(const v of [0,25,50,75,100]){const q=y+h*(1-v/100);g.strokeStyle=grid;g.beginPath();g.moveTo(x,q);g.lineTo(x+w,q);g.stroke();text(g,v+' %',x-14,q+12,34,{c:soft,w:500,a:'right'})}
 if(L.length<2){text(g,'The curve starts with the training',x+w/2,y+h/2,42,{c:soft,w:500,a:'center'});return}
 const X=s=>x+w*s/end,Y=v=>y+h*(1-clamp(v,0,100)/100);names.forEach((_,i)=>{g.beginPath();L.forEach((q,j)=>j?g.lineTo(X(q[0]),Y(q[i+1])):g.moveTo(X(q[0]),Y(q[i+1])));g.lineJoin='round';g.strokeStyle=col[i];g.lineWidth=7;g.stroke();const p=L.at(-1);g.fillStyle=col[i];g.beginPath();g.arc(X(p[0]),Y(p[i+1]),11,0,7);g.fill()})
 for(const k of [0,.25,.5,.75,1])text(g,k?spoken(end*k):'0',x+w*k,820,34,{c:soft,w:500,a:k===1?'right':k?'center':'left'});if(!own&&R)text(g,R.note,62,920,38,{c:soft,w:500,fit:1480})
}
// ---------------------------------------------------------------- every robot now
function robots(g,d,o){
 ground(g,'Every robot now');const r=d.robots;if(!r)return;const w=880,h=720,c=max(1,round(sqrt(r.n*w/h))),rows=Math.ceil(r.n/c),X=60,Y=168,sx=w/c,sy=h/rows,gap=min(sx,sy)*.12,tw=sx-gap,th=sy-gap,large=min(tw,th)>62,col=[mint,'#ffffff',mint,blue,green,blue]
 for(let i=0;i<r.n;i++){const m=o.m[i],x=X+(i%c)*sx,y=Y+floor(i/c)*sy,rr=min(tw,th)*.14,v=m<0?1:clamp(m/6,.03,1);box(g,x,y,tw,th,rr,'rgba(255,255,255,.06)');g.save();g.beginPath();g.roundRect(x,y,tw,th,rr);g.clip();g.globalAlpha=.82;g.fillStyle=m<0?red:col[min(5,floor(m))];g.fillRect(x,y+th*(1-v),tw,th*v);g.restore();if(large)text(g,String(i+1),x+tw/2,y+th/2+min(tw,th)*.13,min(tw,th)*.36,{a:'center',w:620,c:v>.55?'#06120f':mid});if(i===d.focus){g.strokeStyle='#fff';g.lineWidth=6;g.beginPath();g.roundRect(x-4,y-4,tw+8,th+8,rr);g.stroke()}}
 ;[[mint,'door and seat'],['#fff','driving'],[blue,'plug and flap'],[green,'charging'],[red,'fallen']].forEach(([c,n],i)=>{box(g,60+i*186,925,22,22,7,c);text(g,n,90+i*186,945,28,{c:soft,w:500,fit:150})})
 const x=1010;text(g,int(o.done[4]),x,262,140,{w:640,fit:300});text(g,o.done[4]===1?'car charged and put in order':'cars charged and put in order',x+4,316,34,{c:mid,fit:520});text(g,int(o.falls)+(o.falls===1?' fall':' falls')+' since the start',x+4,362,34,{c:soft,w:500})
 const top=max(1,...o.at);mission.forEach((n,i)=>{const y=450+i*78;text(g,n,x+4,y,38,{c:mid,w:500,fit:230});box(g,x+240,y-24,230,20,10,'rgba(255,255,255,.08)');if(o.at[i])box(g,x+240,y-24,max(20,230*o.at[i]/top),20,10,col[i]);text(g,int(o.at[i]),1540,y,40,{a:'right'})})
}
// ---------------------------------------------------------------- the network: old nodes and the new ones of each skill, strongest links from the real weights
const drawn=new WeakMap()
function parts(p){
 if(!p?.params||!p.h1)return null;let r=drawn.get(p);if(r)return r;const c=p.cols??{at1:[p.h1],at2:[p.h2],gate:[]},I=OBS,a=p.h1,b=p.h2,w=p.params,o2=I*a+a,o3=o2+a*b+b,W=[(i,j)=>w[j*I+i],(i,j)=>w[o2+j*a+i],(i,j)=>w[o3+j*b+i]],sum=(n,f)=>{let s=0;for(let i=0;i<n;i++)s+=f(i)**2;return s},top=(from,to,n,f)=>Array.from({length:to-from},(_,i)=>from+i).sort((x,y)=>f(y)-f(x)).slice(0,n).sort((x,y)=>x-y),K=c.at1.length,num=K>1?[9,5,5,4,3,3]:[16]
 const A=[],B=[],ka=[],kb=[];for(let k=0;k<K;k++){for(const j of top(k?c.at1[k-1]:0,c.at1[k],num[k]??3,j=>sum(I,i=>W[0](i,j))*sum(b,q=>W[1](j,q)))){A.push(j);ka.push(k)}for(const j of top(k?c.at2[k-1]:0,c.at2[k],num[k]??3,j=>sum(a,i=>W[1](i,j))*sum(ACT,q=>W[2](j,q)))){B.push(j);kb.push(k)}}
 const In=[[0,9,3],[9,125,4],[156,180,3],[180,238,4],...(I>238?[[239,I,4]]:[])].flatMap(([f,t,n])=>top(f,t,n,i=>sum(a,j=>W[0](i,j)))),ki=In.map(i=>i>=238?1:0),Out=top(0,ACT,14,k=>sum(b,j=>W[2](j,k))),nodes=[In,A,B,Out],kind=[ki,ka,kb,Out.map(()=>0)]
 const links=W.map((f,q)=>{const l=[];nodes[q].forEach((i,y0)=>nodes[q+1].forEach((j,y1)=>l.push([y0,y1,abs(f(i,j)),q===2?kind[2][y0]:kind[q+1][y1]])));const m=[];for(let k=0;k<K;k++){const s=l.filter(v=>v[3]===k).sort((x,y)=>y[2]-x[2]),t=s[0]?.[2]||1;s.forEach((v,n)=>m.push([v[0],v[1],v[2]/t,k,n<(K>1?6:13)]))}return m});r={nodes,links,kind,K,c};drawn.set(p,r);return r
}
const tones=[mint,amber,blue,'#d08cff','#ff9d92'],rgba=(h,a)=>`rgba(${parseInt(h.slice(1,3),16)},${parseInt(h.slice(3,5),16)},${parseInt(h.slice(5,7),16)},${a})`
function policy(g,d){
 const net=parts(d.policy);ground(g,'One network that grows');if(!net)return;const x=[330,660,960,1250],f=(d.now*.00045)%1,ys=(n,i)=>196+(i+.5)*(560/n);text(g,net.K>1?'New skills get new nodes. They read the old ones; no old node reads them':'The strongest nodes and links of the policy that works now',96,156,34,{c:soft,w:500,fit:1440})
 for(let c=0;c<3;c++){const na=net.nodes[c].length,nb=net.nodes[c+1].length;for(const [i,j,v,k,hot] of [...net.links[c]].reverse()){if(v<.15)continue;g.strokeStyle=rgba(tones[k],hot?.35+.5*v:.03+.12*v);g.lineWidth=hot?2+2*v:1.3;g.beginPath();g.moveTo(x[c],ys(na,i));g.lineTo(x[c+1],ys(nb,j));g.stroke();if(hot){const p=(f*3-c+3)%3;if(p<1){g.fillStyle='#fff';g.beginPath();g.arc(x[c]+(x[c+1]-x[c])*p,ys(na,i)+(ys(nb,j)-ys(na,i))*p,5,0,7);g.fill()}}}}
 net.nodes.forEach((l,c)=>l.forEach((_,i)=>{const k=net.kind[c][i];g.fillStyle='#0b171d';g.strokeStyle=c===3?'#c9d6d9':tones[k];g.lineWidth=5;g.beginPath();g.arc(x[c],ys(l.length,i),12,0,7);g.fill();g.stroke()}))
 ;[['9','balance'],['116','joints, plan'],['113','door, wheel'],...(OBS>238?[['32','plug, flap, battery']]:[])].forEach(([v,n],i)=>{text(g,v,60,262+i*138,60,{w:640,c:i===3?amber:ink});text(g,n,60,302+i*138,29,{c:soft,w:500,fit:230})});text(g,String(ACT),1310,430,100,{w:640});['29 joints and','the grip of','both hands'].forEach((s,i)=>text(g,s,1312,482+i*38,33,{c:soft,w:500}))
 const c=net.c,names=['Door, seat, driving','Plug in','Finish charging','Skill 3','Skill 4'];c.at1.forEach((v,k)=>{const n1=v-(k?c.at1[k-1]:0),n2=c.at2[k]-(k?c.at2[k-1]:0),q=60+k*500;box(g,q,806,480,150,22,'rgba(255,255,255,.045)');box(g,q+24,830,9,100,4,tones[k]);text(g,names[k],q+54,866,40,{w:620,fit:400});text(g,n1+' + '+n2+' nodes'+(k?k<c.at1.length-1||d.state!=='run'?', frozen now':', learning':net.K>1?', frozen':''),q+54,918,32,{c:soft,w:500,fit:400})})
}
// ---------------------------------------------------------------- numbers
function numbers(g,d){
 const own=d.state!=='idle'&&d.steps>0,R=own?null:runs.at(-1),t=own?{seconds:d.seconds,speed:d.speed,steps:d.steps,robots:d.learn,memory:d.bytes/1048576}:R??{};ground(g,own?'Your training in numbers':'How the last skill was trained');const [a,b]=t.seconds>0?clock(t.seconds):['–','']
 const tile=(i,label,v,u,sub)=>{const x=60+(i%2)*750,y=150+floor(i/2)*268;box(g,x,y,730,248,26,'rgba(255,255,255,.045)');text(g,label,x+36,y+60,38,{c:mid});const l=text(g,v,x+34,y+166,118,{w:640,fit:470});text(g,u,x+34+l+18,y+166,46,{c:soft,w:560,fit:730-l-90});text(g,sub,x+36,y+218,34,{c:soft,w:500,fit:660})}
 tile(0,'Time to train',a,b,own?'in the browser':'on this computer, on top of the old skills');tile(1,'Speed of the training',t.speed?int(t.speed/1000)+',000':'–','steps per second','physics and learning together');tile(2,'Practice',t.steps?int(t.steps*.02/3600):'–','hours',t.steps?big(t.steps)+' decisions':'');tile(3,'Robots that learn together',t.robots?int(t.robots):'–','','each one with car, station and physics');tile(4,'New weights',R?.fresh?int(R.fresh/1000)+',000':'–','','all older weights stay as they are');tile(5,'Change of the old skills','0','%','the old part gives the same commands, digit for digit')
}
function header(g,d,o){g.fillStyle='#060c10';g.fillRect(0,0,3200,120);const a=text(g,'Tanit',40,88,84,{w:680}),b=text(g,'RL',44+a,88,84,{c:mint,w:680});text(g,'Gym',50+a+b,88,84,{w:680});const [s,c]=status(d);g.fillStyle=c;g.beginPath();g.arc(760,60,16+(d.state==='run'?4*sin(d.now*.006):0),0,7);g.fill();text(g,s,800,80,58,{w:600});text(g,'Get in, drive, get out, charge',1500,80,58,{c:mid,w:560});text(g,int(d.robots?.n??0)+' robots in this hall',3160,80,58,{c:mid,w:560,a:'right'})}
const kinds={task:[task,70],learn:[learn,900],curve:[curve,700],numbers:[numbers,500],robots:[robots,220],policy:[policy,130],header:[header,500]}
export class ChargeBoards extends Dashboards{
 constructor(o){super({...o,set:{kinds,order:['robots','learn','policy','task','curve','numbers'],end:['task','learn','policy','robots'],look,focus:(k,d)=>{const n=d.robots?.n;if(!n)return null;let best=0,b=-1;for(let j=0;j<n;j++){const i=(k*7+j)%n,q=d.robots.info(i);if(q[13]>.5)continue;const v=(q[6]>1.5?2:0)+((i*13+k*5)%7)/7;if(v>b){b=v;best=i}}return best}}})}
}
