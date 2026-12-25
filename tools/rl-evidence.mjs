// Runs the evidence matrix of docs/notes-111/rl.md: node tools/rl-evidence.mjs [group ...]   (groups: A lane, B ablation, C parking, D race, E brake)
// At most 8 child processes at below-normal priority. Every run writes docs/notes-111/rl-evidence/runs/<name>.json (curve, evals, policy, baselines).
import {spawn} from 'node:child_process'
import {mkdirSync,existsSync} from 'node:fs'
import {setPriority} from 'node:os'
import {fileURLToPath} from 'node:url'
import {dirname,join} from 'node:path'
const root=join(dirname(fileURLToPath(import.meta.url)),'..'),out=join(root,'docs','notes-111','rl-evidence','runs')
mkdirSync(out,{recursive:true})
const groups=process.argv.slice(2).length?process.argv.slice(2):['A','B','C','D','E','F','R']
const jobs=[]
const add=(g,name,a)=>{if(groups.includes(g))jobs.push({name,a:{evalEpisodes:5,...a,out:join(out,name+'.json').replaceAll('\\','/')}})}
const seeds=[1,2,3]
for(const s of seeds){
 add('A','lane_keep-ppo-safe-s'+s,{task:'lane_keep',algo:'ppo',seed:s,steps:100000,evalEvery:10000,config:{nSteps:2048,initStd:.3}})
 add('A','lane_keep-sac-safe-s'+s,{task:'lane_keep',algo:'sac',seed:s,steps:60000,evalEvery:10000})
 add('A','lane_keep-td3-safe-s'+s,{task:'lane_keep',algo:'td3',seed:s,steps:60000,evalEvery:10000})
 add('A','lane_keep-dqn-safe-s'+s,{task:'lane_keep',algo:'dqn',seed:s,steps:100000,evalEvery:10000,env:{action:'discrete'},config:{epsSteps:40000}})
 add('A','lane_keep-cem-safe-s'+s,{task:'lane_keep',algo:'cem',seed:s,steps:150000,evalEvery:15000})
 add('A','lane_keep-es-safe-s'+s,{task:'lane_keep',algo:'es',seed:s,steps:150000,evalEvery:15000})
 add('B','lane_keep-ppo-comfortsoft-s'+s,{task:'lane_keep',algo:'ppo',seed:s,steps:100000,evalEvery:10000,env:{reward:{preset:'comfort',weights:{jerk:.4,steer_rate:.3,lat_acc:.4}}},config:{nSteps:2048,initStd:.3}})
 for(const p of ['comfort','sport'])add('B','lane_keep-ppo-'+p+'-s'+s,{task:'lane_keep',algo:'ppo',seed:s,steps:100000,evalEvery:10000,env:{reward:{preset:p}},config:{nSteps:2048,initStd:.3}})
}
for(const s of [1,2]){
 add('C','park_parallel-ppo-parking-s'+s,{task:'park_parallel',algo:'ppo',seed:s,steps:300000,evalEvery:30000,envs:2,config:{nSteps:2048,initStd:.3}})
 add('C','park_parallel-sac-parking-s'+s,{task:'park_parallel',algo:'sac',seed:s,steps:100000,evalEvery:20000})
 add('D','race-ppo-sport-s'+s,{task:'race',algo:'ppo',seed:s,steps:300000,evalEvery:30000,envs:2,config:{nSteps:2048,initStd:.3}})
 add('D','race-sac-sport-s'+s,{task:'race',algo:'sac',seed:s,steps:100000,evalEvery:20000})
}
for(const s of [1,2])add('R','race-ppo-sportlong-s'+s,{task:'race',algo:'ppo',seed:s,steps:1500000,evalEvery:150000,envs:4,config:{nSteps:2048,initStd:.3}})
for(const s of seeds)for(const p of ['comfort','sport'])add('F','ebrake-ppo-'+p+'-s'+s,{task:'ebrake',algo:'ppo',seed:s,steps:100000,evalEvery:20000,env:{reward:{preset:p}},config:{nSteps:1024,initStd:.3}})
for(const s of seeds)add('E','ebrake-ppo-safe-s'+s,{task:'ebrake',algo:'ppo',seed:s,steps:100000,evalEvery:20000,config:{nSteps:1024,initStd:.3}})
let running=0,i=0,failed=[]
const MAX=+(process.env.RL_MAX||8)
function next(){
 while(running<MAX&&i<jobs.length){
  const j=jobs[i++];if(existsSync(j.a.out)){console.log('skip',j.name);continue}
  running++
  const p=spawn(process.execPath,[join(root,'tools','rl-run.mjs'),JSON.stringify(j.a)],{stdio:['ignore','pipe','pipe']})
  try{setPriority(p.pid,10)}catch{}
  let t='';p.stdout.on('data',d=>t+=d);p.stderr.on('data',()=>{})
  p.on('exit',c=>{running--;console.log(c===0?'done':'FAILED',j.name,t.trim().slice(0,200));if(c!==0)failed.push(j.name);next();if(!running&&i>=jobs.length)console.log('all done, failed:',failed)})
 }
}
next()
