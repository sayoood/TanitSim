// Headless Gym worker for tanitrl.py (Node, no browser). One JSON request per line on stdin, one JSON reply per line on stdout.
// Old protocol, unchanged: reset {options}, step {action}, close.
// New protocol: tasks, make {task,options,n}, vreset {seeds?}, vstep {actions}, vclose. A vector of n environments steps in one round trip.
import {createInterface} from 'node:readline'
import {episode,columns,scenarios} from '../src/tanitrl.js'
import {makeVecEnv,taskNames,termNames,presets,observationSets,expertDataset} from '../src/rl-env.js'
let env,vec
const arr=o=>Array.from(o)
const pack=r=>({observation:arr(r.observation),reward:r.reward,terminated:r.terminated,truncated:r.truncated,info:r.info})
for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})){
 try{
  const req=JSON.parse(line)
  let result
  if(req.op==='reset'){
   env=null
   env=episode(req.options)
   result={...env.initial,options:env.config,columns,scenarios}
  }else if(req.op==='step'&&env)result=env.advance(req.action)
  else if(req.op==='close'||req.op==='vclose'){if(req.op==='close')break;vec?.close();vec=null;result={ok:true}}
  else if(req.op==='tasks')result={tasks:taskNames(),terms:termNames(),presets,observations:observationSets()}
  else if(req.op==='make'){
   vec?.close();vec=makeVecEnv(req.task,req.options??{},req.n??1,{autoReset:req.autoReset!==false})
   result={spaces:vec.spaces,n:vec.n,weights:vec.envs[0].presetWeights}
  }else if(req.op==='vreset'&&vec){
   const r=vec.reset(req.seeds);result={observations:r.map(x=>arr(x.observation)),infos:r.map(x=>x.info)}
  }else if(req.op==='vstep'&&vec){
   const r=vec.step(req.actions)
   result={observations:r.map(x=>arr(x.next??x.observation)),rewards:r.map(x=>x.reward),terminated:r.map(x=>x.terminated),truncated:r.map(x=>x.truncated),
    infos:r.map(x=>{const i={...x.info};if(i.final_observation)i.final_observation=arr(i.final_observation);return i})}
  }else if(req.op==='expert'){const d=expertDataset(req.task,req.options??{},req.params??{});result={obs:d.obs,act:d.act,episodes:d.episodes}}
  else throw Error('Send reset or make before step')
  process.stdout.write(JSON.stringify(result)+'\n')
 }catch(error){process.stdout.write(JSON.stringify({error:error.message})+'\n')}
}
