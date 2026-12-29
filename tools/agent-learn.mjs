// Does the memory make tuning converge faster, and does tuning in rounds save runs? Measured, not assumed.
//   node tools/agent-learn.mjs [out.json]
// A badly set stack (brakes late and weakly) is tuned for bicyclists. "Cold" knows nothing. "Warm" has the lesson that was
// learned on pedestrians before. Both get the same small number of candidates; the judge are held-out cases with bicyclists.
// Cost: runs with the full physics; a run with the quick physics takes a seventh of the time and counts as a seventh.
// Limits of the test: one stack, two numbers, five random starts; bicyclists and pedestrians are related, so this is the
// friendly case for a memory. The hostile case is measured too: a wrong lesson (refuted or simply bad) must not do harm.
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const own=!process.env.TANITSIM_AGENT_HOME;process.env.TANITSIM_AGENT_HOME??=mkdtempSync(join(tmpdir(),'tanitsim-learn-'))
const {tune,suite}=await import('../agent/suite.mjs'),L=await import('../agent/lessons.mjs'),{shut}=await import('../agent/pool.mjs')
const base={assist:'aeb+elk',params:{'aeb.ttc':.7,'aeb.decel':5}},ranges={'aeb.ttc':[.4,4],'aeb.decel':[3,9.5]},from=['pedestrian'],to=['bicyclist'],held={scenarios:to,set:'grid',split:'held-out',harmless:true}
const judge=async s=>100*(await suite(s,held)).sum.score,row=(name,seed,r,score)=>({name,seed,best:r.best.params,runs:r.runs,cost:Math.round(r.rounds.reduce((s,x)=>s+x.cases*x.candidates*(x.physics==='full'?1:1/7),0)),score}),out={base,ranges,from,to,rows:[]}
out.before=await judge(base);console.log('before',out.before.toFixed(1))
// the lesson: tuned on pedestrians with many candidates, then confirmed by the simulator
const teach=await tune(base,{ranges,scenarios:from,candidates:18});const l=L.add({text:'Brake earlier and harder: tuned on crossing pedestrians.',scope:'AEB',test:{better:teach.best,than:base,scenarios:from}}).lesson,c=await L.check(l);out.lesson={best:teach.best.params,runs:teach.runs,state:c.state,check:c.check};console.log('lesson',JSON.stringify(out.lesson))
const say=r=>{out.rows.push(r);console.log(r.name,'seed',r.seed,JSON.stringify(r.best),'cost',r.cost,'score',r.score.toFixed(1))}
for(const seed of [1,2,3,4,5]){
 for(const n of [4,6]){
  const cold=await tune(base,{ranges,scenarios:to,candidates:n,seed});say(row('cold '+n,seed,cold,await judge(cold.best)))
  const warm=await tune(base,{ranges,scenarios:to,candidates:n,seed,starts:L.starts(base,ranges).map(k=>k.p)});say(row('warm '+n,seed,warm,await judge(warm.best)))
 }
 const bad=await tune(base,{ranges,scenarios:to,candidates:6,seed,starts:[{'aeb.ttc':4,'aeb.decel':3}]});say(row('wrong lesson 6',seed,bad,await judge(bad.best)))
 const big=await tune(base,{ranges,scenarios:to,candidates:18,seed});say(row('cold 18',seed,big,await judge(big.best)))
}
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;out.table=[...new Set(out.rows.map(r=>r.name))].map(name=>{const l=out.rows.filter(r=>r.name===name);return {name,score:+mean(l.map(r=>r.score)).toFixed(1),lowest:+Math.min(...l.map(r=>r.score)).toFixed(1),cost:Math.round(mean(l.map(r=>r.cost)))}});console.table(out.table)
if(process.argv[2])writeFileSync(process.argv[2],JSON.stringify(out,null,1));shut();if(own)rmSync(process.env.TANITSIM_AGENT_HOME,{recursive:true,force:true});process.exit()
