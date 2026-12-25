// The displays on the walls of the robot hall: what is learned, numbers of the training, learning curves, every robot, comparison
// with other engines, the policy. Six panels of 1600 x 1000 and a header band. Each is one picture that all its displays share,
// and only pictures that somebody sees are drawn again. Used by the gym page, by the hall in TaniWorld and by the film.
import * as T from 'three'
import {trained,engines} from './gym-log.js'
export const goals=[
 {name:'Full drive',note:'Steering wheel, throttle and brake together'},
 {name:'Steering',note:'Only the wheel counts, both hands stay on it'},
 {name:'Pedals',note:'Only throttle and brake, the foot changes between them'},
 {name:'Smooth driver',note:'Full drive, but jerky and strong motion costs more'},
 {name:'Strong wheel',note:'Full drive against a wheel that pushes back with up to 8 N·m'}]
const {PI,min,max,abs,sin,cos,round,floor,sqrt}=Math
export const ink='#eef4f4',soft='#93a4ac',mint='#57e0bd',deep='#1b7f6c',amber='#f2b04c',red='#ff6f61',grid='rgba(255,255,255,.10)',face='"Segoe UI Variable Display","Segoe UI",Arial,sans-serif'
export const clamp=(v,a,b)=>max(a,min(b,v)),int=n=>round(n).toLocaleString('en-US'),big=n=>n>=1e6?(n/1e6).toFixed(n>=1e7?1:2)+' million':int(n)
export const clock=s=>s<60?[String(round(s)),'s']:[floor(s/60)+':'+String(floor(s%60)).padStart(2,'0'),'min'],spoken=s=>s<100?round(s)+' s':(s/60).toFixed(s<600?1:0)+' min'
// Text that never runs over its field
export function text(g,s,x,y,px,{c=ink,w=600,a='left',fit=0,gap=0}={}){g.fillStyle=c;g.textAlign=a;g.letterSpacing=gap+'px';g.font=`${w} ${px}px ${face}`;let l=g.measureText(s).width;if(fit&&l>fit){px*=fit/l;g.font=`${w} ${px}px ${face}`;l=fit}g.fillText(s,x,y);g.letterSpacing='0px';return l}
export const box=(g,x,y,w,h,r,c)=>{g.fillStyle=c;g.beginPath();g.roundRect(x,y,w,h,r);g.fill()}
const states={run:['Learning now',mint],boot:['Getting ready',amber],stop:['Pausing',amber],paused:['Training paused',amber]},stages={trained:['Trained policy drives',mint],half:['Half trained',amber],beginner:['First tries',red],own:['Own policy drives',mint]}
const status=d=>states[d.state]??stages[d.shown]??stages.trained
export function ground(g,title){
 const b=g.createLinearGradient(0,0,0,1000);b.addColorStop(0,'#0b171d');b.addColorStop(1,'#050a0e');g.fillStyle=b;g.fillRect(0,0,1600,1000)
 box(g,60,64,14,44,7,mint);text(g,title.toUpperCase(),96,101,40,{c:'#c9d6d9',w:650,gap:5})
}
// ---------------------------------------------------------------- numbers of all robots in the hall
export function look(d){
 const r=d.robots,o={n:0,ok:0,lost:0,steer:0,pedal:0,part:[0,0,0,0],level:new Float32Array(r?.n??0),moving:0},limit=3/57.2958,G=d.goal|0;if(!r)return o
 for(let i=0;i<r.n;i++){
  const q=r.info(i);if(!(q[13]>=0)){o.lost++;o.level[i]=-1;continue}
  const e=abs(q[0]-q[3]),t=abs(q[1]-q[4]),b=abs(q[2]-q[5]);o.n++;o.steer+=e*e;o.pedal+=(t*t+b*b)/2
  if((G===2||e<limit)&&(G===1||t<.08&&b<.08))o.ok++
  o.part[0]+=1-min(1,e/.35);o.part[1]+=1-min(1,2*t+2*b);o.part[2]+=min(1,q[7]/25)*.5+min(1,q[8]/25)*.5;o.part[3]+=min(1,(q[5]>.03?q[10]:q[9])/6);o.level[i]=clamp((q[6]/(r.top||3.2)-.7)/.24,0,1)
 }
 const n=max(1,o.n);o.steer=sqrt(o.steer/n)*57.2958;o.pedal=100*sqrt(o.pedal/n);o.part=o.part.map(v=>v/n);return o
}
// the training behind the policy on the screen: running, own, or the stored one
function training(d){
 const live=d.state!=='idle'&&d.steps>0,own=d.log?.length>1,f=d.shown==='own'?null:trained[d.name]
 const line=own?d.log.map(q=>[q.s,q.steer,(q.throttle+q.brake)/2,q.lost]):live||!f?[]:f.curve
 const until=!own&&!live&&f?f.stages?.[d.shown]??f.seconds:Infinity
 if(own||live)return {line,until,seconds:d.seconds,steps:d.steps,speed:d.speed,robots:d.learn,memory:d.bytes/1048576,where:'in the browser'}
 if(!f)return {line,until}
 const k=until/f.seconds;return {line,until,seconds:min(until,f.seconds),steps:f.steps*min(1,k),speed:f.speed,robots:f.robots,memory:f.memory,where:'on one processor',after:f.after}
}
const reach=(line,k,v)=>{for(let i=2;i<line.length;i++)if(line[i][k]<v&&line[i-1][k]<v)return line[i-1][0];return null}
// ---------------------------------------------------------------- panel 1: the task, with one robot live
function task(g,d,o){
 ground(g,'What they learn',d);const [s,c]=status(d);g.font=`600 36px ${face}`;const w=g.measureText(s).width;box(g,1540-w-86,58,w+86,58,29,'rgba(255,255,255,.07)');g.fillStyle=c;g.beginPath();g.arc(1540-w-52,87,10+(d.state==='run'?3*sin(d.now*.006):0),0,7);g.fill();text(g,s,1540-28,100,36,{a:'right'})
 text(g,d.name,60,250,132,{w:650,fit:1480});text(g,d.note,62,322,44,{c:soft,w:500,fit:1480})
 const r=d.robots,i=d.focus;if(!r||i==null)return;const q=r.info(i),lost=!(q[13]>=0),x=390,y=640,R=205,e=abs(q[0]-q[3])*57.2958,tone=lost?red:e>5?amber:mint
 // wheel: the ring turns with the hands, the white mark is the target
 g.save();g.translate(x,y);g.lineCap='round';g.strokeStyle='#22313a';g.lineWidth=44;g.beginPath();g.arc(0,0,R,0,7);g.stroke()
 g.save();g.rotate(q[0]);g.strokeStyle='#34474f';g.lineWidth=36;for(const k of [.22,PI/2,PI-.22]){g.beginPath();g.moveTo(cos(k)*50,sin(k)*50);g.lineTo(cos(k)*(R-10),sin(k)*(R-10));g.stroke()}g.fillStyle='#2a3a42';g.beginPath();g.arc(0,0,66,0,7);g.fill();g.strokeStyle=tone;g.lineWidth=44;g.beginPath();g.arc(0,0,R,-PI/2-.13,-PI/2+.13);g.stroke();g.restore()
 if(e>.6){g.strokeStyle=tone;g.globalAlpha=.5;g.lineWidth=12;g.beginPath();g.arc(0,0,R+44,-PI/2+min(q[0],q[3]),-PI/2+max(q[0],q[3]));g.stroke();g.globalAlpha=1}
 g.rotate(q[3]);g.fillStyle='#fff';g.beginPath();g.moveTo(0,-R-34);g.lineTo(-22,-R-74);g.lineTo(22,-R-74);g.closePath();g.fill();g.restore()
 text(g,round(q[0]*57.2958)+'°',720,630,120,{w:620});text(g,'target '+round(q[3]*57.2958)+'°',724,690,42,{c:soft,w:500});text(g,'Steering wheel',724,500,42,{c:'#c9d6d9'})
 for(const [k,n] of [[1,'Throttle'],[2,'Brake']]){const px=1130+(k-1)*230,v=clamp(q[k],0,1),t=clamp(q[k+3],0,1);text(g,n,px+70,440,42,{c:'#c9d6d9',a:'center'});box(g,px,470,140,350,18,'#16232a');if(v>.01){g.save();g.beginPath();g.roundRect(px,470,140,350,18);g.clip();g.fillStyle=mint;g.fillRect(px,820-350*v,140,350*v);g.restore()}g.fillStyle='#fff';g.fillRect(px-16,820-350*t-4,172,8);text(g,round(100*v)+' %',px+70,884,52,{a:'center',w:620})}
 text(g,'Robot '+String(i+1).padStart(3,'0')+' on '+r.film(i)+', '+round(q[15]*3.6)+' km/h',62,950,42,{c:soft,w:500,fit:940});text(g,'White: target',1540,950,34,{c:soft,w:500,a:'right'})
}
// ---------------------------------------------------------------- panel 2: learning curves
function curve(g,d,o){
 ground(g,'How fast they learn',d);const t=training(d),L=t.line,main=(d.goal|0)===2?2:1,end=L.at(-1)?.[0]??60,unit=main===1?'°':' %',cap=main===1?30:30,now=main===1?o.steer:o.pedal,shown=o.n>0
 text(g,main===1?'Steering error':'Pedal error',60,190,62,{w:620});text(g,shown?now.toFixed(1)+unit:'–',1540,212,140,{w:620,a:'right'});text(g,'in the hall now',1540,268,38,{c:soft,w:500,a:'right'})
 const plot=(x,y,w,h,k,top,u,ticks,px)=>{
  g.lineWidth=2;for(const v of ticks){const q=y+h*(1-v/top);g.strokeStyle=grid;g.beginPath();g.moveTo(x,q);g.lineTo(x+w,q);g.stroke();text(g,v+u,x-14,q+px*.35,px,{c:soft,w:500,a:'right'})}
  if(L.length<2){text(g,'The curve starts with the training',x+w/2,y+h/2,px*1.2,{c:soft,w:500,a:'center'});return}
  const X=s=>x+w*s/end,Y=v=>y+h*(1-min(v,top)/top),path=(p)=>{g.beginPath();p.forEach((q,i)=>i?g.lineTo(X(q[0]),Y(q[k])):g.moveTo(X(q[0]),Y(q[k])))},done=L.filter(q=>q[0]<=t.until+.01)
  if(done.length<L.length){path(L);g.strokeStyle='rgba(255,255,255,.22)';g.lineWidth=px*.09;g.stroke()}
  if(done.length>1){path(done);g.lineTo(X(done.at(-1)[0]),y+h);g.lineTo(X(done[0][0]),y+h);const f=g.createLinearGradient(0,y,0,y+h);f.addColorStop(0,'rgba(87,224,189,.42)');f.addColorStop(1,'rgba(87,224,189,.03)');g.fillStyle=f;g.fill();path(done);g.strokeStyle=mint;g.lineJoin='round';g.lineWidth=px*.17;g.stroke()}
  const p=done.at(-1);if(p){g.fillStyle='#fff';g.beginPath();g.arc(X(p[0]),Y(p[k]),px*.24,0,7);g.fill()}
  return X}
 const X=plot(150,310,1390,300,main,cap,unit,[0,10,20,30],34)
 if(X){for(const f of [0,.25,.5,.75,1])text(g,f?spoken(end*f):'0',150+1390*f,655,34,{c:soft,w:500,a:f===1?'right':f?'center':'left'})
  const at=reach(L,main,main===1?3:6);if(at!=null&&at<=t.until){const x=X(at);g.strokeStyle='rgba(255,255,255,.55)';g.lineWidth=3;g.setLineDash([10,10]);g.beginPath();g.moveTo(x,318);g.lineTo(x,610);g.stroke();g.setLineDash([]);text(g,(main===1?'below 3° after ':'below 6 % after ')+spoken(at),x+20,356,40,{w:560})}}
 const other=main===1?[2,'Pedal error',' %',30,[0,15,30],o.pedal]:[1,'Steering error','°',30,[0,15,30],o.steer]
 text(g,other[1],60,752,42,{c:'#c9d6d9'});text(g,shown?other[5].toFixed(1)+other[2]:'–',760,752,48,{a:'right',w:620});plot(150,785,610,150,other[0],other[3],other[2],other[4],28)
 const l=L.filter(q=>q[0]<=t.until+.01).at(-1);text(g,'Trials that lose the wheel',850,752,42,{c:'#c9d6d9'});text(g,l?l[3].toFixed(1)+' %':'–',1540,752,48,{a:'right',w:620});plot(950,785,590,150,3,100,' %',[0,50,100],28)
}
// ---------------------------------------------------------------- panel 3: numbers of the training
function numbers(g,d,o){
 const t=training(d),run=d.state!=='idle';ground(g,run?'Training in numbers':'How this policy was trained',d)
 const has=t.seconds>0,[a,b]=has?clock(t.seconds):['–',''],at=t.line.length?reach(t.line,1,3):null,after=t.after?'on top of '+t.after:at!=null&&at<=t.until?'wheel below 3° after '+spoken(at):'from zero, nothing shown to them'
 const tile=(i,label,v,u,sub)=>{const x=60+(i%2)*750,y=150+floor(i/2)*268;box(g,x,y,730,248,26,'rgba(255,255,255,.045)');text(g,label,x+36,y+60,38,{c:'#c9d6d9'});const l=text(g,v,x+34,y+166,118,{w:640,fit:470});text(g,u,x+34+l+18,y+166,46,{c:soft,w:560,fit:730-l-90});text(g,sub,x+36,y+218,34,{c:soft,w:500,fit:660})}
 tile(0,'Time to train',a,b,after);tile(1,'Speed of the training',t.speed?int(t.speed/1000)+',000':'–','steps per second',t.where?'physics and learning together, '+t.where:'')
 tile(2,'Faster than real time',t.speed?int(t.speed*.02):'–','times','one second of training is '+(t.speed?(t.speed*.02/3600).toFixed(1):'–')+' hours of driving');tile(3,'Driving experience',t.steps?int(t.steps*.02/3600):'–','hours',t.steps?big(t.steps)+' decisions':'')
 tile(4,'Robots that learn together',t.robots?int(t.robots):'–','','each one with its own physics');tile(5,'Memory',t.memory?int(t.memory):'–','MB','all robots and the learner')
}
// ---------------------------------------------------------------- panel 4: every robot now
const ramp=v=>v<0?'#ff6f61':v<.5?`rgb(${round(242-20*v)},${round(120+112*v)},${round(76+30*v)})`:`rgb(${round(232-290*(v-.5))},${round(176+96*(v-.5))},${round(91+196*(v-.5))})`
function robots(g,d,o){
 ground(g,'Every robot now',d);const r=d.robots;if(!r)return
 // the hall from above, turned: the entrance is on the left
 const A=r.places;let z0=1e9,z1=-1e9,x0=1e9,x1=-1e9;for(let i=0;i<r.n;i++){const p=A[i];z0=min(z0,p.z);z1=max(z1,p.z);x0=min(x0,p.x);x1=max(x1,p.x)}
 const w=930,h=720,k=min(w/(z1-z0+3.3),h/(x1-x0+1.72)),kx=min(k*1.35,h/(x1-x0+1.72)),W=(z1-z0+3.3)*k,H=(x1-x0+1.72)*kx,X=60+(w-W)/2,Y=170+(h-H)/2,cw=3.3*k*.8,ch=1.72*kx*.78
 for(let i=0;i<r.n;i++){const p=A[i];box(g,X+(z1-p.z)*k+3.3*k*.1,Y+(p.x-x0)*kx+1.72*kx*.11,cw,ch,min(cw,ch)*.25,ramp(o.level[i]));if(i===d.focus){g.strokeStyle='#fff';g.lineWidth=5;g.strokeRect(X+(z1-p.z)*k+3.3*k*.1-5,Y+(p.x-x0)*kx+1.72*kx*.11-5,cw+10,ch+10)}}
 text(g,'Entrance',X,945,34,{c:soft,w:500});text(g,'Big wall',X+W,945,34,{c:soft,w:500,a:'right'})
 const G=d.goal|0,x=1060;text(g,int(o.ok),x,262,150,{w:640});text(g,'of '+int(r.n)+' on target',x+4,318,42,{c:'#c9d6d9'});text(g,G===1?'within 3°':G===2?'within 8 %':'within 3° and 8 %',x+4,366,36,{c:soft,w:500})
 text(g,o.lost?int(o.lost)+(o.lost===1?' has':' have')+' lost the wheel':'none has lost the wheel',x+4,424,38,{c:o.lost?'#ffb0a6':soft,w:560})
 text(g,'How well each part is met',x+4,520,38,{c:'#c9d6d9'});['Wheel at the target','Throttle and brake','Hands hold the wheel','Foot at the pedal'].forEach((n,i)=>{const y=580+i*86,off=G===1&&(i===1||i===3)||G===2&&i===0;g.globalAlpha=off?.35:1;text(g,n,x+4,y,34,{c:soft,w:500});text(g,off?'free':round(100*o.part[i])+' %',1540,y,34,{a:'right'});box(g,x+4,y+14,476,16,8,'rgba(255,255,255,.10)');if(!off)box(g,x+4,y+14,max(16,476*o.part[i]),16,8,mint);g.globalAlpha=1})
 const lg=g.createLinearGradient(x+4,0,x+480,0);for(let i=0;i<=8;i++)lg.addColorStop(i/8,ramp(i/8));box(g,x+4,925,476,14,7,lg);text(g,'low reward',x+4,976,30,{c:soft,w:500});text(g,'high reward',1540,976,30,{c:soft,w:500,a:'right'})
}
// ---------------------------------------------------------------- panel 5: the same scene in other engines
function compare(g,d){
 ground(g,'Same robot, same computer',d);text(g,'Robot steps per second',60,190,62,{w:620});const E=engines,top=max(...E.bars.map(b=>b.v))
 E.bars.forEach((b,i)=>{const y=250+i*132;text(g,b.n,60,y+42,42,{c:b.own?ink:'#c9d6d9',w:b.own?650:560});text(g,b.t,60,y+88,32,{c:soft,w:500,fit:600});box(g,690,y+12,620,64,10,'rgba(255,255,255,.05)');box(g,690,y+12,max(8,620*b.v/top),64,10,b.own?mint:'#64757e');text(g,int(b.v/1000)+',000',1540,y+62,58,{a:'right',w:620})})
 const y=250+E.bars.length*132+20;E.facts.forEach(([v,n],i)=>{const x=60+i*500;text(g,v,x,y+96,92,{w:640,fit:470});text(g,n,x+2,y+146,36,{c:soft,w:500,fit:470})});text(g,E.note,60,962,32,{c:soft,w:500,fit:1480})
}
// ---------------------------------------------------------------- panel 6: the policy
// The strongest nodes of each layer and the connections between them, from the weights of the policy that drives now.
const drawn=new WeakMap()
function strongest(p){
 if(!p?.params||!p.h1)return null;let r=drawn.get(p);if(r)return r
 const I=159,O=43,a=p.h1,b=p.h2,w=p.params,o2=I*a+a,o3=o2+a*b+b,W=[(i,j)=>w[j*I+i],(i,j)=>w[o2+j*a+i],(i,j)=>w[o3+j*b+i]],sum=(n,f)=>{let s=0;for(let i=0;i<n;i++)s+=f(i)**2;return s}
 const top=(from,to,n,f)=>Array.from({length:to-from},(_,i)=>from+i).sort((x,y)=>f(y)-f(x)).slice(0,n).sort((x,y)=>x-y)
 const A=top(0,a,16,j=>sum(I,i=>W[0](i,j))*sum(b,k=>W[1](j,k))),B=top(0,b,16,j=>sum(a,i=>W[1](i,j))*sum(O,k=>W[2](j,k))),In=[[0,43,5],[43,86,4],[86,129,4],[129,159,5]].flatMap(([f,t,n])=>top(f,t,n,i=>sum(a,j=>W[0](i,j)))),Out=top(0,O,14,k=>sum(b,j=>W[2](j,k)))
 const nodes=[In,A,B,Out],links=W.map((f,c)=>{const l=[];nodes[c].forEach((i,y0)=>nodes[c+1].forEach((j,y1)=>l.push([y0,y1,abs(f(i,j))])));l.sort((x,y)=>y[2]-x[2]);const m=l[0][2]||1;return l.map(([y0,y1,v],k)=>[y0,y1,v/m,k<13])})
 r={nodes,links};drawn.set(p,r);return r
}
function policy(g,d){
 ground(g,'The policy of every robot',d)
 const cols=[[300,18],[620,16],[930,16],[1250,14]],ys=(n,i)=>200+(i+.5)*(590/n),f=(d.now*.00045)%1,net=strongest(d.policy)
 if(net)for(let c=0;c<3;c++){const [xa,na]=cols[c],[xb,nb]=cols[c+1];for(const [i,j,v,hot] of [...net.links[c]].reverse()){if(v<.08)continue;g.strokeStyle=hot?'rgba(87,224,189,'+(.35+.5*v)+')':'rgba(140,170,180,'+(.03+.22*v)+')';g.lineWidth=hot?2+2*v:1.4;g.beginPath();g.moveTo(xa,ys(na,i));g.lineTo(xb,ys(nb,j));g.stroke();if(hot){const p=(f*3-c+3)%3;if(p<1){g.fillStyle='#fff';g.beginPath();g.arc(xa+(xb-xa)*p,ys(na,i)+(ys(nb,j)-ys(na,i))*p,6,0,7);g.fill()}}}}
 cols.forEach(([x,n],c)=>{for(let i=0;i<n;i++){g.fillStyle='#0b171d';g.strokeStyle=c===3?mint:'#8fb0b6';g.lineWidth=4;g.beginPath();g.arc(x,ys(n,i),12,0,7);g.fill();g.stroke()}})
 ;[['43','joint angles'],['43','joint speeds'],['43','last commands'],['30','wheel, pedals,']].forEach(([v,n],i)=>{text(g,v,60,262+i*146,64,{w:640});text(g,n,60,304+i*146,31,{c:soft,w:500})});text(g,'targets, forces',60,778,31,{c:soft,w:500})
 text(g,'The strongest nodes and links of the policy that drives now',96,156,34,{c:soft,w:500});text(g,'43',1310,440,110,{w:640});text(g,'motors get',1312,496,36,{c:soft,w:500});text(g,'a new target',1312,538,36,{c:soft,w:500})
 for(const [x,v] of [[300,'159'],[620,'128'],[930,'128'],[1250,'43']])text(g,v,x,836,40,{c:'#c9d6d9',a:'center'})
 for(const [x,v,n] of [[60,'50','decisions per second'],[560,'42,539','weights'],[1060,'83 kB','engine in the browser']]){text(g,v,x,930,72,{w:640});text(g,n,x+2,972,32,{c:soft,w:500})}
}
function header(g,d,o){
 g.fillStyle='#060c10';g.fillRect(0,0,3200,120);const a=text(g,'Tanit',40,88,84,{w:680}),b=text(g,'RL',44+a,88,84,{c:mint,w:680});text(g,'Gym',50+a+b,88,84,{w:680})
 const [s,c]=status(d);g.fillStyle=c;g.beginPath();g.arc(760,60,16+(d.state==='run'?4*sin(d.now*.006):0),0,7);g.fill();text(g,s,800,80,58,{w:600});text(g,'Goal: '+d.name,1500,80,58,{c:'#c9d6d9',w:560});text(g,int(d.robots?.n??d.planned??0)+' robots in this hall'+(d.state!=='idle'&&d.learn?', '+int(d.learn)+' learn':''),3160,80,58,{c:'#c9d6d9',w:560,a:'right'})
}
// name: [draw, time between two pictures in ms]
const kinds={task:[task,90],curve:[curve,600],numbers:[numbers,500],robots:[robots,260],compare:[compare,6000],policy:[policy,130],header:[header,500]}
export const order=['curve','numbers','task','robots','compare','policy']
export class Dashboards{
 // glass(map): material of a display. frame: material of the housing. glow: material of the light line under it.
 // The canvases stay in main memory (willReadFrequently): every new picture has to go to the texture, and from a canvas on the graphics card this took 24 ms instead of 10.
 // gap: least time between two new pictures on any display, in ms (the very first pictures come without a pause)
 // set: other panels for another hall: {kinds, order, end (four names for the wall at the end), look(d), focus(k,d)}
 constructor({glass,frame,glow,scale=1,anisotropy=8,set={}}){
  Object.assign(this,{gap:60,painted:-1e9,glass,frame,glow,panels:{},data:null,k:0,at:0,order:set.order??order,end:set.end??['task','curve','numbers','robots'],look:set.look??look,find:set.focus})
  for(const [n,[draw,every]] of Object.entries(set.kinds??kinds)){
   const w=n==='header'?3200:1600,h=n==='header'?120:1000,c=document.createElement('canvas');c.width=round(w*scale);c.height=round(h*scale)
   const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=anisotropy;this.panels[n]={draw,every,c,g:c.getContext('2d',{willReadFrequently:true}),t,m:glass(t),scale:c.width/w,seen:-1e9,last:-1e9}
  }
 }
 // One display of width w, middle at x,y,z, turned by ry
 show(root,n,x,y,z,w,ry,layers){
  const p=this.panels[n],h=n==='header'?w*120/3200:w*.625,nx=sin(ry),nz=cos(ry),o=new T.Mesh(new T.PlaneGeometry(w,h),p.m);o.position.set(x+nx*.075,y,z+nz*.075);o.rotation.y=ry;o.name='gym hall display screen building';o.onBeforeRender=()=>{p.seen=performance.now()}
  const f=new T.Mesh(new T.BoxGeometry(w+.14,h+.14,.13),this.frame);f.position.set(x,y,z);f.rotation.y=ry;f.name='gym hall display frame building'
  const l=new T.Mesh(new T.BoxGeometry(w*.94,.035,.03),this.glow);l.position.set(x+nx*.05,y-h/2-.11,z+nz*.05);l.rotation.y=ry;l.name='gym hall light line display building'
  for(const q of n==='header'?[o,f]:[o,f,l]){if(layers){q.layers.disableAll();layers.forEach(k=>q.layers.enable(k))}root.add(q)}
 }
 // Video wall at the end z0 and displays along both long walls. gates: [z, half width] of everything that must stay free there.
 place(root,{x0,x1,z0,z1,off=.1,side=.42,width=6.8,layers,gates=[],foot=1.5}){
  const w=min(7.2,(x1-x0-5)/4-.16),h=w*.625,all=4*w+.48;this.end.forEach((n,i)=>this.show(root,n,-all/2+w/2+i*(w+.16),foot+h/2,z0+off,w,0,layers));this.show(root,'header',0,foot+h+.16+all*120/6400,z0+off,all,0,layers)
  let z=z1-1.6,k=0;for(const [g,r] of [...gates].sort((a,b)=>b[0]-a[0]).concat([[z0+1.6,0]])){
   const len=z-(g+r),n=floor((len+1.1)/(width+1.1)),gap=(len-n*width)/(n+1)
   for(let i=0;i<n;i++,k++){const q=z-gap-width/2-i*(width+gap);this.show(root,this.order[k%6],x0+side,2.8+width*.3125,q,width,PI/2,layers);this.show(root,this.order[(k+3)%6],x1-side,2.8+width*.3125,q,width,-PI/2,layers)}
   z=g-r}
 }
 // d: goal, name, note, state, shown, log, learn, speed, steps, seconds, bytes, robots {n, info, places, film, top}. all: exact pictures for films.
 update(d,{now=performance.now(),all=false,rest=1}={}){
  this.data=d;d.now=now
  if(!(now-this.at<7000)||d.focus==null||now<this.at){this.at=now;this.k++;const r=d.robots;let best=-1;this.pick=null;if(this.find)this.pick=this.find(this.k,d);else if(r?.n)for(let j=0;j<24;j++){const i=(this.k*53+j*37)%r.n,q=r.info(i);if(!(q[13]>=0))continue;const v=abs(q[3])+abs(q[5])*.8;if(v>best){best=v;this.pick=i}}}
  d.focus=this.pick
  const due=Object.values(this.panels).filter(p=>(all||performance.now()-p.seen<900||p.last<0)&&(now-p.last>=p.every*rest||now<p.last)).sort((a,b)=>(now-b.last)/b.every-(now-a.last)/a.every);if(!due.length||!all&&due[0].last>=0&&now-this.painted<this.gap&&now>=this.painted)return 0
  this.painted=now
  const o=this.look(d);for(const p of all?due:due.slice(0,1))this.paint(p,d,o,now);return due.length
 }
 paint(p,d,o,now){p.last=now;const g=p.g;g.setTransform(p.scale,0,0,p.scale,0,0);g.globalAlpha=1;g.textBaseline='alphabetic';p.draw(g,d,o);p.t.needsUpdate=true}
 redraw(){for(const p of Object.values(this.panels))p.last=-1e9}
 dispose(){for(const p of Object.values(this.panels)){p.t.dispose();p.m.dispose()}}
}
