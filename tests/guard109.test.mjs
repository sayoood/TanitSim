import test from 'node:test'
import assert from 'node:assert/strict'
import {guardedPreview,patchReason} from '../tools/guard109.mjs'
import {roadProbe} from '../src/road-probe.js'
import {calibratedRig} from '../src/calibrated.js'
import {calibrate} from '../src/data.js'
import {cameraTransform,pixel} from '../src/projection.js'
const clear={
 signal:{color:'unknown',line:null,heads:null},
 lane:{n:14,near:6,far:16,left_m:.12,slope:.02,width_m:3.65},
 patch:{total:5335,valid:5335,dark:0,bright:0,chroma:0,edges:1,mean:81,contrast:9}
}
const model={steer:.1,throttle:0,brake:0,plan:{ddc:.96,predicted_score:.83,
 trajectory:Array.from({length:20},(_,i)=>[Math.max(0,i-5)**2*.045,0,0])}}
const drive=(guard,i,probe=clear,v=0,raw=model,cmd='straight')=>guard(raw,{vx:v},i*6,probe,cmd)
test('a dark featureless camera cannot qualify for a restart',()=>{
 const cam=calibrate(calibratedRig()[0]),probe=roadProbe(cam,1.324)
 const p=probe(new Uint8ClampedArray(960*512*4))
 assert.equal(p.lane,null)
 assert.equal(p.patch,null)
 assert.equal(patchReason(p),'markings')
 assert.throws(()=>probe(new Uint8Array(4)))
 assert.throws(()=>roadProbe(calibrate(calibratedRig()[1]),1.324))
 assert.throws(()=>roadProbe(cam,0))
 for(const o of [{valid:0},{contrast:0},{dark:10},{bright:7},{edges:12},{chroma:7},{valid:NaN}]){
  assert.notEqual(patchReason({...clear,patch:{...clear.patch,...o}}),'supported')
 }
})
test('paired markings at a surveyed lateral offset recover the forward-left sign and width',()=>{
 const cam=calibrate(calibratedRig()[0]),probe=roadProbe(cam,1.324)
 const tf=cameraTransform({x:0,z:0,h:0},cam),rgba=new Uint8ClampedArray(960*512*4).fill(68)
 for(const edge of [-1.6,2])for(let x=5;x<19;x+=.005)for(let y=edge-.058;y<=edge+.058;y+=.003){
  const [u,v]=pixel(cam,tf(-y,.01,1.324-x))
  if(u>0&&u<960&&v>0&&v<512){
   const k=4*(Math.floor(v)*960+Math.floor(u))
   rgba.fill(202,k,k+3)
  }
 }
 const {lane}=probe(rgba)
 assert.ok(lane.n>16&&Math.abs(lane.left_m-.2)<.06&&Math.abs(lane.width_m-3.6)<.08&&Math.abs(lane.slope)<.01)
})
test('adjacent double lines require a further lane boundary for steering and do not authorize acceleration',()=>{
 const cam=calibrate(calibratedRig()[0]),tf=cameraTransform({x:0,z:0,h:0},cam)
 const probe=roadProbe(cam,1.324,true),normal=roadProbe(cam,1.324)
 const rgba=new Uint8ClampedArray(960*512*4).fill(71)
 const stroke=(y,start,end)=>{
  for(let x=start;x<end;x+=.005)for(let k=-.05;k<=.05;k+=.004){
   const [u,v]=pixel(cam,tf(-y-k,.01,1.324-x))
   if(u>0&&u<960&&v>0&&v<512){
    const j=4*(Math.floor(v)*960+Math.floor(u))
    rgba.fill(191,j,j+3)
   }
  }
 }
 for(const offset of [-.112,.112])stroke(1.63+offset,5,19)
 assert.equal(probe(rgba).divider,null)
 stroke(-2.07,8,11)
 const {divider,...r}=probe(rgba)
 assert.ok(divider.n>20&&divider.hits>=4)
 assert.ok(Math.abs(divider.left_m+.22)<.05)
 assert.deepEqual(normal(rgba),r)
 assert.equal(patchReason({divider}), 'markings')
})
test('extra throttle requires consecutive predictions and four usable patches, and stops on a single occlusion',()=>{
 const guard=guardedPreview(2.294)
 for(let i=0;i<11;i++)assert.equal(drive(guard,i).applied,false)
 assert.equal(drive(guard,11).applied,true)
 assert.equal(drive(guard,12,{...clear,patch:null}).applied,false)
 for(let i=13;i<=16;i++)assert.equal(drive(guard,i).applied,i===16)
 assert.equal(drive(guard,17,clear,0,model,'right').applied,false)
 assert.throws(()=>drive(guard,17))
 assert.throws(()=>drive(guard,19))
})
test('short dropouts and braking cannot refresh the 30 request budget',()=>{
 const guard=guardedPreview(2.294)
 let count=0
 for(let i=0;i<170;i++){
  const raw={...model,brake:i%9===8?.005:0}
  const a=drive(guard,i,clear,0,raw)
  assert.ok(a.brake>=raw.brake&&!(a.brake&&a.throttle))
  if(a.applied)count++
 }
 assert.equal(count,30)
 assert.equal(drive(guard,170).reason,'limit')
 assert.equal(drive(guard,171,clear,2.5).used,0)
})
test('never add torque to a stationary red approach, even if the original signal brake is inactive',()=>{
 const guard=guardedPreview(2.294)
 const red={...clear,signal:{color:'red',heads:[441,158,521,160],line:7}}
 for(let i=0;i<50;i++){
  const a=drive(guard,i,i<2?red:clear)
  assert.equal(a.throttle,0)
  assert.equal(a.red,true)
  assert.equal(a.trace.state.active,false)
 }
})
test('camera brake retains the stop through lost signals and unrelated green pairs',()=>{
 const guard=guardedPreview(2.294)
 const red={...clear,signal:{color:'red',heads:[441,158,521,160],line:6}}
 drive(guard,0,red,2)
 const b=drive(guard,1,red,2)
 assert.equal(b.trace.state.active,true)
 assert.ok(b.brake>0)
 for(let i=2;i<23;i++){
  const a=drive(guard,i,i<15?clear:{...clear,signal:{color:'green',line:null,heads:[331,175,411,177]}})
  assert.equal(a.reason,'signal')
  assert.ok(a.throttle===0&&a.brake>0)
 }
 for(let i=23;i<26;i++){
  const a=drive(guard,i,{...clear,signal:{color:'green',line:null,heads:[441,175,521,177]}})
  assert.equal(a.trace.state.active,i!==25)
  assert.equal(a.throttle,0)
 }
})
test('baseline mode suppresses added throttle and preserves stock pedals on an unlit road',()=>{
 const guard=guardedPreview(2.294,false)
 for(let i=0;i<20;i++){
  const a=drive(guard,i,clear,0,{...model,throttle:.03})
  assert.equal(a.throttle,.03)
  assert.equal(a.brake,0)
 }
})
