// The weekly software release: learn from the stored cases, never get worse in one of them, roll out in steps, come back when needed.
import {cases,caseIds,play,point,unit,ruleTable} from './ops-cases.js'
import {Rng,halton,hash} from './ops-random.js'
const {max,min,abs}=Math
export const versionName=n=>`1.${n}.0`
const relevant=id=>Object.keys(ruleTable).filter(k=>cases[id].causes.some(c=>c.side==='system'&&changes(id,c).includes(k)))
const memo=new Map()
function changes(id,c){const key=id+c.id;if(!memo.has(key)){const p=point(id,cases[id].p?Object.keys(cases[id].p).map(()=>.5):[]),mark=Object.fromEntries(Object.keys(ruleTable).map(k=>[k,-1])),[,r]=c.fix(p,{...mark});memo.set(key,Object.keys(ruleTable).filter(k=>r[k]!==-1))}return memo.get(key)}
/** Rules that can change the result of a scenario. */
export const rulesOf=relevant
/** Price of careful rules: share of the way from the fastest to the most careful value, times the time it costs. */
export function price(rules,who=null){let s=0;for(const k in ruleTable){const q=ruleTable[k];if(who&&q.who!==who)continue;s+=q.price*share(k,rules[k])**1.4}return s}
const up=new Set(['side','door','gap','zebra','room'])
export const share=(k,v)=>{const q=ruleTable[k];return up.has(k)?(v-q.min)/(q.max-q.min):(q.max-v)/(q.max-q.min)}
// Every contact counts, not only the injury: people must be able to trust the machine.
const weigh=r=>r.harm+(r.hit?.004:r.near?.0008:0)
const worse=(a,b)=>b.harm>a.harm+.0015||(!!b.hit&&!a.hit)
const total=(list,rules)=>{let h=0;for(const q of list)h+=weigh(play(q.scenario,q.p,rules));return h}
/** Searches better rules on the given cases. Each rule goes only as far as it saves more harm than it costs time.
 * A rule only gets more careful: few cases of a kind are no proof that a rule may be loosened. */
export function learn(rules,list,o={}){
 const out={...rules},steps=[],byCase={};for(const q of list)(byCase[q.scenario]??=[]).push({...q,old:play(q.scenario,q.p,rules)})
 const seconds=o.value??.00015 // policy: harm that one lost second for one kilometre is worth (chosen on development cases, not on the held-out ones)
 const keys=Object.keys(ruleTable).filter(k=>Object.keys(byCase).some(id=>relevant(id).includes(k)))
 for(let pass=0;pass<2;pass++)for(const k of keys){
  const sets=Object.keys(byCase).filter(id=>relevant(id).includes(k)).flatMap(id=>byCase[id]),n=max(1,sets.length),q=ruleTable[k]
  // The gate is part of the search: a value that makes one stored case worse is no candidate.
  const cost=v=>{const r={...out,[k]:v};let h=0;for(const c of sets){const x=play(c.scenario,c.p,r);if(!c.variant&&worse(c.old,x))return Infinity;h+=weigh(x)}return h/n+seconds*q.price*share(k,v)**1.4}
  const values=[];for(let v=q.min;v<=q.max+1e-9;v+=q.step)values.push(+v.toFixed(3))
  let best=out[k],b=cost(out[k]),i=values.reduce((m,v,j)=>abs(v-out[k])<abs(values[m]-out[k])?j:m,0)
  // all values on the careful side
  for(let j=i,d=up.has(k)?1:-1;;){j+=d;if(j<0||j>=values.length)break;const c=cost(values[j]);if(c<b-1e-7){b=c;best=values[j]}}
  if(best!==out[k]){const old=out[k];out[k]=best;const s=steps.find(q=>q.key===k);if(s)s.to=best;else steps.push({key:k,from:old,to:best})}
 }
 return {rules:out,steps:steps.filter(s=>s.from!==s.to)}
}
/** Neighbours of a stored case, so that a rule does not fit one case only. */
export function variants(list,n,seed=1){const r=new Rng(seed),out=[];for(const q of list){out.push(q);for(let i=0;i<n;i++)out.push({scenario:q.scenario,p:point(q.scenario,unit(q.scenario,q.p).map(v=>max(0,min(1,v+.10*r.normal())))),variant:true})}return out}
/** Gate: no stored case may get worse. Returns the cases that do. */
export function regressions(list,old,rules){const out=[];for(const q of list){const a=play(q.scenario,q.p,old),b=play(q.scenario,q.p,rules);if(worse(a,b))out.push({...q,before:a.harm,after:b.harm})}return out}
/** Held-out cases that no release has ever seen. */
export function heldOut(n=60,start=5000){const out=[];for(const id of caseIds){const k=Object.keys(cases[id].p).length;for(let i=0;i<n;i++)out.push({scenario:id,p:point(id,Array.from({length:k},(_,j)=>halton(start+i,j)))})}return out}
export function release(c){
 const base=c.versions[c.live],n=c.versions.length,since=c.lastRelease??-1;c.lastRelease=c.t
 const fresh=c.library.filter(q=>q.t>since)
 if(!fresh.length){c.say('info','No new case this week: no release');return null}
 // All stored contacts, the newest near misses, at most 40 for each scenario.
 const pick={};for(const q of [...c.library].reverse()){const l=pick[q.scenario]??=[];if(l.length<(q.hit?40:24))l.push(q)}
 const stored=c.library,notes=[];let list=Object.values(pick).flat(),found,bad
 // The gate looks at every stored case. An older case that the search did not know and that gets worse joins the search, and it starts again.
 for(let i=0;i<4;i++){found=learn(base.rules,variants(list,2,c.config.seed*31+n));bad=regressions(stored,base.rules,found.rules);if(!bad.length)break;list=[...list,...bad.map(({scenario,p,t,hit})=>({scenario,p,t,hit}))]}
 const rules=found.rules,steps=found.steps
 for(const s of steps)notes.push(`${ruleTable[s.key].text}: ${+s.from.toFixed(2)} → ${+s.to.toFixed(2)} ${ruleTable[s.key].unit}`)
 if(!steps.length||bad.length){c.say('info','No better rules found this week');c.skipped=(c.skipped??0)+1;return null}
 const shadow={cases:stored.length,before:+total(stored,base.rules).toFixed(3),after:+total(stored,rules).toFixed(3),worse:bad.length,better:stored.filter(q=>{const a=play(q.scenario,q.p,base.rules),b=play(q.scenario,q.p,rules);return a.hit&&!b.hit||b.harm<a.harm-.0015}).length}
 // A release can carry a new mistake that no stored case shows. The rollout in steps has to find it. (assumption: 12 %)
 const defect=c.rng.release.u()<.12?{asks:c.rng.release.range(2,3.2)}:null
 const v={id:versionName(n),rules,t:c.t,state:'approval',share:0,notes,steps,shadow,defect,asks:defect?.asks??1,pace:1+(price(rules)-price(c.versions[0].rules))/900,stats:{km:0,events:0,critical:0,contacts:0,near:0,harm:0},check:hash(JSON.stringify(rules)),notice:c.t,learned:fresh.length}
 c.versions.push(v);c.say('info',`Software ${v.id} is ready: ${steps.length} new rules from ${fresh.length} new cases`)
 const x=share=>({v:n,share})
 if(c.config.rollout){c.at(6*3600,'rollout',null,x(.05));c.at(24*3600,'rollout',null,x(.25));c.at(60*3600,'rollout',null,x(1))}else c.at(6*3600,'rollout',null,x(1))
 return v
}
