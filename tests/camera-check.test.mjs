import {test} from 'node:test'
import assert from 'node:assert/strict'
import {changedViews,cameraReport,checkCameras,sensorOrder,validateCameraReport} from '../src/camera-check.js'
const frame=(mask=0)=>Object.fromEntries(sensorOrder.map((name,i)=>[name,'data:image/jpeg;base64,'+(mask&(1<<i)?'BAUG':'AQID')]))
const manifest=report=>({cameraCheck:report,mode:'External · sync',route:{driver:'refe'},syncJPEG:'serial',part:1,
 scheduleOrigin:0,rig:sensorOrder.map(name=>({name})),frames:[{tick:0,paths:frame()}]})
const instant=async()=>{}
const run=draw=>checkCameras(draw,new AbortController().signal,()=>{},instant)
test('all four C1 channels contribute independently to exact JPEG comparisons',()=>{
 for(let i=0;i<16;i++)assert.equal(changedViews(frame(),frame(i)),i)
 assert.throws(()=>changedViews(frame(),{...frame(),CAM_L0:null}),/CAM_L0/)
})
test('warmup holds no test frame in the recorded report and checks the first live input',async()=>{
 let calls=0
 const r=await run(()=>frame(++calls<=3?12:0))
 assert.equal(calls,9)
 assert.deepEqual(r.masks,[0,0,12,0,0,0,0,0])
 const ok=cameraReport(r,frame())
 assert.equal(ok.matched,true);assert.equal(ok.previous,undefined)
 validateCameraReport(manifest(ok))
 const changed=cameraReport(r,frame(2))
 assert.equal(changed.firstMask,2);assert.equal(changed.matched,false)
 validateCameraReport(manifest(changed))
})
test('late changes extend the sample window and continuing variation has a finite limit',async()=>{
 let n=0
 let r=await run(()=>frame(++n<9?0:8))
 assert.equal(n,12)
 const settled=cameraReport(r,frame(8))
 assert.equal(settled.matched,true);validateCameraReport(manifest(settled))
 n=0
 r=await run(()=>frame(++n%2))
 assert.equal(n,15)
 const mismatch=cameraReport(r,r.previous)
 assert.equal(mismatch.firstMask,0);assert.equal(mismatch.matched,false);validateCameraReport(manifest(mismatch))
})
test('cancellation stops before the next capture',async()=>{
 const token=new AbortController()
 let n=0
 await assert.rejects(checkCameras(()=>{n++;return frame()},token.signal,()=>{},async()=>token.abort()),{name:'AbortError'})
 assert.equal(n,1)
})
test('metadata checks reject inconsistent or forged match flags and incorrect modes',async()=>{
 const ok=cameraReport(await run(()=>frame()),frame())
 for(const corrupt of [{firstMask:1},{firstMask:-1},{elapsedMs:Infinity},{matched:false},{masks:[0,1]},{masks:Array(10).fill(0)},{masks:Array(8).fill(16)}])
  assert.throws(()=>validateCameraReport(manifest({...ok,...corrupt})),/camera check/)
 for(const change of [{part:2},{syncJPEG:'workers'},{route:{driver:'pilot'}},{mode:'Manual'}])
  assert.throws(()=>validateCameraReport({...manifest(ok),...change}),/camera check/)
 validateCameraReport({})
})
