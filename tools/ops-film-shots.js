// The shots of the two films about the operation center. A = the drawing functions of ops-film-page.js, A.data = results of the studies and the list of moments.
import {drawDesk,DESK,drawSense,drawTimeline,drawCauses,drawLibrary,drawReleases,hm} from '../src/ops-board.js'
import {cases,play} from '../src/ops-cases.js'
import {clock} from '../src/ops-incident.js'
const town={taxis:12,bots:10,humanoids:4,operators:6,group:8,taxiDemand:5,botDemand:4,walkDemand:6,stress:1,seed:7}
export const RUNS={
 town:{config:town,hour:9.2},
 // every desk is used: the picture of the full control room
 room:{config:{...town,taxis:24,bots:20,humanoids:10,operators:24,group:4,taxiDemand:5,botDemand:4,walkDemand:6,seed:11},hour:11},
 night:{config:{...town,seed:9,weather:'rain'},hour:21.4},
 learned:{config:{...town,seed:7},old:{stress:12},weeks:6,hour:14.2,
  // from second 40 on: the first taxi that drives beside parked cars meets the child
  tick(s,t){if(t<40||s.done)return;const c=s.center,M=s.live.mover;for(const q of c.systems)if(q.kind==='taxi'&&q.leg&&q.moving&&!q.event&&q.stage==='trip'&&M.stage(q,{id:'child',p:{v:42,d:6,run:2.4,deep:.8,grip:1},from:'injected'})){c.k.injected=(c.k.injected??0)+1;s.done=q.id;return}}}
}
const {min,max,sin,cos,PI,floor}=Math
// ---- helpers
const rows=(A,run,f)=>A.data.scout[run].filter(f).map(r=>({t:r[0],id:r[1],state:r[2],event:r[3],moment:r[4],at:r[5],x:r[6],y:r[7],h:r[8],stop:r[9],party:r[10]}))
const pick=(A,name,run,f,n=0)=>A.keep[name]??=rows(A,run,f)[n]
/** Camera at a place beside a stop: f metres ahead and r metres to the right of a system that stands there with heading h. */
const beside=(m,{f=5,r=3,up=1.7,look=1,to=[0,0],fov=44})=>s=>{const o=s.origin,X=m.x+sin(m.h)*f+cos(m.h)*r,Y=m.y+cos(m.h)*f-sin(m.h)*r,tx=m.x+sin(m.h)*to[0]+cos(m.h)*to[1],ty=m.y+cos(m.h)*to[0]-sin(m.h)*to[1],b=s.unit(m.id)?.body,g=b?.ground??0,dx=tx-X,dy=ty-Y,D=Math.hypot(dx,dy);return {x:o.x+X,y:g+up,z:o.z-Y,h:Math.atan2(dx,dy),tilt:-Math.atan2(up-look,D)*180/PI,fov,focus:{x:o.x+m.x,z:o.z-m.y}}}
/** Flight: from a to b (X east, Y north, up), always looking at the target. */
const fly=(a,b,q,to,fov=50)=>s=>{const o=s.origin,X=a[0]+(b[0]-a[0])*q,Y=a[1]+(b[1]-a[1])*q,U=a[2]+(b[2]-a[2])*q,dx=to[0]-X,dy=to[1]-Y,D=Math.hypot(dx,dy);return {x:o.x+X,y:U,z:o.z-Y,h:Math.atan2(dx,dy),tilt:-Math.atan2(U-(to[2]??2),D)*180/PI,fov,focus:{x:o.x+to[0],z:o.z-to[1]}}}
const hallAt=A=>{const H=A.scene.hall,o=A.scene.origin;return [H.x-o.x,o.z-H.z]}
const chip=(A,s,x,y,o)=>A.tag(s,x,y,o)
const live=A=>A.scene.live,center=A=>A.scene.center
/** A panel drawn by the same function as the display in the hall. */
const panel=(A,x,y,w,h,W,H,f)=>{const g=A.g,u=A.u;g.save();g.beginPath();g.roundRect(x*u,y*u,w*u,h*u,16*u);g.clip();g.translate(x*u,y*u);g.scale(w*u/W,h*u/H);f(g,W,H);g.restore();A.box(x,y,w,h,16,'rgba(0,0,0,0)','rgba(63,240,194,.35)',1.5)}
const room=(A,a,b,q)=>({hall:A.between(a,b,q)})
const P={
 door:{x:0,y:2.0,z:26,h:0,tilt:4,fov:58},lobby:{x:0,y:1.95,z:17.5,h:0,tilt:4,fov:60},
 back:{x:-9.5,y:4.9,z:6.6,h:.40,tilt:-10,fov:60},high:{x:7.5,y:4.6,z:5.6,h:-.30,tilt:-7,fov:58},
 wall0:{x:0,y:3.4,z:4.2,h:0,tilt:2,fov:62},wall1:{x:0,y:3.1,z:-1.5,h:0,tilt:4,fov:56},
 desk0:{x:1.7,y:1.95,z:-5.4,h:-.35,tilt:-12,fov:56},desk1:{x:.62,y:1.55,z:-6.75,h:-.12,tilt:-11,fov:50},
 inc0:{x:22.6,y:2.9,z:-.6,h:.78,tilt:-12,fov:60},inc1:{x:25.2,y:2.5,z:-2.6,h:.66,tilt:-11,fov:56},
 sc0:{x:-22.6,y:2.9,z:-1.4,h:-.78,tilt:-12,fov:60},sc1:{x:-25.0,y:2.5,z:-3.6,h:-.66,tilt:-11,fov:56}
}
const fleet=[
 {id:'open',secs:7,level:1,fadeIn:.8,title:'Tanit Operation Center',note:'Robotaxis, delivery bots and humanoid robots in TaniWorld, watched by one team',
  async draw(t,A,T){const q=A.ease(t/T);A.full(await A.world('town',2+t,{pose:s=>{const H=hallAt(A);return fly([-560,1010,150],[H[0]+62,H[1]-92,24],q,[H[0]+(1-q)*140,H[1]-(1-q)*60,3],52)(s)}},{hour:8.6}))}},
 {id:'yard',secs:6,level:2,title:'One hall, three kinds of autonomous systems',note:'All of them start here in the morning, after a signed daily check',
  async draw(t,A,T){const q=A.ease(t/T);A.full(await A.world('town',9.5+t,{pose:fly([-975,1101,4.6],[-1013,1099,3.1],q,[-1003-18*q,1122+6*q,1.4],50)},{hour:8.6}))}},
 {id:'desk',secs:7,level:2,title:'A person confirms every mission',note:'The operator gives goals and releases. Steering from the desk is not allowed: that would be remote driving, a different law',
  async draw(t,A,T){A.full(await A.world('town',17+t,room(A,P.desk0,P.desk1,t/T),{hour:9.2}))}},
 {id:'board',secs:8,level:2,build:1,title:'The guest gets in',note:'The taxi waits until everybody sits, the belts are closed and the door is shut',
  async draw(t,A,T){const m=pick(A,'m','town',r=>r[2]==='boarding'&&r[5]==='stop'&&r[0]>20&&/Marktplatz 1/.test(r[9]));A.full(await A.world('town',m.t+1.5+t*1,{pose:beside(m,{f:6.4,r:3.4,up:1.75,look:1.15,to:[0,1.0],fov:46})},{hour:9.4}));chip(A,`${m.id}   ${m.party} ${m.party===1?'guest':'guests'}`,84,84,{c:A.mint})}},
 {id:'ride',secs:7,level:2,title:'Nobody at the wheel',note:'Seen from the seat of the guest. All cars, people and lights are simulated',
  async draw(t,A,T){const m=pick(A,'m','town',r=>r[2]==='trip'&&r[1].startsWith('T')&&r[0]>45);A.full(await A.world('town',m.t+9+t,{mode:'seat',id:m.id,yaw:-.16,tilt:-3,cut:t===0},{hour:9.5}))}},
 {id:'out',secs:7,level:2,title:'Arrived',note:'When everybody is out and the door is shut, the taxi looks for a free parking space and waits there for the next mission',
  async draw(t,A,T){const m=pick(A,'m','town',r=>r[2]==='leaving'&&r[5]==='stop'&&r[0]>700&&r[10]>1);A.full(await A.world('town',m.t+1.4+t*1.15,{pose:beside(m,{f:5.6,r:5,up:1.7,look:1.1,to:[-.9,1.3],fov:42})},{hour:9.6}));chip(A,`${m.id}   mission done`,84,84,{c:A.mint})}},
 {id:'bot',secs:7,level:2,build:1,title:'TanitBot',note:'77 cm long, six wheels, 10 kg of goods, at most 6 km/h on the pavement',
  async draw(t,A,T){const m=pick(A,'m','town',r=>r[1]==='B-05'&&r[2]==='trip');A.full(await A.world('town',m.t+6+t,{pose:A.round(m.id,{yaw:A.free('town',m.id,m.t+6,T,{dist:2.5,turn:.12,yaws:[PI-.75,PI+.55,PI-1.1,PI+.9,.7,-.8]})+t*.12,dist:2.5,up:.85,look:.42,fov:40})},{hour:10}))}},
 {id:'meet',secs:6,level:2,title:'It shares the pavement with people',note:'It makes room, slows down beside people and drives round benches and bins',
  async draw(t,A,T){const m=pick(A,'m','town',r=>r[1].startsWith('B')&&r[2]==='meets'&&r[0]>150);A.full(await A.world('town',m.t-3.4+t,{pose:A.round(m.id,{yaw:A.free('town',m.id,m.t-3.4,T,{dist:3.6,yaws:[PI-.5,PI+.5,.5,-.5,PI-.9,PI+.9,.9,-.9]}),dist:3.6,up:1.5,look:.7,fov:50})},{hour:10.2}))}},
 {id:'cross',secs:7,level:2,title:'It waits at the kerb',note:'It crosses only when the road is free',
  async draw(t,A,T){const m=A.keep.m??=rows(A,'town',r=>r[1].startsWith('B')&&r[2]==='crosses'&&r[0]>240)[0];A.full(await A.world('town',m.t-2+t,{pose:A.round(m.id,{yaw:A.free('town',m.id,m.t-2,T,{dist:4.6,yaws:[.55,-.55,.9,-.9,.2,-.2,1.3,-1.3]}),dist:4.6,up:1.9,look:.5,fov:48})},{hour:10.3}))}},
 {id:'lid',secs:6,level:2,title:'Goods arrive',note:'The box opens only at the right stop',
  async draw(t,A,T){const m=pick(A,'m','town',r=>r[2]==='handover'&&r[1].startsWith('B'));A.full(await A.world('town',m.t+1+t,{pose:A.round(m.id,{yaw:A.free('town',m.id,m.t+1,T,{dist:2.7,yaws:[PI+.9,PI-.9,PI+.5,PI-.5,1.2,-1.2,.7,-.7]}),dist:2.7,up:1.25,look:.5,fov:46})},{hour:10.4}))}},
 {id:'robot',secs:7,level:2,build:1,title:'Humanoid robots walk from A to B',note:'Unitree G1, 1.32 m tall. Up to 4.4 km/h, on pavements and crossings only',
  async draw(t,A,T){const m=pick(A,'m','town',r=>r[1].startsWith('H')&&r[2]==='trip'&&r[0]>200);A.full(await A.world('town',m.t+12+t,{pose:A.round(m.id,{yaw:A.free('town',m.id,m.t+12,T,{dist:3.6,turn:.05,yaws:[PI-.6,PI+.6,PI-.3,PI+.3,PI-.95,PI+.95,.6,-.6]})+t*.05,dist:3.6,up:1.25,look:.8,fov:42})},{hour:11}))}},
 {id:'control',secs:8,level:3,title:'The control room',note:'24 desks, here all in use for 54 systems. The wall shows the fleet, the live map and the load of every operator',
  async draw(t,A,T){A.full(await A.world('room',240+t*2,room(A,P.back,P.high,t/T),{hour:11}))}},
 {id:'help',secs:9,level:3,build:1,title:'A system asks, a person decides',note:'The system stops and proposes what it can do. The operator looks at the sensor picture and releases the proposal',
  async draw(t,A,T){const ask=r=>r[2]==='asks'&&['question','blocked','crowd','stuck'].includes(r[3])&&r[0]>240,m=A.keep.m??=rows(A,'town',r=>ask(r)&&r[1][0]==='T')[0]??rows(A,'town',ask).at(-1),s=await A.world('town',m.t-1.5+t*1.6,{pose:A.round(m.id,{yaw:A.free('town',m.id,m.t-1.5,T*1.6,{dist:8.5,up:3.1,yaws:[PI-.55,PI+.55,.5,-.5,PI-.2,.15,PI-.9,PI+.9]}),dist:8.5,up:3.1,look:1,fov:58,aim:.42})},{hour:11.5});A.full(s)
   const c=center(A),e=c.byId.get(m.id),i=max(0,c.crew.findIndex(o=>o.group.includes(m.id)));c.crew[i].look_=m.id;A.g.save();A.g.globalAlpha=A.ease(t/.8);panel(A,1010,70,840,560,DESK[0],DESK[1],g=>drawDesk(g,c,i,live(A),live(A).history));A.g.restore();c.crew[i].look_=undefined}},
 {id:'night',secs:7,level:3,title:'Also at night and in the rain',note:'Rain lowers the speed. In a storm or on ice the operation stops, as the approval says',
  async draw(t,A,T){const m=pick(A,'m','night',r=>r[2]==='trip'&&r[1].startsWith('T')&&r[0]>30);A.full(await A.world('night',m.t+11+t,{pose:A.round(m.id,{yaw:A.free('night',m.id,m.t+11,T,{dist:9.5,up:2,yaws:[PI-.5,PI+.5,PI-.25,PI+.25,PI-.8,PI+.8,.5,-.5]}),dist:9.5,up:2,look:1.1,fov:44})}))}},
 {id:'map',secs:8,level:3,build:1,title:'26 systems at the same time',note:'Twenty times faster than real. Blue: robotaxis. Green: delivery bots. Violet: humanoid robots',
  async draw(t,A,T){const q=t/T;A.full(await A.world('town',400+t*20,{mode:'map',yaw:.15*q,tilt:-50,high:190,at:{x:A.scene.origin.x-840,z:A.scene.origin.z-1075}},{hour:12,labels:true}))}},
 {id:'study',secs:10,level:3,over:false,title:'How many systems can one person watch?',
  draw(t,A,T){study(t,A,T)}},
 {id:'law',secs:7,level:3,title:'Built after the law',note:'German road traffic law on technical supervision, UN R185 for automated driving, UN R158 for the view behind the car',
  async draw(t,A,T){A.full(await A.world('town',560.5+t,room(A,{x:-2.2,y:2.0,z:20.6,h:.04,tilt:5,fov:56},{x:0,y:2.0,z:18.2,h:0,tilt:5,fov:52},t/T),{hour:12}))}},
 {id:'end',secs:5,level:1,fadeOut:1,over:false,draw(t,A){end(t,A,'Tanit Operation Center','Part of TanitSim. All pictures are the running simulation, nothing is painted.')}}
]
function end(t,A,a,b){const q=A.ease(t/.8);A.g.save();A.g.globalAlpha=q;A.text(a,960,520,84,{w:650,align:'center',spacing:-1});A.text(b,960,590,31,{c:A.grey,align:'center',fit:1600});A.g.restore()}
// ---- charts
function study(t,A,T){
 const d=A.data.capacity,list=[['own','Every operator has own systems',''],['team2','Two operators share a group',''],['team3','Three operators share a group',''],['team','Six operators share a group','']].filter(([k])=>d[k]).map(([k,n])=>({k,n,v:d[k].all.n,stop:d[k].all.stop}))
 const top=max(...list.map(q=>q.v),10),x0=760,x1=1690,y0=330,dy=120;A.text('Largest number of systems for one operator that keeps all five safety limits (shift of 8 hours, 95 % range on the safe side)',84,176,27,{c:A.grey,fit:1740})
 list.forEach((q,i)=>{const y=y0+i*dy,p=A.ease((t-.6-i*.35)/1.1),w=(x1-x0)*q.v/top*p;A.text(q.n,x0-28,y+36,32,{align:'right',w:550});A.box(x0,y,x1-x0,52,8,'rgba(255,255,255,.05)');if(w>2)A.box(x0,y,w,52,8,q.k==='own'?'#7fb2c9':'#3ff0c2');if(p>.9)A.text(String(q.v),x0+w+18,y+40,42,{w:700,a:A.ease((p-.9)/.1)})})
 const y=y0+list.length*dy+60,a=A.ease((t-3)/.7);A.g.save();A.g.globalAlpha=a;A.para(A.data.words.study,84,y,33,1740,{c:A.white,lead:1.45});A.para('Operators are a model with published reaction and work times. Event rates are assumptions, tested from half to four times.',84,y+130,26,1740,{c:A.soft});A.g.restore()
}
const learn=[
 {id:'street',secs:5,level:1,fadeIn:.7,title:'What happens when it gets critical?',note:'A robotaxi in a narrow street, parked cars on the right hide the pavement',
  async draw(t,A,T){const m=pick(A,'m','learned',r=>r[4]==='child run');A.full(await A.world('learned',m.t-5.2+t,{mode:'ride',id:m.id,yaw:0,tilt:-5},{hour:14.2}))}},
 {id:'child',secs:7,level:2,build:1,title:'A child runs out between parked cars',note:'Shown at one third of the real speed. Here the fleet has learned to pass parked cars slowly: the taxi brakes in time',
  async draw(t,A,T){const m=pick(A,'m','learned',r=>r[4]==='child run'),s=await A.world('learned',m.t+child(A)+t*.36,{mode:'follow',id:m.id,yaw:.62,tilt:-9,dist:9.5},{hour:14.2});A.full(s);const b=A.scene.unit(m.id).body;chip(A,`${m.id}   ${(b.v*3.6).toFixed(0)} km/h`,84,84,{c:b.brake?A.red:A.mint})}},
 {id:'record',secs:7,level:2,title:'Everything around the moment is stored',note:'13 kinds of data after § 1g of the German road traffic law, and the recorder of UN R185 with 14 seconds around a contact',
  async draw(t,A,T){const m=pick(A,'m','learned',r=>r[4]==='child run');const s=await A.world('learned',m.t+child(A)+2.55+t*.36,{mode:'follow',id:m.id,yaw:2.72,tilt:-11,dist:10},{hour:14.2});A.full(s);const g=A.g;panel(A,1190,70,650,520,660,520,(g,W,H)=>drawSense(g,W,H,live(A),m.id));void g}},
 {id:'incident',secs:7,level:2,build:1,title:'The incident room',note:'Every contact and every emergency manoeuvre is examined here',
  async draw(t,A,T){A.full(await A.world('learned',140+t,room(A,P.inc0,P.inc1,t/T),{hour:15}))}},
 {id:'replay',secs:11,level:2,over:false,title:'Was it avoidable? The same second, three times',
  draw(t,A,T){const q=A.keep.q??=worst(A),a=A.keep.a??=A.analyse(q),c=center(A),v=c.versions[c.live],now=A.keep.now??=play(q.scenario,q.p,v.rules,{series:true}),list=[[a.replay,`The taxi with software ${q.version}`],[a.human,'A careful human driver (model of UN R157)'],[now,`The taxi with today\u2019s software ${v.id}`]]
   A.text(`Case ${q.id}   ${cases[q.scenario].name}`,84,176,29,{c:A.grey});const far=max(18,...list.flatMap(([p])=>[...p.series.map(r=>r.s),...p.series.flatMap(r=>r.at.map(o=>o?o[0]+3:0))])),k=min(1230/(far+16),250/12),x0=1230*.5-(far-6)/2*k,end=max(...list.map(([p])=>p.series.at(-1).t))
   list.forEach(([p,n],i)=>{const y=214+i*268,s=(t*.5)%(end+1.6);panel(A,84,y,1230,250,1230,250,(g,W,H)=>A.drawReplay(g,W,H,q,s,{ghost:false,text:false,play_:p,x0,k}));A.text(n,1350,y+60,30,{w:600,fit:490});const L=p.series,r=L[min(L.length-1,floor(min(s,p.hit?.t??s)/(L[1].t-L[0].t)))];A.text(`${(r.v*3.6).toFixed(0)} km/h`,1350,y+112,34,{c:A.grey})
    if(s>(p.hit?.t??end*.75))A.text(p.hit?`Contact at ${(p.hit.v*3.6).toFixed(0)} km/h`:'No contact',1350,y+176,42,{w:700,c:p.hit?A.red:A.mint})})}},
 {id:'causes',secs:9,level:3,over:false,title:'Who caused how much, and who pays?',
  draw(t,A,T){const q=A.keep.q??=worst(A),a=A.keep.a??=A.analyse(q);panel(A,84,170,1752,820,1640,768,(g,W,H)=>drawCauses(g,W,H,q,a))}},
 {id:'inject',secs:9,level:3,over:false,title:'The simulation looks for dangerous moments itself',
  draw(t,A,T){hunt(t,A,T)}},
 {id:'scenario',secs:7,level:3,build:1,title:'The scenario room',note:'Every critical moment becomes a stored test. New software must pass all of them',
  async draw(t,A,T){A.full(await A.world('learned',150+t,room(A,P.sc0,P.sc1,t/T),{hour:15.2}))}},
 {id:'curve',secs:10,level:3,over:false,title:'The fleet learns every week',draw(t,A,T){curve(t,A,T)}},
 {id:'versions',secs:7,level:3,over:false,title:'New software goes out in steps',
  draw(t,A,T){const c=A.keep.c??=center(A);panel(A,84,220,1752,700,1460,583,(g,W,H)=>drawReleases(g,W,H,c));A.text('First 5 % of the fleet, then 25 %, then all. When the new version asks for help too often, it is withdrawn.',84,176,27,{c:A.grey,fit:1740})}},
 {id:'end',secs:5,level:1,fadeOut:1,over:false,draw(t,A){end(t,A,'Incident, analysis, scenario, release','Engineering estimate, no legal advice. Event rates are assumptions.')}}
]
/** Seconds from the start of the moment until the child steps out. */
const child=A=>A.keep.lead??-.35
/** The incident with the most causes: a good example. */
const worst=A=>{let l=center(A).cases.filter(q=>q.hit&&q.scenario==='child'&&q.version==='1.0.0');if(!l.length)l=center(A).cases.filter(q=>q.hit);return l.map(q=>[A.analyse(q),q]).sort((a,b)=>score(b[0])-score(a[0]))[0]?.[1]??l.at(-1)}
const score=a=>a.causes.filter(q=>q.share>.08).length*2+(a.human.hit?0:1)-(a.causes[0].share>.9?2:0)
function hunt(t,A,T){
 const L=center(A).library,id=A.keep.id??=Object.entries(L.reduce((o,q)=>(o[q.scenario]=(o[q.scenario]??0)+(q.hit?1:.1),o),{})).sort((a,b)=>b[1]-a[1])[0][0],sc=cases[id],keys=Object.keys(sc.p).filter(k=>sc.p[k].range).slice(0,2),[a,b]=keys.map(k=>sc.p[k]),list=L.filter(q=>q.scenario===id)
 A.text(`Example: ${sc.name}. Every point is one critical moment of six weeks.`,84,176,29,{c:A.grey,fit:1740})
 const x0=200,x1=1180,y0=880,y1=262,X=v=>x0+(x1-x0)*(v-a.range[0])/(a.range[1]-a.range[0]),Y=v=>y0-(y0-y1)*(v-b.range[0])/(b.range[1]-b.range[0]);A.line([[x0,y1],[x0,y0],[x1,y0]],'#31494a',2)
 for(const f of [0,.5,1]){const u=a.range[0]+f*(a.range[1]-a.range[0]),v=b.range[0]+f*(b.range[1]-b.range[0]);A.text(num(u),X(u),y0+36,23,{c:A.soft,align:'center'});A.text(num(v),x0-16,Y(v)+8,23,{c:A.soft,align:'right'})}
 A.text(a.label+(a.unit?', '+a.unit:''),(x0+x1)/2,y0+76,26,{c:A.grey,align:'center'});A.text(b.label+(b.unit?', '+b.unit:''),x0,y1-26,26,{c:A.grey})
 const n=floor(list.length*A.clamp(t/(T-3)));for(const q of list.slice(0,n))A.dot(X(q.p[keys[0]]),Y(q.p[keys[1]]),q.hit?9:7,q.hit?A.red:'#3987e5')
 const items=[['Random','Normal life: single events and bursts'],['Systematic','Covers the whole range evenly, no gaps'],['Hunting','Goes near earlier failures and looks for the edge']];items.forEach(([h,s],i)=>{const y=300+i*130;A.text(h,1290,y,38,{w:650});A.para(s,1290,y+42,26,540,{c:A.grey})})
 A.dot(1300,742,9,A.red);A.text('contact',1324,751,27);A.dot(1300,790,7,'#3987e5');A.text('no contact, but critical',1324,799,27)
}
const num=v=>Math.abs(v)>=10?v.toFixed(0):v.toFixed(1)
function curve(t,A,T){
 const d=A.data.learn,c=d.curve,n=c.length,x0=220,x1=1240,y0=850,y1=260,top=Math.ceil(max(...c.map(q=>q.high))/40)*40,X=i=>x0+(x1-x0)*i/(n-1),Y=v=>y0-(y0-y1)*v/top,p=A.clamp((t-.5)/3)*(n-1)
 A.text(`Contacts in ${d.heldOut} test cases that no release has ever seen, mean of ${d.fleets} fleets`,84,176,29,{c:A.grey,fit:1740});for(let v=0;v<=top;v+=top/4){A.line([[x0,Y(v)],[x1,Y(v)]],'#1d3132',1.5);A.text(String(v),x0-18,Y(v)+9,25,{c:A.soft,align:'right'})}
 c.forEach((q,i)=>A.text(i?`week ${i}`:'start',X(i),y0+42,25,{c:A.soft,align:'center'}));const pts=[];for(let i=0;i<=floor(p);i++)pts.push([X(i),Y(c[i].value)]);if(p<n-1){const i=floor(p),f=p-i;pts.push([X(p),Y(c[i].value+(c[i+1].value-c[i].value)*f)])}A.line(pts,'#3ff0c2',5)
 for(let i=0;i<=floor(p);i++){A.line([[X(i),Y(c[i].low)],[X(i),Y(c[i].high)]],'#3ff0c2',2);A.dot(X(i),Y(c[i].value),9,'#3ff0c2')}
 const a=A.ease((t-3.8)/.7),R=d.R2;A.g.save();A.g.globalAlpha=a;A.text(`${Math.round(R.value*100)} %`,1330,430,150,{w:700,c:A.mint});A.text('fewer contacts after six weeks',1336,490,33,{w:550});A.text(`95 % range: ${Math.round(R.low*100)} to ${Math.round(R.high*100)} %`,1336,540,27,{c:A.grey});A.para(d.R1.worse?`${d.R1.worse} stored cases got worse.`:'No stored case got worse with any release.',1336,620,30,520);A.g.restore()
}
export const SHOTS={fleet,learn}
void drawTimeline;void drawLibrary;void clock;void hm
