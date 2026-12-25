// Page of TanitRLGym: hall, training controls and results. The physics and the learning run in web workers.
import {Hall} from './gym-hall.js'
import {FILMS} from './gym-stations.js'
import {DT,weightNames,readPolicy,writePolicy,loadEngine} from './gym-core.js'
import {Show} from './gym-show.js'
import model from '../public/gym-model.js'
import {lineChart,traceChart} from './gym-charts.js'
import {goals} from './gym-board.js'
export {goals}
const $=id=>document.getElementById(id),Q=new URLSearchParams(location.search),clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),fmt=n=>n>=1e6?(n/1e6).toFixed(n>=1e8?0:1)+' M':n>=1e4?Math.round(n/1e3)+' k':n>=1e3?(n/1e3).toFixed(1)+' k':String(Math.round(n))
const sliders=[['steer','Steering error'],['throttle','Throttle error'],['brake','Brake error'],['foot','Foot at the right pedal'],['slip','Hands slip on the wheel'],['rate','Jerky commands'],['torque','Motor torque'],['touch','Arms touch the own body'],['lost','Losing the wheel']]
const S={goal:clamp(+(Q.get('goal')??0),0,4)|0,robots:clamp(+(Q.get('robots')??480),8,2000)|0,learn:2048,threads:clamp((navigator.hardwareConcurrency||8)-4,1,8),weights:null,defaults:[],policy:null,shown:'trained',state:'idle',log:[],explore:true,paused:false,rtf:1}
let hall,core,trainer=null,show=null
const say=(t,bad)=>{const e=$('message');e.textContent=t;e.classList.toggle('bad',!!bad);e.hidden=!t}
// ------------------------------------------------------------ policies
const names={beginner:'first tries',half:'half trained',trained:'trained'}
async function stage(kind){
 S.shown=kind;try{if(kind==='own'){if(S.own)use(S.own)}else{const g=S.goal,p=kind==='trained'?`public/gym-policy-${g}.bin`:`public/gym-policy-0-${kind}.bin`;const r=await fetch(p);if(!r.ok)throw Error('Cannot load '+p);use(readPolicy(await r.arrayBuffer()))}say('')}catch(e){say(String(e.message??e),true)}paint()
}
function use(p){if(p.h1!==128||p.h2!==128)throw Error('The hall shows policies with two layers of 128. This one has '+p.h1+' and '+p.h2+'.');S.policy=p;show?.policy(p)}
// ------------------------------------------------------------ training
async function train(resume){
 if(S.state==='run'){trainer.postMessage({op:'pause'});S.state='stop';paint();return}
 if(S.state==='paused'&&resume!=='new'){trainer.postMessage({op:'run'});S.state='run';paint();return}
 trainer?.terminate();S.state='boot';S.log=[];S.best=null;S.shown='own';paint();say('')
 const blocks=Math.max(1,Math.round(S.learn/S.threads/4)),from=resume==='continue'&&S.policy?S.policy:null
 trainer=new Worker(new URL('./gym-trainer.js',import.meta.url),{type:'module'});trainer.onerror=e=>fail(e.message||'The learner stopped.')
 const acc={steps:0,reward:0,eps:0,fails:0,len:0,e2:[0,0,0],slip:0,n:0},rate={n:0,t:0}// steps and time of the last rounds: their quotient is the true speed
 trainer.onmessage=({data:m})=>{
  if(m.op==='ready'){S.info=m;S.state='run';trainer.postMessage({op:'run'});paint()}
  else if(m.op==='policy'){S.own=m.policy;if(S.shown==='own')use(m.policy)}
  else if(m.op==='paused'){S.own=m.policy;S.state='paused';if(S.shown==='own')use(m.policy);paint()}
  else if(m.op==='error')fail(m.text)
  else if(m.op==='iteration'){
   S.last=m;acc.n++;acc.reward+=m.reward;acc.eps+=m.eps;acc.fails+=m.fails;acc.len+=m.len;acc.slip+=m.slip;m.e2.forEach((v,i)=>acc.e2[i]+=v);rate.n=rate.n*.96+m.n;rate.t=rate.t*.96+m.sim+m.learn;S.speed=rate.n/rate.t
   if(acc.eps>=S.info.robots*.12&&acc.len>0||acc.n>=25&&acc.len>0){const l=acc.len;S.log.push({s:m.seconds,it:m.it,steps:m.steps,reward:acc.reward/acc.n,steer:Math.sqrt(acc.e2[0]/l)*180/Math.PI,throttle:100*Math.sqrt(acc.e2[1]/l),brake:100*Math.sqrt(acc.e2[2]/l),lost:100*acc.fails/acc.eps,slip:acc.slip/acc.n*180/Math.PI});Object.assign(acc,{n:0,reward:0,eps:0,fails:0,len:0,e2:[0,0,0],slip:0})}
   results()}
 }
 trainer.postMessage({op:'boot',module:core.module,model:core.model,traces:core.drives,goal:S.goal,weights:S.weights,threads:S.threads,blocks,steps:24,h1:128,h2:128,epochs:1,mbs:8,kl:.02,lr:1e-3,std:from?.3:.7,seed:Date.now()%9973+1,policy:from,show:700})
}
function fail(t){trainer?.terminate();trainer=null;S.state='idle';say(t,true);paint()}
// ------------------------------------------------------------ page
function choose(g){
 if(S.state==='run'||S.state==='boot')return;S.goal=g;S.weights=S.defaults[g].slice();trainer?.terminate();trainer=null;S.state='idle';S.log=[];show?.weights(S.weights);show?.place(g);if(S.shown!=='own'||!S.own||S.own.goal!==g)stage('trained');paint();sliderValues();results()
}
function sliderValues(){for(const [k] of sliders){const i=weightNames.indexOf(k),d=S.defaults[S.goal][i],e=$('w-'+k);if(e){e.max=String(Math.max(d*3,.5));e.value=S.weights[i];$('v-'+k).textContent=S.weights[i].toFixed(2)}}}
function paint(){
 document.querySelectorAll('[data-goal]').forEach(b=>{const on=+b.dataset.goal===S.goal;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on);b.disabled=S.state==='run'||S.state==='boot'})
 document.querySelectorAll('[data-stage]').forEach(b=>{b.classList.toggle('on',b.dataset.stage===S.shown);if(b.dataset.stage==='own')b.disabled=!S.own})
 const go=$('go');go.textContent={idle:'Start training',boot:'Preparing the robots…',run:'Pause training',stop:'Pausing…',paused:'Continue training'}[S.state];go.disabled=S.state==='boot'||S.state==='stop';go.classList.toggle('stop',S.state==='run');$('again').hidden=S.state!=='paused';$('further').hidden=S.state!=='idle'
 for(const k of ['learn','threads'])$(k).disabled=S.state!=='idle'&&S.state!=='paused'
 $('learnV').textContent=fmt(Math.max(1,Math.round(S.learn/S.threads/4))*4*S.threads);$('threadsV').textContent=S.threads;$('savePolicy').disabled=!S.policy;$('saveLog').disabled=!S.log.length
}
function results(){
 const l=S.log.at(-1),m=S.last,run=S.state!=='idle'&&m&&S.info
 $('kSteer').textContent=l?l.steer.toFixed(1)+'°':'–';$('kPedal').textContent=l?((l.throttle+l.brake)/2).toFixed(1)+' %':'–';$('kLost').textContent=l?l.lost.toFixed(1)+' %':'–'
 $('kSpeed').textContent=run?fmt(S.speed)+' steps/s':'–';$('kReal').textContent=run?fmt(S.speed*DT)+' × real time':'–';$('kMem').textContent=run?(m.bytes/1048576).toFixed(0)+' MB':'–';$('kTime').textContent=run?Math.floor(m.seconds/60)+' min '+Math.floor(m.seconds%60)+' s':'–';$('kSteps').textContent=run?fmt(m.steps)+' steps, '+fmt(m.steps*DT/3600)+' h of driving':'–'
 const x=S.log.map(q=>q.s);lineChart($('cSteer'),x,S.log.map(q=>q.steer),{unit:'°',max:20});lineChart($('cPedal'),x,S.log.map(q=>(q.throttle+q.brake)/2),{unit:' %',max:15});lineChart($('cLost'),x,S.log.map(q=>q.lost),{unit:' %',max:100});lineChart($('cReward'),x,S.log.map(q=>q.reward),{unit:'',min:0,max:3.5})
}
// the displays on the walls
function wall(){
 if(!hall?.wall||!show)return;const w=S.weights??[],R=wall.robots??={film:i=>model.films[i%FILMS].name,info:i=>hall.info(i)};R.n=S.robots;R.places=hall.layout.st;R.top=w[0]+w[1]+w[2]+w[3]+w[9]
 const run=S.state!=='idle'&&S.info;hall.wall.update({goal:S.goal,...goals[S.goal],state:S.state,shown:S.shown,log:S.log,learn:run?S.info.robots:0,speed:S.speed,steps:run?S.last?.steps:0,seconds:S.last?.seconds,bytes:S.last?.bytes,policy:S.policy,robots:R},{rest:S.quality==='low'?3:S.quality==='medium'?1.6:1})
}
// error of all robots that stand in the hall, now
function live(){if(!show||show.shown<1)return null;let a=0,p=0,n=0;for(let i=0;i<S.robots;i++){const q=hall.info(i);if(q[13]<0)continue;a+=(q[0]-q[3])**2;p+=(q[1]-q[4])**2+(q[2]-q[5])**2;n++}return n?{steer:Math.sqrt(a/n)*180/Math.PI,pedal:100*Math.sqrt(p/n/2),active:n}:null}
const trail=[];function robotPanel(){
 const i=hall.selected;$('robot').hidden=i<0;if(i<0)return;const q=hall.info(i),f=model.films[i%FILMS];$('rName').textContent='Robot '+String(i+1).padStart(3,'0');$('rPlace').textContent=f.name+', '+(q[15]*3.6).toFixed(0)+' km/h'
 if(!S.paused){trail.push([q[11],q[0]*57.2958,q[3]*57.2958,q[1]*100,q[4]*100,q[2]*100,q[5]*100]);if(trail.length>420)trail.shift()}
 traceChart($('tSteer'),trail,1,{min:-150,max:150,unit:'°'});traceChart($('tThrottle'),trail,3,{min:0,max:100,unit:' %'});traceChart($('tBrake'),trail,5,{min:0,max:100,unit:' %'})
 $('rHands').textContent='left '+q[7].toFixed(0)+' N, right '+q[8].toFixed(0)+' N';$('rFeet').textContent='throttle '+q[9].toFixed(0)+' N, brake '+q[10].toFixed(0)+' N';$('rPower').textContent=q[14].toFixed(0)+' W';$('rReward').textContent=q[6].toFixed(2)
}
function select(i){hall.selected=i;trail.length=0;robotPanel()}
function ui(){
 $('goals').innerHTML=goals.map((g,i)=>`<button data-goal="${i}"><strong>${g.name}</strong><span>${g.note}</span></button>`).join('');document.querySelectorAll('[data-goal]').forEach(b=>b.onclick=()=>choose(+b.dataset.goal))
 $('weights').innerHTML=sliders.map(([k,t])=>`<label><span>${t}</span><output id="v-${k}"></output><input id="w-${k}" type="range" min="0" max="3" step="0.01"></label>`).join('')
 for(const [k] of sliders)$('w-'+k).oninput=e=>{S.weights[weightNames.indexOf(k)]=+e.target.value;$('v-'+k).textContent=(+e.target.value).toFixed(2);clearTimeout(S.wt);S.wt=setTimeout(()=>{show.weights(S.weights);if(trainer)trainer.postMessage({op:'weights',weights:S.weights})},150)}
 $('resetWeights').onclick=()=>{S.weights=S.defaults[S.goal].slice();sliderValues();show.weights(S.weights);trainer?.postMessage({op:'weights',weights:S.weights})}
 $('go').onclick=()=>train();$('again').onclick=()=>train('new');$('further').onclick=()=>train('continue');$('learn').oninput=e=>{S.learn=2**+e.target.value;paint()};$('threads').max=String(Math.max(1,(navigator.hardwareConcurrency||8)-1));$('threads').value=S.threads;$('threads').oninput=e=>{S.threads=+e.target.value;paint()}
 document.querySelectorAll('[data-stage]').forEach(b=>b.onclick=()=>stage(b.dataset.stage));document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>{hall.home(b.dataset.view);S.tour=false;if(['robot','side','eyes','pedals','hands'].includes(b.dataset.view)&&hall.selected<0)select(hall.pickFocus().i);views()})
 $('tour').onclick=()=>{S.tour=!S.tour;S.tourAt=0;views()};$('pause').onclick=()=>{S.paused=!S.paused;$('pause').textContent=S.paused?'Play':'Pause';$('pause').setAttribute('aria-pressed',S.paused)};$('explore').onchange=e=>S.explore=e.target.checked;$('rClose').onclick=()=>select(-1)
 $('count').onchange=async e=>{S.robots=+e.target.value;await rebuild()};$('quality').onchange=e=>quality(e.target.value)
 const save=(b,n)=>{const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=n;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)}
 $('savePolicy').onclick=()=>save(new Blob([writePolicy(S.policy)]),'tanitgym-'+goals[S.goal].name.toLowerCase().replace(' ','-')+'.bin');$('saveLog').onclick=()=>save(new Blob(['seconds,iteration,steps,reward,steering_error_deg,throttle_error_percent,brake_error_percent,lost_wheel_percent,hand_slip_deg\n'+S.log.map(q=>[q.s.toFixed(1),q.it,q.steps,q.reward.toFixed(4),q.steer.toFixed(3),q.throttle.toFixed(3),q.brake.toFixed(3),q.lost.toFixed(2),q.slip.toFixed(2)].join(',')).join('\n')],{type:'text/csv'}),'tanitgym-log.csv')
 $('loadPolicy').onclick=()=>$('file').click();$('file').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{if(f.size>8e6)throw Error('This is not a TanitGym policy file.');const p=readPolicy(await f.arrayBuffer());use(p);S.own=p;S.shown='own';say('Policy loaded: '+f.name);paint()}catch(err){say(err.message,true)}}
 // camera: drag turns, right drag or shift moves, wheel comes closer, click selects a robot
 const c=$('hall');let d=null;c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);d={x:e.clientX,y:e.clientY,m:0,pan:e.button===2||e.shiftKey};S.tour=false;views()};c.oncontextmenu=e=>e.preventDefault()
 c.onpointermove=e=>{if(!d)return;const dx=e.clientX-d.x,dy=e.clientY-d.y,g=hall.goal;d.x=e.clientX;d.y=e.clientY;d.m+=Math.abs(dx)+Math.abs(dy);if(d.pan){const k=g.dist*.0016;g.x-=(Math.cos(g.az)*dx+Math.sin(g.az)*dy)*k;g.z-=(-Math.sin(g.az)*dx+Math.cos(g.az)*dy)*k}else{g.az-=dx*.005;g.el=clamp(g.el+dy*.004,-.05,1.35)}hall.preset='';views()}
 c.onpointerup=e=>{if(d&&d.m<5&&e.button===0){const r=c.getBoundingClientRect(),i=hall.pick((e.clientX-r.left)/r.width*2-1,1-(e.clientY-r.top)/r.height*2);select(i);if(i>=0&&hall.goal.dist>5)hall.home('robot');views()}d=null}
 c.addEventListener('wheel',e=>{e.preventDefault();hall.goal.dist=clamp(hall.goal.dist*Math.exp(e.deltaY*.0012),.5,90);S.tour=false;views()},{passive:false})
 addEventListener('keydown',e=>{if(e.target.matches('input,select'))return;const g=hall.goal,k={KeyW:[0,-1],KeyS:[0,1],KeyA:[-1,0],KeyD:[1,0]}[e.code];if(k){const s=Math.max(.4,g.dist*.06);g.x+=(Math.cos(g.az)*k[0]+Math.sin(g.az)*k[1])*s;g.z+=(-Math.sin(g.az)*k[0]+Math.cos(g.az)*k[1])*s}else if(e.code==='Space'){e.preventDefault();$('pause').click()}else if(e.code==='Escape')select(-1)})
}
function views(){document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('on',!S.tour&&b.dataset.view===hall.preset));$('tour').classList.toggle('on',!!S.tour)}
function quality(q){S.quality=q;Object.assign(hall.quality,{high:{mirror:true,shadow:true,near:4.6,mid:15,place:10,scale:1,bloom:true},medium:{mirror:true,shadow:false,near:3.2,mid:9,place:6,scale:.85,bloom:true},low:{mirror:false,shadow:false,near:2.2,mid:5,place:4,scale:.6,bloom:false}}[q]);$('quality').value=q;hall.w=0}
async function rebuild(){
 $('loading').hidden=false;$('loadText').textContent='Building '+S.robots+' driver places…';await new Promise(r=>setTimeout(r,30));show?.stop();hall.selected=-1;hall.build(S.robots);show=new Show(S.robots,core,hall.stations,{weights:S.weights,onError:t=>say(t,true)});await show.start();show.place(S.goal);if(S.policy)show.policy(S.policy);robotPanel();$('count').value=String(S.robots);$('loading').hidden=true;views();wall()
}
const tour=['hall','robot','front','hands','side','wall','eyes','pedals']
let last=0,panelAt=0,fps=60
function frame(t){
 requestAnimationFrame(frame);const dt=clamp((t-last)/1000,0,.1);last=t;if(!show||!$('loading').hidden)return;fps+=(1/Math.max(dt,1e-3)-fps)*.04
 if(S.tour){S.tourAt-=dt;if(S.tourAt<=0){S.tourAt=9;S.tourN=((S.tourN??-1)+1)%tour.length;hall.selected=Math.floor(Math.random()*S.robots*.7);hall.home(tour[S.tourN]);hall.selected=-1;hall.view={...hall.goal,az:hall.goal.az-.12,dist:hall.goal.dist*1.08}}hall.goal.az+=dt*.02}
 const c=$('hall');hall.sizeTo(c.clientWidth,c.clientHeight);show.explore=S.explore&&S.state==='run'?.45:0;show.paused=S.paused;const a=show.tick(dt);S.rtf=show.rtf;wall();hall.draw(a,dt)
 if(t-panelAt>90){panelAt=t;robotPanel();$('fps').textContent=Math.round(fps)+' FPS';$('hallInfo').textContent=S.robots+' robots in the hall, each with its own physics, '+(S.rtf>.97?'real time':(S.rtf*100).toFixed(0)+' % of real time');if(t-(S.wallT??0)>1000){S.wallT=t;wall()}}
}
async function boot(){
 try{
  core=await loadEngine();for(let i=0;i<goals.length;i++)S.defaults.push(core.goal(i));S.weights=S.defaults[S.goal].slice()
  hall=new Hall($('hall'));ui();await hall.load(model);quality(Q.get('quality')??'high');await rebuild();await stage(Q.get('stage')??'trained');sliderValues();paint();results();requestAnimationFrame(frame);globalThis.gym={S,hall,get show(){return show},train,stage,choose,select,live,rebuild,quality,ready:true}
 }catch(e){console.error(e);$('loadText').textContent='The gym could not start. '+(e.message??e)}
}
boot()
