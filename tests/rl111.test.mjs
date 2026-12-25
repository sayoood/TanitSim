// RL lab 0.111: networks, algorithms, environments, rewards, shipped policies.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as R from '../src/rl-core.js'
const worst=(p,g,f,n=30,seed=5)=>{
 let w=0;const r=R.rng(seed)
 for(let t=0;t<n;t++){
  const i=r.int(p.length),o=p[i],e=1e-6;p[i]=o+e;const a=f();p[i]=o-e;const b=f();p[i]=o
  const num=(a-b)/(2*e);w=Math.max(w,Math.abs(num-g[i])/(1e-6+Math.abs(num)+Math.abs(g[i])))
 }
 return w
}
const rand=(r,n)=>Float64Array.from({length:n},()=>r.normal())
test('MLP gradients (tanh, relu, activated output) match finite differences, also the input gradient',()=>{
 for(const act of ['tanh','relu'])for(const outAct of [false,true]){
  const r=R.rng(3),m=new R.MLP([5,7,6,3],{act,outAct,rng:r}),B=4,x=rand(r,B*5),y=rand(r,B*3)
  const f=()=>{const o=m.forward(x,B);let l=0;for(let k=0;k<B*3;k++)l+=.5*(o[k]-y[k])**2;return l}
  f();m.zero();const o=m.forward(x,B),dx=Float64Array.from(m.backward(Float64Array.from(o,(v,k)=>v-y[k]),B))
  assert.ok(worst(m.p,m.g,f)<1e-5,act+outAct)
  assert.ok(worst(x,dx,f,10)<1e-5,'input '+act+outAct)
 }
})
function offBatch(r,B,od,ad,discrete){
 const rn=n=>rand(r,n)
 return {B,s:rn(B*od),s2:rn(B*od),a:discrete?Float64Array.from({length:B},()=>r.int(ad)):Float64Array.from({length:B*ad},()=>r.next()*1.6-.8),r:rn(B),d:Float64Array.from({length:B},()=>r.next()<.2?1:0)}
}
test('PPO loss gradients (Gaussian and categorical, clipping and entropy) match finite differences',()=>{
 for(const discrete of [false,true]){
  const A=3,od=4,a=R.create('ppo',{obs:od,act:A,seed:2,config:{discrete,hidden:[8,8],entropy:.02,initStd:.7,clip:.3}}),r=R.rng(9),B=12
  a.ls.set([-.3,.1,.4])
  for(let k=0;k<a.pi.p.length;k++)a.pi.p[k]+=.2*r.normal()
  const b={B,x:rand(r,B*od),a:discrete?Float64Array.from({length:B},()=>r.int(A)):rand(r,B*A),logp:Float64Array.from({length:B},()=>-2+.6*r.normal()),adv:rand(r,B),ret:rand(r,B)}
  const f=()=>a.ppoGrad(b).loss
  a.ppoGrad(b)
  const gp=Float64Array.from(a.pi.g),gv=Float64Array.from(a.vf.g),gl=Float64Array.from(a.gls)
  assert.ok(worst(a.pi.p,gp,f,40)<1e-4,'policy '+discrete)
  assert.ok(worst(a.vf.p,gv,f,20)<1e-4,'value '+discrete)
  if(!discrete)assert.ok(worst(a.ls,gl,f,3)<1e-4,'log std')
 }
})
test('SAC critic, actor (reparametrised, tanh squashed) and TD3 gradients match finite differences',()=>{
 const od=4,A=2,B=10,r=R.rng(11),s=R.create('sac',{obs:od,act:A,seed:4,config:{hidden:[8,8],activation:'tanh',alpha:.3}}),b=offBatch(r,B,od,A)
 const eps=rand(r,B*A),y=s.targets(b,rand(r,B*A))
 s.critGrad(s.q1,b,y);const g1=Float64Array.from(s.q1.g)
 assert.ok(worst(s.q1.p,g1,()=>s.critGrad(s.q1,b,y),30)<1e-5,'sac critic')
 for(let k=0;k<s.pi.p.length;k++)s.pi.p[k]+=.3*r.normal()
 const f=()=>s.actorGrad(b,eps).loss
 f();const gp=Float64Array.from(s.pi.g)
 assert.ok(worst(s.pi.p,gp,f,40)<1e-4,'sac actor')
 const t=R.create('td3',{obs:od,act:A,seed:4,config:{hidden:[8,8],activation:'tanh'}})
 for(let k=0;k<t.pi.p.length;k++)t.pi.p[k]+=.3*r.normal()
 const ft=()=>t.actorGrad(b);ft();const gt=Float64Array.from(t.pi.g)
 assert.ok(worst(t.pi.p,gt,ft,30)<1e-4,'td3 actor')
 const yt=t.targets(b,rand(r,B*A));t.critGrad(t.q2,b,yt);const gq=Float64Array.from(t.q2.g)
 assert.ok(worst(t.q2.p,gq,()=>t.critGrad(t.q2,b,yt),20)<1e-5,'td3 critic')
})
test('DQN loss gradients, plain and dueling, match finite differences and dueling folds exactly',()=>{
 for(const dueling of [false,true]){
  const od=4,A=3,B=10,r=R.rng(5),d=R.create('dqn',{obs:od,act:A,seed:3,config:{hidden:[8,6],dueling,huber:.7}}),b=offBatch(r,B,od,A,true),y=d.targets(b).map(v=>v*3)
  for(const p of (d.q.parts??[d.q]))for(let k=0;k<p.p.length;k++)p.p[k]+=.2*r.normal()
  const f=()=>d.qGrad(b,y);f()
  for(const [i,p] of (d.q.parts??[d.q]).entries())assert.ok(worst(p.p,Float64Array.from(p.g),()=>{const l=f();return l},20)<1e-4,'dqn '+dueling+i)
  const x=rand(r,od*3),want=Array.from(d.q.forward(x,3)),got=Array.from((dueling?d.q.fold():d.q).forward(x,3))
  want.forEach((v,k)=>assert.ok(Math.abs(v-got[k])<1e-9))
 }
})
// ------------------------------------------------------------------ determinism, save/load, learning
import {readdirSync} from 'node:fs'
import {makeEnv,makeVecEnv,registerTask,registerTerm,taskNames,evaluate,expertDataset,Curriculum,Lagrange,driverFromPolicy,presets,termNames} from '../src/rl-env.js'
const ALG=[['ppo',{nSteps:64,batch:32}],['sac',{start:40,batch:16}],['td3',{start:40,batch:16}],['dqn',{start:40,batch:16},true],['cem',{pop:4}],['es',{pop:4}]]
test('same seed and config give the same numbers for every algorithm',()=>{
 for(const [name,config,disc] of ALG){
  const run=()=>{
   const a=R.create(name,{obs:3,act:disc?3:2,seed:7,config:{hidden:[8,8],...config,...(disc?{discrete:true}:{})}}),r=R.rng(3),out=[]
   let o=[r.next(),r.next(),r.next()]
   for(let i=0;i<160;i++){
    const act=a.act(o,true,0),next=[r.next(),r.next(),r.next()]
    a.observe({obs:o,action:act,reward:next[0]-o[0],next,terminated:i%17===16,truncated:i%29===28});out.push(JSON.stringify(act));o=next;a.update()
   }
   return out.join('|')+JSON.stringify(a.save().nets)
  }
  assert.equal(run(),run(),name)
 }
})
test('save and load restore the policy exactly, standalone and int8 policies follow it',()=>{
 for(const [name,config,disc] of ALG){
  const mk=()=>R.create(name,{obs:4,act:disc?3:2,seed:5,config:{hidden:[8,8],...config,...(disc?{discrete:true}:{})}}),a=mk(),r=R.rng(2)
  let o=Array.from({length:4},()=>r.normal())
  for(let i=0;i<150;i++){const act=a.act(o,true),next=Array.from({length:4},()=>r.normal());a.observe({obs:o,action:act,reward:r.normal(),next,terminated:false,truncated:i%20===19});o=next;a.update()}
  const saved=JSON.parse(JSON.stringify(a.save())),b=mk().load(saved)
  const probe=Array.from({length:10},()=>Array.from({length:4},()=>r.normal()*2))
  const pa=R.makePolicy(a.policy()),q=R.makePolicy(R.quantize(a.policy()))
  for(const x of probe){
   assert.deepEqual(a.act(x,false),b.act(x,false),name)
   const u=a.act(x,false),v=pa(x)
   if(disc)assert.equal(u,v);else u.forEach((k,i)=>assert.ok(Math.abs(k-v[i])<1e-3,name+' policy '+k+' '+v[i]))
   const w=q(x);if(!disc)w.forEach((k,i)=>assert.ok(Math.abs(k-v[i])<.15,name+' int8'))
  }
 }
})
// tiny task: move a point to the origin
class Toy{
 constructor(seed){this.r=R.rng(seed)}
 reset(){this.x=this.r.next()*1.6-.8;this.v=0;this.t=0;return [this.x,this.v]}
 step(a){const u=Array.isArray(a)?a[0]:a-1;this.v=.8*this.v+.15*u;this.x+=this.v;this.t++;return {obs:[this.x,this.v],reward:-Math.abs(this.x),terminated:Math.abs(this.x)>2,truncated:this.t>=40}}
}
function toyRun(name,config,steps,disc){
 const ag=R.create(name,{obs:2,act:disc?3:1,seed:1,config:{...config,...(disc?{discrete:true}:{})}}),env=new Toy(101)
 let o=env.reset()
 for(let i=0;i<steps;i++){
  const a=ag.act(o,true,0),r=env.step(a);ag.observe({obs:o,action:a,reward:r.reward,next:r.obs,terminated:r.terminated,truncated:r.truncated});o=r.obs
  if(r.terminated||r.truncated)o=env.reset();ag.update()
 }
 const ev=new Toy(999);let tot=0
 for(let e=0;e<20;e++){let q=ev.reset(),d=false;while(!d){const r=ev.step(ag.act(q,false));tot+=r.reward;q=r.obs;d=r.terminated||r.truncated}}
 return tot/20
}
test('every algorithm learns a tiny control task far beyond a random policy (random is about -25)',()=>{
 const res={ppo:toyRun('ppo',{nSteps:512},12000),ppoDiscrete:toyRun('ppo',{nSteps:512},12000,true),dqn:toyRun('dqn',{start:300,epsSteps:1500,hidden:[32,32]},3500,true),
  cem:toyRun('cem',{pop:16},16*40*5),es:toyRun('es',{pop:16},16*40*5),td3:toyRun('td3',{start:300,hidden:[32,32]},2200),sac:toyRun('sac',{start:300,hidden:[32,32]},2200)}
 for(const [k,v] of Object.entries(res))assert.ok(v>-10,k+' '+v)
})
// ------------------------------------------------------------------ environments
const opts=(o={})=>({seed:11,...o})
test('API: spaces, reset/step, terminated vs truncated, invalid actions',()=>{
 for(const name of taskNames()){
  const env=makeEnv(name,opts({horizon:3}))
  assert.throws(()=>env.step(env.actionSet.box?new Array(env.spaces.action.shape[0]).fill(0):0),/Reset/,name)
  const r=env.reset(),n=env.spaces.observation.shape[0]
  assert.equal(r.observation.length,n);assert.ok(r.observation.every(Number.isFinite),name)
  assert.throws(()=>env.step(env.actionSet.box?[0]:99))
  assert.throws(()=>env.step(env.actionSet.box?new Array(env.spaces.action.shape[0]).fill(2):-1))
  let last;const a=env.actionSet.box?new Array(env.spaces.action.shape[0]).fill(0):env.actionSet.neutral
  for(let i=0;i<3;i++){last=env.step(a);assert.ok(Number.isFinite(last.reward));if(last.terminated)break}
  assert.ok(last.terminated||last.truncated,name+' ended')
  if(!last.terminated){assert.equal(last.truncated,true);assert.equal(last.info.reason,'time_limit')}
  assert.throws(()=>env.step(a),/Reset/)
 }
})
test('same seed and actions give identical episodes, different seeds differ',()=>{
 const go=seed=>{
  const e=makeEnv('lane_keep',{seed,horizon:40});let r=e.reset(),out=[]
  for(let i=0;i<40&&!(r.terminated||r.truncated);i++){r=e.step([Math.sin(i/5)*.3,.4]);out.push(Array.from(r.observation).join(),r.reward)}
  return out.join(';')
 }
 assert.equal(go(5),go(5));assert.notEqual(go(5),go(6))
})
test('reward terms sum to the reward for presets, user weights, shaping, constraints and custom terms',()=>{
 registerTerm('wiggle',E=>Math.abs(E.c.steer))
 const cases=[{preset:'safe'},{preset:'comfort'},{preset:'sport'},{preset:'eco'},{preset:'safe',weights:{jerk:3,wiggle:-.5,progress:0}},
  {preset:'safe',shaping:{potential:'goal',gamma:.99,weight:2}},{preset:'safe',lagrangian:{limit:.1,lr:.5}},{preset:'sport',scale:.1,clip:.5}]
 for(const reward of cases){
  const e=makeEnv('lane_keep',opts({reward})),r0=e.reset();let r
  for(let i=0;i<25;i++){r=e.step([i%7<3?.4:-.3,.5]);const s=Object.values(r.info.terms).reduce((a,b)=>a+b,0);assert.ok(Math.abs(s-r.reward)<1e-9,JSON.stringify(reward)+' '+s+' '+r.reward);if(r.terminated)break}
 }
 assert.throws(()=>makeEnv('lane_keep',opts({reward:{preset:'safe',weights:{nope:1}}})))
 assert.throws(()=>makeEnv('lane_keep',opts({reward:{preset:'nope'}})))
 for(const t of taskNames())for(const p of presets){const e=makeEnv(t,{reward:{preset:p}});assert.ok(Object.keys(e.presetWeights).every(k=>termNames().includes(k)||e.task.terms?.[k]),t+p)}
})
test('constraint costs and the Lagrange multiplier react to unsafe driving',()=>{
 const lag=new Lagrange({limit:0,lr:.5}),e=makeEnv('lane_keep',opts({reward:{preset:'safe',lagrangian:lag}}))
 for(let k=0;k<3;k++){let r=e.reset();let cost=0;while(!(r.terminated||r.truncated)){r=e.step([1,1]);cost+=r.info.cost}
  assert.ok(cost>0);assert.ok(r.info.episode.cost>0)}
 assert.ok(lag.lambda>0)
})
test('domain randomisation changes grip and noise but not determinism, vector env resets by itself, curriculum moves',()=>{
 const a=makeEnv('lane_keep',opts({random:true})),b=makeEnv('lane_keep',opts({random:true}));a.reset({seed:3});b.reset({seed:3});assert.deepEqual(a.dom,b.dom)
 const d=new Set();for(let i=0;i<5;i++){a.reset({seed:20+i});d.add(a.dom.friction)};assert.ok(d.size>1);assert.ok(a.dom.friction>=.65&&a.dom.friction<=1)
 const v=makeVecEnv('lane_keep',opts({horizon:4}),3);v.reset();let ends=0
 for(let i=0;i<9;i++)for(const r of v.step([[0,0],[0,.2],[0,.4]]))if(r.terminated||r.truncated){ends++;assert.ok(r.info.final_observation);assert.equal(r.next.length,r.observation.length)}
 assert.ok(ends>=3)
 const c=new Curriculum({steps:3,window:4});for(let i=0;i<8;i++)c.report(true);assert.equal(c.level,1)
})
test('observation, action and reward configurations (lidar, raster, neighbours, discrete, lane decisions, pedals)',()=>{
 for(const o of [{obs:['state','lane','neighbors:3','lidar:8']},{obs:['state','raster:6']},{action:'pedals'},{action:'discrete'},{action:'lane'}]){
  const e=makeEnv('follow',opts({horizon:6,...o}));let r=e.reset();assert.ok(r.observation.every(Number.isFinite))
  for(let i=0;i<4;i++){r=e.step(e.actionSet.box?new Array(e.spaces.action.shape[0]).fill(.1):i%e.spaces.action.n);assert.equal(r.observation.length,e.spaces.observation.shape[0]);if(r.terminated)break}
 }
 assert.throws(()=>makeEnv('lane_keep',{obs:['nope']}))
})
test('registerTask adds a task, pilot behaviour cloning gives a usable warm start',()=>{
 registerTask('lane_keep_short',o=>({...makeEnv('lane_keep').task,horizon:20}))
 assert.ok(taskNames().includes('lane_keep_short'))
 const d=expertDataset('lane_keep',{horizon:30},{episodes:2,seed:3});assert.ok(d.obs.length>=40&&d.act[0].length===2)
 const ag=R.create('ppo',{obs:d.obs[0].length,act:2,seed:1,config:{hidden:[16,16]}}),loss=ag.pretrain(d.obs,d.act,{epochs:15});assert.ok(loss<.2,'bc loss '+loss)
})
test('every task runs its built-in pilot with the same reward bookkeeping',()=>{
 for(const t of taskNames().filter(x=>x!=='lane_keep_short'&&x!=='drift')){
  const e=makeEnv(t,{seed:2,control:'pilot',horizon:25});let r=e.reset(),n=0
  while(!(r.terminated||r.truncated)&&n++<25)r=e.step()
  assert.ok(r.info.episode,t);assert.ok(Math.abs(Object.values(r.info.terms).reduce((a,b)=>a+b,0)-r.reward)<1e-9)
 }
})
test('shipped policies drive their task without contact and can be handed to the app as (sim)=>cmd',async()=>{
 const files=readdirSync(new URL('../src/',import.meta.url)).filter(f=>/^policy-.*\.js$/.test(f))
 assert.ok(files.length>=1,'ship at least one policy')
 for(const f of files){
  const m=await import('../src/'+f),P=m.default,f2=R.makePolicy(P.policy)
  assert.ok(P.provenance&&P.task)
  const res=evaluate(P.task,{...P.env,horizon:Math.min(P.env?.horizon??400,200)},f2,{episodes:2,seed:777})
  assert.equal(res.contacts,0,f);assert.ok(res.distance>10,f+' drives')
 }
 const P=(await import('../src/policy-lane.js')).default
 const {createSim,step,zones}=await import('../src/sim.js'),zi=zones.findIndex(z=>z.name==='Ring Motorway'),sim=createSim(zi,{seed:4,density:0,speed:10})
 const driver=driverFromPolicy(P.policy,P.task,P.env);let moved=0
 for(let i=0;i<240;i++){const c=driver(sim);assert.ok(Number.isFinite(c.steer));step(sim,c)}
 assert.ok(sim.meters>30&&sim.contacts===0)
 // The race policy follows the racing line in the app as it does in training.
 const Q=(await import('../src/policy-race.js')).default,race=createSim(zones.findIndex(z=>z.name==='Tanit Ring'),{seed:4,density:0,egoModel:'q4',physics:'rigid'}),wheel=driverFromPolicy(Q.policy,Q.task,Q.env);let off=0
 for(let i=0;i<60*22;i++){step(race,wheel(race));if(race.site.left>0)off++}
 assert.ok(race.meters>380&&off<60&&race.contacts===0,race.meters.toFixed(0)+' m, off '+off)
})
