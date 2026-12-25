// Module worker: trains one agent off the main thread so the picture stays smooth.
// new Worker(new URL('./rl-worker.js',import.meta.url),{type:'module'}), then postMessage({op:'start',...}).
// Messages in:  start {task,algo,seed,config,env,envs,steps,evalEvery,evalEpisodes,slice} | pause | resume | stop | eval {episodes} | policy | load {agent}
// Messages out: ready, episode {...summary}, update {...stats}, eval {...}, policy {spec}, agent {state}, done, error {message}
import {create} from './rl-core.js'
import {makeVecEnv,Trainer,evaluate} from './rl-env.js'
let run=null,paused=false,timer=0
const say=m=>postMessage(m)
function start(m){
 const opts={seed:(m.seed??1)*1000+7,...(m.env??{})},venv=makeVecEnv(m.task,opts,m.envs??1),sp=venv.spaces,disc=sp.action.type==='discrete'
 const agent=create(m.algo,{obs:sp.observation.shape[0],act:disc?sp.action.n:sp.action.shape[0],seed:m.seed??1,config:{...(disc?{discrete:true}:{}),...(m.config??{})}})
 if(m.agent)agent.load(m.agent)
 const batch=[]
 const tr=new Trainer(agent,venv,{onEpisode:e=>batch.push(e),onUpdate:u=>say({type:'update',...Object.fromEntries(Object.entries(u).filter(([,v])=>typeof v==='number'))})})
 run={m,opts,agent,tr,batch,next:m.evalEvery??10000,t0:Date.now(),sp}
 say({type:'ready',spaces:sp,config:agent.cfg,weights:venv.envs[0].presetWeights})
 evalNow(0);tick()
}
function evalNow(step){
 const e=evaluate(run.m.task,run.opts,run.agent,{episodes:run.m.evalEpisodes??5,seed:50000})
 say({type:'eval',step,wall:(Date.now()-run.t0)/1000,...e});say({type:'policy',step,spec:run.agent.policy()})
}
function tick(){
 clearTimeout(timer)
 if(!run||paused)return
 const {tr,m}=run
 try{
  tr.run(m.slice??100)
  if(run.batch.length){say({type:'episode',episodes:run.batch.splice(0)})}
  say({type:'progress',step:tr.steps,wall:(Date.now()-run.t0)/1000})
  if(tr.steps>=run.next){evalNow(tr.steps);run.next+=m.evalEvery??10000}
  if(tr.steps>=(m.steps??50000)){evalNow(tr.steps);say({type:'agent',state:run.agent.save()});say({type:'done'});run=null;return}
 }catch(e){say({type:'error',message:e.message});run=null;return}
 timer=setTimeout(tick,0)
}
onmessage=({data:m})=>{
 try{
  if(m.op==='start'){paused=false;start(m)}
  else if(m.op==='pause')paused=true
  else if(m.op==='resume'){paused=false;tick()}
  else if(m.op==='stop'){clearTimeout(timer);if(run)say({type:'policy',step:run.tr.steps,spec:run.agent.policy()});run=null;say({type:'done'})}
  else if(m.op==='eval'&&run)evalNow(run.tr.steps)
  else if(m.op==='policy'&&run)say({type:'policy',step:run.tr.steps,spec:run.agent.policy()})
 }catch(e){say({type:'error',message:e.message})}
}
say({type:'hello'})
