// Page of hall 5 of TanitRLGym: one driver for every vehicle, from the car to a 40 t road train. From look-main.js of hall 4.
import {TruckHall,fleetOf} from './truck-hall.js'
import {TruckShow} from './truck-show.js'
import {NS,PER,PLACES,NAVS,INFO,LOOK,CARS,MEM,readPolicy,writePolicy,loadEngine,view,zone,situations,rules,places,heads,weather,FAMILY,VEHICLES,nameOf} from './truck-core.js'
import {LOOK_PRESETS,readLook} from './camera-look.js'
import {cases,counts,doing} from './truck-board.js'
import {library} from './truck-log.js'
import model from '../public/rig-model.js'
import {lineChart} from './gym-charts.js'
const $=id=>document.getElementById(id),Q=new URLSearchParams(location.search),clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),fmt=n=>n>=1e6?(n/1e6).toFixed(n>=1e8?0:1)+' M':n>=1e4?Math.round(n/1e3)+' k':n>=1e3?(n/1e3).toFixed(1)+' k':String(Math.round(n)),STD=.1
const headNotes=['The robot decides itself where it looks','For comparison: it always looks at the road','For comparison: road, left, right, without thinking','For comparison: it knows every car, also behind houses','For comparison: looking written by hand for each situation']
const S={task:-1,head:0,robots:clamp(Math.ceil(+(Q.get('robots')??36)/4)*4,4,144)|0,vehicle:-1,grow:true,learn:1024,threads:clamp((navigator.hardwareConcurrency||8)-4,1,8),policy:null,shown:'trained',state:'idle',log:[],explore:false,paused:false,case:-1,sky:-1,camera:readLook({preset:'robot'})}
let hall,core,trainer=null,show=null
const say=(t,bad)=>{const e=$('message');e.textContent=t;e.classList.toggle('bad',!!bad);e.hidden=!t}
// ------------------------------------------------------------ policies
const fetchPolicy=async p=>{const r=await fetch('public/'+p);if(!r.ok)throw Error('Cannot load '+p);return readPolicy(await r.arrayBuffer())},file=k=>k==='trained'?'truck-policy.bin':k==='car'?'look-policy.bin':`truck-policy-${k}.bin`,
// which vehicle every group of four robots drives: -1 the whole family, -2 the four that nobody has trained, otherwise one vehicle for all
fleet=()=>S.vehicle===-1?fleetOf(S.robots):Array.from({length:Math.ceil(S.robots/4)},(_,k)=>S.vehicle===-2?FAMILY+k%(VEHICLES-FAMILY):S.vehicle)
async function stage(kind){S.shown=kind;try{if(kind==='own'){if(S.own)await use(S.own)}else await use(await fetchPolicy(file(kind)));say('')}catch(e){say(String(e.message??e),true)}paint()}
// The threads are built for one size of network; another size starts them again. A policy that learned with a fixed head is shown with a fixed head.
async function use(p){S.policy=p;hall.counts=counts();if(show&&(show.h1!==p.h1||show.h2!==p.h2)){await crew(p);return}show?.policy(p,p.task-20)}
async function crew(p){show?.stop();show=null;const s=new TruckShow(S.robots,core,hall.stations,{fleet:hall.fleet,h1:p?.h1??256,h2:p?.h2??160,onError:t=>say(t,true)});await s.start();if(p)s.policy(p,p.task-20);show=hall.show=s;drive(S.case)}
// what the robots of the hall drive: -1 everything, otherwise one row of the table "where they look"
function drive(k){S.case=k;const c=cases[k];show?.only(Array.from({length:S.robots},(_,i)=>[i,c?c[1]:-1,c?.[2]?c[2][i%c[2].length]:-1,S.sky,c||S.sky>=0?1:0]))}
// ------------------------------------------------------------ training
async function train(resume){
 if(S.state==='run'){trainer.postMessage({op:'pause'});S.state='stop';paint();return}
 if(S.state==='paused'&&resume!=='new'){trainer.postMessage({op:'run'});S.state='run';paint();return}
 const from=resume==='continue'&&S.policy?.c1?S.policy:null;trainer?.terminate();S.state='boot';S.log=[];S.shown='own';paint();say(resume==='continue'&&!from?'This policy has no critic. The training starts from zero.':'');const blocks=Math.max(1,Math.round(S.learn/S.threads/4))
 trainer=new Worker(new URL('./truck-trainer.js',import.meta.url),{type:'module'});trainer.onerror=e=>fail(e.message||'The learner stopped.');let acc=Array(NS+4).fill(0),n=0;const rate={n:0,t:0}
 trainer.onmessage=({data:m})=>{
  if(m.op==='ready'){S.info=m;S.state='run';trainer.postMessage({op:'run'});paint()}
  else if(m.op==='policy'){S.own=m.policy;if(S.shown==='own')use(m.policy)}
  else if(m.op==='paused'){S.own=m.policy;S.state='paused';if(S.shown==='own')use(m.policy);paint()}
  else if(m.op==='error')fail(m.text)
  else if(m.op==='iteration'){
   S.last=m;n++;m.st.forEach((v,i)=>acc[i]+=v);rate.n=rate.n*.96+m.n;rate.t=rate.t*.96+m.sim+m.learn;S.speed=rate.n/rate.t;const e=acc[NS+2];if(e>=S.info.robots*.4){const q=[0,0,0,0];let k=0;for(let i=0;i<NAVS;i++){const p=2+i*PER,t=acc[p];if(!t)continue;k++;q[0]+=acc[p+1]/t;q[1]+=(acc[p+2]+acc[p+3]+acc[p+4])/t;q[2]+=acc[p+5]/t;q[3]+=1-acc[p+6+PLACES+2]/t}
    S.log.push({s:m.seconds,it:m.it,steps:m.steps,right:100*q[0]/k,bad:100*q[1]/k,late:100*q[2]/k,away:100*q[3]/k,reward:acc[0]/e});acc=Array(NS+4).fill(0);n=0}
   results()}
 }
 const net=from??{h1:256,h2:160,c1:320,c2:160};trainer.postMessage({op:'boot',module:core.module,threads:S.threads,blocks,steps:64,head:S.head,only:S.task,lo:S.grow?0:16,hi:16,morph:S.grow,h1:net.h1,h2:net.h2,c1:net.c1,c2:net.c2,epochs:1,mbs:8,kl:.015,lr:5e-4,std:from?.3:.6,seed:Date.now()%9973+1,policy:from,show:1500})
}
function fail(t){trainer?.terminate();trainer=null;S.state='idle';say(t,true);paint()}
// ------------------------------------------------------------ library
function cards(){
 const e=$('cards');e.innerHTML='';for(const m of library){const d=document.createElement('article'),meter=(n,v)=>v==null?'':`<div class="meter"><span>${n}</span><b>${v} %</b><i><u style="width:${clamp(v,0,100)}%"></u></i></div>`;d.className=m.file===S.entry?.file&&S.shown==='library'?'on':''
  d.innerHTML=`<header><strong></strong><em></em></header><p></p>${meter('Situations done right',m.right)}${meter('Crash or cutting off',m.bad)}${meter('Time looking away from the road',m.away)}<dl><dt>Head</dt><dd></dd><dt>Network</dt><dd>${m.net}</dd><dt>Training</dt><dd>${m.time}</dd></dl><div class="pair"><button class="quiet use">Use here</button><button class="quiet more">Train further</button><a class="quiet" href="public/${m.file}" download>Save</a></div>`
  d.querySelector('strong').textContent=m.name;d.querySelector('em').textContent=m.algorithm??'PPO';d.querySelector('p').textContent=m.note;d.querySelector('dd').textContent=m.head;const take=async()=>{await use(await fetchPolicy(m.file));S.entry=m;S.shown=m.shown??'library';S.head=S.policy.task-20;say('In the hall now: '+m.name);paint()}
  d.querySelector('.use').onclick=async()=>{try{await take();$('library').close()}catch(err){say(err.message,true)}};d.querySelector('.more').onclick=async()=>{try{await take();$('library').close();train('continue')}catch(err){say(err.message,true)}};e.append(d)}
}
// ------------------------------------------------------------ page
function reset(){if(S.state==='run'||S.state==='boot')return;trainer?.terminate();trainer=null;S.state='idle';S.log=[];paint();results()}
function paint(){
 const busy=S.state==='run'||S.state==='boot'||S.state==='stop';document.querySelectorAll('[data-stage]').forEach(b=>{b.classList.toggle('on',b.dataset.stage===S.shown);if(b.dataset.stage==='own')b.disabled=!S.own})
 const go=$('go');go.textContent={idle:'Start training',boot:'Preparing the drivers…',run:'Pause training',stop:'Pausing…',paused:'Continue training'}[S.state];go.disabled=S.state==='boot'||S.state==='stop';go.classList.toggle('stop',S.state==='run');$('again').hidden=S.state!=='paused';$('further').hidden=S.state!=='idle'
 for(const k of ['learn','threads','task','head','grow'])$(k).disabled=busy;$('head').value=String(S.head);$('headNote').textContent=headNotes[S.head];$('learnV').textContent=fmt(Math.max(1,Math.round(S.learn/S.threads/4))*4*S.threads);$('threadsV').textContent=S.threads;$('savePolicy').disabled=!S.policy;$('saveLog').disabled=!S.log.length
}
function results(){
 const l=S.log.at(-1),m=S.last,run=S.state!=='idle'&&m&&S.info,p=v=>v==null?'–':v.toFixed(v<10?1:0)+' %';$('kRight').textContent=p(l?.right);$('kBad').textContent=p(l?.bad);$('kLate').textContent=p(l?.late)
 $('kSpeed').textContent=run?fmt(S.speed)+' decisions/s':'–';$('kReal').textContent=run?fmt(S.speed*STD)+' × real time':'–';$('kMem').textContent=run?(m.bytes/1048576).toFixed(0)+' MB':'–';$('kTime').textContent=run?Math.floor(m.seconds/60)+' min '+Math.floor(m.seconds%60)+' s':'–';$('kSteps').textContent=run?fmt(m.steps)+' decisions, '+fmt(m.steps*STD/3600)+' h':'–';$('kVehicle').textContent=run?nameOf(m.vehicle??16)+(S.grow?', '+m.vehicle+' of 16':''):'–'
 const x=S.log.map(q=>q.s);for(const [c,k,o] of [['cRight','right',{unit:' %',max:100}],['cBad','bad',{unit:' %',max:100}],['cAway','away',{unit:' %',max:100}],['cLate','late',{unit:' %',max:100}]])lineChart($(c),x,S.log.map(q=>q[k]),o)
}
function wall(all){
 if(!hall?.displays||!show)return;const R=wall.robots??={info:i=>hall.stations.info(i),row:i=>hall.row(i)};R.n=S.robots;const run=S.state!=='idle'&&S.info
 hall.displays.update({hall:5,state:S.state,shown:S.shown,entry:S.entry,log:S.log,learn:run?S.info.robots:0,speed:S.speed,steps:run?S.last?.steps:0,seconds:S.last?.seconds,bytes:S.last?.bytes,policy:S.policy,eye:hall.eyeRow,counts:hall.counts,robots:R},{rest:S.quality==='low'?3:S.quality==='medium'?1.6:1,all})
}
const num=(v,d=0)=>v.toFixed(d)
function robotPanel(){
 const i=hall.eyeRow,v=view(hall.row(i)),z=zone(v.yaw);$('eName').textContent='Robot '+String(i+1).padStart(3,'0');$('ePlace').textContent=places[z];$('rClose').hidden=hall.selected<0
 $('rDoing').textContent=doing(v);$('rCase').textContent=nameOf(v.which)+': '+situations[v.nav].toLowerCase()+(v.nav===4||v.nav===6?', '+rules[v.rule].toLowerCase():'')+', '+weather[v.sky].toLowerCase()
 if(!$('gaze').children.length)$('gaze').innerHTML=places.map(p=>`<div><b></b><span>${p.replace(' ','<br>')}</span></div>`).join('');[...$('gaze').children].forEach((d,k)=>{const a=v.ages[k];d.style.setProperty('--k',a<.12?.55:Math.max(0,.30*(1-a/4)).toFixed(3));d.firstChild.textContent=a<.12?'now':a>=9?'–':a.toFixed(1)+' s'})
 $('rWill').style.width=(v.nav?clamp(v.go?1:v.will/.5,0,1)*100:0)+'%';$('rSpeed').textContent=num(v.v*3.6)+' km/h';$('rWheel').textContent=num(Math.abs(v.wheel*57.3))+'° '+(v.wheel>.02?'left':v.wheel<-.02?'right':'');const r=hall.row(i);let m=0;for(let k=0;k<MEM;k++)if(r[INFO+LOOK+CARS*8+3+4*k])m++;$('rMem').textContent=m+(m===1?' road user':' road users');$('rCount').textContent=v.right+' right, '+v.wrong+' wrong';const C=hall.counts;$('rTrailer').textContent=v.LT>0?num(Math.abs(v.gam*57.3))+'° '+(v.gam>.01?'left':v.gam<-.01?'right':''):'none';$('dNote').textContent='Eyes: errors as measured in hall 4, sharper in mirrors';$('kEyes').textContent=C.time>200?(100*C.off/C.time).toFixed(1)+' %':'–'
}
// the chosen camera in the eyes
function camera(){hall.setCamera(S.camera);const p=LOOK_PRESETS[S.camera.preset];$('camera').value=S.camera.preset;$('cameraNote').textContent=p.note;for(const k of ['noise','lens','fringe','blur']){const v=S.camera.amounts[k];$('c_'+k).value=v;$('c_'+k).disabled=S.camera.preset==='off';$('v_'+k).textContent=v===1?'as this camera':v?v.toFixed(1)+' ×':'off'}}
function select(i){hall.selected=i;robotPanel()}
function place(){const e=$('eye').getBoundingClientRect(),c=$('hall').getBoundingClientRect(),k=hall.w/Math.max(1,c.width);hall.eyeOn=e.width>10;hall.eyeRect=hall.eyeOn?{x:e.left*k,y:e.top*k,w:e.width*k,h:e.height*k,W:hall.w,H:hall.h}:null}
function ui(){
 $('vehicle').innerHTML='<option value="-1">Every vehicle, small to large</option><option value="-2">Four vehicles never trained</option>'+Array.from({length:VEHICLES},(_,i)=>`<option value="${i}">${i>=FAMILY?'New: '+nameOf(i).toLowerCase():nameOf(i)+(i&&i<16?', step '+i:'')}</option>`).join('');$('vehicle').onchange=e=>{S.vehicle=+e.target.value;const f=fleet();hall.vehicles(f);show?.vehicles(f);if(!['hall','wall','family'].includes(hall.preset))hall.home(hall.preset||'robot')};$('grow').onchange=e=>{S.grow=e.target.checked;reset()}
 $('cases').innerHTML='<option value="-1">Everything, mixed</option>'+cases.map((c,i)=>`<option value="${i}">${c[0]}</option>`).join('');$('cases').onchange=e=>{hall.counts=counts();drive(+e.target.value)}
 $('sky').innerHTML='<option value="-1">Every weather</option>'+weather.map((w,i)=>`<option value="${i}">${w}</option>`).join('');$('sky').onchange=e=>{S.sky=+e.target.value;hall.counts=counts();drive(S.case)}
 // camera of the eyes: the kind of camera and how much of each effect
 $('camera').innerHTML=Object.entries(LOOK_PRESETS).map(([k,p])=>`<option value="${k}">${p.name}</option>`).join('');$('camera').onchange=e=>{S.camera.preset=e.target.value;camera()};for(const k of ['noise','lens','fringe','blur'])$('c_'+k).oninput=e=>{S.camera.amounts[k]=+e.target.value;camera()}
 $('cameraReset').onclick=()=>{S.camera=readLook({preset:'robot'});camera()}
 $('task').innerHTML='<option value="-1">All eleven situations</option>'+situations.map((c,i)=>`<option value="${i}">${c}</option>`).join('');$('task').onchange=e=>{S.task=+e.target.value;reset()};$('head').innerHTML=heads.map((c,i)=>`<option value="${i}">${c}</option>`).join('');$('head').onchange=e=>{S.head=+e.target.value;reset()}
 $('go').onclick=()=>train();$('again').onclick=()=>train('new');$('further').onclick=()=>train('continue');$('learn').oninput=e=>{S.learn=2**+e.target.value;paint()};$('threads').max=String(Math.max(1,(navigator.hardwareConcurrency||8)-1));$('threads').value=S.threads;$('threads').oninput=e=>{S.threads=+e.target.value;paint()}
 document.querySelectorAll('[data-stage]').forEach(b=>b.onclick=()=>stage(b.dataset.stage));document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{S.tour=false;if(!['hall','wall','family'].includes(b.dataset.view)&&hall.selected<0)select(hall.eyeRow);hall.home(b.dataset.view);views()})
 $('tour').onclick=()=>{S.tour=!S.tour;S.tourAt=0;views()};$('pause').onclick=()=>{S.paused=!S.paused;$('pause').textContent=S.paused?'Play':'Pause';$('pause').setAttribute('aria-pressed',S.paused)};$('explore').onchange=e=>S.explore=e.target.checked;$('rClose').onclick=()=>select(-1);$('eBig').onclick=()=>{const b=$('seen').classList.toggle('big');$('eBig').setAttribute('aria-pressed',b)}
 $('count').onchange=async e=>{S.robots=+e.target.value;await rebuild()};$('quality').onchange=e=>quality(e.target.value);$('openLibrary').onclick=()=>{cards();$('library').showModal()};$('closeLibrary').onclick=()=>$('library').close();$('library').onclick=e=>{if(e.target===$('library'))$('library').close()}
 const save=(b,n)=>{const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=n;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)}
 $('savePolicy').onclick=()=>save(new Blob([writePolicy(S.policy)]),'tanittruck-policy.bin');$('saveLog').onclick=()=>save(new Blob(['seconds,iteration,decisions,right_percent,dangerous_percent,did_not_go_percent,looking_away_percent,reward\n'+S.log.map(q=>[q.s.toFixed(1),q.it,q.steps,q.right.toFixed(2),q.bad.toFixed(2),q.late.toFixed(2),q.away.toFixed(2),q.reward.toFixed(3)].join(',')).join('\n')],{type:'text/csv'}),'tanittruck-log.csv')
 $('loadPolicy').onclick=()=>$('file').click();$('file').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{if(f.size>8e6)throw Error('This is not a policy file of hall 5.');const p=readPolicy(await f.arrayBuffer());await use(p);S.own=p;S.shown='own';say('Policy loaded: '+f.name);paint()}catch(err){say(err.message,true)}}
 // camera: drag turns, right drag or shift moves, wheel comes closer, click selects a robot
 const c=$('hall');let d=null;c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);d={x:e.clientX,y:e.clientY,m:0,pan:e.button===2||e.shiftKey};S.tour=false;views()};c.oncontextmenu=e=>e.preventDefault()
 c.onpointermove=e=>{if(!d)return;const dx=e.clientX-d.x,dy=e.clientY-d.y,g=hall.goal;d.x=e.clientX;d.y=e.clientY;d.m+=Math.abs(dx)+Math.abs(dy);if(d.pan){const k=g.dist*.0016;g.x-=(Math.cos(g.az)*dx+Math.sin(g.az)*dy)*k;g.z-=(-Math.sin(g.az)*dx+Math.cos(g.az)*dy)*k}else{g.az-=dx*.005;g.el=clamp(g.el+dy*.004,-.05,1.4)}hall.preset='';views()}
 c.onpointerup=e=>{if(d&&d.m<5&&e.button===0){const r=c.getBoundingClientRect(),i=hall.pick((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);select(i);if(i>=0&&hall.goal.dist>7)hall.home('robot');views()}d=null}
 c.addEventListener('wheel',e=>{e.preventDefault();hall.goal.dist=clamp(hall.goal.dist*Math.exp(e.deltaY*.0012),.7,60);S.tour=false;views()},{passive:false})
 addEventListener('keydown',e=>{if(e.target.matches('input,select')||$('library').open)return;const g=hall.goal,k={KeyW:[0,-1],KeyS:[0,1],KeyA:[-1,0],KeyD:[1,0]}[e.code];if(k){const s=Math.max(.4,g.dist*.06);g.x+=(Math.cos(g.az)*k[0]+Math.sin(g.az)*k[1])*s;g.z+=(-Math.sin(g.az)*k[0]+Math.cos(g.az)*k[1])*s}else if(e.code==='Space'){e.preventDefault();$('pause').click()}else if(e.code==='Escape')select(-1)})
}
function views(){document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('on',!S.tour&&b.dataset.view===hall.preset));$('tour').classList.toggle('on',!!S.tour)}
function quality(q){S.quality=q;Object.assign(hall.quality,{high:{mirror:true,shadow:true,near:5.2,mid:12,place:7,scale:1,bloom:true},medium:{mirror:true,shadow:false,near:3.4,mid:8,place:4.6,scale:.85,bloom:true},low:{mirror:false,shadow:false,near:2.4,mid:5,place:3,scale:.6,bloom:false}}[q]);hall.ringEvery={high:2,medium:4,low:8}[q];hall.eyeEvery={high:1,medium:2,low:3}[q];$('quality').value=q;hall.w=0}
async function rebuild(){$('loading').hidden=false;$('loadText').textContent='Building '+S.robots+' places…';await new Promise(r=>setTimeout(r,30));hall.selected=-1;hall.fleet=fleet();hall.build(S.robots);await crew(S.policy);const c=$('count');if(![...c.options].some(o=>o.value===String(S.robots)))c.add(new Option(S.robots,S.robots));c.value=String(S.robots);$('loading').hidden=true;views();wall()}
const tour=['hall','robot','face','family','front','row','seat','side','wall','top']
let last=0,panelAt=0,fps=60
function frame(t){
 requestAnimationFrame(frame);const dt=clamp((t-last)/1000,0,.1);last=t;if(!show||S.manual||!$('loading').hidden)return;fps+=(1/Math.max(dt,1e-3)-fps)*.04
 if(S.tour){S.tourAt-=dt;if(S.tourAt<=0){S.tourAt=11;S.tourN=((S.tourN??-1)+1)%tour.length;hall.selected=hall.eyeRow;hall.home(tour[S.tourN]);hall.selected=-1;hall.view={...hall.goal,az:hall.goal.az-.12,dist:hall.goal.dist*1.08}}hall.goal.az+=dt*.02}
 const c=$('hall');hall.sizeTo(c.clientWidth,c.clientHeight);place();show.explore=S.explore&&S.state==='run'?.6:0;show.paused=S.paused;const a=show.tick(dt);wall();hall.draw(a,dt)
 if(t-panelAt>90){panelAt=t;robotPanel();$('fps').textContent=Math.round(fps)+' FPS';$('hallInfo').textContent=S.robots+' robots, '+new Set(hall.fleet).size+' kinds of vehicles, each robot in its own traffic, '+(show.rtf>.97?'real time':(show.rtf*100).toFixed(0)+' % of real time')}
}
async function boot(){
 try{
  core=await loadEngine('public/',Q.get('body')??'truck-body.bin');hall=new TruckHall($('hall'));ui();await hall.load(model);quality(Q.get('quality')??'high');await rebuild();camera();await stage(Q.get('stage')??'trained');if(Q.has('vehicle')){S.vehicle=+Q.get('vehicle');$('vehicle').value=String(S.vehicle);$('vehicle').onchange({target:$('vehicle')})}if(Q.has('case')){$('cases').value=Q.get('case');drive(+Q.get('case'))}paint();results();if(!crossOriginIsolated)say('The server does not send the two headers for shared memory (COOP and COEP, see server.mjs). The hall works, but training here copies its memory and is slower.',true);if(Q.has('library')){cards();$('library').showModal()}requestAnimationFrame(frame)
  globalThis.gym={S,hall,core,library,camera,fleet,crew,get show(){return show},train,stage,use,drive,select,wall,rebuild,quality,ready:true}
 }catch(e){console.error(e);$('loadText').textContent='The hall could not start. '+(e.message??e)}
}
boot()
