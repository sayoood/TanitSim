// Study: do the weekly releases make the fleet safer? (limits R1 and R2 of docs/notes-ops/concept.md)
//   node tools/ops-learn.mjs [workers=3] [fleets=12] [weeks=6]
// Every fleet has its own seed. After each week the software of the fleet is judged on held-out cases that no release has seen.
// Two answers: per case (all kinds of cases count the same) and on the road (contacts per million km against a twin fleet with frozen software).
// Result: docs/report-ops/results/learn.json
import {Worker,isMainThread,parentPort} from 'node:worker_threads'
import {writeFileSync,mkdirSync} from 'node:fs'
import {Center,WEEK} from '../src/ops-center.js'
import {caseIds,firstRules,play} from '../src/ops-cases.js'
import {heldOut,regressions} from '../src/ops-release.js'
import {Rng,quantile} from '../src/ops-random.js'
const STRESS=12,FLEET={taxis:60,bots:50,humanoids:20,operators:6,group:26}
if(!isMainThread){
 const held=heldOut(60),score=rules=>{const by={};let hit=0,harm=0;for(const q of held){const r=play(q.scenario,q.p,rules);by[q.scenario]??=0;if(r.hit){hit++;by[q.scenario]++}harm+=r.harm}return {hit,harm,by}}
 parentPort.on('message',({seed,weeks})=>{
  const run=learn=>{const c=new Center({...FLEET,seed,stress:STRESS,learn},{record:'light',big:true}),rows=[score(c.versions[c.live].rules)],road=[];let km=0,contacts=0
   for(let w=1;w<=weeks+2;w++){c.advance(c.t+WEEK);road.push({km:c.k.km-km,contacts:c.k.contacts-contacts});km=c.k.km;contacts=c.k.contacts;if(w<=weeks)rows.push(score(c.versions[c.live].rules))}
   const full=[c.versions[0],...c.versions.slice(1).filter(v=>['full','old'].includes(v.state)&&v.share===1)];let worse=0;for(let i=1;i<full.length;i++)worse+=regressions(c.library.filter(q=>q.t<=full[i].t),full[i-1].rules,full[i].rules).length
   return {rows,road,worse,versions:c.versions.map(v=>({id:v.id,state:v.state,steps:v.steps?.length??0,pace:v.pace}))}}
  parentPort.postMessage({seed,learned:run(true),frozen:run(false)})})
}else{
 const [workers=3,fleets=12,weeks=6]=process.argv.slice(2).map(Number),jobs=Array.from({length:fleets},(_,i)=>({seed:101+i,weeks})),out=[];let next=0;const t0=Date.now()
 await Promise.all(Array.from({length:workers},()=>new Promise((done,fail)=>{const w=new Worker(new URL(import.meta.url)),give=()=>next<jobs.length?w.postMessage(jobs[next++]):(w.terminate(),done());w.on('message',r=>{out.push(r);console.log(((Date.now()-t0)/1000).toFixed(0)+' s, fleet',r.seed,'held-out contacts',r.learned.rows.map(q=>q.hit).join(' '),'| worse',r.learned.worse);give()});w.on('error',fail);give()})))
 out.sort((a,b)=>a.seed-b.seed);const r=new Rng(1),mean=l=>l.reduce((a,b)=>a+b,0)/l.length,range=(rows,f)=>{const B=[];for(let i=0;i<2000;i++)B.push(f(rows.map(()=>rows[Math.floor(r.u()*rows.length)])));return {value:f(rows),low:quantile(B,.025),high:quantile(B,.975)}}
 const less=rows=>1-mean(rows.map(q=>q.learned.rows.at(-1).hit))/mean(rows.map(q=>q.learned.rows[0].hit)),harm=rows=>1-mean(rows.map(q=>q.learned.rows.at(-1).harm))/mean(rows.map(q=>q.learned.rows[0].harm))
 // the road: the two weeks after the last release, learned against frozen software
 const tail=l=>l.slice(-2).reduce((s,q)=>({km:s.km+q.km,contacts:s.contacts+q.contacts}),{km:0,contacts:0}),rate=(rows,k)=>{const s=rows.map(q=>tail(q[k].road)).reduce((s,q)=>({km:s.km+q.km,contacts:s.contacts+q.contacts}));return s.contacts/s.km*1e6}
 const result={fleets,weeks,stress:STRESS,fleet:FLEET,heldOut:heldOut(60).length,R1:{worse:out.reduce((s,q)=>s+q.learned.worse,0)},R2:range(out,less),harm:range(out,harm),
  curve:Array.from({length:weeks+1},(_,w)=>range(out,rows=>mean(rows.map(q=>q.learned.rows[w].hit)))),road:{learned:range(out,x=>rate(x,'learned')),frozen:range(out,x=>rate(x,'frozen')),less:range(out,x=>1-rate(x,'learned')/rate(x,'frozen'))},
  by:Object.fromEntries(caseIds.map(id=>[id,{before:mean(out.map(q=>q.learned.rows[0].by[id])),after:mean(out.map(q=>q.learned.rows.at(-1).by[id]))}])),pace:mean(out.map(q=>q.learned.versions.filter(v=>v.state==='full').at(-1).pace)),withdrawn:out.reduce((s,q)=>s+q.learned.versions.filter(v=>v.state==='withdrawn').length,0),released:out.reduce((s,q)=>s+q.learned.versions.length-1,0),first:firstRules}
 const file=new URL('../docs/report-ops/results/learn.json',import.meta.url);mkdirSync(new URL('.',file),{recursive:true});writeFileSync(file,JSON.stringify(result,null,1))
 console.log('R1 worse cases',result.R1.worse,'| R2 fewer contacts',result.R2,'| on the road per million km',result.road)
}
