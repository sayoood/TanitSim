// The displays on the walls of halls 2 and 3: the task with one robot live, learning curves, numbers of the training, every robot,
// how plan and policy work together, the policy. Placement and refresh are those of hall 1 (gym-board.js).
import {Dashboards,text,box,ground,ink,clamp,clock} from './gym-board.js'
import {trained} from './rig-log.js'
import {stages,stageOf} from './rig-core.js'
const {PI,min,max,abs,sin,cos,round,floor,sqrt}=Math
const soft='#93a4ac',mid='#c9d6d9',mint='#57e0bd',blue='#7fb4ff',amber='#f2b04c',red='#ff6f61',grid='rgba(255,255,255,.10)'
const int=n=>round(n).toLocaleString('en-US'),big=n=>n>=1e6?(n/1e6).toFixed(n>=1e7?1:2)+' million':int(n),spoken=s=>s<100?round(s)+' s':(s/60).toFixed(s<600?1:0)+' min'
const states={run:['Learning now',mint],boot:['Getting ready',amber],stop:['Pausing',amber],paused:['Training paused',amber]},shownAs={trained:['Trained policy',mint],half:['Half trained',amber],beginner:['First tries',red],own:['Own policy',mint],library:['Policy from the library',mint]}
// size of public/rig-engine.wasm, checked by tests/rig-board114.test.mjs
export const ENGINE_KB=128
// in hall 3 the state before the copy is the door expert: it gets in and out, but never learned to drive
const status=d=>states[d.state]??(d.hall===3&&d.shown==='half'?['Knows only the door',amber]:shownAs[d.shown])??shownAs.trained
export function look(d){
 const r=d.robots,o={n:r?.n??0,at:Array(stages.length+2).fill(0),fallen:0,done:[0,0,0],falls:0,kind:new Int8Array(r?.n??0)};if(!r)return o
 for(let i=0;i<r.n;i++){const q=r.info(i),k=q[13]>.5?-1:abs(q[6])<.5?9:q[6]>0?stageOf(q[5]):10+stageOf(q[5]);o.kind[i]=k;if(k<0)o.fallen++;else if(k===9)o.at[9]++;else o.at[k%10]++;o.done[0]+=q[20];o.done[1]+=q[21];o.done[2]+=q[22];o.falls+=q[23]}
 return o
}
function training(d){
 const live=d.state!=='idle'&&d.steps>0,steady=['Speed of the plan','Tries without a fall'],f=trained[d.hall];if(live||d.shown==='own')return {own:true,title:'Progress of your training',head:'Training in numbers',names:steady,line:d.log.map(q=>[q.s,q.rate*100,100-q.fail,q.fail]),seconds:d.seconds,steps:d.steps,speed:d.speed,robots:d.learn,memory:d.bytes/1048576,where:'in the browser',until:Infinity}
 if(d.shown==='library'){const e=d.entry?.run;return {title:'Progress of this training',head:'How this policy was trained',names:steady,line:e?.curve??[],until:Infinity,...e,after:e?.after,where:'on one processor'}}
 const until=f.stages?.[d.shown]??f.seconds;return {title:'Whole task done without help',head:'How this policy was trained',names:f.series??['Gets in','Gets out'],line:f.curve,until,seconds:until,steps:f.steps*until/f.seconds,speed:f.speed,robots:f.robots,memory:f.memory,where:'on one processor',after:f.after}
}
const chip=(g,d)=>{const [s,c]=status(d);g.font='600 36px "Segoe UI Variable Display","Segoe UI",Arial';const w=g.measureText(s).width;box(g,1540-w-86,58,w+86,58,29,'rgba(255,255,255,.07)');g.fillStyle=c;g.beginPath();g.arc(1540-w-52,87,10+(d.state==='run'?3*sin(d.now*.006):0),0,7);g.fill();text(g,s,1512,100,36,{a:'right'})}
// ---------------------------------------------------------------- the task, with one robot live
function task(g,d,o){
 ground(g,'What they learn');chip(g,d);text(g,d.name,60,238,112,{w:650,fit:1480});text(g,d.note,62,304,42,{c:soft,w:500,fit:1480});const r=d.robots,i=d.focus;if(!r||i==null)return
 const q=r.info(i),fell=q[13]>.5,drive=abs(q[6])<.5,out=q[6]<0,k=stageOf(q[5]),tone=fell?red:q[14]>.05?'#fff':mint,word=fell?'Fell down, tries again':q[14]>.05?'Done':drive?'Drives':stages[k][out?3:2]
 text(g,'Robot '+String(i+1).padStart(3,'0'),62,410,40,{c:soft,w:560});text(g,word,60,500,86,{w:640,c:fell?'#ffb0a6':ink,fit:960})
 // the nine steps of the task
 for(let s=0;s<stages.length;s++){const m=out?stages.length-1-s:s,x=60+s*108,done=drive||(out?m>k:m<k),now=!drive&&m===k&&!fell;box(g,x,560,96,26,13,done?mint:now?tone:'rgba(255,255,255,.10)');if(now){g.globalAlpha=.25+.2*sin(d.now*.006);box(g,x-5,555,106,36,18,tone);g.globalAlpha=1}}
 text(g,drive?'on the road':(out?'leaving':'entering')+', step '+(out?stages.length-k:k+1)+' of '+stages.length,62,640,38,{c:soft,w:500})
 // door from above
 const cx=1230,cy=735,L=300,a=q[3];g.lineCap='round';g.strokeStyle='#33454d';g.lineWidth=26;g.beginPath();g.moveTo(cx,cy);g.lineTo(cx,cy-60);g.moveTo(cx-L-6,cy);g.lineTo(cx-L-90,cy);g.stroke();g.fillStyle='rgba(87,224,189,.13)';g.beginPath();g.moveTo(cx,cy);g.arc(cx,cy,L,PI,PI-a,true);g.closePath();g.fill();g.setLineDash([4,18]);g.strokeStyle='rgba(255,255,255,.3)';g.lineWidth=5;g.beginPath();g.arc(cx,cy,L,PI,PI-1.187,true);g.stroke();g.setLineDash([])
 g.strokeStyle=tone;g.lineWidth=30;g.beginPath();g.moveTo(cx,cy);g.lineTo(cx-L*cos(a),cy+L*sin(a));g.stroke();g.fillStyle='#fff';g.beginPath();g.arc(cx,cy,13,0,7);g.fill();text(g,round(max(0,a*57.2958))+'°',1540,640,104,{w:640,a:'right'});text(g,q[12]>.5?'Door locked':'Door open',1540,692,38,{c:soft,w:500,a:'right'});text(g,'Door from above',1540,960,34,{c:soft,w:500,a:'right'})
 ;[['Left hand',q[8],60,' N'],['Feet',q[10],400,' N'],['Seat',q[11],400,' N'],['Motors',q[15],600,' W']].forEach(([n,v,top,u],j)=>{const y=728+j*62;text(g,n,62,y,36,{c:mid,w:500});box(g,250,y-22,480,18,9,'rgba(255,255,255,.09)');box(g,250,y-22,max(18,480*clamp(v/top,0,1)),18,9,mint);text(g,int(v)+u,880,y,38,{a:'right',w:600})})
}
// ---------------------------------------------------------------- learning curves
function curve(g,d,o){
 ground(g,'How fast they learn');const t=training(d),L=t.line,end=L.at(-1)?.[0]??60,x=150,y=300,w=1390,h=440,names=t.names,col=[mint,blue]
 text(g,t.title,60,196,62,{w:620,fit:1100})
 names.forEach((n,i)=>{const q=60+i*430;box(g,q,232,40,14,7,col[i]);text(g,n,q+56,250,36,{c:mid,w:560})})
 g.lineWidth=2;for(const v of [0,25,50,75,100]){const q=y+h*(1-v/100);g.strokeStyle=grid;g.beginPath();g.moveTo(x,q);g.lineTo(x+w,q);g.stroke();text(g,v+' %',x-14,q+12,34,{c:soft,w:500,a:'right'})}
 if(L.length<2){text(g,'The curve starts with the training',x+w/2,y+h/2,42,{c:soft,w:500,a:'center'});return}
 const X=s=>x+w*s/end,Y=v=>y+h*(1-clamp(v,0,100)/100)
 for(const i of names.length>1?[1,0]:[0]){const path=p=>{g.beginPath();p.forEach((q,j)=>j?g.lineTo(X(q[0]),Y(q[i+1])):g.moveTo(X(q[0]),Y(q[i+1])))},done=L.filter(q=>q[0]<=t.until+.01);g.lineJoin='round';if(done.length<L.length){path(L);g.strokeStyle='rgba(255,255,255,.20)';g.lineWidth=4;g.stroke()}if(done.length>1){path(done);g.strokeStyle=col[i];g.lineWidth=7;g.stroke()}const p=done.at(-1);if(p){g.fillStyle=col[i];g.beginPath();g.arc(X(p[0]),Y(p[i+1]),11,0,7);g.fill();g.strokeStyle='#081116';g.lineWidth=3;g.stroke()}}
 for(const k of [0,.25,.5,.75,1])text(g,k?spoken(end*k):'0',x+w*k,788,34,{c:soft,w:500,a:k===1?'right':k?'center':'left'})
 const last=L.filter(q=>q[0]<=t.until+.01).at(-1)??L[0];[...names.map((n,i)=>[n,last[i+1],col[i]]),['Falls',last[3],red]].forEach(([n,v,c],i)=>{const q=60+i*500;box(g,q,836,470,130,22,'rgba(255,255,255,.045)');box(g,q+26,862,8,78,4,c);text(g,v.toFixed(v>99.5||v<.05?0:1)+' %',q+56,922,76,{w:640});text(g,n,q+450,884,30,{c:soft,w:500,a:'right',fit:190})})
}
// ---------------------------------------------------------------- numbers of the training
function numbers(g,d){
 const t=training(d);ground(g,t.head);const [a,b]=t.seconds>0?clock(t.seconds):['–',''],hit=t.own||t.after||d.shown==='library'?null:t.line.find(q=>q[1]>50&&(q[2]??100)>50)?.[0]
 const tile=(i,label,v,u,sub)=>{const x=60+(i%2)*750,y=150+floor(i/2)*268;box(g,x,y,730,248,26,'rgba(255,255,255,.045)');text(g,label,x+36,y+60,38,{c:mid});const l=text(g,v,x+34,y+166,118,{w:640,fit:470});text(g,u,x+34+l+18,y+166,46,{c:soft,w:560,fit:730-l-90});text(g,sub,x+36,y+218,34,{c:soft,w:500,fit:660})}
 tile(0,'Time to train',a,b,t.after?'on top of '+t.after:hit?'half of them succeed after '+spoken(hit):'from zero, on this computer');tile(1,'Speed of the training',t.speed?int(t.speed/1000)+',000':'–','steps per second',t.where?'physics and learning together, '+t.where:'')
 tile(2,'Faster than real time',t.speed?int(t.speed*.02):'–','times',t.speed?'one second of training is '+(t.speed*.02/60).toFixed(0)+' minutes of practice':'');tile(3,'Practice',t.steps?int(t.steps*.02/3600):'–','hours',t.steps?big(t.steps)+' decisions':'')
 tile(4,'Robots that learn together',t.robots?int(t.robots):'–','','each one with its own car and physics');tile(5,'Memory',t.memory?int(t.memory):'–','MB','all robots and the learner')
}
// ---------------------------------------------------------------- every robot now
const shade=k=>k<0?red:k===9?'#ffffff':k<9?mint:blue
function robots(g,d,o){
 ground(g,'Every robot now');const r=d.robots;if(!r)return
 // one tile per robot, filled as far as the robot is with its task
 const w=880,h=720,c=max(1,round(sqrt(r.n*w/h))),rows=Math.ceil(r.n/c),X=60,Y=168,sx=w/c,sy=h/rows,gap=min(sx,sy)*.12,tw=sx-gap,th=sy-gap,big=min(tw,th)>62
 for(let i=0;i<r.n;i++){const q=r.info(i),x=X+(i%c)*sx,y=Y+floor(i/c)*sy,k=o.kind[i],col=shade(k),v=k===9||k<0?1:q[6]<0?1-q[5]:q[5],rr=min(tw,th)*.14;box(g,x,y,tw,th,rr,'rgba(255,255,255,.06)');g.save();g.beginPath();g.roundRect(x,y,tw,th,rr);g.clip();g.globalAlpha=.82;g.fillStyle=col;g.fillRect(x,y+th*(1-v),tw,max(5,th*v));g.restore();if(big)text(g,String(i+1),x+tw/2,y+th/2+min(tw,th)*.13,min(tw,th)*.36,{a:'center',w:620,c:v>.55?'#06120f':mid});if(i===d.focus){g.strokeStyle='#fff';g.lineWidth=6;g.beginPath();g.roundRect(x-4,y-4,tw+8,th+8,rr);g.stroke()}}
 ;[[mint,'getting in'],[blue,'getting out'],...d.hall===3?[['#fff','driving']]:[],[red,'fallen']].forEach(([c,n],i)=>{box(g,60+i*230,925,26,26,8,c);text(g,n,98+i*230,948,34,{c:soft,w:500})})
 const x=1010;text(g,int(o.done[0]+o.done[1]),x,262,140,{w:640,fit:300});text(g,'times in or out',x+4,316,38,{c:mid});text(g,int(o.falls)+(o.falls===1?' fall':' falls')+' since the start',x+4,362,34,{c:soft,w:500})
 const top=max(1,...o.at.slice(0,10));[...stages.map(s=>s[2]),...d.hall===3?['Drive']:[]].forEach((n,i)=>{const y=424+i*56;text(g,n,x+4,y,32,{c:soft,w:500,fit:300});box(g,x+320,y-20,170,16,8,'rgba(255,255,255,.08)');if(o.at[i])box(g,x+320,y-20,max(16,170*o.at[i]/top),16,8,i===9?'#fff':mint);text(g,int(o.at[i]),1540,y,34,{a:'right'})})
}
// ---------------------------------------------------------------- how it works
function idea(g,d){
 ground(g,'Plan, policy, physics');const R=d.robots?.info(d.focus??0),beat=(d.now*.0006)%1
 const card=(x,y,w,h,t,s,c)=>{box(g,x,y,w,h,26,'rgba(255,255,255,.05)');box(g,x,y+26,8,64,4,c);text(g,t,x+36,y+66,46,{w:640,fit:w-60});s.forEach((l,i)=>text(g,l,x+36,y+118+i*44,33,{c:soft,w:500,fit:w-60}))},arrow=(x0,y0,x1,y1,k)=>{g.strokeStyle='rgba(87,224,189,.45)';g.lineWidth=5;g.lineCap='round';g.beginPath();g.moveTo(x0,y0);g.lineTo(x1,y1);g.stroke();const q=(beat+k)%1;g.fillStyle='#fff';g.beginPath();g.arc(x0+(x1-x0)*q,y0+(y1-y0)*q,9,0,7);g.fill()}
 card(60,170,440,300,'Motion plan',['Which step comes next,','hands, feet, seat, door.','It waits when the robot','is late.'],mint);card(580,170,440,300,'Policy',['238 numbers in, 31 out,','50 times per second.','It corrects the plan and','keeps the balance.'],mint);card(1100,170,440,300,'Physics',['34.4 kg, 43 motors,','door, latch, seal, seat.','200 steps per second.',''],mint)
 arrow(512,320,568,320,0);arrow(1032,320,1088,320,.33);g.strokeStyle='rgba(87,224,189,.45)';g.lineWidth=5;g.beginPath();g.moveTo(1320,482);g.lineTo(1320,530);g.lineTo(800,530);g.lineTo(800,484);g.stroke();text(g,'what the robot feels',1060,574,33,{c:soft,w:500,a:'center'})
 text(g,'What brings reward',60,650,46,{w:640});[['Body, feet and hands where the plan wants them',44],['Door at the right angle, latch open or closed',15],['The plan moves on',24],['Hand exactly on handle or wheel, firm grip',11],['Pelvis stays level',6]].forEach(([n,v],i)=>{const y=706+i*52;text(g,n,62,y,34,{c:mid,w:500,fit:760});box(g,850,y-24,480,20,10,'rgba(255,255,255,.08)');box(g,850,y-24,480*v/47,20,10,mint);text(g,v+' %',1540,y,36,{a:'right'})});text(g,'Punished: falls, swaying, slipping feet, hard bumps, jerky and strong motor commands',62,968,31,{c:soft,w:500,fit:1480})
}
// ---------------------------------------------------------------- the policy: strongest nodes and links, from its real weights
const drawn=new WeakMap()
function strongest(p){
 if(!p?.params||!p.h1)return null;let r=drawn.get(p);if(r)return r;const I=238,O=31,a=p.h1,b=p.h2,w=p.params,o2=I*a+a,o3=o2+a*b+b,W=[(i,j)=>w[j*I+i]/1,(i,j)=>w[o2+j*a+i],(i,j)=>w[o3+j*b+i]],sum=(n,f)=>{let s=0;for(let i=0;i<n;i++)s+=f(i)**2;return s}
 const top=(from,to,n,f)=>Array.from({length:to-from},(_,i)=>from+i).sort((x,y)=>f(y)-f(x)).slice(0,n).sort((x,y)=>x-y),A=top(0,a,16,j=>sum(I,i=>W[0](i,j))*sum(b,k=>W[1](j,k))),B=top(0,b,16,j=>sum(a,i=>W[1](i,j))*sum(O,k=>W[2](j,k))),In=[[0,9,3],[9,125,6],[156,180,4],[180,214,5]].flatMap(([f,t,n])=>top(f,t,n,i=>sum(a,j=>W[0](i,j)))),Out=top(0,O,14,k=>sum(b,j=>W[2](j,k))),nodes=[In,A,B,Out]
 const links=W.map((f,c)=>{const l=[];nodes[c].forEach((i,y0)=>nodes[c+1].forEach((j,y1)=>l.push([y0,y1,abs(f(i,j))])));l.sort((x,y)=>y[2]-x[2]);const m=l[0][2]||1;return l.map(([y0,y1,v],k)=>[y0,y1,v/m,k<13])});r={nodes,links};drawn.set(p,r);return r
}
function policy(g,d){
 ground(g,'The policy of every robot');const cols=[[330,18],[640,16],[940,16],[1240,14]],ys=(n,i)=>200+(i+.5)*(590/n),f=(d.now*.00045)%1,net=strongest(d.policy)
 if(net)for(let c=0;c<3;c++){const [xa,na]=cols[c],[xb,nb]=cols[c+1];for(const [i,j,v,hot] of [...net.links[c]].reverse()){if(v<.08)continue;g.strokeStyle=hot?'rgba(87,224,189,'+(.35+.5*v)+')':'rgba(140,170,180,'+(.03+.22*v)+')';g.lineWidth=hot?2+2*v:1.4;g.beginPath();g.moveTo(xa,ys(na,i));g.lineTo(xb,ys(nb,j));g.stroke();if(hot){const p=(f*3-c+3)%3;if(p<1){g.fillStyle='#fff';g.beginPath();g.arc(xa+(xb-xa)*p,ys(na,i)+(ys(nb,j)-ys(na,i))*p,6,0,7);g.fill()}}}}
 cols.forEach(([x,n],c)=>{for(let i=0;i<n;i++){g.fillStyle='#0b171d';g.strokeStyle=c===3?mint:'#8fb0b6';g.lineWidth=4;g.beginPath();g.arc(x,ys(n,i),12,0,7);g.fill();g.stroke()}})
 ;[['9','balance'],['116','joints and plan'],['24','hands and feet'],['34','door, seat, time']].forEach(([v,n],i)=>{text(g,v,60,258+i*146,64,{w:640});text(g,n,60,300+i*146,30,{c:soft,w:500})});text(g,'The strongest nodes and links of the policy that works now',96,156,34,{c:soft,w:500})
 text(g,'31',1300,440,110,{w:640});text(g,'29 joints and',1302,496,34,{c:soft,w:500});text(g,'the grip of',1302,536,34,{c:soft,w:500});text(g,'both hands',1302,576,34,{c:soft,w:500});const p=d.policy;for(const [x,v] of [[330,'238'],[640,p?.h1??256],[940,p?.h2??192],[1240,'31']])text(g,String(v),x,836,40,{c:mid,a:'center'})
 const n=p?(239*p.h1+(p.h1+1)*p.h2+31*(p.h2+1)):0;for(const [x,v,s] of [[60,'50','decisions per second'],[560,int(n),'weights'],[1060,ENGINE_KB+' kB','engine in the browser']]){text(g,v,x,930,72,{w:640});text(g,s,x+2,972,32,{c:soft,w:500})}
}
function header(g,d,o){
 g.fillStyle='#060c10';g.fillRect(0,0,3200,120);const a=text(g,'Tanit',40,88,84,{w:680}),b=text(g,'RL',44+a,88,84,{c:mint,w:680});text(g,'Gym',50+a+b,88,84,{w:680});const [s,c]=status(d);g.fillStyle=c;g.beginPath();g.arc(760,60,16+(d.state==='run'?4*sin(d.now*.006):0),0,7);g.fill();text(g,s,800,80,58,{w:600});text(g,d.name,1500,80,58,{c:mid,w:560});text(g,int(d.robots?.n??0)+' robots in this hall'+(d.state!=='idle'&&d.learn?', '+int(d.learn)+' learn':''),3160,80,58,{c:mid,w:560,a:'right'})
}
const kinds={task:[task,80],curve:[curve,700],numbers:[numbers,500],robots:[robots,220],idea:[idea,140],policy:[policy,130],header:[header,500]}
export class RigBoards extends Dashboards{
 constructor(hall,o){super({...o,set:{kinds,order:['robots','idea','curve','policy','task','numbers'],end:['task','curve','robots','numbers'],look,focus:(k,d)=>{const n=d.robots?.n;if(!n)return null;for(let j=0;j<n;j++){const i=(k*7+j)%n;if(!(d.robots.info(i)[13]>.5))return i}return 0}}})}
}
