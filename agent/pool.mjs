// A few helper processes for the simulation, started when they are needed and stopped when nobody asks for a while.
import {fork} from 'node:child_process'
import {availableParallelism} from 'node:os'
import {join} from 'node:path'
import {repo} from './home.mjs'
const size=Math.max(1,Math.min(+process.env.TANITSIM_AGENT_WORKERS||Math.max(1,Math.floor(availableParallelism()/2)),12)),IDLE=180000,SILENT=90000
const workers=new Set(),waiting=[];let count=0
function start(net){
 const child=fork(join(repo,'agent','worker.mjs'),[],{cwd:repo,execArgv:['--permission','--allow-fs-read='+join(repo,'*'),'--disable-warning=ExperimentalWarning',...(net&&process.allowedNodeEnvironmentFlags.has('--allow-net')?['--allow-net']:[])],stdio:['ignore','ignore','pipe','ipc'],env:{...process.env,NODE_OPTIONS:''}})
 const w={child,net,job:null,pinned:null,timer:null,idle:null,tail:''}
 child.stderr.on('data',d=>{w.tail=(w.tail+d).slice(-4000)})
 child.on('message',m=>{
  if(m.ready)return
  const j=w.job;if(!j||m.n!==j.n)return
  if(m.step!==undefined){watch(w);j.step?.(m.step);return}
  w.job=null;clearTimeout(w.timer);m.error?j.reject(Error(m.error)):j.resolve(m.out);rest(w);next()
 })
 child.on('exit',()=>{clearTimeout(w.timer);clearTimeout(w.idle);workers.delete(w);const j=w.job;w.job=null;j?.reject(Error(w.why??'A helper process stopped. '+(/^\w*Error\b.*/m.exec(w.tail)?.[0]??w.tail.trim().split('\n').at(-1))));next()})
 workers.add(w);return w
}
// A helper that is being stopped gets no more work, although its process lives a moment longer.
const drop=(w,why)=>{if(why)w.why=why;workers.delete(w);w.child.kill()}
const watch=w=>{const silent=w.job?.silent??SILENT;clearTimeout(w.timer);w.timer=setTimeout(()=>drop(w,'The simulation did not answer for '+silent/1000+' s and was stopped. A controller with an endless loop does this.'),silent)}
const rest=w=>{w.since=performance.now();clearTimeout(w.idle);w.idle=setTimeout(()=>drop(w),w.pinned?IDLE*5:IDLE);w.idle.unref()}
// An open world keeps its helper, but it must not stop other work: helpers without a world are counted alone. When there is no room for
// one more world, the one that rested longest gives up its helper; its next call plays it again from its actions.
function next(){
 for(let i=0;i<waiting.length;i++){
  const j=waiting[i];let w=j.pin?[...workers].find(w=>w.pinned===j.pin):null
  if(j.pin&&w?.job)continue
  w??=[...workers].find(w=>!w.job&&w.net===!!j.net&&!w.pinned)
  if(!w&&(j.pin?workers.size<size+2:[...workers].filter(w=>!w.pinned).length<size))w=start(!!j.net)
  if(!w){const free=[...workers].filter(w=>!w.job),spare=free.find(w=>!w.pinned)??(j.pin?free.sort((a,b)=>a.since-b.since)[0]:null);if(!spare||!spare.pinned&&spare.net===!!j.net)continue;drop(spare);w=start(!!j.net)}
  waiting.splice(i--,1);w.job=j;if(j.pin)w.pinned=j.pin;clearTimeout(w.idle);watch(w);w.child.send({n:j.n,op:j.op,args:j.args})
 }
}
/** Ask a helper process. `pin` keeps all calls of one world in the same process. */
export function ask(op,args,{net=false,pin=null,signal=null,step=null,silent=SILENT}={}){
 return new Promise((resolve,reject)=>{
  if(signal?.aborted)return reject(signal.reason)
  const j={n:++count,op,args,net,pin,step,silent,resolve,reject};waiting.push(j)
  signal?.addEventListener('abort',()=>{const i=waiting.indexOf(j);if(i>=0){waiting.splice(i,1);reject(signal.reason)}else{const w=[...workers].find(w=>w.job===j);if(w)drop(w,'Stopped')}},{once:true})
  next()
 })
}
/** Starts the helpers before the first question, so that it does not have to wait for them. */
export function warm(){if(!workers.size)for(let i=0;i<size;i++)rest(start(false))}
export const holds=pin=>[...workers].some(w=>w.pinned===pin)
export const release=pin=>{for(const w of workers)if(w.pinned===pin)drop(w)}
export const poolSize=()=>size
/** For tests: who holds which helper. */
export const helpers=()=>[...workers].map(w=>({pinned:w.pinned,busy:!!w.job,net:w.net}))
export function shut(){for(const w of workers)w.child.kill();waiting.length=0}
/** Runs many cases in parts on all processes; the rows keep the order of the cases. */
export async function runCases(cases,stack,options={},{signal,progress,net=!!stack.url}={}){
 const rows=Array(cases.length),part=Math.max(1,Math.min(12,Math.ceil(cases.length/size/2))),parts=[];let done=0
 for(let i=0;i<cases.length;i+=part)parts.push(i)
 const stop=new AbortController(),both=signal?AbortSignal.any([signal,stop.signal]):stop.signal
 try{
  await Promise.all(parts.map(async i=>{let last=0;const out=await ask('cases',{cases:cases.slice(i,i+part),stack,options},{net,signal:both,step:k=>{done+=k-last;last=k;progress?.(done,cases.length)}});out.forEach((r,k)=>{rows[i+k]=r})}))
 }catch(e){stop.abort(e);throw e}
 return rows
}
