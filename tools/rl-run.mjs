// Headless training run: node tools/rl-run.mjs '{"task":"lane_keep","algo":"ppo","seed":1,"steps":60000,"out":"run.json"}'
// Writes learning curve, evaluations against fixed seeds, wall time and the final policy as JSON.
import {writeFileSync} from 'node:fs'
import {create} from '../src/rl-core.js'
import {makeEnv,makeVecEnv,Trainer,evaluate,randomPolicy,expertDataset,dagger} from '../src/rl-env.js'
const a=JSON.parse(process.argv[2]??'{}')
const {task='lane_keep',algo='ppo',seed=1,steps=50000,envs=1,evalEvery=10000,evalEpisodes=5,env:envOpts={},config={},out,bc=0}=a
const opts={seed:seed*1000+7,...envOpts}
const venv=makeVecEnv(task,opts,envs)
const sp=venv.spaces,disc=sp.action.type==='discrete'
const agent=create(algo,{obs:sp.observation.shape[0],act:disc?sp.action.n:sp.action.shape[0],seed,config:{...(disc?{discrete:true}:{}),...config}})
const log={args:a,spaces:sp,curve:[],evals:[],updates:[]}
const t0=Date.now()
if(a.dagger){log.dagger=[];dagger(task,opts,agent,{seed:seed+900,...a.dagger,onRound:r=>{log.dagger.push(r);console.log('dagger s'+seed,JSON.stringify(r))}})}
if(bc){const d=expertDataset(task,opts,{episodes:bc,seed:seed+500});const l=agent.pretrain(d.obs,d.act,{epochs:40});log.bc={samples:d.obs.length,loss:l,pilot:d.episodes.length}}
const evalNow=step=>{
 const e=evaluate(task,opts,agent,{episodes:evalEpisodes,seed:50000});log.evals.push({step,wall:(Date.now()-t0)/1000,...e})
 process.stderr.write(`${algo} s${seed} step ${step} eval success ${e.success.toFixed(2)} return ${e.return.toFixed(1)} speed ${e.mean_speed.toFixed(1)} jerk ${e.rms_jerk.toFixed(2)} wall ${((Date.now()-t0)/1000).toFixed(0)}s\n`)
}
evalNow(0)
const tr=new Trainer(agent,venv,{onEpisode:e=>log.curve.push({step:e.step,return:e.return,success:e.success?1:0,length:e.length,reason:e.reason,cost:e.cost}),onUpdate:u=>{if(log.updates.length<2000&&u.updates%10===0)log.updates.push({step:u.step,...Object.fromEntries(Object.entries(u).filter(([,v])=>typeof v==='number'))})}})
let next=evalEvery
while(tr.steps<steps){tr.run(min_(500,steps-tr.steps));if(tr.steps>=next){evalNow(tr.steps);next+=evalEvery}}
evalNow(tr.steps)
log.wall=(Date.now()-t0)/1000;log.policy=agent.policy()
const final=evaluate(task,opts,agent,{episodes:20,seed:90000})
log.final=final
log.random=evaluate(task,opts,randomPolicy(sp,seed),{episodes:20,seed:90000})
if(task&&!disc||true){try{log.pilot=evaluate(task,{...opts,control:'pilot'},()=>sp.action.type==='discrete'?0:new Array(sp.action.shape[0]).fill(0),{episodes:20,seed:90000})}catch(e){log.pilotError=e.message}}
if(out)writeFileSync(out,JSON.stringify(log))
console.log(JSON.stringify({algo,seed,task,wall:log.wall,final:{success:final.success,return:final.return,speed:final.mean_speed,jerk:final.rms_jerk},random:log.random.success,pilot:log.pilot?.success}))
function min_(a,b){return a<b?a:b}
