// The displays on the walls of hall 5, from look-board.js of hall 4. New: success over the whole family of vehicles, the comparison of the trainings, the driver place in numbers, the idea, trailers in the picture from above.
// The displays on the walls of hall 4: the picture from the eyes of one robot, small pictures from the eyes of all, what the robot has in mind,
// where they look in which situation, learning curves, the comparison of the inputs. Placement and refresh are those of hall 1 (gym-board.js).
import * as T from 'three'
import {Dashboards,text,box,ground,ink,clamp,clock} from './gym-board.js'
import {trained,family,whole,curves} from './truck-log.js'
import {cabAt,cabOf,lamOf,eyeOf,glassOf,K as SCALE} from './truck-geometry.js'
import {situations,rules,places,view,zone,weather,INFO,LOOK,CARS,MEM,PLACES,VEHICLES,FAMILY,nameOf,short} from './truck-core.js'
import {LOOKPX} from './truck-street.js'
const {PI,min,max,abs,sin,cos,round,floor,sqrt,ceil}=Math
const soft='#93a4ac',mid='#c9d6d9',mint='#57e0bd',blue='#7fb4ff',amber='#f2b04c',red='#ff6f61',grid='rgba(255,255,255,.10)'
const int=n=>round(n).toLocaleString('en-US'),big=n=>n>=1e6?(n/1e6).toFixed(n>=1e7?1:2)+' million':int(n),spoken=s=>s<100?round(s)+' s':(s/60).toFixed(s<600?1:0)+' min'
const states={run:['Learning now',mint],boot:['Getting ready',amber],stop:['Pausing',amber],paused:['Training paused',amber]},shownAs={trained:['Trained policy',mint],half:['Half trained',amber],beginner:['First tries',red],own:['Own policy',mint],library:['Policy from the library',mint],fixed:['Head fixed on the road',amber],scan:['Head in a fixed round',amber]}
const status=d=>states[d.state]??shownAs[d.shown]??shownAs.trained
const chip=(g,d)=>{const [s,c]=status(d);g.font='600 36px "Segoe UI Variable Display","Segoe UI",Arial';const w=g.measureText(s).width;box(g,1540-w-86,58,w+86,58,29,'rgba(255,255,255,.07)');g.fillStyle=c;g.beginPath();g.arc(1540-w-52,87,10+(d.state==='run'?3*sin(d.now*.006):0),0,7);g.fill();text(g,s,1512,100,36,{a:'right'})}
// The rows of the table "where they look": [name, situation, rules or null, places from which the danger can come there]
export const cases=[['Change to the left lane',1,null,[0,1,3]],['Change to the right lane',2,null,[3,4,5]],['Merge before the lane ends',3,null,[0,1,3]],['Crossing: give way',4,[1],[0,1,4,5]],['Crossing: right before left',4,[5],[4,5]],['Crossing: priority or green',4,[2,4],[]],['Turn right over the bike path',5,null,[4,5]],['Turn left',6,null,[1,2]],['Zebra crossing',7,null,[1,2,4]],['Pass a van in the way',8,null,[1,2]],['Roundabout',9,null,[0,1]],['Make way for the ambulance',10,null,[3,4]]]
export const caseOf=(nav,rule)=>cases.findIndex(c=>c[1]===nav&&(!c[2]||c[2].includes(rule)))
// counts of the hall: for every case the tries and how often each place was looked at in the 3 s before the start
export const counts=()=>({n:cases.map(()=>0),at:cases.map(()=>Array(PLACES).fill(0)),nav:situations.map(()=>[0,0]),why:[0,0,0,0,0,0,0],off:0,time:0,right:0,wrong:0,fam:Array.from({length:VEHICLES},()=>[0,0])})
export function look(d){
 const r=d.robots,o={n:r?.n??0,v:[],place:Array(PLACES).fill(0)};if(!r)return o;for(let i=0;i<r.n;i++){const v=view(r.row(i));o.v.push(v);o.place[zone(v.yaw)]++}return o
}
const MEMORY=INFO+LOOK+CARS*8,name=i=>'Robot '+String(i+1).padStart(3,'0')
export const doing=v=>v.fallen?'Fell down':v.done?'Done':v.nav===0||v.nav===10?(v.go?(v.nav?'Makes way':'Moves aside for nothing'):v.siren>.03?'Hears a siren':'Keeps the distance'):v.go?'Goes now':v.rule===3&&v.light>0?'Waits at the red light':v.ask?'Checks if the way is free':'Drives up'
// ---------------------------------------------------------------- eyes of one robot: the picture itself is drawn by the graphics card, here only the words over it
function eye(g,d,o){
 g.clearRect(0,0,1600,1000);const i=d.eye??0,v=o.v[i];if(!v)return;const z=zone(v.yaw);const pill=(x,y,w,h)=>box(g,x,y,w,h,20,'rgba(5,10,13,.93)');pill(28,28,700,146);pill(1572-430,28,430,146);pill(28,872,1544,104)
 text(g,'Seen by '+name(i),56,92,56,{w:640});text(g,nameOf(v.which)+': '+situations[v.nav].toLowerCase()+(v.nav===4||v.nav===6?', '+rules[v.rule].toLowerCase():''),56,146,38,{c:mid,w:500,fit:650});text(g,places[z],1544,92,56,{w:640,c:mint,a:'right'});text(g,(v.yaw>.02?round(v.yaw*57.3)+'° left':v.yaw<-.02?round(-v.yaw*57.3)+'° right':'straight ahead'),1544,146,40,{c:mid,w:500,a:'right'})
 text(g,doing(v),56,944,56,{w:640,c:v.why?'#ffb0a6':ink});text(g,round(v.v*3.6)+' km/h',1544,944,56,{w:640,a:'right'})
 // how sure it is that it wants to go
 if(v.nav&&!v.done){const w=clamp(v.go?1:v.will/.5,0,1);text(g,'Go',900,944,36,{c:mid});box(g,962,922,300,20,10,'rgba(255,255,255,.20)');if(w>.02)box(g,962,922,max(20,300*w),20,10,v.go?'#fff':mint)}
 // what the detector has found in this picture
 if(d.found)for(const q of d.found){const k=1600/512,x=(q.x-q.w/2)*k,y=(q.y-q.h/2)*k,w=q.w*k,h=q.h*k,c=q.kind>5?amber:mint;g.strokeStyle=c;g.lineWidth=4;g.beginPath();g.roundRect(x,y,w,h,6);g.stroke();if(w>46||h>60){const t=KINDS[q.kind]+(q.kind<6?' '+round(q.dist)+' m':'');g.font='600 25px "Segoe UI Variable Display","Segoe UI",Arial';const l=g.measureText(t).width;box(g,x-2,y-36,l+18,32,7,'rgba(5,10,13,.8)');text(g,t,x+7,y-12,25,{c})}}
 g.strokeStyle='rgba(255,255,255,.75)';g.lineWidth=4;g.beginPath();g.moveTo(780,500);g.lineTo(792,500);g.moveTo(808,500);g.lineTo(820,500);g.stroke()
}
export const eyesGrid=n=>{let best=[1,n],s0=0;for(let c=1;c<=n;c++){const r=ceil(n/c),s=min(1480/c/2.05,810/r);if(s>s0)s0=s,best=[c,r]}return best}
function eyes(g,d,o){
 g.clearRect(0,0,1600,1000);g.fillStyle='#081116';g.fillRect(0,0,1600,150);text(g,'What every robot sees now',60,100,58,{w:640});text(g,o.n+' robots, live',1540,100,40,{c:soft,w:500,a:'right'});const [c,r]=eyesGrid(o.n),sx=1480/c,sy=810/r
 for(let i=0;i<o.n;i++){const v=o.v[i],x=60+(i%c)*sx,y=150+floor(i/c)*sy,w=sx-8,h=sy-8,on=i===d.eye;g.lineWidth=on?6:3;g.strokeStyle=on?'#fff':v.why?red:v.last>0&&v.lastAge<1?mint:'rgba(0,0,0,0)';g.beginPath();g.roundRect(x+1,y+1,w-2,h-2,8);g.stroke();if(sx>120){box(g,x+7,y+h-33,30+String(i+1).length*13,26,7,'rgba(4,9,12,.72)');text(g,String(i+1),x+20,y+h-13,20,{c:mid});if(zone(v.yaw)!==2)box(g,x+w-20,y+h-25,11,11,6,mint)}}
}
// ---------------------------------------------------------------- what the robot has in mind: the street from above, cars that it sees and cars that it only remembers
function mind(g,d,o){
 ground(g,'What it sees and what it remembers');const i=d.eye??0,v=o.v[i];if(!v)return;const r=d.robots.row(i),big=clamp((v.HR-2.3)/11,0,1),X=520,Y=(v.nav===10||v.nav===2?520:640)-90*big,S=(v.nav===9?14:v.nav>3&&v.nav<10?18:13)*(1-.22*big),f=(x,y)=>[X-y*S,Y-x*S],cp=cos(v.psi),sp=sin(v.psi);g.save();g.beginPath();g.roundRect(60,150,920,800,22);g.clip();g.fillStyle='rgba(255,255,255,.035)';g.fillRect(60,150,920,800)
 // road
 g.save();g.translate(X,Y);g.rotate(v.psi);const road=(x0,y0,x1,y1,c)=>{g.fillStyle=c;g.fillRect(-(y1-v.y)*S,-(x1-v.x)*S,(y1-y0)*S,(x1-x0)*S)},line=(x0,y0,x1,y1,dash)=>{g.setLineDash(dash?[3*S,3*S]:[]);g.strokeStyle='rgba(255,255,255,.34)';g.lineWidth=3;g.beginPath();g.moveTo(-(y0-v.y)*S,-(x0-v.x)*S);g.lineTo(-(y1-v.y)*S,-(x1-v.x)*S);g.stroke();g.setLineDash([])},disc=(x,y,m,c)=>{g.fillStyle=c;g.beginPath();g.arc(-(y-v.y)*S,-(x-v.x)*S,m*S,0,7);g.fill()},A=v.x-90,B=v.x+90,l=v.line>-900?v.line:1e4,ground_='#1b2529',path='#3c1f1b'
 if(v.nav<4||v.nav===10){const e=v.nav===3&&v.laneEnd>-900?v.laneEnd:1e4;road(A,-1.75,B,5.25,ground_);road(A,-5.25,min(B,e),-1.75,ground_);line(A,5.2,B,5.2);line(A,1.75,B,1.75,1);line(A,-1.75,min(B,e),-1.75,1);line(A,-5.2,min(B,e),-5.2);if(e<B)line(e,-5.2,e+6,-1.75)}
 else if(v.nav===9){const cx=l+15.9,cy=1.75;road(A,-1.9,cx,5.25,ground_);road(cx,-1.9,B,5.25,ground_);road(cx-3.6,-90,cx+3.6,90,ground_);disc(cx,cy,15,ground_);disc(cx,cy,8,'#16301f');line(A,1.75,l,1.75,1);line(cx+17,1.75,B,1.75,1);g.strokeStyle='rgba(255,255,255,.34)';g.lineWidth=3;g.beginPath();g.arc(-(cy-v.y)*S,-(cx-v.x)*S,15*S,0,7);g.stroke();line(l,-1.75,l,1.6)}
 else{const side=v.nav<7;road(A,-1.9,B,5.25,ground_);if(side){road(l+3,-90,l+10,90,ground_);road(A,-3.45,l+3,-2.05,path);road(l+10,-3.45,B,-2.05,path);line(A,1.75,l,1.75,1);line(l+13,1.75,B,1.75,1)}else line(A,1.75,B,1.75,1);if(v.nav===7){g.fillStyle='rgba(255,255,255,.42)';for(let y=-1.7;y<5.1;y+=1)g.fillRect(-(y+.5-v.y)*S,-(l+4-v.x)*S,.5*S,3*S)}if(side&&(v.rule===1||v.rule===3||v.rule===4)){g.strokeStyle='#fff';g.lineWidth=6;g.setLineDash(v.rule===1?[8,7]:[]);g.beginPath();g.moveTo(-(1.6-v.y)*S,-(l-v.x)*S);g.lineTo(-(-1.75-v.y)*S,-(l-v.x)*S);g.stroke();g.setLineDash([])}}
 g.restore()
 // what the eyes and the three mirrors cover
 const fan=(a,w,x,y,len,c)=>{const [px,py]=f(x,y);const k=g.createRadialGradient(px,py,0,px,py,len);k.addColorStop(0,c+',.42)');k.addColorStop(1,c+',0)');g.fillStyle=k;g.beginPath();g.moveTo(px,py);g.arc(px,py,len,-PI/2-a-w,-PI/2-a+w);g.closePath();g.fill()};fan(v.yaw,.61,.1,.4,560,'rgba(87,224,189');const see=a=>abs(v.yaw-a)<.61,glass='rgba(127,180,255';if(see(.878))fan(PI-.17,.227,.6+1.97*max(0,v.lam),1+.45*max(0,v.lam),560,glass);if(see(-1.216))fan(PI+.131,.183,.6+1.97*max(0,v.lam),-1-.45*max(0,v.lam),560,glass);if(v.lam>=0&&v.lam<.3&&see(-.735))fan(PI,.16,.58,-.05,620,glass)
 const car=(x,y,h,kind,hl,fill,edge,w=3)=>{const [px,py]=f(x,y);g.save();g.translate(px,py);g.rotate(-h);const L=max(hl*2,kind===4?.6:1.6)*S,W=(kind===3||kind===5?.7:kind===4?.6:kind===2||kind===6?2.2:1.84)*S;g.beginPath();g.roundRect(-W/2,-L/2,W,L,min(9,W*.3));if(fill){g.fillStyle=fill;g.fill()}if(edge){g.strokeStyle=edge;g.lineWidth=w;g.stroke()}g.restore()},half=(k,c=0)=>k===3||k===5?1:k===4?.28:k===2?(c&1?5.9:2.96):k===6?2.96:2.3
 for(let k=0;k<CARS;k++){const q=r.subarray(INFO+LOOK+8*k,INFO+LOOK+8+8*k);if(!q[4])continue;const dx=q[0]-v.x,dy=q[1]-v.y;car(dx*cp+dy*sp,-dx*sp+dy*cp,q[2]-v.psi,q[4],half(q[4],q[5]),null,'rgba(255,255,255,.42)')}
 for(let k=0;k<MEM;k++){const q=r.subarray(MEMORY+4*k,MEMORY+4+4*k);if(!q[3])continue;const a=clamp(1-q[2]/4,.12,1),m=half(q[3]);car(q[0],q[1],0,q[3],min(m,2.3),q[2]<.25?'rgba(87,224,189,.95)':`rgba(242,176,76,${.25+.65*a})`,null)}
 const slab=(x,y,h,l,w,c)=>{const [px,py]=f(x,y);g.save();g.translate(px,py);g.rotate(-h);g.fillStyle=c;g.beginPath();g.roundRect(-w*S,-l*S,2*w*S,2*l*S,min(9,w*S*.6));g.fill();g.restore()},hw=.95+.325*max(0,v.lam<0?glassOf(v.which):v.lam),rear=v.LT>0?min(v.HR,3.2):v.HR;if(v.LT>0){const dx=v.tx-v.x,dy=v.ty-v.y;slab(dx*cp+dy*sp,-dx*sp+dy*cp,v.th-v.psi,v.half,hw,'#aebcc0')}slab((v.HL-rear)/2,0,0,(v.HL+rear)/2,hw,'#eef3f4');g.restore()
 text(g,name(i),1030,208,54,{w:640});text(g,nameOf(v.which),1032,252,34,{c:mint,w:560,fit:510});text(g,situations[v.nav],1032,292,34,{c:soft,w:500,fit:510});text(g,weather[v.sky]+(v.rule?', '+rules[v.rule].toLowerCase():''),1032,330,34,{c:soft,w:500,fit:510})
 ;[[mint,'sees it now'],[amber,'remembers it'],['','is there, not noticed']].forEach(([c,n],k)=>{const y=384+k*50;if(c)box(g,1034,y-27,24,32,7,c);else{g.strokeStyle='rgba(255,255,255,.5)';g.lineWidth=3;g.beginPath();g.roundRect(1035,y-26,22,30,7);g.stroke()}text(g,n,1078,y,36,{c:mid,w:500})})
 text(g,'Last look at',1032,584,38,{w:640});places.forEach((p,k)=>{const y=638+k*50,a=v.ages[k],w=clamp(1-a/6,0,1);text(g,p,1034,y,34,{c:mid,w:500});box(g,1262,y-22,150,16,8,'rgba(255,255,255,.09)');if(w>.02)box(g,1262,y-22,max(16,150*w),16,8,a<.12?'#fff':mint);text(g,a<.12?'now':a>=9?'long ago':a.toFixed(1)+' s',1540,y,32,{a:'right',w:560,fit:120})})
}
// ---------------------------------------------------------------- where they look
function where(g,d){
 ground(g,'Where they look before they go');chip(g,d);const c=d.counts,few=c&&c.n.reduce((a,b)=>a+b,0)>=cases.length*4,X=650,W=149,Y=224,H=57;places.forEach((p,k)=>{const [a,b]=p.split(' ');text(g,a,X+W*(k+.5),b?172:200,28,{c:mid,a:'center',w:560});if(b)text(g,b,X+W*(k+.5),204,28,{c:mid,a:'center',w:560})})
 cases.forEach(([n,,,need],i)=>{const y=Y+i*H,m=few?c.n[i]:0,q=m>=4?c.at[i].map(v=>100*v/m):trained.where?.[i];text(g,n,60,y+39,34,{c:mid,w:540,fit:560});for(let k=0;k<PLACES;k++){const x=X+W*k,v=q?.[k]??0;box(g,x+4,y+4,W-8,H-8,10,'rgba(255,255,255,.05)');if(q){g.globalAlpha=.06+.94*(v/100)**1.15;box(g,x+4,y+4,W-8,H-8,10,mint);g.globalAlpha=1;text(g,round(v)+' %',x+W/2,y+40,31,{a:'center',w:600,c:v>58?'#05140f':ink})}if(need.includes(k)){g.strokeStyle='#fff';g.lineWidth=4;g.beginPath();g.roundRect(x+6,y+6,W-12,H-12,9);g.stroke()}}})
 g.strokeStyle='#fff';g.lineWidth=4;g.beginPath();g.roundRect(62,934,34,28,7);g.stroke();text(g,'The danger can come from here. Nobody told them: they are paid only for driving well.',114,960,34,{c:soft,w:500,fit:1420})
}
// ---------------------------------------------------------------- learning curves
function curve(g,d){
 ground(g,'How they learn');const live=d.state!=='idle'&&d.steps>0||d.shown==='own',x=150,y=230,w=1040,h=540,lo=live?0:40,sets=live?{own:{n:'Your training',c:ways.morph[1],L:d.log.map(q=>[q.steps/1e6,q.right])}}:Object.fromEntries(Object.entries(curves??{}).map(([k,L])=>[k,{n:ways[k][0],c:ways[k][1],L}])),all=Object.values(sets).filter(q=>q.L.length>1),end=max(.1,...all.flatMap(q=>q.L.map(p=>p[0])))
 text(g,live?'Situations done right, while they try things out':'Situations done right in training. Growing vehicle: mean of all vehicles so far',60,184,34,{c:soft,w:500,fit:1480});axis(g,x,y,w,h,lo,100,live?25:10);const X=s=>x+w*s/end,Y=v=>y+h*(1-(clamp(v,lo,100)-lo)/(100-lo))
 if(!all.length){text(g,live?'The curve starts with the training':'The curves come with the training',x+w/2,y+h/2,42,{c:soft,w:500,a:'center'});return}
 for(const q of all){g.beginPath();q.L.forEach((p,i)=>i?g.lineTo(X(p[0]),Y(p[1])):g.moveTo(X(p[0]),Y(p[1])));g.lineJoin='round';g.strokeStyle=q.c;g.lineWidth=q===all[0]?8:5;g.stroke();const p=q.L.at(-1);g.fillStyle='#081116';g.beginPath();g.arc(X(p[0]),Y(p[1]),14,0,7);g.fill();g.fillStyle=q.c;g.beginPath();g.arc(X(p[0]),Y(p[1]),10,0,7);g.fill()}
 ends(g,all.map(q=>({n:q.n,c:q.c,y:Y(q.L.at(-1)[1])+10})),x+w+22,42,330);for(const k of [0,.25,.5,.75,1])text(g,k?(end*k).toFixed(end<10?1:0):'0',x+w*k,y+h+46,31,{c:soft,w:500,a:'center'});text(g,'million decisions, one is 0.1 s of driving',x+w/2,y+h+88,31,{c:soft,w:500,a:'center'})
 const m=all[0].L.at(-1);text(g,m[1].toFixed(1)+' %',60,944,88,{w:640});text(g,live?'in your training, after '+big(m[0]*1e6)+' decisions':'the growing vehicle at the end, '+int(m[0]*1e5/3600)+' hours at the wheel',400,938,36,{c:mid,w:500,fit:1140})
}
// ---------------------------------------------------------------- how they do, situation by situation
function results(g,d,o){
 ground(g,'Traffic school');chip(g,d);const c=d.counts,n=c?c.right+c.wrong:0,few=n>=30,off=c?.time>200?100*c.off/c.time:null;text(g,few?(100*c.right/n).toFixed(1)+' %':'–',60,258,118,{w:640});text(g,few?'of '+int(n)+' situations done right':'The first situations are under way',62,306,34,{c:soft,w:500,fit:760});text(g,off==null?'–':off.toFixed(0)+' %',1540,258,118,{w:640,a:'right'});text(g,'of the time the eyes are not on the road',1540,306,34,{c:soft,w:500,a:'right',fit:640})
 situations.forEach((s,k)=>{const y=372+k*44,q=c?.nav[k]??[0,0],v=q[0]?100*q[1]/q[0]:null;text(g,s,62,y,32,{c:mid,w:500,fit:470});box(g,560,y-21,540,20,10,'rgba(255,255,255,.08)');if(v!=null)box(g,560,y-21,max(20,5.4*v),20,10,mint);text(g,v==null?'–':round(v)+' %',1220,y,34,{a:'right'});text(g,q[0]?int(q[0])+' tries':'',1540,y,30,{a:'right',c:soft,w:500})})
 const w=c?.why??[0,0,0,0,0,0,0];[['Crash, tipped over',w[1]+w[6]],['Cut somebody off',w[2]],['Red light',w[3]],['Lost the wheel',w[4]],['Did not go',w[0]+w[5]]].forEach(([t,v],k)=>{const x=62+k*300;box(g,x,870,284,82,16,'rgba(255,255,255,.05)');text(g,int(v),x+20,928,48,{w:640});text(g,t,x+266,925,27,{c:soft,w:500,a:'right',fit:170})})
}
// ---------------------------------------------------------------- success over the whole family: the aim of this hall
// colours of the ways to train, checked for colour-blind readers on this ground; every line also has its name at its end
export const ways={morph:['Growing vehicle','#1fae8a'],plain:['Truck at once','#3987e5'],scratch:['From zero','#c98500'],zero:['Car brain, untrained','#8b989e']}
const axis=(g,x,y,w,h,lo,hi,step)=>{for(let v=lo;v<=hi;v+=step){const q=y+h*(1-(v-lo)/(hi-lo));g.strokeStyle=grid;g.lineWidth=2;g.beginPath();g.moveTo(x,q);g.lineTo(x+w,q);g.stroke();text(g,v+' %',x-16,q+11,31,{c:soft,w:500,a:'right'})}}
// names at the ends of the lines, moved apart when they would touch
const ends=(g,L,x,gap,o)=>{L.sort((a,b)=>a.y-b.y);for(let i=1;i<L.length;i++)L[i].y=max(L[i].y,L[i-1].y+gap);for(const q of L){box(g,x,q.y-13,26,8,4,q.c);text(g,q.n,x+38,q.y,31,{c:mid,w:560,fit:o})}}
function familyPanel(g,d){
 const table=whole??family      // head, hands and feet together; before that is measured, the head alone
 ground(g,'One driver for every vehicle');chip(g,d);const x=150,y=210,w=1010,h=520,X=k=>k<FAMILY?x+w*.74*k/16:x+w*(.80+.0667*(k-FAMILY)),lo=min(50,...Object.values(table??{}).flatMap(q=>Object.values(q).map(b=>floor(b[1]/20)*20))),Y=v=>y+h*(1-(clamp(v,lo,100)-lo)/(100-lo));text(g,whole?'Situations done right by head, hands and feet together':'Situations done right',60,176,34,{c:soft,w:500});axis(g,x,y,w,h,lo,100,lo<50?20:10)
 box(g,X(FAMILY)-32,y-6,X(FAMILY+3)-X(FAMILY)+64,h+12,14,'rgba(255,255,255,.045)')
 const names=[];for(const [k,[n,c]] of Object.entries(ways)){const q=table?.[k];if(!q)continue;const p=Object.entries(q).map(([a,b])=>[+a,b]).sort((a,b)=>a[0]-b[0]),line=p.filter(a=>a[0]<FAMILY);g.lineJoin='round';g.strokeStyle=c;g.lineWidth=k==='morph'?8:5;g.beginPath();line.forEach(([a,b],i)=>i?g.lineTo(X(a),Y(b[0])):g.moveTo(X(a),Y(b[0])));g.stroke();for(const [a,b] of p){g.strokeStyle=c;g.lineWidth=3;if(b[2]>b[1]){g.beginPath();g.moveTo(X(a),Y(b[1]));g.lineTo(X(a),Y(b[2]));g.stroke()}g.fillStyle='#081116';g.beginPath();g.arc(X(a),Y(b[0]),12,0,7);g.fill();g.fillStyle=c;g.beginPath();g.arc(X(a),Y(b[0]),9,0,7);g.fill()}const e=p.at(-1);if(e)names.push({n,c,y:Y(e[1][0])+10})}
 ends(g,names,x+w+22,42,360);if(!names.length)text(g,'The comparison starts after the training',x+w/2,y+h/2,40,{c:soft,w:500,a:'center'})
 for(const k of [0,4,8,12,16])text(g,k===0?'Car':k===16?'40 t':k===4?'Van':k===8?'Lorry':'Trailer',X(k),y+h+44,31,{c:mid,w:560,a:'center'});for(let k=0;k<4;k++)text(g,short(FAMILY+k),X(FAMILY+k),y+h+44,29,{c:mid,w:560,a:'center'});text(g,'trained: from the car to the road train',x+w*.37,y+h+86,30,{c:soft,w:500,a:'center'});text(g,'never trained',X(FAMILY+1.5),y+h+86,30,{c:soft,w:500,a:'center'})
 // what the robots in this hall do just now
 const F=d.counts?.fam;let n=0,r=0;const fleet=new Set;if(F)F.forEach(([a,b],k)=>{n+=a;r+=b;if(a)fleet.add(k)});text(g,n>=30?(100*r/n).toFixed(0)+' %':'–',60,944,96,{w:640});text(g,n>=30?'of '+int(n)+' situations done right in this hall, by '+fleet.size+' kinds of vehicles':'The first situations in this hall are under way',300,938,36,{c:mid,w:500,fit:1240})
}
// ---------------------------------------------------------------- the driver place in numbers: what changes between the car and the vehicle of the chosen robot
// the same formulas as in gym/engine/truck.h
const mix_=(a,b,l)=>a+(b-a)*l,grow=(a,b,l)=>a*(b/a)**l
function placePanel(g,d,o){
 const v=o.v[d.eye??0];ground(g,'The driver place grows with the vehicle');if(!v)return;const k=v.which,l=lamOf(k),q=glassOf(k),m=k<FAMILY?k/16:[.12,.42,.18,1][k-FAMILY],e=eyeOf(k),w=cabAt(cabOf(k)/8).wheel;text(g,nameOf(k),60,176,40,{c:mint,w:600});text(g,'driven by '+name(d.eye??0),1540,176,34,{c:soft,w:500,a:'right'});text(g,'Car',1010,232,32,{c:soft,w:560,a:'right'});text(g,'Here',1540,232,32,{c:mid,w:600,a:'right'})
 const R=[['Steering wheel, diameter','cm',34.6,w.R*200/SCALE,46,0],['Slope of the wheel','°',14,w.tilt,40,0],['Eyes above the road','m',1.28,e[2],2.8,2],['Width without mirrors','m',2,mix_(2,2.55,q),2.8,2],['Length, front to rear','m',4.6,v.HL+v.HR,18,1],['Best acceleration','m/s²',4.5,k===20?grow(4.5,1,1):grow(4.5,1,m),5,1],['Hardest braking','m/s²',9,mix_(9,6.5,m),10,1],['Things look smaller in the right mirror','×',4.2,mix_(4.2,5.38,q),6,1]]
 R.forEach(([n,u,a,b,top,f],i)=>{const y=292+i*82;text(g,n,60,y,34,{c:mid,w:500,fit:650});text(g,a.toFixed(f)+' '+u,1010,y,34,{c:soft,w:560,a:'right'});box(g,1050,y-22,270,18,9,'rgba(255,255,255,.08)');box(g,1050,y-22,max(18,270*min(1,b/top)),18,9,ways.morph[1]);g.fillStyle='#fff';g.fillRect(1050+270*min(1,a/top)-2,y-29,4,32);text(g,b.toFixed(f)+' '+u,1540,y,36,{a:'right',w:600})})
 text(g,'White mark: the car. The wheel is shown in real size, the robot has one of 78 %.',60,962,31,{c:soft,w:500,fit:1480})
}
// ---------------------------------------------------------------- how it works
function idea(g,d,o){
 ground(g,'How a car driver becomes a truck driver');const beat=(d.now*.00012)%1,X=l=>110+1240*l,base=470,ink_='#c9d6d9'
 // the vehicle that grows: car, van, lorry, road train
 g.strokeStyle='rgba(255,255,255,.22)';g.lineWidth=3;g.beginPath();g.moveTo(60,base);g.lineTo(1540,base);g.stroke();const wheel=(x,r)=>{g.fillStyle='#081116';g.beginPath();g.arc(x,base-r,r,0,7);g.fill();g.strokeStyle=ink_;g.lineWidth=4;g.stroke()},S=21
 const now=k=>abs(beat*4.6-.3-k)<.5,draw=(k,x,f)=>{g.save();g.globalAlpha=now(k)?1:.5;g.fillStyle=now(k)?ways.morph[1]:'#5b6b72';f(x);g.restore()}
 draw(0,70,x=>{g.beginPath();g.moveTo(x,base-14);g.lineTo(x+4,base-34);g.lineTo(x+26,base-38);g.lineTo(x+40,base-58);g.lineTo(x+80,base-58);g.lineTo(x+97,base-34);g.lineTo(x+99,base-14);g.closePath();g.fill();wheel(x+20,12);wheel(x+78,12)})
 draw(1,290,x=>{g.beginPath();g.moveTo(x,base-14);g.lineTo(x+3,base-46);g.lineTo(x+24,base-84);g.lineTo(x+146,base-84);g.lineTo(x+146,base-14);g.closePath();g.fill();wheel(x+26,13);wheel(x+116,13)})
 draw(2,570,x=>{g.beginPath();g.roundRect(x,base-98,46,84,8);g.fill();g.fillRect(x+52,base-112,158,92);wheel(x+24,17);wheel(x+162,17)})
 draw(3,930,x=>{g.beginPath();g.roundRect(x,base-124,54,110,8);g.fill();g.fillRect(x+66,base-130,430,102);wheel(x+26,18);wheel(x+92,18);for(let i=0;i<3;i++)wheel(x+330+i*44,18)})
 ;[['Car',70],['Van',290],['Lorry',570],['Road train, 40 t',930]].forEach(([n,x])=>text(g,n,x,base+44,34,{c:mid,w:560}));{const x=70+1356*beat;box(g,70,base+66,1356,8,4,'rgba(255,255,255,.10)');box(g,70,base+66,max(8,x-70),8,4,ways.morph[1])}
 text(g,'The brain of the car driver keeps everything it knows. Its vehicle grows in 16 small steps.',60,196,36,{c:mid,w:500,fit:1480});text(g,'Half of the practice is with the newest vehicle, half with all smaller ones. A pull towards the car driver keeps the old skill.',60,244,36,{c:soft,w:500,fit:1480})
 const card=(x,t,s)=>{box(g,x,620,470,320,24,'rgba(255,255,255,.05)');text(g,t,x+32,684,40,{w:640,fit:410});s.forEach((q,i)=>text(g,q,x+32,740+i*46,33,{c:soft,w:500,fit:410}))}
 card(60,'New for the head',['Mirrors sit elsewhere and','show less than in the car.','Wide angle mirrors on both','sides, none in the middle.']);card(565,'New for the feet',['Slow to start, slow to stop:','air brakes wait 0.35 s.','Longer gaps, earlier','braking, creeping turns.']);card(1070,'New for the hands',['A larger, flatter wheel,','further away. The trailer','cuts the corner by metres:','drive in deep, then turn.'])
}
// ---------------------------------------------------------------- numbers of the training
function numbers(g,d){
 const live=d.state!=='idle'&&d.steps>0||d.shown==='own',t=live?{seconds:d.seconds,steps:d.steps,speed:d.speed,robots:d.learn,memory:d.bytes/1048576,where:'in the browser'}:{...trained,where:'on one processor'};ground(g,live?'Your training in numbers':'How this policy was trained');const [a,b]=t.seconds>0?clock(t.seconds):['–',''],tile=(i,label,v,u,sub)=>{const x=60+(i%2)*750,y=150+floor(i/2)*268;box(g,x,y,730,248,26,'rgba(255,255,255,.045)');text(g,label,x+36,y+60,38,{c:mid});const l=text(g,v,x+34,y+166,118,{w:640,fit:470});text(g,u,x+34+l+18,y+166,46,{c:soft,w:560,fit:730-l-90});text(g,sub,x+36,y+218,34,{c:soft,w:500,fit:660})}
 tile(0,'Time to train',a,b,live?'the looking brain':'the looking brain, beginning as the car driver');tile(1,'Speed of the training',t.speed?int(t.speed/1000)+',000':'–','decisions per second','traffic and learning together, '+t.where);tile(2,'Practice',t.steps?int(t.steps*.1/3600):'–','hours at the wheel',t.steps?big(t.steps)+' decisions':'');tile(3,'Faster than real time',t.speed?int(t.speed*.1):'–','times','every decision is 0.1 s of driving');tile(4,'Drivers that learn together',t.robots?int(t.robots):'–','','each one in its own traffic');tile(5,'Memory',t.memory?int(t.memory):'–','MB','all drivers and the learner')
}
function header(g,d){g.fillStyle='#060c10';g.fillRect(0,0,3200,120);const a=text(g,'Tanit',40,88,84,{w:680}),b=text(g,'RL',44+a,88,84,{c:mint,w:680});text(g,'Gym',50+a+b,88,84,{w:680});const [s,c]=status(d);g.fillStyle=c;g.beginPath();g.arc(760,60,16+(d.state==='run'?4*sin(d.now*.006):0),0,7);g.fill();text(g,s,800,80,58,{w:600});text(g,'From car to truck',1500,80,58,{c:mid,w:560});text(g,int(d.robots?.n??0)+' robots in this hall'+(d.state!=='idle'&&d.learn?', '+int(d.learn)+' learn':''),3160,80,58,{c:mid,w:560,a:'right'})}
const kinds={eye:[eye,60],eyes:[eyes,140],mind:[mind,50],where:[where,500],curve:[curve,700],results:[results,300],family:[familyPanel,600],place:[placePanel,300],idea:[idea,140],numbers:[numbers,500],header:[header,500]}
export class TruckBoards extends Dashboards{
 // eyeMap: the finished picture of the eye camera. street: the panoramas of all robots
 constructor(o,{eyeMap,stations}){
  super({...o,set:{kinds,order:['family','idea','curve','mind','place','where'],end:['family','eye','eyes','curve'],look,focus:()=>null}});const S=stations.streetView,light='vec3 screenToLight(vec3 c){return c*(c*(c*.305306011+.682171111)+.012522878);}',mk=(u,f)=>new T.ShaderMaterial({uniforms:u,vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:f})
  this.panels.eye.m.dispose();this.panels.eye.m=mk({pic:{value:eyeMap},words:{value:this.panels.eye.t}},`uniform sampler2D pic,words;varying vec2 u;${light}void main(){vec4 w=texture2D(words,u);vec3 c=mix(screenToLight(texture2D(pic,u).rgb)*1.25,w.rgb,w.a);gl_FragColor=vec4(c*1.45,1.);}`)
  this.panels.eyes.m.dispose();this.grid={value:new T.Vector2(...eyesGrid(stations.n))};this.panels.eyes.m=mk({...stations.U,all:{value:S.all.target.texture},tiles:{value:S.all.tex},words:{value:this.panels.eyes.t},grid:this.grid,n:{value:stations.n}},`uniform sampler2D all,tiles,words,poseB;uniform vec2 grid;uniform float n;varying vec2 u;${light}
   void main(){vec2 p=vec2(u.x*1600.,(1.-u.y)*1000.)-vec2(60.,150.),s=vec2(1480.,810.)/grid,k=floor(p/s),q=(p-k*s)/(s-8.);float i=k.x+k.y*grid.x;vec3 c=vec3(.0024,.0056,.0080);if(p.x>=0.&&p.y>=0.&&k.x<grid.x&&k.y<grid.y&&i<n&&q.x<1.&&q.y<1.){int r=int(i+.5);vec4 a=texelFetch(tiles,ivec2(0,r),0),b=texelFetch(tiles,ivec2(1,r),0);float yaw=texelFetch(poseB,ivec2(${LOOKPX+1},r),0).x,w=1.22,h=w*(s.y-8.)/(s.x-8.),az=yaw+(.5-q.x)*w,el=(.5-q.y)*h-.02;vec2 g=vec2(mod(b.x-az,6.2831853)/b.y,clamp((el-b.z)/b.w,.01,.99));
    c=screenToLight(textureLod(all,a.xy+g*a.zw,0.).rgb)*1.25;}vec4 w=texture2D(words,u);gl_FragColor=vec4(mix(c,w.rgb,w.a)*1.45,1.);}`)
 }
}
