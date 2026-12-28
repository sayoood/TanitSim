// What was learned. A lesson is one sentence with a scope, the runs it comes from and a test. The test is run by the
// simulator on cases that were held out: only then the lesson counts as confirmed. Single lessons are added, checked and
// retired; the list is never rewritten as a whole, because summaries of summaries lose what they were made from.
import {fingerprint,version} from './home.mjs'
import {find,get,put,recordCount} from './store.mjs'
import {suite,versus,label} from './suite.mjs'
import {normalise} from './stack.mjs'
import {judgeModels} from './learn.mjs'
const words=s=>[...new Set(String(s).toLowerCase().normalize('NFKD').split(/[^a-z0-9.+_-]+/).flatMap(w=>[w,...w.split(/[-_.+]/)]).filter(w=>w.length>1&&!STOP.has(w)).map(w=>w.replace(/(ing|ed|es|s)$/,'')))]
const STOP=new Set('the a an of to in on for and or with is are be was it this that by at from as when how what which my our your we you i do does not no can should'.split(' '))
export const all=()=>find({kind:'lesson',limit:1e6})
const RANK={confirmed:1.6,open:1,note:.8,refuted:1.1,retired:0}
/** The lessons that fit a task best, few and short. */
export function recall(task,{limit=5}={}){
 const list=all().filter(l=>l.state!=='retired'),q=words(task??''),texts=list.map(l=>words([l.text,l.scope,(l.tags??[]).join(' ')].join(' '))),df=new Map();for(const t of texts)for(const w of t)df.set(w,(df.get(w)??0)+1)
 const scored=list.map((l,i)=>({l,s:(q.length?q.reduce((s,w)=>s+(texts[i].includes(w)?Math.log(1+list.length/df.get(w)):0),0)/Math.sqrt(4+texts[i].length):.2)*RANK[l.state]*(l.version&&l.version!==version()?.8:1)}))
 return scored.filter(x=>x.s>0).sort((a,b)=>b.s-a.s||(a.l.at<b.l.at?1:-1)).slice(0,limit).map(x=>x.l)
}
export function add({text,scope='',tags=[],evidence=[],test=null,by}){
 const missing=evidence.filter(e=>!get(e));if(missing.length)throw Error('Unknown evidence: '+missing.join(', ')+'. Give ids of runs that exist.')
 const twin=all().find(l=>l.state!=='retired'&&overlap(words(l.text+' '+l.scope),words(text+' '+scope))>.8);if(twin)return {lesson:twin,known:true}
 if(test&&!(test.models||test.better!==undefined&&test.than!==undefined))throw Error('A test needs {"better": stack, "than": stack, "scenarios": [...]} or {"models": [better, worse]}')
 if(test&&!test.models)test={better:normalise(test.better),than:normalise(test.than),scenarios:test.scenarios??['all'],...(test.measure?{measure:test.measure}:{})}
 return {lesson:put('lesson',{text,scope,tags,evidence,test,state:test?'open':'note',checks:[],version:version(),by,head:text},'lesson-'+fingerprint({text,scope}))}
}
const overlap=(a,b)=>{const s=new Set(b);return a.filter(w=>s.has(w)).length/Math.max(1,Math.min(a.length,b.length))*(Math.min(a.length,b.length)/Math.max(1,Math.max(a.length,b.length)))}
export const change=(l,more)=>{const {id,kind,at,...rest}=l;return put('lesson',{...rest,...more,first:l.first??at},id)}
/** Runs the test of a lesson on held-out cases. The answer is one bit and the size of the effect, never the cases. */
export async function check(l,control={}){
 if(!l.test)throw Error('This is a note without a test, so it stays unproven. Add one: remember {"do":"add","text":...,"test":{"better":...,"than":...,"scenarios":[...]}}')
 let c
 if(l.test.models){const r=await judgeModels(l.test.models[1],l.test.models[0],{},control);c={gain:r.gain,low:r.low,high:r.high,n:r.n}}
 else{
  const o={scenarios:l.test.scenarios,set:'grid',split:'held-out',harmless:true},a=await suite(l.test.than,o,control),b=await suite(l.test.better,o,control),v=versus(a,b),m=v[l.test.measure??'all']??v.all
  c={gain:m.gain,low:m.low,high:m.high,n:m.n,better:m.better,worse:m.worse,safety:v.safety.gain,calm:v.calm?.gain??null}
 }
 const state=c.low>0?'confirmed':c.high<0||c.gain<=0?'refuted':'open'
 return {lesson:change(l,{state,version:version(),checks:[...l.checks,{at:new Date().toISOString(),state,...c}].slice(-8)}),check:c,state}
}
export const retire=(l,why)=>change(l,{state:'retired',why})
export const line=l=>({confirmed:'✓ confirmed',refuted:'✗ refuted',open:'? open',note:'· note',retired:'– retired'}[l.state])+' '+l.id+': '+l.text+(l.scope?' ['+l.scope+']':'')+(l.test?.better?' → '+label(l.test.better)+(l.checks.at(-1)?', gain '+signed(100*l.checks.at(-1).gain)+' points in 100 on held-out cases':''):'')+(l.version!==version()&&l.state==='confirmed'?' (older simulator: check again)':'')
const signed=x=>(x>=0?'+':'')+x.toFixed(1)
export {recordCount}
