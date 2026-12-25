// An idle driver beyond the stop bar must not lure followers onto the zebra.
const {createSim,step,pilot,overlaps,signal,delta}=await import(process.argv.includes('--before')?'../checkpoint20/src/sim.js':'../src/sim.js')
import {writeFile} from 'node:fs/promises'
import {dimensions,variant} from '../src/catalog.js'
import assert from 'node:assert/strict'
const baseline=process.argv.includes('--before')
const records=[]
for(const seed of process.argv.includes('--long')?[42,1,7,111]:[42])for(const point of [189.95,204,215]){
 const s=createSim(0,{seed})
 let parked=false,still=new Map(),maxWait=0,blocking=0,walkWait=0,strikes=0,red=0,cleared=0,passed=0
 const log=[]
 const stationary=new Map()
 for(let n=0;n<60*132;n++){
  const e=s.ego
  if(s.meters+e.v**2/19.4>=point)parked=true
  const stop=parked&&n<80*60
  const cmd=n>=80*60?pilot(s):{steer:0,brake:+stop,throttle:stop?0:Math.min(1,Math.max(0,13.7-e.v))}
  const history=s.cars.map(a=>a.s)
  step(s,cmd)
  const p=s.people.find(o=>o.id===1001)
  if(p.d*p.side===10&&p.side!==s.lastSide){if(s.lastSide)cleared++;s.lastSide=p.side}
  if(Math.abs(p.d)<7.8&&p.v===0)walkWait++
  for(const [i,a] of s.cars.entries()){
   if(a.cross||a.orbit!=null)continue
   const gap=delta(186,a.s)*a.dir
   const half=dimensions[variant(a.kind,a.id)][2]/2,previous=delta(186,history[i])*a.dir
   if(gap-half<12.69&&gap>11&&previous-half>=12.69){
    if(signal(186,s.time)==='red')red++
    }
   if(gap+half< -10.43&&gap> -20&&previous+half>= -10.43&&n>=4800){
    passed++
   }
   if(Math.abs(gap)>25)continue
   if(overlaps(a,p))strikes++
   const zebra=Math.abs(Math.abs(gap)-9)<half+1.43
   const standing=a.v<.1&&Math.abs(gap)<10.43+half
   const seconds=standing?1+(still.get(a.id)||0):0
   still.set(a.id,seconds)
   if(standing&&zebra)blocking++
   maxWait=Math.max(maxWait,seconds)
   if(standing)stationary.set(a.id,1+(stationary.get(a.id)||0))
  }
  if([30,50,75,83,100,132].includes(s.time)){
   log.push({t:s.time,ego:e.s,phase:signal(186,s.time),person:p.d,cars:s.cars.filter(a=>!a.cross&&Math.abs(delta(a.s,186))<32).map(a=>[a.id,a.s,a.d,a.v])})
  }
 }
 const row={seed,point,parked:log[2].ego,maxBlockedSeconds:maxWait/60,stoppedZebraTicks:blocking,walkWait,cleared,passed,red,strikes,contacts:s.contacts,meters:s.meters,log}
 records.push(row)
 console.log({...row,log:undefined})
}
await writeFile('evidence/junction-'+(baseline?'before':'after')+'.json',JSON.stringify(records,null,2))
if(!baseline)for(const r of records){
 assert.equal(r.stoppedZebraTicks,0)
 assert.equal(r.walkWait+r.red+r.strikes+r.contacts,0)
 assert.ok(r.passed>0&&r.cleared>0&&r.meters>300)
}
