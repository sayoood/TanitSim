import {episode,terms} from './tanitrl.js'
import {Recording} from './data.js'
import {measures,summarize} from './analysis.js'
import {skies} from './skies.js'
import {build} from './build.js'

// The JSON contributes actions and options only. Recompute the actor tracks,
// contacts, clock, per-term returns and terminal state inside the replay worker.
export async function replayPolicy(file,progress=()=>{}){
 if(!file.size||file.size>2*1024*1024)throw Error('Choose a TanitRL action trace up to 2 MiB')
 const {schema,options,actions,result}=JSON.parse(await file.text())
 if(schema!=='tanitrl/1'||!Array.isArray(actions)||!actions.length||actions.length>18000||!result)throw Error('Choose a TanitRL trace or add the matching C1 ZIP')
 const env=episode(options),s=env.sim
 if(actions.length*env.config.repeat>10800)throw Error('Replay up to three simulated minutes per trace')
 const recording=new Recording(s,[],'TanitRL Gym',[]),meta=recording.meta
 meta.build=build
 const sums=Object.fromEntries(terms.map(k=>[k,0]))
 let last=env.initial
 function capture(score,reason,step){
  recording.push(s,skies,null,{})
  if(recording.overhead>64*1024*1024)throw Error('Trace exceeds 64 MiB rebuilt states. Shorten this rollout.')
  meta.frames.at(-1).policy={score,reason,step}
 }
 capture(0,'',0)
 for(const [i,action] of actions.entries()){
  last=env.advance(action,(_,score,reason)=>{
   if((s.tick-env.initial.info.tick)%3===0)capture(score,reason,i+1)
  })
  for(const k of terms)sums[k]+=last.info.parts[k]
  if(i%50===0||i===actions.length-1)progress(i+1,actions.length)
 }
 const out=last.info,same=(a,b)=>Number.isFinite(a)&&Math.abs(a-b)<1e-5
 if(result.tick!==out.tick||result.steps!==out.steps||result.reason!==out.reason||result.contacts!==out.contacts||
    !same(result.total,out.total)||!out.pose.every((x,j)=>same(result.pose?.[j],x))){
  throw Error('TanitRL replay mismatch. Check actions and simulator version.')
 }
 if(meta.frames.at(-1).tick!==out.tick)capture(out.total,out.reason,out.steps)
 else meta.frames.at(-1).policy.reason=out.reason
 meta.policy={scenario:env.config.scenario,repeat:env.config.repeat,steps:out.steps,parts:sums,total:out.total,reason:out.reason}
 meta.stopReason=out.reason
 const measure=measures(meta)
 const rows=meta.frames.map(f=>{
  const {step:decision,score:policyReturn}=f.policy
  const [policySteer,policyPedal,policyGear]=actions[decision-1]??[]
  return {...measure(f),decision,policyReturn,policySteer,policyPedal,policyGear}
 })
 return {policyVerified:true,meta,rows,summary:summarize(rows),pages:[],parts:1,files:{}}
}
