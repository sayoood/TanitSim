// Learning lab without a page: trains and judges networks of the tasks in src/rl-env.js.
// As a program (node agent/lab.mjs <job folder>) it reads job.json, writes progress.jsonl and model.json there and nothing else.
import {src} from './home.mjs'
import {ahead} from './ahead.mjs'
await ahead(['src/rl-env.js','src/rl-core.js'])
const {makeEnv,makeVecEnv,Trainer,evaluate,taskNames,presets,observationSets,termNames,expertDataset,dagger}=await import(src('rl-env.js')),{create,makePolicy,defaults}=await import(src('rl-core.js'))
export {taskNames,presets,observationSets,termNames,defaults}
export const SHIPPED={'lane-ship':'policy-lane.js','race-ship':'policy-race.js','park-ship':'policy-park.js','drift-ship':'policy-drift.js','brake-ship':'policy-brake.js'}
export async function shipped(name){const p=(await import(src(SHIPPED[name]))).default;return {task:p.task,env:p.env,policy:p.policy}}
// Seeds: training uses 1..999999, choosing between settings 1,000,000+, the final judgement 2,000,000+. They never meet.
export const SEEDS={choose:1000000,judge:2000000}
/** Success of a network, episode by episode, so that two networks can be compared on the same starts. */
export function score({task,env,policy,episodes=20,seed=SEEDS.choose}){
 const idle=(o,e)=>e.spaces.action.type==='discrete'?e.actionSet.neutral:[...e.actionSet.neutral],p=policy==='pilot'||policy==='nothing'?idle:makePolicy(policy),opts=policy==='pilot'?{...(env??{}),control:'pilot'}:env??{},wins=[],returns=[];let sum=null
 for(let k=0;k<episodes;k++){const r=evaluate(task,opts,p,{episodes:1,seed:seed+k});wins.push(r.success);returns.push(+r.return.toFixed(2));sum??={reasons:{},mean_speed:0,rms_jerk:0};for(const [n,c] of Object.entries(r.reasons))sum.reasons[n]=(sum.reasons[n]??0)+c;sum.mean_speed+=r.mean_speed/episodes;sum.rms_jerk+=r.rms_jerk/episodes}
 return {success:wins.reduce((a,b)=>a+b,0)/episodes,wins,returns,return:returns.reduce((a,b)=>a+b,0)/episodes,reasons:sum.reasons,mean_kmh:+(sum.mean_speed*3.6).toFixed(1),rms_jerk:+sum.rms_jerk.toFixed(2)}
}
const r3=x=>typeof x==='number'?+x.toPrecision(4):x
async function train(dir){
 const {readFileSync,writeFileSync,appendFileSync,existsSync,renameSync}=await import('node:fs'),{join}=await import('node:path')
 const job=JSON.parse(readFileSync(join(dir,'job.json'),'utf8')),o=job.recipe,say=x=>appendFileSync(join(dir,'progress.jsonl'),JSON.stringify(x)+'\n'),stop=()=>existsSync(join(dir,'stop'))
 const save=(name,x)=>{writeFileSync(join(dir,name+'.tmp'),JSON.stringify(x));renameSync(join(dir,name+'.tmp'),join(dir,name))}
 const env={...(o.env??{}),seed:1000+o.seed},venv=makeVecEnv(o.task,env,o.envs??1),sp=venv.spaces,disc=sp.action.type==='discrete'
 const agent=create(o.algo,{obs:sp.observation.shape[0],act:disc?sp.action.n:sp.action.shape[0],seed:o.seed,config:{...(disc?{discrete:true}:{}),...(o.config??{})}})
 const before=existsSync(join(dir,'last.json'))?JSON.parse(readFileSync(join(dir,'last.json'),'utf8')):null;if(before)agent.load(before.agent)
 if(job.start&&!before){agent.load(job.start);say({note:'starts from '+o.from})}
 if(o.imitate&&!before){const d=expertDataset(o.task,env,{episodes:o.imitate,seed:500}),loss=agent.pretrain(d.obs,d.act,{epochs:40});say({note:'copied '+o.imitate+' drives of the built-in pilot',loss:r3(Array.isArray(loss)?loss.at(-1):loss)})}
 if(o.correct&&!before)dagger(o.task,env,agent,{seed:900+o.seed,...o.correct,onRound:r=>say({note:'copying with corrections',round:r.round,success:r3(r.success)})})
 const t0=Date.now(),spent=before?.seconds??0,tr=new Trainer(agent,venv,{onEpisode(e){recent.push(e.success?1:0);if(recent.length>40)recent.shift();returns=.95*returns+.05*(e.return??0)}});let recent=[],returns=0,best=before?.best??-1,flat=before?.flat??0
 tr.steps=before?.steps??0
 const every=o.check_every??Math.max(2000,Math.round(o.steps/12));let next=tr.steps
 const check=()=>{
  const pol=agent.policy(),s=score({task:o.task,env:o.env,policy:pol,episodes:o.check_episodes??8}),seconds=Math.round(spent+(Date.now()-t0)/1000),good=s.success+1e-3*Math.tanh(s.return/200)
  if(good>best+1e-6){best=good;flat=0;save('model.json',{task:o.task,env:o.env??{},policy:pol,steps:tr.steps,success:s.success})}else flat++
  say({step:tr.steps,seconds,success:r3(s.success),return:r3(s.return),training:recent.length?r3(recent.reduce((a,b)=>a+b,0)/recent.length):null,reasons:s.reasons})
  save('last.json',{agent:agent.save(),steps:tr.steps,seconds,best,flat});return s
 }
 for(;;){
  if(tr.steps>=next){const s=check();next+=every
   if(o.stop_at&&s.success>=o.stop_at&&++hits>=2){say({done:'reached',step:tr.steps});return}else if(s.success<o.stop_at)hits=0
   if(o.patience&&flat>=o.patience){say({done:'no progress in '+flat+' checks',step:tr.steps});return}}
  if(tr.steps>=o.steps){check();say({done:'steps',step:tr.steps});return}
  if(stop()){check();say({done:'stopped',step:tr.steps});return}
  if(o.minutes&&spent+(Date.now()-t0)/1000>o.minutes*60){check();say({done:'time',step:tr.steps});return}
  tr.run(Math.min(500,o.steps-tr.steps))
 }
}
let hits=0
if(process.argv[1]?.replace(/\\/g,'/').endsWith('agent/lab.mjs'))await train(process.argv[2])
