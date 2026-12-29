// Judging trained networks: of the learning lab and of the halls, shipped or trained here.
import {existsSync,readFileSync} from 'node:fs'
import {folder} from './home.mjs'
import {get,near} from './store.mjs'
import {HALLS,hallOfModel,judge,shippedFile} from './halls.mjs'
import {ask,poolSize} from './pool.mjs'
import {paired,mean} from './stats.mjs'
export const LAB={'lane-ship':['lane_keep','policy-lane.js'],'race-ship':['race','policy-race.js'],'park-ship':['park_guided','policy-park.js'],'drift-ship':['drift','policy-drift.js'],'brake-ship':['ebrake','policy-brake.js']}
export const SEEDS={choose:1000000,judge:2000000}
/** Finds a network by name: {hall, file} or {task, env, policy}. */
export async function model(name){
 name=Object.keys(LAB).find(k=>LAB[k][1].replace('.js','')===name)??name      // also by its file: policy-park
 const hall=hallOfModel(name);if(hall)return {name,hall,file:shippedFile(name),goal:HALLS[hall].goalOf?.(name)??0}
 if(LAB[name]){const p=(await import('../src/'+LAB[name][1])).default;return {name,task:p.task,env:p.env??{},policy:p.policy}}
 const r=get(name);if(r?.kind==='model'){if(!existsSync(r.file))throw Error('The file of '+name+' is gone');if(r.recipe.hall)return {name,hall:r.recipe.hall,file:r.file,...(r.recipe.options??{})};return {name,...JSON.parse(readFileSync(r.file,'utf8'))}}
 const m=/^(pilot|nothing):(\w+)$/.exec(name);if(m)return {name,task:m[2],env:{},policy:m[1]}
 const c=near(name);throw Error('Unknown network '+name+(c.length?'. Did you mean '+c[0]+'?':'')+' Shipped: '+Object.keys(LAB).join(', ')+'; halls: '+Object.values(HALLS).map(h=>h.best).join(', ')+'; or "pilot:<task>"')
}
/** Judges a network. Lab: episodes on fixed starts. Hall: tries of its own program. */
export async function judgeModel(name,{episodes,seed,purpose='choose',vehicle}={},{signal,progress}={}){
 const m=typeof name==='string'?await model(name):name
 if(m.hall)return {model:m,...await judge(m.hall,m.file,{tries:episodes,seed,vehicle:vehicle??m.vehicle,goal:m.goal},{signal,scratch:folder('tmp')})}
 const n=episodes??24,from=seed??SEEDS[purpose],parts=Math.min(poolSize(),Math.ceil(n/4)),size=Math.ceil(n/parts);let done=0
 const out=await Promise.all(Array.from({length:parts},(_,i)=>{const k=Math.min(size,n-i*size);return k>0?ask('policy',{task:m.task,env:m.env,policy:m.policy,episodes:k,seed:from+i*size},{signal}).then(r=>{done+=k;progress?.(done,n);return r}):null}).filter(Boolean))
 const wins=out.flatMap(r=>r.wins),returns=out.flatMap(r=>r.returns),reasons={};for(const r of out)for(const [k,v] of Object.entries(r.reasons))reasons[k]=(reasons[k]??0)+v
 return {model:m,from,main:100*mean(wins),tries:n,hits:wins.filter(Boolean).length,wins,returns,values:{'success %':+(100*mean(wins)).toFixed(1),return:+mean(returns).toFixed(1),'mean km/h':+mean(out.map(r=>r.mean_kmh)).toFixed(1),'jerk m/s3':+mean(out.map(r=>r.rms_jerk)).toFixed(2)},reasons}
}
/** Is b better than a? Lab networks start from the same seeds. */
export async function judgeModels(a,b,o={},control={}){
 const [x,y]=[await model(a),await model(b)];if((x.hall??x.task)!==(y.hall??y.task))throw Error('These networks do different work: '+(x.hall??x.task)+' and '+(y.hall??y.task))
 const p={purpose:'judge',...o,episodes:o.episodes??(x.hall?undefined:48)},ra=await judgeModel(x,p,control),rb=await judgeModel(y,p,control)
 if(!x.hall){const s=paired(ra.wins.map(Number),rb.wins.map(Number)),r=paired(ra.returns,rb.returns);return {a:ra,b:rb,...s,returns:r}}
 const low=HALLS[x.hall].better==='low',d=(rb.main-ra.main)*(low?-1:1),half=HALLS[x.hall].unit==='%'?1.96*Math.hypot(...[ra,rb].map(r=>{const q=(r.hits+1)/(r.tries+2);return 100*Math.sqrt(q*(1-q)/r.tries)})):Math.abs(d)*.5+.05
 return {a:ra,b:rb,n:ra.tries,gain:d/100,low:(d-half)/100,high:(d+half)/100}
}
