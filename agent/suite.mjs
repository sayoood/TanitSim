// Tests, searches and tuning of a driving stack. Every case that was ever computed with this version of the simulator is
// taken from the store. The held-out cases answer with totals only, and every look at them is counted.
import {fingerprint,stable,version} from './home.mjs'
import {find,get,put} from './store.mjs'
import {caseName,checked,isHeldOut,ncapScenarios,parseCases,resolveScenarios,select} from './cases.mjs'
import {normalise,label,compile} from './stack.mjs'
import {runCases} from './pool.mjs'
import {mean,paired,random,share} from './stats.mjs'
import {readFileSync} from 'node:fs'
const byId=new Map(ncapScenarios.map(d=>[d.id,d]))
/** Checks a stack and fetches what its helper process needs: the text of a controller or a trained network. */
export async function ready(input){
 const stack=normalise(input),more={}
 if(stack.code){const r=get(stack.code);if(!r||r.kind!=='code')throw Error('No controller '+stack.code+' in the store. Save one with save {"what":"controller","text":"function drive(o, memory){...}"}');more.code=r.text}
 if(stack.policy){const r=get(stack.policy);if(!r||r.kind!=='model'||r.recipe.hall)throw Error('No network '+stack.policy+' that can drive a car. Train one with train {"task":"lane_keep"}');more.policy=JSON.parse(readFileSync(r.file,'utf8'))}
 return {stack,more}
}
// ---------------------------------------------------------------- cases that are known already
const known=new Map(),read=new Set()
const keyOf=(stack,physics)=>fingerprint({stack,physics,v:version()},10)
const FIELDS=['points','hit','ttc','gap','brake','alarm','t','with','side','colour','error','wall','miss']
const thin=r=>FIELDS.map(f=>r[f]??null),wide=a=>Object.fromEntries(FIELDS.map((f,i)=>[f,a[i]]).filter(([,v])=>v!==null))
function table(key){
 if(!known.has(key))known.set(key,new Map());const t=known.get(key)
 for(const r of find({kind:'cases',limit:1e6,test:r=>r.key===key&&!read.has(r.id)})){read.add(r.id);for(const [n,a] of r.rows)t.set(n,wide(a))}
 return t
}
/** Results for a list of cases, in order. Only the new ones are computed. */
export async function results(cases,{stack,more},{physics='full',signal,progress,fresh=false}={}){
 const key=keyOf(stack,physics),t=stack.url||fresh?new Map():table(key),names=cases.map(caseName),todo=[],asked=new Set()
 cases.forEach((c,i)=>{if(!t.has(names[i])&&!asked.has(names[i])){asked.add(names[i]);todo.push(c)}})
 if(todo.length){
  const rows=await runCases(todo,stack,{physics,...more},{signal,progress:progress&&(d=>progress(d,todo.length))}),keep=[]
  rows.forEach((r,i)=>{const n=caseName(todo[i]);t.set(n,r);if(!r.error)keep.push([n,thin(r)])})
  if(keep.length&&!stack.url&&!fresh){const r=put('cases',{key,stack,physics,version:version(),rows:keep},'cases-'+fingerprint([key,keep.map(k=>k[0])],8));read.add(r.id)}
 }
 return {rows:names.map(n=>t.get(n)),computed:todo.length}
}
export function summary(sel,rows){
 const n=sel.danger.length,d=rows.slice(0,n),q=rows.slice(n),safety=mean(d.map(r=>r.points)),calm=q.length?mean(q.map(r=>r.points)):null,groups={}
 sel.danger.forEach((c,i)=>{const g=groups[byId.get(c.id)?.group??'Own scenarios']??=[0,0];g[0]+=d[i].points;g[1]++})
 const failures=d.filter(r=>r.points<1).length,errors=rows.filter(r=>r.error).length
 return {cases:n,safety,calm,quiet:q.length,score:safety*(calm??1),failures,alarms:q.filter(r=>r.points<1).length,errors,groups}
}
// Own scenarios (scenario- ids) and single cases ("CCRs v=10,20") stand beside those of the protocols. They have no twins.
function pickCases(o){
 const own=(o.scenarios??[]).filter(s=>/^scenario-/.test(s)),single=(o.scenarios??[]).filter(s=>/\S+\s.*=/.test(s)),rest=(o.scenarios??['all']).filter(s=>!own.includes(s)&&!single.includes(s)),sel=rest.length?select({...o,scenarios:rest}):{danger:[],calm:[]}
 for(const id of own){const r=get(id);if(r?.kind!=='scenario')throw Error('No scenario '+id+' in the store');sel.danger.push({id,model:r.model})}
 for(const s of single)for(const c of parseCases(s)){peek(c);sel.danger.push(c)}
 return {...sel,single:!rest.length}
}
// Whoever looks at a single held-out case may do so, but it is written down: later proofs say how many of their cases were seen.
export const peek=c=>{if(!isHeldOut(c))return false;const n=caseName(c),id='peek-'+fingerprint(n,8);if(!get(id))put('peek',{case:n},id);return true}
const seen=l=>{const s=new Set(find({kind:'peek',limit:1e6}).map(p=>p.case));return l.filter(c=>s.has(caseName(c))).length}
const looks=()=>find({kind:'look',limit:1e6}).length
/** One suite. The record keeps the recipe and the totals; the cases lie in the store of cases. */
export async function suite(input,o={},control={}){
 const it=await ready(input),sel=o.cases??pickCases(o),held=o.split==='held-out',all=[...sel.danger,...sel.calm]
 if(!all.length)throw Error('No case fits. With set "nominal" there are no held-out cases; use set "grid".')
 const recipe={stack:it.stack,physics:o.physics??'full',set:o.set??'nominal',split:held?'held-out':'dev',cases:fingerprint(all.map(caseName),8),scenarios:o.scenarios??['all'],limit:o.limit??0,harmless:!!o.harmless,version:version()}
 const {rows,computed}=await results(all,it,{physics:recipe.physics,...control}),sum=summary(sel,rows),id='suite-'+fingerprint(it.stack.url?{...recipe,at:Date.now()}:recipe)
 if(held&&!get(id))put('look',{stack:label(it.stack),suite:id})
 if(!get(id))put('suite',{recipe,summary:sum,head:label(it.stack)+' · '+recipe.scenarios.join(', ')+' · '+recipe.set+' '+recipe.split},id)
 return {id,stack:it.stack,sel,rows,sum,computed,held,looks:held?looks():0,seen:held?seen(sel.danger):0}
}
/** The rows of an earlier suite, taken from the store of cases. */
export async function again(record,control){const r=record.recipe;return suite(r.stack,{physics:r.physics,set:r.set,split:r.split,scenarios:r.scenarios,limit:r.limit,harmless:r.harmless},control)}
export function versus(a,b){
 const n=a.sel.danger.length,g=a.sel.danger.map(c=>c.id),pts=(s,x,y)=>s.rows.slice(x,y).map(r=>r.points)
 return {safety:paired(pts(a,0,n),pts(b,0,n),{groups:g}),calm:a.sel.calm.length?paired(pts(a,n),pts(b,n),{groups:a.sel.calm.map(c=>c.id)}):null,all:paired(a.rows.map(r=>r.points),b.rows.map(r=>r.points),{groups:[...g,...a.sel.calm.map(c=>c.id)]})}
}
// ---------------------------------------------------------------- where does a stack fail?
const halton=(i,b)=>{let f=1,r=0;while(i>0){f/=b;r+=f*(i%b);i=Math.floor(i/b)}return r}
export function space(id,own={}){
 const d=byId.get(id);if(!d)throw Error('Unknown scenario '+id)
 const dims=[]
 for(const p of d.parameters){
  const k=p.key??p.name??p.id,o=own[k]
  if(Array.isArray(o)&&o.length===2&&o.every(Number.isFinite)){for(const v of o)checked({id,params:{[k]:v}});dims.push({k,lo:Math.min(...o),hi:Math.max(...o),unit:p.unit})}
  else if(o!==undefined)dims.push({k,fixed:o})
  else if(p.max>p.min)dims.push({k,lo:p.min,hi:p.max,unit:p.unit})
 }
 for(const k of Object.keys(own))if(!dims.some(x=>x.k===k))throw Error(id+' has no parameter '+k+'. It has '+dims.map(x=>x.k).join(', '))
 return dims
}
const nice=(d,x)=>{const s=(d.hi-d.lo)/400,q=10**Math.floor(Math.log10(s||1));return +(Math.round((d.lo+(d.hi-d.lo)*x)/q)*q).toFixed(3)}
/** Looks for failures with a fixed number of runs: first spread out, then along the border between pass and fail. */
export async function search(input,{scenario,ranges={},budget=60,seed=1},{signal,progress}={}){
 const it=await ready(input),dims=space(scenario,ranges),free=dims.filter(d=>!d.fixed&&d.hi>d.lo),fixed=Object.fromEntries(dims.filter(d=>d.fixed!==undefined).map(d=>[d.k,d.fixed])),tried=[],r=random(seed*977+free.length)
 const make=x=>({id:scenario,params:{...fixed,...Object.fromEntries(free.map((d,i)=>[d.k,nice(d,x[i])]))}})
 const go=async xs=>{const cs=xs.map(make),{rows}=await results(cs,it,{signal,progress:progress&&(d=>progress(tried.length+d,budget))});cs.forEach((c,i)=>tried.push({x:xs[i],c,r:rows[i],bad:rows[i].points<1}))}
 if(!free.length){await go([[]])}else{
  await go(Array.from({length:Math.max(8,Math.round(budget*.45))},(_,i)=>free.map((_,k)=>halton(i+1,[2,3,5,7][k%4]))))
  while(tried.length<budget){
   const bad=tried.filter(t=>t.bad),good=tried.filter(t=>!t.bad),n=Math.min(12,budget-tried.length),xs=[]
   if(!bad.length||!good.length){const near=tried.slice().sort((a,b)=>(a.r.ttc??9)-(b.r.ttc??9)||(a.r.gap??9)-(b.r.gap??9));for(let i=0;i<n;i++){const t=near[i%Math.min(4,near.length)];xs.push(t.x.map(v=>Math.min(1,Math.max(0,v+(r()-.5)*.35))))}}
   else{const far=(a,b)=>Math.hypot(...a.x.map((v,i)=>v-b.x[i])),pairs=bad.map(b=>{const g=good.reduce((m,q)=>far(b,q)<far(b,m)?q:m);return [far(b,g),b,g]}).sort((a,b)=>b[0]-a[0]);for(let i=0;i<n;i++){const [,b,g]=pairs[i%pairs.length],m=.35+.3*r();xs.push(b.x.map((v,k)=>v*m+g.x[k]*(1-m)))}}
   await go(xs)
  }
 }
 // one simple sentence about where it fails: the best single limit on one parameter
 const spread=tried.slice(0,Math.max(8,Math.round(budget*.45))),fails=tried.filter(t=>t.bad);let rule=null
 if(fails.length&&fails.length<tried.length)for(const d of free){const vs=[...new Set(tried.map(t=>t.c.params[d.k]))].sort((a,b)=>a-b);for(let i=1;i<vs.length;i++)for(const up of [true,false]){const cut=(vs[i-1]+vs[i])/2,right=mean(tried.map(t=>+((up?t.c.params[d.k]>cut:t.c.params[d.k]<cut)===t.bad)));if(!rule||right>rule.right)rule={k:d.k,unit:d.unit,up,cut:+cut.toFixed(2),right}}}
 const k=spread.filter(t=>t.bad).length,out={runs:tried.length,failed:fails.length,share:share(k,spread.length),rate:k/spread.length,rule,worst:fails.slice().sort((a,b)=>(b.r.hit??0)-(a.r.hit??0)).slice(0,3),mildest:fails.slice().sort((a,b)=>(a.r.hit??99)-(b.r.hit??99))[0]??null,near:tried.filter(t=>!t.bad).sort((a,b)=>(a.r.gap??9)-(b.r.gap??9))[0]??null,ranges:free.map(d=>({k:d.k,lo:d.lo,hi:d.hi,unit:d.unit}))}
 const id='search-'+fingerprint({s:it.stack,scenario,ranges,budget,seed,v:version()});if(!get(id)&&!it.stack.url)put('search',{recipe:{stack:it.stack,scenario,ranges,budget,seed,version:version()},found:out.failed,rate:out.rate,worst:out.worst.map(t=>caseName(t.c)),head:label(it.stack)+' · search in '+scenario},id)
 return {id,stack:it.stack,...out}
}
// ---------------------------------------------------------------- find better numbers
/** Successive halving in two kinds of physics: many candidates with the quick one on a part of the cases, few with the full
 *  one on all cases. All candidates of a round see the same cases. The winner must win again on cases that were held out. */
export async function tune(input,{ranges,scenarios=['all'],candidates=18,starts=[],seed=1,objective='score',quick=true},{signal,progress}={}){
 const base=normalise(input),keys=Object.keys(ranges);if(!keys.length)throw Error('Name at least one number to tune, for example {"aeb.ttc":[0.8,3]}')
 for(const k of keys){const v=ranges[k];if(!Array.isArray(v)||v.length!==2||!(v[0]<v[1]))throw Error('The range of '+k+' must be [lowest, highest]');for(const x of v)if(base.assist)normalise({...base,params:{...base.params,[k]:x}})}
 const dev=select({scenarios,set:'grid',split:'dev',harmless:true}),all=dev.danger.length,mk=x=>({...base,params:{...(base.params??{}),...Object.fromEntries(keys.map((k,i)=>[k,+(ranges[k][0]+(ranges[k][1]-ranges[k][0])*x[i]).toPrecision(3)]))}}),where=p=>keys.map(k=>Math.min(1,Math.max(0,(p[k]-ranges[k][0])/(ranges[k][1]-ranges[k][0])))),r=random(seed*131)
 let pool=[{stack:base,start:true,past:0},...starts.filter(p=>keys.every(k=>typeof p[k]==='number')).map(p=>({stack:mk(where(p)),x:where(p),past:0}))]
 for(let i=1;pool.length<candidates;i++){const x=keys.map((_,k)=>halton(i+seed*3,[2,3,5,7][k%4]));pool.push({stack:mk(x),x,past:0})}
 // own controllers need the full physics in every round
 const third=n=>Math.max(3,Math.ceil(n/3)),rounds=quick&&base.assist?[{part:.3,physics:'light',keep:third,near:true},{part:1,physics:'light',keep:()=>4},{part:.35,physics:'full',keep:()=>2},{part:1,physics:'full'}]:[{part:.12,physics:'full',keep:third,near:true},{part:.35,physics:'full',keep:()=>2},{part:1,physics:'full'}]
 const sizes=rounds.map(q=>q.part===1?all:Math.min(all,Math.max(24,Math.round(all*q.part)))),cost=q=>q.physics==='full'?7:1,share=1+dev.calm.length/all,counts=[];{let n=pool.length;for(const q of rounds){counts.push(n);if(q.keep)n=Math.min(n,q.keep(n)+1+(q.near?3:0))}}
 const plan=rounds.reduce((s,q,i)=>s+cost(q)*counts[i]*sizes[i]*share,0),value=s=>objective==='safety'?s.safety:objective==='calm'?s.calm:s.score,told=[];let runs={light:0,full:0},step=0
 for(const [i,q] of rounds.entries()){
  const sel=select({scenarios,set:'grid',split:'dev',harmless:true,limit:sizes[i]>=all?0:sizes[i]}),n=sel.danger.length+sel.calm.length
  for(const c of pool){const s=await suite(c.stack,{cases:sel,physics:q.physics,scenarios,set:'grid',harmless:true,limit:sizes[i]>=all?0:sizes[i]},{signal,progress:progress&&(d=>progress(Math.round(step+d*cost(q)),Math.round(plan),'round '+(i+1)+' of '+rounds.length))});c.sum=s.sum;runs[q.physics]+=s.computed;step+=n*cost(q)}
  // equal results: the one that was better in the rounds before
  pool.sort((a,b)=>value(b.sum)-value(a.sum)||b.past-a.past);told.push({physics:q.physics,cases:n,candidates:pool.length,best:label(pool[0].stack),value:value(pool[0].sum)});if(!q.keep)break
  for(const c of pool)c.past+=value(c.sum)
  const keep=pool.slice(0,q.keep(pool.length)),first=pool.find(c=>c.start);if(!keep.includes(first))keep.push(first)
  if(q.near)for(const c of keep.filter(c=>c.x).slice(0,3)){const x=c.x.map(v=>Math.min(1,Math.max(0,v+(r()-.5)*.24)));keep.push({stack:mk(x),x,past:c.past})}
  pool=keep
 }
 const first=pool.find(c=>c.start),best=pool[0];let proof=null
 if(best!==first){const o={scenarios,set:'grid',split:'held-out',harmless:true},a=await suite(base,o,{signal}),b=await suite(best.stack,o,{signal});proof={a,b,...versus(a,b)};runs.full+=a.computed+b.computed}
 const good=!!proof&&value(proof.b.sum)>value(proof.a.sum)&&proof.all.low>0,id='tune-'+fingerprint({base,ranges,scenarios,candidates,starts,seed,objective,quick,v:version()})
 const out={id,base,best:best.stack,rounds:told,runs:runs.light+runs.full,quick:runs.light,full:runs.full,dev:{before:first.sum,after:best.sum},proof:proof&&{before:proof.a.sum,after:proof.b.sum,gain:proof.all,safety:proof.safety,calm:proof.calm,suites:[proof.a.id,proof.b.id]},confirmed:good,table:pool.slice(0,5).map(c=>[label(c.stack),c.sum.safety,c.sum.calm,value(c.sum)])}
 put('tune',{recipe:{stack:base,ranges,scenarios,candidates,starts,seed,objective,version:version()},best:best.stack,confirmed:good,dev:out.dev,proof:out.proof,runs:out.runs,quick:out.quick,full:out.full,head:'tuned '+keys.join(', ')+' of '+label(base)+' → '+label(best.stack)+(good?' · confirmed':' · not confirmed')},id)
 return out
}
export {label,compile,resolveScenarios,stable}
