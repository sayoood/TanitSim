// Geometry-only test. Drive the real component finder with projected lamp
// discs on a dark background. Use ideal stripe range to isolate association.
import {calibratedRig} from '../src/calibrated.js'
import {calibrate} from '../src/data.js'
import {detector,brakeStep,signalVersion} from '../src/signal-assist.js'
import {cameraTransform,pixel} from '../src/projection.js'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const cam=calibrate(calibratedRig()[0]),read=detector(cam),front=2.464
const image=new Uint8ClampedArray(cam.width*cam.height*4)
function observe(z,color,side=0){
 image.fill(0)
 const tf=cameraTransform({x:1.85,h:0,z},cam)
 for(const x of [1.85,5.55]){
  const xyz=tf(x,color==='red'?6.059:5.183,-26.006)
  const [u,v]=pixel(cam,xyz),rad=.164*cam.K[0][0]/xyz[2]
  for(let i=-9;i<=9;i++)for(let j=-9;j<=9;j++){
   const a=Math.floor(u)+i,b=Math.floor(v)+j
   if(Math.hypot(a+.5-u,b+.5-v)<=rad)
    image[4*(b*cam.width+a+side)+(color==='red'?0:1)]=240
  }
 }
 const obs=read(image)
 if(obs.color==='red')obs.line=z
 return obs
}
const trials=[]
for(const v of [4,6,8,10,12,14])for(let misses=0;misses<=5;misses++){
 const init=Math.min(27,front+3.5+.15*v+v*v/5.6)
 const raw={steer:0,brake:0,throttle:.25}
 let p=null,speed=v,z=init,peak=0
 const actions=[]
 function update(obs){
  const step=brakeStep(p,obs,speed,front,raw)
  p=step.trace.state
  actions.push(step.trace.action)
  peak=Math.max(peak,step.applied.brake)
  for(let n=0;n<6;n++){
   speed=Math.max(0,speed+(step.applied.throttle*4.3-step.applied.brake*9.5-.13-.00115*speed**2)/60)
   z-=speed/60
  }
 }
 update(observe(z,'red'))
 update(observe(z,'red'))
 assert.ok(p.active)
 for(let i=0;i<misses;i++)update({color:'unknown',line:null,heads:null})
 const green=observe(z,'green')
 let shifted=p
 for(let i=0;i<3;i++){
  const other=brakeStep(shifted,observe(z,'green',-75),speed,front,raw)
  shifted=other.trace.state
  assert.ok(shifted.active)
 }
 for(let i=0;i<3;i++)update(observe(z,'green'))
 trials.push({v,misses,init,peak,green:green.heads,actions,release:actions.at(-1)==='release',shiftedHeld:shifted.active})
}
const count=trials.filter(t=>t.release).length
console.log('Released on original green',count,'of',trials.length,'Held on displaced lamps',trials.filter(t=>t.shiftedHeld).length)
console.log('Missed',trials.filter(t=>!t.release).map(t=>[t.v,t.misses]))
await writeFile('evidence/signal57-occlusion.json',JSON.stringify({version:signalVersion,count,trials},null,2))
assert.equal(count,trials.length)
