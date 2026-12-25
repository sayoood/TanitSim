import test from 'node:test'
import assert from 'node:assert/strict'
import {periods,frequency,checkSync,interval,rateWarning} from '../src/cadence.js'
import {Controller} from '../src/data.js'
import {build} from '../src/build.js'

const origin=91,pose={x:2,z:5,h:.02,gear:1,braking:0,throttle:.11,steer:0}
const header={build,syncJPEG:'serial',clock:'synchronized',syncPace:'immediate',part:1,scheduleOrigin:origin,mode:'External · sync',engine:'auto'}
test('the sync controller expires at the selected boundary without affecting live freshness',t=>{
 t.mock.method(performance,'now',()=>410)
 const c=new Controller()
 assert.equal(c.syncTicks,6)
 for(const n of periods){
  c.setIntervalTicks(n)
  assert.equal(c.syncTicks,n)
  assert.equal(c.last,null)
  c.last={tick:100,sync:true}
  assert.equal(c.fresh(99),false)
  for(let i=0;i<n;i++)assert.equal(c.fresh(100+i),true)
  assert.equal(c.fresh(100+n),false)
  c.last={tick:100,sync:false,sent:10}
  assert.equal(c.fresh(124),true)
  assert.equal(c.fresh(125),false)
  assert.equal(c.fresh(104,411),false)
  assert.match(frequency(n),/Hz/)
  if(n>6)assert.match(rateWarning(n),/collision/)
 }
 for(const n of [null,5,7,10,-1,30,NaN,'6',undefined]){
  assert.throws(()=>interval(n))
  assert.throws(()=>c.setIntervalTicks(n))
 }
})
function series(ticks){
 const frames=[]
 for(let i=0;i<ticks*3;i+=3){
  const tick=origin+i,key=tick-i%ticks
  const p={tick:key,steer:key/1000,throttle:.11,brake:0,origin:{x:2,z:5,h:.02},plan:{index:7}}
  const r={...p,policy:'sync',latencyMs:200}
  frames.push({tick,ego:pose,prediction:structuredClone(p),...(!(i%ticks)?{request:'received',result:r}:{})})
 }
 return frames
}
test('recorded holds must match their source clock and controls across rotations',()=>{
 for(const n of periods){
  const m={...header,syncTicks:n},f=series(n)
  checkSync(m,f)
  for(let i=1;i<f.length;i++){
   const h={...m,part:2}
   checkSync(h,f.slice(i))
   checkSync(h,f.slice(i),f.slice(0,i).slice(-9))
   const altered=structuredClone(f.slice(i))
   altered[0].prediction.steer=.79
   assert.throws(()=>checkSync(h,altered,f.slice(0,i).slice(-9)))
  }
  for(const fn of [x=>delete x[1].prediction,x=>x[0].result.policy='live',x=>x[0].result=null,x=>x[0].request='busy',
    x=>x[1].prediction.plan.index=1,x=>x[1].prediction.tick++,x=>x[1].request='received',
    x=>x[0].result.latencyMs=8001,x=>x[1].prediction.origin.h=3]){
   const bad=structuredClone(f);fn(bad);assert.throws(()=>checkSync(m,bad))
  }
  for(const change of [{mode:'External · live'},{syncTicks:undefined},{syncTicks:3},{syncPace:'short'},{clock:'real-time'},{scheduleOrigin:origin-1}]){
   assert.throws(()=>checkSync({...m,...change},f))
  }
  const end={tick:origin+3*n,ego:{...pose,route:{status:'reached'}}}
  checkSync(m,[...f,end])
  checkSync(m,[...f,{tick:origin+3*n,ego:pose,request:'pendingAtStop'}])
 }
 checkSync({...header,syncJPEG:undefined,build:'TaniWorld 0.32.0'},series(6))
})

test('synchronized failures, pedals and steering are verified at their application time',()=>{
 const meta={...header,syncTicks:24,route:{end:{status:'reached',tick:161}}}
 const input=series(24)
 const pending=structuredClone(input.slice(0,9))
 const last=pending.at(-1)
 delete last.prediction
 delete last.result
 last.request='pendingAtStop'
 assert.throws(()=>checkSync(meta,pending))
 checkSync({...meta,route:{}},pending)
 assert.throws(()=>checkSync({...meta,route:{},stopReason:'continuation'},pending))
 last.request='failedOrCancelled'
 assert.throws(()=>checkSync(meta,pending))
 checkSync({...meta,route:{end:{status:'offline',tick:last.tick}}},pending)
 for(const stopReason of ['manual','manual override'])checkSync({...meta,stopReason,route:{}},pending)
 assert.throws(()=>checkSync({...meta,stopReason:'continuation',route:{}},pending))
 assert.throws(()=>checkSync({...meta,route:{end:{status:'offline',tick:last.tick}}},input.slice(0,9)))
 const changed=structuredClone(input)
 changed[8].result.throttle=.98
 for(const f of changed.slice(8,16))f.prediction.throttle=.98
 assert.throws(()=>checkSync(meta,changed))
 const reverse=structuredClone(input)
 reverse[1].ego={...reverse[1].ego,gear:-1,throttle:0,braking:1}
 checkSync(meta,reverse)
 const wheel=structuredClone(input)
 wheel[1].contacts=0
 wheel[1].ego={...wheel[1].ego,steer:.57*wheel[0].result.steer}
 checkSync(meta,wheel)
 wheel[1].ego.steer=.21
 assert.throws(()=>checkSync(meta,wheel))
})

test('synchronized labels distinguish worker latency from HTTP and accept prior clips',()=>{
 const meta={...header,syncTicks:6},frames=series(6)
 checkSync(meta,frames)
 checkSync({...meta,syncJPEG:undefined,build:'TaniWorld 0.41.0'},frames)
 for(const syncJPEG of [null,undefined,'queue','workers',1])assert.throws(()=>checkSync({...meta,syncJPEG},frames))
 for(const f of frames)if(f.result)f.result.jpegWaitMs=7.1
 const parallel={...meta,syncJPEG:'workers'}
 checkSync(parallel,frames)
 assert.throws(()=>checkSync(meta,frames))
 for(const invalid of [-1,NaN,null,undefined,7999]){
  frames[0].result.jpegWaitMs=invalid
  assert.throws(()=>checkSync(parallel,frames))
 }
})

