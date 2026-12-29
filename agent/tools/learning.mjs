// Tools for learning: train, evaluate, job.
import {existsSync,readFileSync} from 'node:fs'
import {join as path} from 'node:path'
import {ToolError} from '../mcp.mjs'
import {fingerprint,version} from '../home.mjs'
import {get,put} from '../store.mjs'
import {HALLS} from '../halls.mjs'
import {judgeModel,judgeModels,model} from '../learn.mjs'
import {finished,jobDir,launch,list,lookup,readTraining,wait} from '../jobs.mjs'
import {ended,long} from './shared.mjs'
import {going,join,num,pct,signed} from '../say.mjs'
export const TASKS={lane_keep:'stay in the lane on the ring motorway',follow:'follow a car at a safe distance',highway:'motorway with lane changes in traffic',race:'a fast lap on Tanit Ring',drift:'hold a drift on the skid pad',trail:'off-road trail',park_bay:'reverse into a bay',park_parallel:'park between two cars (never solved from scratch)',park_guided:'park along a guided path',ebrake:'emergency braking for cars and people'}
const PRE={lane_keep:{algo:'ppo',steps:100000},ebrake:{algo:'ppo',steps:100000,env:{reward:'safe'}},race:{algo:'ppo',steps:400000,imitate:24},park_guided:{algo:'ppo',steps:60000,correct:{rounds:22,episodes:14}},drift:{algo:'ppo',steps:300000}}
const curve=(rows,n=8)=>{const r=rows.filter(r=>r.success!==undefined||r.main!==undefined);if(r.length<=n)return r;return Array.from({length:n},(_,i)=>r[Math.round(i*(r.length-1)/(n-1))])}
/** A training in five lines: where it is, the curve, what the curve says. */
export function trainingText(t,j){
 const o=t.job.recipe,h=o.hall?{...HALLS[o.hall],...HALLS[o.hall].live}:null,rows=curve(t.rows),last=rows.at(-1),val=r=>h?r.main:100*r.success,unit=h?' '+h.unit:' %'
 const notes=t.rows.filter(r=>r.note).map(r=>r.note+(r.success!==undefined?' '+pct(r.success):'')),copied=[...new Set(notes.map(n=>n.replace(/ [\d.]+ %$/,'')))]
 const all=t.rows.filter(r=>r.success!==undefined||r.main!==undefined),low=h?.better==='low',best=all.length?all.reduce((a,b)=>(low?val(b)<val(a):val(b)>val(a))?b:a):null
 const third=all.slice(-Math.max(2,Math.round(all.length/3))),flat=all.length>=6&&Math.abs(val(third.at(-1))-val(third[0]))<(h?Math.max(.02*Math.abs(val(all[0])),.2):4)
 const why=!h&&last?.reasons?Object.entries(last.reasons).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([k,v])=>k+' '+v).join(', '):null
 return join(t.id+' · '+t.job.title+' · '+(j?.state??t.state)+(t.why?' ('+t.why+')':''),
  last?(h?'After '+Math.round(last.seconds)+' s and '+(last.steps/1e6).toFixed(1)+' M steps: ':'After '+last.step+' of '+o.steps+' steps, '+last.seconds+' s: ')+(h?h.main:'success')+' '+num(+val(last).toFixed(1))+unit+(best&&best!==last?', best '+num(+val(best).toFixed(1))+unit+' at '+(h?(best.steps/1e6).toFixed(1)+' M':best.step):''):'No check yet.',
  rows.length>2&&'Curve: '+rows.map(r=>(h?(r.steps/1e6).toFixed(1)+'M':Math.round(r.step/1000)+'k')+' '+num(+val(r).toFixed(1))).join(' → '),
  copied.length>0&&'Start: '+copied.join('; '),why&&'Ends of the last check: '+why,
  flat&&(j?.state??t.state)==='working'&&'The curve is flat. Stop it and change one thing: reward, observation, algorithm or start (imitate).')
}
const train={
 name:'train',title:'Train a network',
 description:'Reinforcement learning (RL) training as a background job: a driving task of the learning lab or a robot skill of the five halls (steering wheel, car door, car trip, charging, mirrors, truck). Stops by itself when it is good or stuck. Gives a job id and, at the end, a model id for evaluate, test_stack and drive.',
 input:{type:'object',additionalProperties:false,required:['task'],properties:{
  task:{type:'string',enum:[...Object.keys(TASKS),...Object.keys(HALLS).filter(h=>HALLS[h].train).map(h=>'hall:'+h)],description:'Lab task or hall'},
  algo:{type:'string',enum:['ppo','sac','td3','dqn','cem','es'],description:'Lab only. Default ppo'},
  steps:{type:'integer',minimum:1000,maximum:5000000,description:'Lab: most control steps'},
  minutes:{type:'number',minimum:.2,maximum:600,description:'Most minutes. Default lab 10, hall 5'},
  seed:{type:'integer',minimum:1,maximum:9999,default:1},
  env:{type:'object',description:'Lab: {"reward":"safe"|"comfort"|"sport"|{term:weight}, "observation":[...]}; find {"what":"tasks","query":"ebrake"} lists them'},
  config:{type:'object',description:'Lab: numbers of the algorithm, e.g. {"lr":0.0003,"hidden":[64,64]}'},
  options:{type:'object',description:'Hall: named numbers, e.g. {"goal":0,"kl":0.02}'},
  imitate:{type:'integer',minimum:1,maximum:200,description:'Lab: first copy this many drives of the built-in pilot. Often the fastest start'},
  from:{type:'string',description:'Go on from this model id'},
  stop_at:{type:'number',minimum:.1,maximum:1,default:.95,description:'Lab: stop when two checks reach this success'},
  patience:{type:'integer',minimum:2,maximum:100,default:8,description:'Lab: stop after so many checks without progress'}}},
 example:{task:'ebrake',steps:80000,env:{reward:'safe'}},
 async run(a,ctx){
  const hall=a.task.startsWith('hall:')?a.task.slice(5):null;let recipe,start=null
  if(hall){
   const h=HALLS[hall];for(const [k,v] of Object.entries(a.options??{})){const d=h.options[k];if(!d)throw new ToolError(hall+' has no option '+k+'. It has '+Object.entries(h.options).map(([k,[d,lo,hi,t]])=>k+' ('+t+', '+lo+' to '+hi+')').join('; '));if(typeof v!=='number'||v<d[1]||v>d[2])throw new ToolError(k+' must be a number from '+d[1]+' to '+d[2])}
   for(const k of ['algo','steps','env','config','imitate'])if(a[k]!==undefined)throw new ToolError(k+' belongs to the lab tasks. A hall takes minutes, seed, options and from.')
   let from;if(a.from){const m=await named(a.from);if(m.hall!==hall)throw new ToolError(a.from+' does not belong to the hall '+hall);from=m.file}
   recipe={hall,minutes:a.minutes??5,seed:a.seed,options:a.options??{},...(from?{from}:{})}
  }else{
   if(a.options)throw new ToolError('options belong to the halls. A lab task takes env, config, algo, steps.')
   const p=PRE[a.task]??{algo:'ppo',steps:200000};recipe={task:a.task,algo:a.algo??p.algo,seed:a.seed,steps:a.steps??p.steps,env:{...(p.env??{}),...(a.env??{})},config:a.config??{},...(a.imitate??p.imitate?{imitate:a.imitate??p.imitate}:{}),...(p.correct&&!a.algo?{correct:p.correct}:{}),stop_at:a.stop_at,patience:a.patience,minutes:a.minutes??10}
   if(a.from){const r=get(a.from);if(r?.kind!=='model'||r.recipe.hall)throw new ToolError('from needs a model id of the lab, trained here. Shipped networks hold no training state; use imitate instead.');const f=path(jobDir(r.job),'last.json');if(!existsSync(f))throw new ToolError('The training state of '+a.from+' is gone');start=JSON.parse(readFileSync(f,'utf8')).agent;recipe.from=a.from}
  }
  const id='train-'+fingerprint({...recipe,v:hall?0:version()}),old=lookup(id)
  if(old&&old.state==='completed')return {text:join('Trained before with the same recipe.',trainingText(readTraining(id),old),'Model: '+id.replace('train','model')+'. Another seed gives another try.'),refs:[id]}
  const j=old?.state==='working'?old:launch(id,recipe,{title:'train '+a.task+(recipe.algo?' with '+recipe.algo:'')+', seed '+a.seed,start})
  if(ctx.tasks){j.reply=async()=>({resultType:'complete',content:[{type:'text',text:report(j).text}]});const {asTask}=await import('../jobs.mjs');return {task:await asTask(id)}}
  await wait(j,ctx.patience??20,ctx);return finished(j)?report(j):{text:join('Training runs in the background.',trainingText(readTraining(id),j),'Look again: job {"do":"wait","id":"'+id+'"}. It stops by itself; other tools can be used meanwhile.'),refs:[id]}
 }}
async function named(n){try{return await model(n)}catch(e){throw new ToolError(e.message)}}
function report(j){
 const t=readTraining(j.id);if(j.state==='failed')throw new ToolError(j.title+' failed: '+(j.error??'no message'))
 const id=j.model??j.id.replace('train','model'),got=!!get(id);return {text:join(trainingText(t,j),got&&'Model: '+id+'. Judge it on starts it never saw: evaluate {"model":"'+id+'"'+(t.job.recipe.hall?'':',"against":"pilot:'+t.job.recipe.task+'"')+'}'),refs:[j.id,...(got?[id]:[])],data:{job:j.id,model:got?id:null,curve:curve(t.rows,30)}}
}
const evaluate={
 name:'evaluate',title:'Evaluate a network',repeatable:true,
 description:'Judge, benchmark or compare trained networks and policies on starts that training never saw: success rate with its 95 % range, reasons of failure, and a paired comparison. For lab models, hall policies and the shipped ones.',
 input:{type:'object',additionalProperties:false,required:['model'],properties:{model:{type:'string',description:'model- id, a shipped name (lane-ship, brake-ship, gym-policy-0, rig-policy-2, look-policy, truck-policy ...) or "pilot:<task>"'},against:{type:'string',description:'Second network of the same task'},episodes:{type:'integer',minimum:4,maximum:4096,description:'Default lab 48, hall about 500'},seed:{type:'integer',minimum:0,maximum:99000000,description:'Lab: the episodes start from the seeds seed, seed+1, ... Default 2000000; training uses 1 to 999999, its checks 1000000 on'},vehicle:{type:'integer',minimum:0,maximum:20,description:'Hall truck: 0 car ... 16 road train'}}},
 example:{model:'brake-ship',against:'pilot:ebrake'},
 async run(a,ctx){
  await named(a.model);if(a.against)await named(a.against)
  return long(ctx,{id:'job-'+fingerprint({t:'evaluate',a,v:version()}),title:'evaluate '+a.model+(a.against?' against '+a.against:''),recipe:{tool:'evaluate',...a},async work(c){
   const o={episodes:a.episodes,...(a.seed!==undefined?{seed:a.seed}:{}),purpose:'judge',vehicle:a.vehicle},show=(n,r)=>{const h=r.model.hall?HALLS[r.model.hall]:null,unit=h?.unit??'%',range=r.interval??(r.hits!==undefined?ranged(r):null);return join(n+' ('+(r.model.hall?'hall '+r.model.hall:r.model.task)+'): '+(h?.main??'success')+' '+num(+r.main.toFixed(2))+' '+unit+(range?', 95 % range '+range.join(' to ')+' %':'')+', '+r.tries+' tries'+(r.from!==undefined?', start seeds '+r.from+' to '+(r.from+r.tries-1)+(r.from<1000000?' (training may have used these)':''):''),'  '+Object.entries(r.values).filter(([,v])=>v!==null).map(([k,v])=>k+' '+v).join(' · ')+(r.reasons?' · ends: '+Object.entries(r.reasons).sort((x,y)=>y[1]-x[1]).slice(0,4).map(([k,v])=>k+' '+v).join(', '):''))}
   if(!a.against){const r=await judgeModel(a.model,{...o,episodes:o.episodes??(await named(a.model)).hall?a.episodes:48},c),id='eval-'+fingerprint({a,v:version()});put('eval',{recipe:a,main:r.main,values:r.values,reasons:r.reasons,from:r.from,tries:r.tries,head:a.model+' · '+num(+r.main.toFixed(2))},id);return {text:join(show(a.model,r),'['+id+']'),refs:[id],data:{main:r.main,values:r.values,tries:r.tries}}}
   const r=await judgeModels(a.against,a.model,o,c),id='eval-'+fingerprint({a,v:version()}),say=r.low>0?a.model+' is better.':r.high<0?a.model+' is worse.':'No proven difference'+(r.returns&&(r.returns.low>0||r.returns.high<0)?' in success, but the return is '+(r.returns.low>0?'higher':'lower')+' ('+signed(r.returns.gain)+' per episode)':'')+'.'
   put('eval',{recipe:a,gain:r.gain,low:r.low,high:r.high,head:a.model+' against '+a.against+' · '+signed(100*r.gain)},id)
   return {text:join(show(a.model,r.b),show(a.against,r.a),'Difference '+signed(100*r.gain)+(r.b.model.hall&&HALLS[r.b.model.hall].unit!=='%'?' (in the better direction, 1/100 '+HALLS[r.b.model.hall].unit+')':' points')+', 95 % range '+signed(100*r.low)+' to '+signed(100*r.high)+'. '+say+' ['+id+']'),refs:[id],data:{gain:r.gain,low:r.low,high:r.high}}
  }})
 }}
import {share} from '../stats.mjs'
const ranged=r=>share(r.hits,r.tries).map(x=>+(100*x).toFixed(1))
const job={
 name:'job',title:'Background jobs',repeatable:true,
 description:'Status, progress, wait, stop or resume of background jobs (trainings, long tests, conversions). wait returns when the job ends, at the latest after some seconds.',
 input:{type:'object',additionalProperties:false,properties:{do:{type:'string',enum:['list','status','wait','stop','resume'],default:'list'},id:{type:'string'},seconds:{type:'number',minimum:1,maximum:110,default:50,description:'wait: longest time'}}},
 example:{do:'wait',id:'train-abc234'},
 async run(a,ctx){
  if(a.do==='list'){const l=list(12);return {text:l.length?l.map(j=>j.id+' · '+j.title+' · '+j.state+(j.state==='working'&&j.progress?.[1]?' · '+going(j):'')).join('\n'):'No jobs yet.',refs:l.map(j=>j.id)}}
  const j=a.id?lookup(a.id):null;if(!j)throw new ToolError('Unknown job '+(a.id??'(id is missing)')+'. job {"do":"list"} shows them.')
  const show=()=>j.training?(finished(j)&&j.state!=='interrupted'?report(j):{text:join(trainingText(readTraining(j.id),j),j.state==='interrupted'&&j.error),refs:[j.id]}):finished(j)?(j.result?ended(j):{text:j.title+' · '+j.state+(j.error?': '+j.error:'')+(j.refs?.length?'. See inspect {"id":"'+j.refs[0]+'"}':'')}):{text:j.id+' · '+j.title+' · '+j.state+(j.progress[1]?' · '+going(j):''),refs:[j.id]}
  if(a.do==='status')return show()
  if(a.do==='wait'){if(!finished(j)){if(!j.done)throw new ToolError(j.id+' runs in another server; ask for its status.');await waitQuiet(j,a.seconds,ctx)}return show()}
  if(a.do==='stop'){if(finished(j))return {text:j.id+' has ended already: '+j.state};j.stop();if(j.done)await Promise.race([j.done,new Promise(r=>setTimeout(r,25000))]);return {text:join('Stopped '+j.id+'.',j.training&&trainingText(readTraining(j.id),j),j.model&&'The best network so far is '+j.model),refs:[j.id]}}
  if(!j.training)throw new ToolError('Only trainings can be resumed. Ask the tool again with the same arguments: known cases are not computed twice.')
  if(j.state==='working')throw new ToolError(j.id+' is running.')
  const t=readTraining(j.id);if(t.job.recipe.hall)throw new ToolError('A training in a hall goes on as a new job: train {"task":"hall:'+t.job.recipe.hall+'","from":"'+j.id.replace('train','model')+'"}')
  const n=launch(j.id,t.job.recipe,{title:t.job.title});await wait(n,3,ctx);return {text:join('Goes on.',trainingText(readTraining(j.id),n)),refs:[j.id]}
 }}
// A closed connection must not stop a job that somebody only waits for.
const waitQuiet=(j,s,ctx)=>wait(j,s,{progress:ctx.progress})
export default [train,evaluate,job]
