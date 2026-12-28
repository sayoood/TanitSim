// How often does the comparison of two stacks call pure chance "proven"? Two stacks that are equally good are compared many
// times on invented cases. The cases of one scenario are alike, as in the simulator. The right answer is at most 5 %.
//   node tools/agent-stats-check.mjs [other version of stats.mjs] [out.json]
import {writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
const now=await import('../agent/stats.mjs'),other=process.argv[2]?await import(pathToFileURL(process.argv[2])):null,TRIES=2000,ROUNDS=400
const out=[];for(const scenarios of [1,2,3,5,10,20,58])for(const cases of [4,16]){
 const r=now.random(scenarios*100+cases),count={now:0,other:0}
 for(let k=0;k<TRIES;k++){
  const a=[],b=[],g=[];for(let s=0;s<scenarios;s++){const lean=(r()+r()+r()-1.5)*.5;for(let c=0;c<cases;c++){const x=r();a.push(0);b.push(x<.15+lean*.2?1:x>.85+lean*.2?-1:0);g.push(s)}}
  for(const [n,m] of [['now',now],['other',other]])if(m){const q=m.paired(a,b,{groups:g,rounds:ROUNDS,seed:k+1});if(q.low>0||q.high<0)count[n]++}
 }
 out.push({scenarios,'cases in each':cases,'called proven, %':+(100*count.now/TRIES).toFixed(1),...(other?{'other version, %':+(100*count.other/TRIES).toFixed(1)}:{})})
}
console.table(out);if(process.argv[3])writeFileSync(process.argv[3],JSON.stringify({note:'Two equally good stacks compared '+TRIES+' times: how often a difference was called proven, in percent. first = before the repair, now = after it.',rows:out.map(o=>({scenarios:o.scenarios,cases:o['cases in each'],now:o['called proven, %'],first:o['other version, %']}))},null,1)+'\n')
