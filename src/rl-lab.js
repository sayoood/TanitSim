// RL Lab panel. rlLab({getSim,drive,toast}) -> {el,open,close,toggle,runs}
// Training runs in rl-worker.js. "Drive this policy" calls drive((sim)=>cmd).
import {names,defaults,makePolicy,quantize} from './rl-core.js'
import {taskNames,driverFromPolicy,presets,makeEnv} from './rl-env.js'
const EXAMPLES={lane:['Lane keeping',()=>import('./policy-lane.js')],race:['Race track',()=>import('./policy-race.js')],drift:['Drift circle',()=>import('./policy-drift.js')],park:['Parallel parking',()=>import('./policy-park.js')]}
const LABEL={lane_keep:'Lane keeping',lane_keep_short:'Lane keeping, short',follow:'Follow a car in town',highway:'Motorway driving',park_parallel:'Parallel parking, free',park_guided:'Parallel parking, planned path',park_bay:'Bay parking',race:'Race track',drift:'Drift circle',trail:'Forest trail',ebrake:'Emergency braking',
 ppo:'PPO',sac:'SAC',td3:'TD3',dqn:'DQN',cem:'CEM (evolution)',es:'ES (evolution)',safe:'Safe',comfort:'Comfort',sport:'Sport',parking:'Parking',eco:'Eco','task default':'Task default'}
export const rlLabCSS=`
#rlLab{position:absolute;left:var(--pad,24px);top:70px;bottom:90px;width:min(1100px,calc(100vw - 2*var(--pad,24px)));background:#10171dee;border:1px solid #ffffff2b;border-radius:14px;padding:10px 14px;display:grid;grid-template-columns:300px 1fr;gap:12px;overflow:hidden;font-size:12px;color:#f6f8fa;z-index:20;backdrop-filter:blur(8px)}
#rlLab[hidden]{display:none}
#rlLab h3{margin:0 0 6px;font-size:13px;color:#62f1d0;letter-spacing:.5px;text-transform:uppercase}
#rlLab .col{overflow-y:auto;overflow-x:hidden;padding-right:6px;min-height:0}
#rlLab .row{display:flex;align-items:center;gap:6px;margin:3px 0}
#rlLab .row>label{flex:0 0 96px;color:#aeb9c3}
#rlLab select,#rlLab input[type=number],#rlLab input[type=text]{flex:1;min-width:0;background:#21323e;border:1px solid #374d5a;color:#f6f8fa;padding:3px 6px;border-radius:6px;font:inherit}
#rlLab input[type=range]{flex:1;accent-color:#62f1d0}
#rlLab .val{flex:0 0 40px;text-align:right;font-variant-numeric:tabular-nums;color:#ffd69a}
#rlLab button{background:#2e414c;color:#f6f8fa;border:0;border-radius:8px;padding:6px 10px;cursor:pointer;font:inherit}
#rlLab button.primary{background:#62f1d0;color:#082522;font-weight:600}
#rlLab button:disabled{opacity:.4;cursor:default}
#rlLab .bar{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}
#rlLab canvas{width:100%;background:#0c1217;border:1px solid #324751;border-radius:8px;display:block}
#rlLab table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;font-size:11px}#rlLab td:first-child{max-width:210px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#rlLab th,#rlLab td{padding:2px 5px;text-align:right;border-bottom:1px solid #ffffff14}
#rlLab th:first-child,#rlLab td:first-child{text-align:left}
#rlLab tr.sel{background:#22433f}
#rlLab .dot{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:5px}
#rlLab .hint{color:#8fa3b0;font-size:11px;margin:3px 0}
#rlLab details{margin:6px 0}#rlLab summary{cursor:pointer;color:#aeb9c3}
@media(max-width:900px){#rlLab{grid-template-columns:1fr;overflow:auto}}
`
const COLORS=['#62f1d0','#ffb36b','#8ab4ff','#ff8aa6','#c6e86b','#c79bff']
const $=(t,a={},...k)=>{const e=document.createElement(t);for(const [x,y] of Object.entries(a))x==='class'?e.className=y:x==='text'?e.textContent=y:x.startsWith('on')?e.addEventListener(x.slice(2),y):e.setAttribute(x,y);for(const c of k.flat())if(c!=null)e.append(c);return e}
const OBS_CHOICES={'state + lane':['state','lane'],'state + lane + neighbours':['state','lane','neighbors:4'],'state + lidar':['state','lidar:16'],'state + lane + raster 12':['state','lane','raster:12'],'task default':null}
const ACT_CHOICES=['task default','continuous','pedals','discrete','lane']
export function rlLab({getSim=()=>null,place=null,drive=()=>{},toast=()=>{}}={}){
 const el=$('section',{id:'rlLab',hidden:''}),runs=[];let cur=null,hyper={},weights={},wBase={},probe=null
 const sel=(opts,v)=>{const s=$('select');for(const o of opts)s.append($('option',{value:o,text:LABEL[o]??o}));if(v)s.value=v;return s}
 const task=sel(taskNames(),'lane_keep'),algo=sel(names,'ppo'),preset=sel(presets,'safe'),obs=sel(Object.keys(OBS_CHOICES),'task default'),act=sel(ACT_CHOICES,'task default')
 const seed=$('input',{type:'number',value:1}),steps=$('input',{type:'number',value:60000,step:10000}),envs=$('input',{type:'number',value:1,min:1,max:8}),rand=$('input',{type:'checkbox'})
 const hbox=$('div'),wbox=$('div'),termChart=$('canvas',{width:760,height:96}),curve=$('canvas',{width:760,height:190}),table=$('table'),status=$('div',{class:'hint'})
 const row=(l,c)=>$('div',{class:'row'},$('label',{text:l}),c)
 function rebuildHyper(){
  hbox.replaceChildren();hyper={}
  const d=defaults(algo.value)
  for(const [k,v] of Object.entries(d)){
   if(typeof v==='boolean'){const i=$('input',{type:'checkbox'});i.checked=v;i.onchange=()=>hyper[k]=i.checked;hbox.append(row(k,i))}
   else if(typeof v==='number'){const i=$('input',{type:'number',value:v,step:'any'});i.onchange=()=>hyper[k]=+i.value;hbox.append(row(k,i))}
   else if(Array.isArray(v)){const i=$('input',{type:'text',value:v.join(',')});i.onchange=()=>hyper[k]=i.value.split(',').map(Number).filter(Boolean);hbox.append(row(k,i))}
  }
 }
 function envOpts(){
  const o={},p=OBS_CHOICES[obs.value];if(p)o.obs=p
  if(act.value!=='task default')o.action=act.value
  o.reward={preset:preset.value,weights:{...weights}};if(rand.checked)o.random=true
  return o
 }
 function rebuildWeights(){
  wbox.replaceChildren();weights={}
  try{
   const e=makeEnv(task.value,{reward:{preset:preset.value}});wBase={...e.presetWeights}
   for(const [k,v] of Object.entries(wBase)){
    const max=Math.max(2,v*3),val=$('span',{class:'val',text:v}),s=$('input',{type:'range',min:0,max,step:max/100,value:v})
    s.oninput=()=>{weights[k]=+s.value;val.textContent=(+s.value).toFixed(2)}
    wbox.append($('div',{class:'row'},$('label',{text:k}),s,val))
   }
  }catch(e){wbox.textContent=e.message}
 }
 function start(){
  stop(true)
  const w=new Worker(new URL('./rl-worker.js',import.meta.url),{type:'module'})
  const run={id:runs.length+1,name:task.value+' '+algo.value+' '+preset.value,color:COLORS[runs.length%COLORS.length],task:task.value,algo:algo.value,env:envOpts(),worker:w,curve:[],evals:[],steps:0,terms:{},policy:null,state:'running'}
  runs.push(run);cur=run
  w.onmessage=({data:m})=>{
   if(m.type==='episode'){for(const e of m.episodes){run.curve.push([e.step,e.return,e.success?1:0]);for(const [k,v] of Object.entries(e.terms??{}))run.terms[k]=(run.terms[k]??v)*.9+v*.1}}
   else if(m.type==='progress'){run.steps=m.step;run.wall=m.wall}
   else if(m.type==='eval')run.evals.push(m)
   else if(m.type==='policy')run.policy=m.spec
   else if(m.type==='agent')run.agent=m.state
   else if(m.type==='done'){run.state='done';w.terminate()}
   else if(m.type==='error'){run.state='error';toast('RL: '+m.message);w.terminate()}
   paint()
  }
  w.postMessage({op:'start',task:task.value,algo:algo.value,seed:+seed.value,config:hyper,env:run.env,envs:+envs.value,steps:+steps.value,evalEvery:Math.max(2000,+steps.value/8),evalEpisodes:4})
  paint()
 }
 function stop(silent){if(cur?.state==='running'||cur?.state==='paused'){cur.worker.postMessage({op:'stop'});cur.state='stopped';if(!silent)toast('Training stopped')}}
 function pause(){if(!cur)return;if(cur.state==='running'){cur.worker.postMessage({op:'pause'});cur.state='paused'}else if(cur.state==='paused'){cur.worker.postMessage({op:'resume'});cur.state='running'}paint()}
 function play(run=cur){
  if(!run?.policy)return toast('Train first: no policy yet')
  try{drive(driverFromPolicy(run.policy,run.task,run.env));toast('Driving '+run.name)}catch(e){toast(e.message)}
 }
 // Policies that come with the gym. The car is taken to the place of the task.
 async function example(key,get){
  try{
   const p=(await get()).default;let run=runs.find(r=>r.key===key)
   if(!run){run={id:runs.length+1,key,name:p.title,color:COLORS[runs.length%COLORS.length],task:p.task,algo:p.provenance.algo,env:p.env,curve:[],evals:[{step:p.provenance.steps,success:p.provenance.success,return:0,mean_speed:p.provenance.speed,rms_jerk:p.provenance.rms_jerk,min_gap:1e3}],steps:p.provenance.steps,wall:p.provenance.wall_s,terms:{},policy:p.policy,state:'example'};runs.push(run)}
   cur=run;paint();await place?.(run.task);play(run)
  }catch(e){toast('Example unavailable · '+e.message)}
 }
 function download(name,obj){const a=$('a',{href:URL.createObjectURL(new Blob([JSON.stringify(obj)],{type:'application/json'})),download:name});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
 function exportPolicy(run=cur,q=false){if(!run?.policy)return toast('No policy yet');download(run.task+'-'+run.algo+'.policy.json',{schema:'tanitrl-lab/1',task:run.task,algo:run.algo,env:run.env,policy:q?quantize(run.policy):run.policy,steps:run.steps})}
 function load(file){
  file.text().then(t=>{
   const j=JSON.parse(t);if(j.schema!=='tanitrl-lab/1')throw Error('Not a TanitRL lab policy')
   makePolicy(j.policy)
   const run={id:runs.length+1,name:'loaded · '+j.task+' · '+j.algo,color:COLORS[runs.length%COLORS.length],task:j.task,algo:j.algo,env:j.env,curve:[],evals:[],steps:j.steps,terms:{},policy:j.policy,state:'loaded'}
   runs.push(run);cur=run;paint()
  }).catch(e=>toast(e.message))
 }
 // ---- drawing
 function line(c,w,h,pts,x0,x1,y0,y1,color,wd=1.6){
  c.strokeStyle=color;c.lineWidth=wd;c.beginPath();let first=true
  for(const [x,y] of pts){const px=30+(x-x0)/(x1-x0||1)*(w-40),py=h-18-(y-y0)/(y1-y0||1)*(h-28);first?c.moveTo(px,py):c.lineTo(px,py);first=false}
  c.stroke()
 }
 function paintCurve(){
  const c=curve.getContext('2d'),w=curve.width,h=curve.height;c.clearRect(0,0,w,h);c.font='11px Segoe UI';c.fillStyle='#8fa3b0'
  let xm=1,lo=1e9,hi=-1e9;const sm=[]
  for(const r of runs){
   const s=[];let a=null;for(const [x,y] of r.curve){a=a==null?y:a*.97+y*.03;s.push([x,a])}
   const sub=s.filter((_,i)=>i%Math.ceil(s.length/300||1)===0);sm.push(sub)
   for(const [x,y] of sub){xm=Math.max(xm,x);lo=Math.min(lo,y);hi=Math.max(hi,y)}
  }
  if(!(hi>lo)){lo=0;hi=1}
  c.fillText('episode return (smoothed)  ·  dashed: evaluation success',34,12);c.fillText(hi.toFixed(0),2,22);c.fillText(lo.toFixed(0),2,h-18);c.fillText(xm.toFixed(0)+' steps',w-90,h-4)
  c.strokeStyle='#ffffff22';c.strokeRect(30,18,w-40,h-36)
  runs.forEach((r,i)=>{
   line(c,w,h,sm[i],0,xm,lo,hi,r.color,r===cur?2.6:1.4)
   c.setLineDash([4,3]);line(c,w,h,r.evals.map(e=>[e.step,lo+e.success*(hi-lo)]),0,xm,lo,hi,r.color,1);c.setLineDash([])
  })
 }
 function paintTerms(){
  const c=termChart.getContext('2d'),w=termChart.width,h=termChart.height;c.clearRect(0,0,w,h);c.font='11px Segoe UI'
  const t=cur?.terms??{},ks=Object.keys(t);if(!ks.length){c.fillStyle='#8fa3b0';c.fillText('Reward terms per episode appear here while training runs',8,20);return}
  const m=Math.max(1,...ks.map(k=>Math.abs(t[k]))),bw=(w-20)/ks.length,mid=h/2-4
  c.strokeStyle='#ffffff30';c.beginPath();c.moveTo(0,mid);c.lineTo(w,mid);c.stroke()
  ks.forEach((k,i)=>{const v=t[k],y=v/m*(mid-14);c.fillStyle=v>=0?'#62f1d0':'#ff8574';c.fillRect(10+i*bw+3,y>=0?mid-y:mid,bw-6,Math.abs(y));c.fillStyle='#aeb9c3';c.font='10px Segoe UI';c.fillText(k.slice(0,8),10+i*bw+2,h-(i%2?1:12))})
 }
 function paintTable(){
  table.replaceChildren($('tr',{},...['run','steps','wall','success','return','speed','jerk','gap'].map(x=>$('th',{text:x}))))
  for(const r of runs){
   const e=r.evals.at(-1),tr=$('tr',{class:r===cur?'sel':'',onclick:()=>{cur=r;paint()}},
    $('td',{},$('span',{class:'dot',style:'background:'+r.color}),r.name+' #'+r.id+' '+(r.state==='running'?'●':'')),
    ...[r.steps,(r.wall??0).toFixed(0)+'s',e?(e.success*100).toFixed(0)+'%':'-',e?e.return.toFixed(0):'-',e?e.mean_speed.toFixed(1):'-',e?e.rms_jerk.toFixed(2):'-',e?(e.min_gap>900?'-':e.min_gap.toFixed(1)):'-'].map(x=>$('td',{text:x})))
   table.append(tr)
  }
 }
 function paint(){paintCurve();paintTerms();paintTable();status.textContent=cur?cur.name+' · '+cur.state+' · '+cur.steps+' steps':'Choose a task and an algorithm, then Start'}
 // ---- layout
 const left=$('div',{class:'col'},
  $('h3',{text:'Setup'}),row('Task',task),row('Algorithm',algo),row('Reward preset',preset),row('Observation',obs),row('Action set',act),
  row('Seed',seed),row('Steps',steps),row('Parallel envs',envs),row('Randomise',rand),
  $('div',{class:'bar'},$('button',{class:'primary',text:'Start',onclick:start}),$('button',{text:'Pause / resume',onclick:pause}),$('button',{text:'Stop',onclick:()=>stop()})),
  $('h3',{text:'Reward weights'}),$('div',{class:'hint',text:'Sliders change the weights of the next run. Presets set the starting point.'}),wbox,
  $('details',{},$('summary',{text:'Hyperparameters'}),hbox))
 const right=$('div',{class:'col'},
  $('h3',{text:'Trained examples'}),$('div',{class:'bar'},...Object.entries(EXAMPLES).map(([k,[text,load]])=>$('button',{text,onclick:()=>example(k,load)}))),
  $('h3',{text:'Learning curves'}),curve,status,
  $('h3',{text:'Reward terms (episode sums)'}),termChart,
  $('h3',{text:'Runs'}),table,
  $('div',{class:'bar'},$('button',{class:'primary',text:'Drive this policy',onclick:()=>play()}),$('button',{text:'Evaluate now',onclick:()=>cur?.worker?.postMessage({op:'eval'})}),
   $('button',{text:'Export JSON',onclick:()=>exportPolicy()}),$('button',{text:'Export int8',onclick:()=>exportPolicy(cur,true)}),
   $('button',{text:'Load JSON',onclick:()=>{const i=$('input',{type:'file',accept:'.json'});i.onchange=()=>i.files[0]&&load(i.files[0]);i.click()}}),
   $('button',{text:'Clear finished',onclick:()=>{for(let i=runs.length-1;i>=0;i--)if(runs[i].state!=='running'&&runs[i].state!=='paused')runs.splice(i,1);cur=runs.at(-1)??null;paint()}})),
  $('div',{class:'hint',text:'The trained policy takes the wheel in the driving view. Works for lane keeping, following, motorway, race, trail and drift. M returns to the route pilot.'}))
 el.append(left,right)
 algo.onchange=rebuildHyper;task.onchange=rebuildWeights;preset.onchange=rebuildWeights
 rebuildHyper();rebuildWeights();paint()
 return {el,runs,css:rlLabCSS,open(){el.hidden=false;paint()},close(){el.hidden=true},toggle(){el.hidden?this.open():this.close()},start,stop,play,exportPolicy,load,
  get current(){return cur}}
}
