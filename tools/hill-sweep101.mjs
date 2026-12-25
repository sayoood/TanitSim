import {episode} from '../src/tanitrl.js'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const study=JSON.parse(readFileSync(new URL('../evidence/rl101-study.json',import.meta.url)))
const learned=study.history.at(-1).policy
function run(theta,c){
 const env=episode({...c,scenario:'parking',repeat:12,horizon:155,seed:101,rampPhysics:true})
 const [fraction,decel,gain,bias,up,down]=theta
 let r=env.initial,peak=0,rollback=0,minClearance=Infinity,jerk=0,prior=0
 const actions=[]
 do{
  const x=r.observation.map(Math.fround)
  const target=Math.min(fraction*x[30],Math.sqrt(2*decel*Math.max(0,x[22]-bias)))
  const slope=Math.sin(x[26])
  const pedal=gain*(target-x[0])+(slope>0?up:down)*slope
  const a=[0,Math.fround(Math.min(.85,Math.max(-.75,pedal))),1]
  actions.push(a)
  r=env.advance(a,({ego:e})=>{
   peak=Math.max(peak,Math.abs(e.v))
   rollback=Math.max(rollback,-e.v)
   jerk=Math.max(jerk,Math.abs(e.acc-prior)*60);prior=e.acc
   minClearance=Math.min(minClearance,e.parking.clearance)
  })
 }while(!r.terminated&&!r.truncated)
 return {actions,summary:{...c,reason:r.info.reason,score:r.info.total,peak,excess:Math.max(0,peak-c.targetSpeed),rollback,minClearance,jerk,ticks:r.info.tick,error:r.info.remaining}}
}
const trace=JSON.parse(readFileSync(new URL('../evidence/rl101-ramp.json',import.meta.url)))
assert.deepEqual(run(learned,trace.options).actions,trace.actions)
function assess(set,theta){
 const rows=set.map(c=>run(theta,c).summary)
 const peak=k=>Math.max(...rows.map(r=>r[k]))
 const count=f=>rows.filter(f).length
 const worst=k=>rows.reduce((a,b)=>a[k]>b[k]?a:b)
 const p=rows.filter(t=>t.reason==='success')
 return {cases:rows.length,success:p.length,contacts:count(t=>t.reason==='collision'),overTarget:count(t=>t.excess>0),over10kph:count(t=>t.peak>10/3.6),peak:peak('peak'),
  excess:peak('excess'),rollback:peak('rollback'),peakJerk:peak('jerk'),worstSpeed:worst('peak'),maximumSuccessfulError:Math.max(...p.map(r=>r.error)),
  minimumClearance:Math.min(...rows.map(r=>r.minClearance)),firstFailures:rows.filter(r=>r.reason!=='success').slice(0,3)}
}
const evaluation=study.learned.map(({task,targetSpeed,grip,rampStart})=>({task,targetSpeed,grip,rampStart}))
const sweep=[]
for(const task of [12,14])for(const targetSpeed of [1.8,2.1,2.4,2.75])
 for(const grip of [.22,.42,.81])for(let rampStart=0;rampStart<=34;rampStart+=2)sweep.push({task,targetSpeed,grip,rampStart})
const result={tickHz:60,actionHz:5,reproducedTrace:true}
for(const [id,set] of Object.entries({evaluation,sweep}))for(const [key,theta] of Object.entries({prior:study.initial,learned})){
 const out=result[id+'_'+key]=assess(set,theta)
 console.log(id,key,out.success,out.cases,out.overTarget,out.over10kph,out.peak,out.excess,out.peakJerk)
}
writeFileSync('evidence/hill-sweep101.json',JSON.stringify(result,null,2))
