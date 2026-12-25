// Page of halls 2 and 3 of TanitRLGym. Hall 2: robots learn to get into a car and out again. Hall 3, the integration hall: one policy for the whole mission, with driving and charging, and new skills that leave the old ones alone.
import {RigHall} from './rig-hall.js'
import {RigShow} from './rig-show.js'
import {DT,NS,weightNames,readPolicy,writePolicy,loadEngine,stages,stageOf,actor,ACT,growPolicy,SERVICE,FINISH,service,serviceOf,mission,missionOf,doing} from './rig-core.js'
import {library,trained} from './rig-log.js'
import model from '../public/rig-model.js'
import {lineChart} from './gym-charts.js'
const $=id=>document.getElementById(id),Q=new URLSearchParams(location.search),clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),fmt=n=>n>=1e6?(n/1e6).toFixed(n>=1e8?0:1)+' M':n>=1e4?Math.round(n/1e3)+' k':n>=1e3?(n/1e3).toFixed(1)+' k':String(Math.round(n)),HALL=Q.get('hall')==='3'?3:2
// what can be trained here: name, note, only one part, share of tries that drive
const tasks=HALL===3?[{name:'New skill: plug in',note:'New nodes learn, the old ones are frozen',only:3,drive:.3,serve:1,finish:0,gate:SERVICE,task:33},{name:'New skill: finish charging',note:'Stop, unplug, put away, shut the flap',only:4,drive:.3,serve:1,finish:1,gate:FINISH,task:34},{name:'Whole mission',note:'All six steps, every node may change',only:0,drive:.2,serve:.5,finish:.5,task:40}]:[{name:'Get in and out',note:'One policy for both ways',only:0,drive:0,task:10},{name:'Only get in',note:'Open, sit down, close the door',only:1,drive:0,task:11},{name:'Only get out',note:'Open, stand up, close the door',only:-1,drive:0,task:12}]
const sliders=[['base','Pelvis at its place'],['feet','Feet at their place'],['hands','Hands at their place'],['door','Door at the right angle'],['prog','The plan moves on'],['fail','Fall'],['hard','Hard bumps'],['slip','Slipping feet'],['rate','Jerky commands'],['tau','Motor torque'],['calm','Swaying'],['fine','Hand exactly at handle and wheel']]
// methods: number for the engine, name, note
const methods=[[0,'PPO','Safe steps, standard'],[1,'SPO','Smooth limit for each step'],[2,'AWR','Copies the own good tries'],[3,'A2C','Plain policy gradient'],[4,'Small student','A network 8 times smaller learns from the shown policy']]
const S={task:0,method:0,robots:clamp(+(Q.get('robots')??48),4,240)|0,learn:2048,threads:clamp((navigator.hardwareConcurrency||8)-4,1,8),weights:null,standard:null,policy:null,shown:'trained',state:'idle',log:[],explore:true,paused:false,rtf:1}
let hall,core,trainer=null,show=null
const say=(t,bad)=>{const e=$('message');e.textContent=t;e.classList.toggle('bad',!!bad);e.hidden=!t}
// ------------------------------------------------------------ policies
const fetchPolicy=async p=>{const r=await fetch('public/'+p);if(!r.ok)throw Error('Cannot load '+p);return readPolicy(await r.arrayBuffer())}
async function stage(kind){S.shown=kind;try{if(kind==='own'){if(S.own)await use(S.own)}else await use(await fetchPolicy(HALL===3?{beginner:'rig-policy-3.bin',half:'charge-policy-1.bin',trained:'charge-policy-2.bin'}[kind]:kind==='trained'?`rig-policy-${HALL}.bin`:`rig-policy-${HALL}-${kind}.bin`));say('')}catch(e){say(String(e.message??e),true)}paint()}
// The threads are built for one size of network; another size starts them again.
async function use(p){S.policy=p;if(show&&(show.h1!==p.h1||show.h2!==p.h2)){await crew(p);return}show?.policy(p)}
async function crew(p){show?.stop();show=null;const s=new RigShow(S.robots,core,hall.stations,{hall:HALL,h1:p?.h1??256,h2:p?.h2??192,onError:t=>say(t,true)});await s.start();s.place(Q.get('place')??'mixed');if(p)s.policy(p);show=s}
// ------------------------------------------------------------ training
async function train(resume){
 if(S.state==='run'){trainer.postMessage({op:'pause'});S.state='stop';paint();return}
 if(S.state==='paused'&&resume!=='new'){trainer.postMessage({op:'run'});S.state='run';paint();return}
 let from=resume==='continue'&&S.policy?.c1?S.policy:null,column=0;const G=tasks[S.task].gate;trainer?.terminate();S.state='boot';S.log=[];S.shown='own';paint();say(resume==='continue'&&!from?'This policy has no critic. The training starts from zero.':'');if(S.policy&&S.policy.algorithm!==4)S.master=S.policy;const q=S.master,small=S.method===4&&q,teacher=small?{h1:q.h1,h2:q.h2,params:actor(q).slice(0,-ACT),mean:q.mean,scale:q.scale}:null
 const blocks=Math.max(1,Math.round(S.learn/S.threads/4)),T=tasks[S.task]
 // a new skill: the network that is shown now gets new nodes for it (or goes on with those it has); all others stay as they are
 if(G){let base=S.policy?.c1&&(G===SERVICE||S.policy.cols?.gate.includes(SERVICE))?S.policy:await fetchPolicy(G===SERVICE?'rig-policy-3.bin':'charge-policy-1.bin');const k=resume==='new'||resume!=='continue'?-1:base.cols?.gate.indexOf(G)??-1;if(k<0){if(base.cols?.gate.includes(G))base=await fetchPolicy(G===SERVICE?'rig-policy-3.bin':'charge-policy-1.bin');base=growPolicy(base,128,96,G)}from=base;column=k<0?base.cols.gate.length:k+1}
 trainer=new Worker(new URL('./rig-trainer.js',import.meta.url),{type:'module'});trainer.onerror=e=>fail(e.message||'The learner stopped.')
 let acc=Array(NS+4).fill(0),n=0;const rate={n:0,t:0}
 trainer.onmessage=({data:m})=>{
  if(m.op==='ready'){S.info=m;S.state='run';trainer.postMessage({op:'run'});paint()}
  else if(m.op==='policy'){S.own=m.policy;if(S.shown==='own')use(m.policy)}
  else if(m.op==='paused'){S.own=m.policy;S.state='paused';if(S.shown==='own')use(m.policy);paint()}
  else if(m.op==='error')fail(m.text)
  else if(m.op==='iteration'){
   S.last=m;n++;m.st.forEach((v,i)=>acc[i]+=v);rate.n=rate.n*.96+m.n;rate.t=rate.t*.96+m.sim+m.learn;S.speed=rate.n/rate.t;const e=acc[NS+2],l=acc[1]
   if(e>=S.info.robots*.2&&l>0||n>=25&&l>0){S.log.push({s:m.seconds,it:m.it,steps:m.steps,reward:acc[NS]/acc[NS+1],fail:100*acc[NS+3]/Math.max(1,e),pelvis:1000*acc[2]/l,hand:1000*acc[3]/l,door:57.3*acc[4]/l,rate:acc[5]/l,steer:acc[12]?57.3*Math.sqrt(acc[14]/acc[12]):null});acc=Array(NS+4).fill(0);n=0}
   results()}
 }
 const net=small?{h1:48,h2:32,c1:96,c2:64}:from??{h1:256,h2:192,c1:256,c2:192};trainer.postMessage({op:'boot',module:core.module,parts:core.parts,task:T.task,only:T.only,drive:T.drive,serve:T.serve,finish:T.finish,cols:small?null:from?.cols??null,column:small?0:column,weights:S.weights,threads:S.threads,blocks,steps:24,h1:net.h1,h2:net.h2,c1:net.c1,c2:net.c2,epochs:1,mbs:8,kl:.02,lr:small?1e-3:5e-4,std:small?.2:column?.35:from?.3:.5,seed:Date.now()%9973+1,policy:small?null:from,algorithm:small?0:S.method,teacher,show:900})
}
function fail(t){trainer?.terminate();trainer=null;S.state='idle';say(t,true);paint()}
// ------------------------------------------------------------ library
function cards(){
 const e=$('cards');e.innerHTML='';const algo=[...new Set(library.map(m=>m.algorithm))],F=S.filter??'All'
 $('filter').innerHTML=['All',...algo].map(a=>`<button data-f="${a}" class="${F===a?'on':''}">${a}</button>`).join('');$('filter').querySelectorAll('button').forEach(b=>b.onclick=()=>{S.filter=b.dataset.f;cards()})
 const meter=(n,v)=>v==null?'':`<div class="meter"><span>${n}</span><b>${v} %</b><i><u style="width:${clamp(v,0,100)}%"></u></i></div>`,line=(n,v)=>v==null?'':`<div class="meter"><span>${n}</span><b>${v}</b></div>`
 for(const m of library.filter(m=>F==='All'||m.algorithm===F)){
  const d=document.createElement('article'),fit=m.hall!==1&&(HALL===3||m.hall===2||m.hall===3&&!m.service);d.className=m.file===S.entry?.file&&S.shown==='library'?'on':''
  d.innerHTML=`<header><strong></strong><em></em></header><p></p>${meter('Gets in',m.enter)}${meter('Gets out',m.leave)}${meter('Whole trip',m.chain)}${line('Steering error',m.steer)}${line('Pedal error',m.pedal)}<dl><dt>Network</dt><dd>${m.net}</dd><dt>Training</dt><dd>${m.time}</dd><dt>Practice</dt><dd>${m.practice}</dd><dt>File</dt><dd>${m.size}</dd></dl><div class="pair"><button class="quiet use">${fit?'Use here':'Open hall '+m.hall}</button><button class="quiet more"${m.critic&&fit?'':' disabled'}>Train further</button><a class="quiet" href="public/${m.file}" download>Save</a></div>`
  d.querySelector('strong').textContent=m.name;d.querySelector('em').textContent=m.algorithm;d.querySelector('p').textContent=m.note
  const take=async()=>{await use(await fetchPolicy(m.file));S.entry=m;S.shown='library';say('In the hall now: '+m.name);paint()}
  d.querySelector('.use').onclick=async()=>{if(!fit){location.href=m.hall===1?'gym.html':'rig.html?hall='+m.hall;return}try{await take();$('library').close()}catch(err){say(err.message,true)}}
  d.querySelector('.more').onclick=async()=>{try{await take();$('library').close();train('continue')}catch(err){say(err.message,true)}};e.append(d)}
}
// ------------------------------------------------------------ page
function choose(k){if(S.state==='run'||S.state==='boot')return;S.task=k;trainer?.terminate();trainer=null;S.state='idle';S.log=[];paint();results()}
function sliderValues(){for(const [k] of sliders){const i=weightNames.indexOf(k),e=$('w-'+k);e.max=String(Math.max(S.standard[i]*3,.01));e.step=String(+e.max/300);e.value=S.weights[i];$('v-'+k).textContent=S.weights[i].toFixed(S.standard[i]<.1?3:2)}}
function paint(){
 document.querySelectorAll('[data-task]').forEach(b=>{const on=+b.dataset.task===S.task;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);b.disabled=S.state==='run'||S.state==='boot'})
 document.querySelectorAll('[data-stage]').forEach(b=>{b.classList.toggle('on',b.dataset.stage===S.shown);if(b.dataset.stage==='own')b.disabled=!S.own})
 const go=$('go');go.textContent={idle:'Start training',boot:'Preparing the robots…',run:'Pause training',stop:'Pausing…',paused:'Continue training'}[S.state];go.disabled=S.state==='boot'||S.state==='stop';go.classList.toggle('stop',S.state==='run');$('again').hidden=S.state!=='paused';$('further').hidden=S.state!=='idle'
 for(const k of ['learn','threads','method'])$(k).disabled=S.state!=='idle'&&S.state!=='paused';$('methodNote').textContent=methods[S.method][2];$('learnV').textContent=fmt(Math.max(1,Math.round(S.learn/S.threads/4))*4*S.threads);$('threadsV').textContent=S.threads;$('savePolicy').disabled=!S.policy;$('saveLog').disabled=!S.log.length
}
function results(){
 const l=S.log.at(-1),m=S.last,run=S.state!=='idle'&&m&&S.info
 $('kFail').textContent=l?l.fail.toFixed(1)+' %':'–';$('kRate').textContent=l?Math.round(l.rate*100)+' %':'–';$('kPelvis').textContent=l?Math.round(l.pelvis)+' mm':'–'
 $('kSpeed').textContent=run?fmt(S.speed)+' steps/s':'–';$('kReal').textContent=run?fmt(S.speed*DT)+' × real time':'–';$('kMem').textContent=run?(m.bytes/1048576).toFixed(0)+' MB':'–';$('kTime').textContent=run?Math.floor(m.seconds/60)+' min '+Math.floor(m.seconds%60)+' s':'–';$('kSteps').textContent=run?fmt(m.steps)+' steps, '+fmt(m.steps*DT/3600)+' h of practice':'–'
 const x=S.log.map(q=>q.s);lineChart($('cFail'),x,S.log.map(q=>q.fail),{unit:' %',max:100});lineChart($('cRate'),x,S.log.map(q=>q.rate*100),{unit:' %',max:100});lineChart($('cHand'),x,S.log.map(q=>q.hand),{unit:' mm',max:300});lineChart($('cReward'),x,S.log.map(q=>q.reward),{unit:'',min:0,max:8})
}
function wall(){
 if(!hall?.displays||!show)return;const R=wall.robots??={info:i=>hall.stations.info(i)};R.n=S.robots;R.places=hall.layout.st;const run=S.state!=='idle'&&S.info,t=S.state==='idle'?{name:trained[HALL].name,note:HALL===3?'One policy: get in, drive, get out, plug in, charge, finish':'Open the door, sit down, close it, and all the way back'}:tasks[S.task]
 hall.displays.update({hall:HALL,name:t.name,note:t.note,state:S.state,shown:S.shown,entry:S.entry,log:S.log,learn:run?S.info.robots:0,speed:S.speed,steps:run?S.last?.steps:0,seconds:S.last?.seconds,bytes:S.last?.bytes,policy:S.policy,robots:R},{rest:S.quality==='low'?3:S.quality==='medium'?1.6:1})
}
function robotPanel(){
 const i=hall.selected;$('robot').hidden=i<0;if(i<0)return;const q=hall.stations.info(i),k=stageOf(q[5]),fell=q[13]>.5,drive=Math.abs(q[6])<.5;$('rName').textContent='Robot '+String(i+1).padStart(3,'0');$('rPlace').textContent=fell?'fell down':drive?'drives, '+Math.round(q[19]*3.6)+' km/h':doing(q)
 if(HALL===3){const m=missionOf(q);$('steps').innerHTML=mission.map((s,j)=>`<i title="${s}" class="${j<Math.floor(m)?'done':j===Math.floor(m)?fell?'bad':'now':''}"></i>`).join('')}else $('steps').innerHTML=stages.map((s,j)=>{const o=q[6]>0,m=drive||(o?j<k:j>k),n=!drive&&j===k;return `<i class="${fell?'bad':m?'done':n?'now':''}"></i>`}).join('')
 $('rDoor').textContent=Math.max(0,q[3]*57.2958).toFixed(0)+'°, '+(q[12]>.5?'locked':'open');$('rHands').textContent='left '+q[8].toFixed(0)+' N, right '+q[9].toFixed(0)+' N';$('rFeet').textContent=q[10].toFixed(0)+' N';$('rSeat').textContent=q[11].toFixed(0)+' N';$('rPower').textContent=q[15].toFixed(0)+' W';$('rReward').textContent=q[7].toFixed(2);$('rCount').textContent=HALL===3?`${q[20]} × in, ${q[21]} × out, ${q[41]} × plugged in, ${q[42]} × finished, ${q[23]} falls`:`${q[20]} × in, ${q[21]} × out, ${q[23]} falls`;if(HALL===3){$('rBattery').textContent=Math.floor(q[35]*100+.5)+' %, '+(q[32]>1.5?q[33]>.5?'plug locked':'plug in the socket':q[32]>.5?'plug in the station':'plug in the hand');$('rFlap').textContent=Math.max(0,q[24]*57.2958).toFixed(0)+'°, '+(q[34]>.5?'shut':'open')}
}
function select(i){hall.selected=i;robotPanel()}
function ui(){
 document.title=HALL===3?'TanitRLGym · Hall 3: Integration hall':'TanitRLGym · Hall 2: The car door';document.querySelectorAll('[data-hall]').forEach(a=>{const on=+a.dataset.hall===HALL;a.classList.toggle('on',on);if(on)a.setAttribute('aria-current','page')})
 $('tasks').innerHTML=tasks.map((g,i)=>`<button data-task="${i}"><strong>${g.name}</strong><span>${g.note}</span></button>`).join('');document.querySelectorAll('[data-task]').forEach(b=>b.onclick=()=>choose(+b.dataset.task))
 $('weights').innerHTML=sliders.map(([k,t])=>`<label><span>${t}</span><output id="v-${k}"></output><input id="w-${k}" type="range" min="0"></label>`).join('')
 for(const [k] of sliders)$('w-'+k).oninput=e=>{const i=weightNames.indexOf(k);S.weights[i]=+e.target.value;$('v-'+k).textContent=(+e.target.value).toFixed(S.standard[i]<.1?3:2);clearTimeout(S.wt);S.wt=setTimeout(()=>trainer?.postMessage({op:'weights',weights:S.weights}),150)}
 $('resetWeights').onclick=()=>{S.weights=S.standard.slice();sliderValues();trainer?.postMessage({op:'weights',weights:S.weights})}
 $('method').innerHTML=methods.map(([k,n])=>`<option value="${k}">${n}</option>`).join('');$('method').onchange=e=>{S.method=+e.target.value;paint()};$('go').onclick=()=>train();$('again').onclick=()=>train('new');$('further').onclick=()=>train('continue');$('learn').oninput=e=>{S.learn=2**+e.target.value;paint()};$('threads').max=String(Math.max(1,(navigator.hardwareConcurrency||8)-1));$('threads').value=S.threads;$('threads').oninput=e=>{S.threads=+e.target.value;paint()}
 if(HALL===3){for(const [k,t] of [['beginner','Trip only'],['half','+ plug in'],['trained','All skills']])document.querySelector(`[data-stage=${k}]`).textContent=t;document.body.classList.add('three')}document.querySelectorAll('[data-stage]').forEach(b=>b.onclick=()=>stage(b.dataset.stage));document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{S.tour=false;if(['flap','station'].includes(b.dataset.view)&&hall.selected<0){const i=hall.worker();if(i>=0)select(i)}if(!['hall','wall'].includes(b.dataset.view)&&hall.selected<0)select(hall.pickFocus().i);hall.home(b.dataset.view);views()})
 $('tour').onclick=()=>{S.tour=!S.tour;S.tourAt=0;views()};$('pause').onclick=()=>{S.paused=!S.paused;$('pause').textContent=S.paused?'Play':'Pause';$('pause').setAttribute('aria-pressed',S.paused)};$('explore').onchange=e=>S.explore=e.target.checked;$('rClose').onclick=()=>select(-1);$('restart').onclick=()=>show?.place('start')
 $('count').onchange=async e=>{S.robots=+e.target.value;await rebuild()};$('quality').onchange=e=>quality(e.target.value);$('openLibrary').onclick=()=>{cards();$('library').showModal()};$('closeLibrary').onclick=()=>$('library').close();$('library').onclick=e=>{if(e.target===$('library'))$('library').close()}
 const save=(b,n)=>{const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=n;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)}
 $('savePolicy').onclick=()=>save(new Blob([writePolicy(S.policy)]),`tanitcar-hall-${HALL}.bin`);$('saveLog').onclick=()=>save(new Blob(['seconds,iteration,steps,reward,failed_tries_percent,pelvis_error_mm,hand_error_mm,door_error_deg,plan_speed\n'+S.log.map(q=>[q.s.toFixed(1),q.it,q.steps,q.reward.toFixed(4),q.fail.toFixed(2),q.pelvis.toFixed(1),q.hand.toFixed(1),q.door.toFixed(2),q.rate.toFixed(3)].join(',')).join('\n')],{type:'text/csv'}),'tanitcar-log.csv')
 $('loadPolicy').onclick=()=>$('file').click();$('file').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{if(f.size>8e6)throw Error('This is not a policy file of the car halls.');const p=readPolicy(await f.arrayBuffer());await use(p);S.own=p;S.shown='own';say('Policy loaded: '+f.name);paint()}catch(err){say(err.message,true)}}
 // camera: drag turns, right drag or shift moves, wheel comes closer, click selects a robot
 const c=$('hall');let d=null;c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);d={x:e.clientX,y:e.clientY,m:0,pan:e.button===2||e.shiftKey};S.tour=false;views()};c.oncontextmenu=e=>e.preventDefault()
 c.onpointermove=e=>{if(!d)return;const dx=e.clientX-d.x,dy=e.clientY-d.y,g=hall.goal;d.x=e.clientX;d.y=e.clientY;d.m+=Math.abs(dx)+Math.abs(dy);if(d.pan){const k=g.dist*.0016;g.x-=(Math.cos(g.az)*dx+Math.sin(g.az)*dy)*k;g.z-=(-Math.sin(g.az)*dx+Math.cos(g.az)*dy)*k}else{g.az-=dx*.005;g.el=clamp(g.el+dy*.004,-.05,1.4)}hall.preset='';views()}
 c.onpointerup=e=>{if(d&&d.m<5&&e.button===0){const r=c.getBoundingClientRect(),i=hall.pick((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);select(i);if(i>=0&&hall.goal.dist>6)hall.home('robot');views()}d=null}
 c.addEventListener('wheel',e=>{e.preventDefault();hall.goal.dist=clamp(hall.goal.dist*Math.exp(e.deltaY*.0012),.7,60);S.tour=false;views()},{passive:false})
 addEventListener('keydown',e=>{if(e.target.matches('input,select')||$('library').open)return;const g=hall.goal,k={KeyW:[0,-1],KeyS:[0,1],KeyA:[-1,0],KeyD:[1,0]}[e.code];if(k){const s=Math.max(.4,g.dist*.06);g.x+=(Math.cos(g.az)*k[0]+Math.sin(g.az)*k[1])*s;g.z+=(-Math.sin(g.az)*k[0]+Math.cos(g.az)*k[1])*s}else if(e.code==='Space'){e.preventDefault();$('pause').click()}else if(e.code==='Escape')select(-1)})
}
function views(){document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('on',!S.tour&&b.dataset.view===hall.preset));$('tour').classList.toggle('on',!!S.tour)}
function quality(q){S.quality=q;Object.assign(hall.quality,{high:{mirror:true,shadow:true,near:4.4,mid:12,place:6.5,scale:1,bloom:true},medium:{mirror:true,shadow:false,near:3.2,mid:8,place:4.2,scale:.85,bloom:true},low:{mirror:false,shadow:false,near:2.2,mid:5,place:2.6,scale:.6,bloom:false}}[q]);$('quality').value=q;hall.w=0}
async function rebuild(){$('loading').hidden=false;$('loadText').textContent='Building '+S.robots+' training places…';await new Promise(r=>setTimeout(r,30));hall.selected=-1;hall.build(S.robots);await crew(S.policy);robotPanel();const c=$('count');if(![...c.options].some(o=>o.value===String(S.robots)))c.add(new Option(S.robots,S.robots));c.value=String(S.robots);$('loading').hidden=true;views();wall()}
const tour=HALL===3?['hall','robot','station','row','flap','front','wall','seat','top']:['hall','robot','row','front','handle','wall','seat','top']
let last=0,panelAt=0,fps=60
function frame(t){
 requestAnimationFrame(frame);const dt=clamp((t-last)/1000,0,.1);last=t;if(!show||S.manual||!$('loading').hidden)return;fps+=(1/Math.max(dt,1e-3)-fps)*.04
 if(S.tour){S.tourAt-=dt;if(S.tourAt<=0){S.tourAt=10;S.tourN=((S.tourN??-1)+1)%tour.length;hall.selected=HALL===3&&['flap','station'].includes(tour[S.tourN])&&hall.worker()>=0?hall.worker():Math.floor(Math.random()*S.robots*.7);hall.home(tour[S.tourN]);hall.selected=-1;hall.view={...hall.goal,az:hall.goal.az-.12,dist:hall.goal.dist*1.08}}hall.goal.az+=dt*.02}
 const c=$('hall');hall.sizeTo(c.clientWidth,c.clientHeight);show.explore=S.explore&&S.state==='run'?.45:0;show.paused=S.paused;const a=show.tick(dt);S.rtf=show.rtf;wall();hall.draw(a,dt)
 if(t-panelAt>90){panelAt=t;robotPanel();$('fps').textContent=Math.round(fps)+' FPS';$('hallInfo').textContent=S.robots+' robots, each with its own car and physics, '+(S.rtf>.97?'real time':(S.rtf*100).toFixed(0)+' % of real time')}
}
async function boot(){
 try{
  core=await loadEngine('public/',HALL);S.standard=core.weights;S.weights=S.standard.slice();hall=new RigHall($('hall'),HALL);ui();await hall.load(model);quality(Q.get('quality')??'high');await rebuild();await stage(Q.get('stage')??'trained');sliderValues();paint();results();if(Q.has('library')){cards();$('library').showModal()}requestAnimationFrame(frame)
  globalThis.gym={S,hall,core,library,get show(){return show},train,stage,use,choose,select,wall,rebuild,quality,ready:true}
 }catch(e){console.error(e);$('loadText').textContent='The hall could not start. '+(e.message??e)}
}
boot()
