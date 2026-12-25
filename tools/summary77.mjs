import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {verifyArc} from '../src/track-check.js'
import {digest} from './cases.mjs'
const ids=['direct','preview','heading','guided','corridor','seed841','guard','guard841','slew','slew841']
const all=[],runs={}
const quantile=(a,p)=>[...a].sort((a,b)=>a-b)[Math.ceil(p*a.length)-1]
let engine,first,selectionLimit
for(const id of ids){
 const base='evidence/stone77-'+id
 const {r,session,trace}=await Promise.all([base+'-review.json',base+'.json',base+'-trace.jsonl'].map(p=>readFile(p,'utf8')))
  .then(([a,b,c])=>({r:JSON.parse(a),session:JSON.parse(b),trace:c.trim().split(/\r?\n/).map(x=>JSON.parse(x))}))
 engine??=r.engine
 assert.deepEqual(engine,r.engine)
 assert.equal(r.name,'stone77-'+id)
 assert.equal(r.seed,id.endsWith('841')?841:42)
 assert.equal(r.experiment,session.experiment??'direct')
 assert.equal(trace.length,r.frames.length)
 const origin={jpeg:trace[0].jpeg,paths:trace[0].sha}
 first??=origin;assert.deepEqual(first,origin)
 if(id==='guided'){
  const last=trace.at(-1),v=last.ego.vx,b=last.ego.wheelbase_m
  const a=2*(3.5+.5*v-last.navigation.rear)
  const [x,y]=last.navigation.routeAhead[Math.floor(a)].map((t,i)=>t*(1-a%1)+a%1*last.navigation.routeAhead[Math.ceil(a)][i])
  const raw=await readFile(base+'-raw.bin'),p=raw.length-64*66*4
  const all=Array.from({length:64},(_,i)=>{
   const path=Array.from({length:20},(_,j)=>[0,1,2].map(k=>raw.readFloatLE(p+(i*66+j*3+k)*4)))
   return verifyArc(path,v,b,'arc-ddc-v2').steer
  })
  selectionLimit={tick:r.frames.at(-1).tick,speed:v,route:-Math.atan2(2*b*y,x*x+y*y)/.57,min:Math.min(...all),max:Math.max(...all)}
  console.log(selectionLimit)
 }
 assert.equal(digest(await readFile(base+'-trace.jsonl')),r.traceSHA256)
 assert.equal(digest(await readFile(base+'-raw.bin')),r.rawSHA256)
 const assisted=['corridor','guard','slew'].includes(r.experiment)
 if(!assisted)assert.equal(r.result.assists,0)
 const latChanges=[],steps=[]
 for(let i=1;i<trace.length;i++){
  latChanges.push(Math.abs(trace[i].ego.ay-trace[i-1].ego.ay)*10)
  steps.push(Math.abs(trace[i].ego.tire_steering_angle-trace[i-1].ego.tire_steering_angle)*180/Math.PI)
 }
 const computed={p95LateralJerk10Hz:quantile(latChanges,.95),peakLateralJerk10Hz:Math.max(...latChanges),
  p95WheelStepDeg:quantile(steps,.95),peakWheelStepDeg:Math.max(...steps),
  minimumSpeedAfter15s:r.frames.length>=151?Math.min(...r.frames.slice(150).map(f=>f.v)):null}
 runs[id]={...r.result,...computed,seed:r.seed,experiment:r.experiment,
   files:session.files.map(f=>f.path),hasRoute:!!trace[0].navigation.routeAhead}
 assert.ok(r.frames.every(f=>f.brake>=f.priorBrake-1e-7))
 console.log(id,...Object.values(computed).map(x=>x?.toFixed(3)??'-'))
 all.push(...r.frames)
}
const timing={}
for(const key of ['inference','latency']){
 const values=all.map(f=>f[key])
 timing[key]={min:Math.min(...values),median:quantile(values,.5),p95:quantile(values,.95),under100:values.filter(v=>v<100).length}
}
const result={engine,first,selectionLimit,timing,decisions:all.length,cameras:all.length*4,paths:all.length*64,runs}
await writeFile('evidence/summary77.json',JSON.stringify(result,null,2))
console.log(timing)
