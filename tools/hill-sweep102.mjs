import {rampPedal} from '../src/ramp-control.js'
import {episode} from '../src/tanitrl.js'
import {readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const study=JSON.parse(readFileSync(new URL('../evidence/rl101-study.json',import.meta.url)))
function run(c){
 const env=episode({...c,scenario:'parking',repeat:1,horizon:1860,seed:101,rampPhysics:true})

 let r=env.initial,peak=0,rollback=0,minClearance=Infinity,jerk=0,prior=0
 do{
  const x=r.observation.map(Math.fround)
  const a=[0,Math.fround(rampPedal(x[0],x[1],x[26],x[22],x[30])),1]
  r=env.advance(a,({ego:e})=>{
   peak=Math.max(peak,Math.abs(e.v))
   rollback=Math.max(rollback,-e.v)
   jerk=Math.max(jerk,Math.abs(e.acc-prior)*60);prior=e.acc
   minClearance=Math.min(minClearance,e.parking.clearance)
  })
 }while(!r.terminated&&!r.truncated)
 return {...c,reason:r.info.reason,score:r.info.total,peak,excess:Math.max(0,peak-c.targetSpeed),rollback,minClearance,jerk,ticks:r.info.tick,error:r.info.remaining}
}
function assess(set){
 const rows=set.map(run)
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
const result={tickHz:60,actionHz:60}
for(const [id,set] of Object.entries({evaluation,sweep})){
 const out=result[id+'_smooth']=assess(set)
 assert.ok(out.success===out.cases&&!out.contacts&&!out.overTarget&&out.peakJerk<3.001&&!out.rollback)
 console.log(id,out.success,out.cases,out.overTarget,out.over10kph,out.peak,out.excess,out.peakJerk)
}
writeFileSync('evidence/hill-sweep102.json',JSON.stringify(result,null,2))
