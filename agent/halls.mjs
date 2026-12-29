// The five training halls with their own programs (gym/bin). Every command is put together here from a fixed form: an
// agent chooses a hall, a length and named numbers, never a mode or a path. An unknown mode would start a training that
// writes over the given file.
import {existsSync,readFileSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {join} from 'node:path'
import {availableParallelism} from 'node:os'
import {repo} from './home.mjs'
import {ToolError} from './mcp.mjs'
import {share} from './stats.mjs'
const pub=f=>join(repo,'public',f),program=name=>join(repo,'gym','bin',name+(process.platform==='win32'?'.exe':''))
export const threads=()=>Math.max(1,Math.min(8,Math.floor(availableParallelism()*2/3)))
const num=(p,s)=>{const m=p.exec(s);return m?m.slice(1).map(Number):null}
const ship=(prefix,list)=>Object.fromEntries(list.map(n=>[n,prefix+n.replace(prefix,'')+'.bin']))
const GOALS=['whole drive','steering','pedals','smooth hands','strong wheel']
// options: name -> [default, lowest, highest, meaning]
export const HALLS={
 wheel:{exe:'tanitgym',title:'Hall 1: a robot holds and turns the steering wheel and uses the pedals',main:'steering error',unit:'deg',better:'low',
  models:['gym-policy-0','gym-policy-1','gym-policy-2','gym-policy-3','gym-policy-4','gym-policy-0-beginner','gym-policy-0-half'],best:'gym-policy-0',
  options:{goal:[0,0,4,'0 '+GOALS.map((g,i)=>i+' '+g).join(', ').slice(2)],lr:[1e-3,1e-5,1e-2,'step size'],kl:[.02,.002,.1,'largest change of the policy'],std:[.7,.1,1.5,'exploration at the start'],w_steer:[null,0,20,'weight of the steering error'],w_slip:[null,-5,5,'weight of hand slip']},
  goalOf:m=>+(/gym-policy-(\d)/.exec(m)?.[1]??0),
  eval:(file,o)=>[['eval',pub('gym-g1.bin'),pub('gym-drives.bin'),'resume='+file,'goal='+(o.goal??0),'test=1','envs='+Math.max(64,Math.min(4096,o.tries??512)),'seed='+(o.seed??999)]],
  read:([t])=>{const m=num(/episodes (\d+)\s+lost the wheel ([\d.]+) %\s+steering error ([\d.]+) deg\s+throttle ([\d.]+)\s+brake ([\d.]+)\s+hand slip ([\d.]+) deg/,t);return m&&{main:m[2],tries:m[0],values:{'lost the wheel %':m[1],'steering error deg':m[2],'throttle error':m[3],'brake error':m[4],'hand slip deg':m[5]}}},
  train:(out,log,o)=>['train',pub('gym-g1.bin'),pub('gym-drives.bin'),out,'log='+log,'goal='+(o.goal??0),'envs=2048','epochs=1','mb=8','snap=100','iters=1000000'],
  row:r=>({steps:r.steps,main:r.steer,reward:r.reward,lost:r.lost})},
 'car-door':{exe:'tanitcar',title:'Hall 2: a robot opens the door, gets in, and gets out again',main:'got in',unit:'%',better:'high',
  models:['rig-policy-2','rig-policy-2-beginner','rig-policy-2-half','rig-lib-ppo','rig-lib-awr','rig-lib-awr-long','rig-lib-spo','rig-lib-a2c','rig-lib-student'],best:'rig-policy-2',
  options:{lr:[5e-4,1e-5,1e-2,'step size'],kl:[.02,.002,.1,'largest change of the policy'],std:[.5,.1,1.5,'exploration at the start']},
  eval:(file,o)=>[['eval',pub('rig-model.bin'),pub('rig-plans.bin'),'resume='+file,'horizon=45','envs='+Math.max(352,Math.min(4096,o.tries??512)),'seed='+(o.seed??11)]],
  read:([t])=>{const e=num(/enter ([\d.]+) % \((\d+) of (\d+)\)/,t),l=num(/leave ([\d.]+) % \((\d+) of (\d+)\)/,t),f=num(/falls ([\d.]+) %/,t);return e&&{main:e[0],hits:e[1],tries:e[2],values:{'got in %':e[0],'got out %':l?.[0]??null,'falls %':f?.[0]??null}}},
  train:(out,log,o)=>['train',pub('rig-model.bin'),pub('rig-plans.bin'),out,'log='+log,'envs=2048','epochs=1','stdend=.12','raw=1','iters=1000000'],
  row:r=>({steps:r.steps,main:r.enter,reward:r.reward,leave:r.leave})},
 'car-trip':{exe:'tanitcar',title:'Hall 2: the whole trip: get in, drive, get out',main:'whole trip',unit:'%',better:'high',models:['rig-policy-3','rig-policy-3-beginner','rig-policy-3-half','rig-lib-copy','rig-lib-copy2','rig-lib-free'],best:'rig-policy-3',
  options:{lr:[5e-4,1e-5,1e-2,'step size'],bc:[-1,-1,2,'-1 only copies the two teachers, above 0 practises with this pull to them'],std:[.3,.05,1.5,'exploration at the start']},
  eval:(file,o)=>[['eval',pub('rig-model.bin'),pub('rig-plans.bin'),'resume='+file,'chaintest=1','drives='+pub('gym-drives.bin'),'drive=.35','envs='+Math.max(352,Math.min(2048,o.tries??512)),'seed='+(o.seed??11)]],
  read:([t])=>{const m=num(/whole chain ([\d.]+) % \((\d+) of (\d+) tries\)/,t),f=num(/falls or stops ([\d.]+) %/,t);return m&&{main:m[0],hits:m[1],tries:m[2],values:{'whole trip %':m[0],'falls or stops %':f?.[0]??null}}},
  // starts from the robot that can use the door; one teacher knows the door, the other one drives (docs/notes-115/gym.md)
  train:(out,log,o)=>['train',pub('rig-model.bin'),pub('rig-plans.bin'),out,'log='+log,...(o.from?[]:['resume='+pub('rig-policy-2.bin')]),'teacher='+pub('rig-policy-2.bin'),'teacher2='+pub('rig-lib-drive.bin'),'drives='+pub('gym-drives.bin'),'drive=.45','chain=.5','envs=2048','epochs=1','iters=1000000'],
  live:{main:'steering error of the drives',unit:'deg',better:'low'},row:r=>({steps:r.steps,main:r.steer?57.3*r.steer:undefined,reward:r.reward,enter:r.enter,leave:r.leave})},
 charging:{exe:'tanitcharge',title:'Hall 3: a robot plugs in the charger and takes the plug out again',main:'plugged in',unit:'%',better:'high',models:['charge-policy-1','charge-policy-2'],best:'charge-policy-2',
  options:{skill:[1,1,2,'1 plug in, 2 finish charging'],lr:[5e-4,1e-5,1e-2,'step size'],kl:[.015,.002,.1,'largest change of the policy'],std:[.5,.05,1.5,'exploration at the start']},
  eval:(file,o)=>['only=3','only=4'].map((w,i)=>['eval',pub('charge-model.bin'),pub('rig-plans.bin'),'resume='+file,'plans2='+pub('charge-plans-2.bin'),'plans3='+pub('charge-plans-3.bin'),'horizon='+(i?70:60),w,'envs='+Math.max(176,Math.min(2048,o.tries??352)),'seed='+(o.seed??11)]),
  read:([a,b])=>{const p=num(/plug in: (\d+) tries, right ([\d.]+) %/,a),f=num(/finish: (\d+) tries, right ([\d.]+) %/,b??'');return p&&{main:p[1],hits:Math.round(p[0]*p[1]/100),tries:p[0],values:{'plugged in %':p[1],'took the plug out %':f?.[1]??null}}},
  // new units on top of a frozen network: skill 1 grows on the robot of the trip, skill 2 on the one that plugs in (docs/notes-118/integration-hall.md)
  train:(out,log,o)=>{const two=o.skill===2;return ['train',pub('charge-model.bin'),pub('rig-plans.bin'),out,'log='+log,'plans2='+pub('charge-plans-2.bin'),'plans3='+pub('charge-plans-3.bin'),...(o.from?['column='+(two?2:1)]:['resume='+pub(two?'charge-policy-1.bin':'rig-policy-3.bin'),'grow1=128','grow2=96',...(two?['gate=269']:[])]),'still=1','serve=1','finish='+(two?1:0),'envs=2048','epochs=1','iters=1000000']},
  live:{main:'right in practice'},row:(r,o)=>({steps:r.steps,main:100*r.right[o?.skill===2?1:0],reward:r.reward})},
 look:{exe:'tanitlook',title:'Hall 4: a driver learns where to look in traffic (mirrors, windows, road)',main:'right',unit:'%',better:'high',models:['look-policy','look-policy-beginner','look-policy-half','look-policy-fixed','look-policy-scan','look-policy-school','look-policy-long','look-policy-knows'],best:'look-policy',
  options:{price:[.05,0,1,'price of a look away from the road'],kl:[.012,.002,.1,'largest change of the policy'],lrtop:[1e-3,1e-5,1e-2,'highest step size'],gamma:[.99,.9,.999,'weight of the future']},
  eval:(file,o,json)=>[['eval',file,'tries='+Math.max(1,Math.round((o.tries??1024)/1024)),'envs=1056','seed='+(o.seed??999),'json='+json]],
  readJson:(j)=>({main:+j.right.toFixed(1),tries:Math.round(j.per.reduce((a,p)=>a+p[0],0)),values:{'right %':+j.right.toFixed(1),'eyes off the road %':+j.off.toFixed(1),'looks per try':+j.looks.toFixed(1)}}),
  train:(out,log,o)=>['train',out,'log='+log,'price0=.5','price1=.8','lrend=6e-5','focus=.4','lasting=2','epochs=2','envs=1056','steps=64','gomax=.4','pick=.01','fine=4','print=10','snap=60'],
  row:r=>({steps:r.steps,main:r.right,reward:r.reward,off:r.off})},
 truck:{exe:'truck-look',title:'Hall 5: a driver learns the mirrors of a lorry, up to the 25 m road train',main:'right',unit:'%',better:'high',models:['truck-policy','truck-policy-once','truck-policy-zero','truck-policy-beginner'],best:'truck-policy',
  options:{vehicle:[16,0,20,'0 car, 16 road train, 21 vehicles in all'],price:[.05,0,1,'price of a look away from the road'],kl:[.012,.002,.1,'largest change of the policy'],lrtop:[1e-3,1e-5,1e-2,'highest step size']},
  eval:(file,o,json)=>[['eval',file,'tries='+Math.max(1,Math.round((o.tries??1056)/528)),'envs=528','parts=22','veh='+(o.vehicle??16),'seed='+(o.seed??5),'json='+json]],
  readJson:j=>HALLS.look.readJson(j),
  train:(out,log,o)=>['train',out,'log='+log,'veh='+(o.vehicle??16),'price0=.5','price1=.8','lrend=6e-5','focus=.4','lasting=2','epochs=2','envs=1056','steps=64','gamma=.995','gomax=.4','pick=.01','fine=4','print=10','snap=60'],
  row:r=>({steps:r.steps,main:r.right,reward:r.reward,off:r.off})}
}
export const hallOfModel=name=>Object.keys(HALLS).find(h=>HALLS[h].models.includes(name))??null
export const shippedFile=name=>pub(name+'.bin')
const about='Build the programs of the halls once: sh gym/build.sh native (needs "pip install ziglang"), or use a copy of TanitSim that has them (docs/agent.md). The task names of the learning lab (lane_keep, ebrake, ...) work without them.'
export function need(hall){const h=HALLS[hall];if(!existsSync(program(h.exe)))throw new ToolError('The program '+h.exe+' of this hall is not in '+join(repo,'gym','bin')+'. '+about);return h}
export const available=()=>Object.keys(HALLS).filter(h=>existsSync(program(HALLS[h].exe)))
/** Runs one of the fixed commands; answers with its text. */
export function run(hall,args,{signal,cwd}={}){
 return new Promise((resolve,reject)=>{
  const p=spawn(program(HALLS[hall].exe),[...args,'threads='+threads()],{cwd:cwd??repo,signal,stdio:['ignore','pipe','pipe'],windowsHide:true});let text='',err=''
  p.stdout.on('data',d=>{text=(text+d).slice(-20000)});p.stderr.on('data',d=>{err=(err+d).slice(-2000)});p.on('error',reject)
  p.on('exit',code=>code===0?resolve(text):reject(Error(HALLS[hall].exe+' stopped with code '+code+'. '+(err||text).trim().split('\n').at(-1))))
 })
}
/** Judges one policy file. o: {tries, seed, vehicle, goal}. */
export async function judge(hall,file,o,{signal,scratch}){
 const h=need(hall),json=join(scratch,'eval-'+process.pid+'-'+Date.now()+'.json'),texts=[]
 for(const a of h.eval(file,o,json))texts.push(await run(hall,a,{signal}))
 let r;if(h.readJson){r=h.readJson(JSON.parse(readFileSync(json,'utf8')));const {unlinkSync}=await import('node:fs');unlinkSync(json)}else r=h.read(texts)
 if(!r)throw Error('The program gave no result: '+texts.join('\n').trim().slice(-300))
 if(h.unit==='%'){r.hits??=Math.round(r.main*r.tries/100);r.interval=share(r.hits,r.tries).map(x=>+(100*x).toFixed(1))}
 return r
}
export function trainArgs(hall,dir,o){
 const h=need(hall);if(!h.train)throw Error('There is no training for "'+hall+'" from here; it is made of parts from the other halls. Evaluate its models: '+h.models.join(', '))
 const args=h.train(join(dir,'model.bin'),join(dir,'log.jsonl'),{...o.options,from:o.from})
 for(const [k,v] of Object.entries(o.options??{}))if(!['goal','vehicle','skill'].includes(k))args.push(k+'='+v)
 for(const [k,[d]] of Object.entries(h.options))if(d!==null&&o.options?.[k]===undefined&&!['goal','vehicle','skill'].includes(k))args.push(k+'='+d)
 args.push('seconds='+Math.round(o.minutes*60),'seed='+(o.seed??1),'threads='+threads());if(o.from)args.push('resume='+o.from)
 return {program:program(h.exe),args}
}
