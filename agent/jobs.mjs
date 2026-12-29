// Work that takes longer than one call. A job has a name that any later call may use. Trainings live in their own
// process and their own folder and save their state at every check, so that a later server can go on with them; other
// jobs run inside the server.
import {existsSync,readFileSync,readdirSync,unlinkSync,writeFileSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {join} from 'node:path'
import {folder,home,repo} from './home.mjs'
import {find,get,put} from './store.mjs'
import {HALLS,trainArgs} from './halls.mjs'
const live=new Map(),FINAL=new Set(['completed','failed','cancelled','interrupted'])
const iso=()=>new Date().toISOString()
function remember(j){const {id,title,state,created,recipe,note,model,error,refs}=j;put('job',{title,state,created,recipe,note,model,error,refs,head:title+' · '+state},id)}
/** Runs `work(control)` as a job. control: {signal, progress(done,total,message)}. Equal recipes share a running job. */
export function start({id,title,recipe,work}){
 const same=live.get(id);if(same&&!FINAL.has(same.state))return same
 const stop=new AbortController(),j={id,title,recipe,state:'working',created:iso(),updated:iso(),progress:[0,0,''],stop:()=>stop.abort(new Error('Stopped by request')),waiters:new Set()}
 live.set(id,j)
 j.done=(async()=>{
  try{j.result=await work({signal:stop.signal,progress:(d,t,m)=>{j.progress=[d,t,m??''];j.updated=iso();for(const w of j.waiters)w(j)}});j.state='completed'}
  catch(e){j.state=stop.signal.aborted?'cancelled':'failed';j.error=e.message;if(!stop.signal.aborted)j.fault=e}
  j.updated=iso();if(j.durable!==false)remember(j)
 })()
 return j
}
/** Waits up to some seconds; true when the job ended. */
export async function wait(j,seconds,{signal,progress}={}){
 if(progress){const tell=()=>progress(j.progress[0],j.progress[1]||undefined,j.progress[2]);j.waiters.add(tell);j.done?.finally(()=>j.waiters.delete(tell))}
 if(FINAL.has(j.state))return true
 let t;const gone=new Promise(r=>signal?.addEventListener('abort',r,{once:true}))
 await Promise.race([j.done,new Promise(r=>{t=setTimeout(r,seconds*1000)}),gone]);clearTimeout(t)
 if(signal?.aborted&&!FINAL.has(j.state))j.stop()
 return FINAL.has(j.state)
}
// ---------------------------------------------------------------- trainings
// In the folder of a cloud drive a new file can be listed some seconds before it can be read. It counts as empty until then.
const textIn=f=>{try{return readFileSync(f,'utf8')}catch{return ''}},jsonIn=f=>{try{return JSON.parse(textIn(f))}catch{return null}}
const lines=f=>textIn(f).split('\n').filter(Boolean).flatMap(l=>{try{return [JSON.parse(l)]}catch{return []}})
const alive=pid=>{try{process.kill(pid,0);return true}catch{return false}}
// The programs of the halls write the finished network at the end and numbered ones on the way.
const newest=dir=>{const f=join(dir,'model.bin');if(existsSync(f))return f;const n=readdirSync(dir).filter(x=>/^model\.bin\.\d+$/.test(x)).sort().at(-1);return n?join(dir,n):f}
export const jobDir=id=>folder('jobs',id)
/** What the files of a training say. */
export function readTraining(id){
 const dir=join(home,'jobs',id);if(!existsSync(join(dir,'job.json')))return null
 const now=live.get(id),job=jsonIn(join(dir,'job.json'))??(now?{id,title:now.title,recipe:now.recipe,at:now.created}:null);if(!job)return null
 const hall=job.recipe.hall,rows=hall?lines(join(dir,'log.jsonl')).map(r=>({seconds:r.s??r.t,...HALLS[hall].row(r,job.recipe.options)})):lines(join(dir,'progress.jsonl'))
 const end=jsonIn(join(dir,'end.json')),file=hall?newest(dir):join(dir,'model.json')
 const pid=+textIn(join(dir,'pid')),done=rows.findLast(r=>r.done),running=!end&&!done&&pid&&alive(pid)&&!live.get(id)?.gone
 return {id,dir,job,rows,file,ready:existsSync(file),state:end?.state??(done?'completed':running?'working':'interrupted'),why:done?.done??end?.why??null}
}
export function launch(id,recipe,{title,start:begin=null,again=false}={}){
 const dir=jobDir(id),fresh=!existsSync(join(dir,'job.json'))
 if(fresh)writeFileSync(join(dir,'job.json'),JSON.stringify({id,title,recipe,...(begin?{start:begin}:{}),at:iso()}))
 for(const f of ['stop','end.json'])if(existsSync(join(dir,f)))writeFileSync(join(dir,f+'.old'),''),removeQuiet(join(dir,f))
 const cmd=recipe.hall?trainArgs(recipe.hall,dir,recipe):{program:process.execPath,args:['--permission','--allow-fs-read='+join(repo,'*'),'--allow-fs-read='+join(dir,'*'),'--allow-fs-write='+join(dir,'*'),'--disable-warning=ExperimentalWarning',join(repo,'agent','lab.mjs'),dir]}
 const p=spawn(cmd.program,cmd.args,{cwd:repo,stdio:['ignore','ignore','pipe'],windowsHide:true,env:{...process.env,NODE_OPTIONS:''}});let tail=''
 writeFileSync(join(dir,'pid'),String(p.pid??0));p.stderr.on('data',d=>{tail=(tail+d).slice(-1500)})
 const j={id,title:title??JSON.parse(readFileSync(join(dir,'job.json'),'utf8')).title,recipe,state:'working',created:iso(),updated:iso(),progress:[0,0,''],waiters:new Set(),training:true,stop(){j.asked=true;if(recipe.hall)p.kill();else writeFileSync(join(dir,'stop'),'')}}
 live.set(id,j)
 const total=recipe.hall?recipe.minutes*60:recipe.steps,timer=setInterval(()=>{const r=readTraining(id)?.rows.findLast(x=>x.seconds!==undefined);if(!r)return;j.progress=[Math.round(recipe.hall?r.seconds:r.step),total,recipe.hall?HALLS[recipe.hall].main+' '+r.main+' '+HALLS[recipe.hall].unit:'success '+Math.round(r.success*100)+' %'];j.updated=iso();for(const w of j.waiters)w(j)},1500);timer.unref()
 j.done=new Promise(resolve=>{const end=code=>{clearInterval(timer);j.gone=true;const t=readTraining(id);j.state=j.asked?'cancelled':code===0?'completed':'failed';if(j.state==='failed')j.error=tail.trim().split('\n').slice(-3).join(' ')||'The program ended with code '+code
   writeFileSync(join(dir,'end.json'),JSON.stringify({state:j.state,why:j.error??t.why,at:iso()}));j.updated=iso()
   if(t.ready&&j.state!=='failed'){j.model=id.replace(/^train-/,'model-');put('model',{recipe:t.job.recipe,file:t.file,head:title??j.title,job:id,state:j.state},j.model)}
   remember(j);resolve()};p.on('exit',end);p.on('error',e=>{tail=e.message;end(1)})})
 return j
}
function removeQuiet(f){try{unlinkSync(f)}catch{/* already gone */}}
/** Finds a job by name, also one of an earlier server. */
export function lookup(id){
 if(live.has(id))return live.get(id)
 const t=/^train-/.test(id)?readTraining(id):null;if(t)return {id,title:t.job.title,recipe:t.job.recipe,state:t.state,progress:[0,0,''],training:true,created:t.job.at,updated:t.job.at,model:get(id.replace(/^train-/,'model-'))?.id,error:t.state==='interrupted'?'The server was closed while this training ran. job {do:"resume"} goes on from the last check.':undefined,stop(){if(t.recipe?.hall===undefined)writeFileSync(join(t.dir,'stop'),'')}}
 const r=get(id);return r?.kind==='job'?{...r,state:r.state,progress:[0,0,'']}:null
}
export const running=()=>[...live.values()].filter(j=>!FINAL.has(j.state))
export function list(n=10){const seen=new Set(),out=[];for(const j of [...[...live.values()].reverse(),...find({kind:'job',limit:n*2})])if(!seen.has(j.id)){seen.add(j.id);out.push(j)}return out.slice(0,n)}
export const finished=j=>FINAL.has(j.state)
// ---------------------------------------------------------------- the same jobs as tasks of the protocol
const taskState=s=>s==='interrupted'?'failed':s
export async function asTask(id){
 const j=lookup(String(id));if(!j)return null
 const t={taskId:j.id,status:taskState(j.state),createdAt:j.created,lastUpdatedAt:j.updated??j.created,ttlMs:86400000,pollIntervalMs:2000,...(j.progress?.[1]?{statusMessage:j.progress[2]||j.progress[0]+' of '+j.progress[1]}:{})}
 if(t.status==='completed')t.result=j.reply?await j.reply():{resultType:'complete',content:[{type:'text',text:'Done. See inspect {"id":"'+(j.model??j.refs?.[0]??j.id)+'"}'}]}
 if(t.status==='failed')t.error={code:-32603,message:j.error??'The job was interrupted'}
 return t
}
export async function stop(id){const j=lookup(String(id));if(j&&!FINAL.has(j.state))j.stop?.();return j}
export function shutdown(){for(const j of running())j.stop()}

