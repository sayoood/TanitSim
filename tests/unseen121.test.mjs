import test from 'node:test'
import assert from 'node:assert/strict'
import {horizon,packBoxes,STEPS} from '../src/unseen.js'
const {sin,cos,hypot,PI,min,max,abs}=Math
const random=a=>()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}
// Truth by brute force: does a straight line from the eye to a point go through a house?
function blocked(eye,p,houses){
 for(const b of houses){
  const c=cos(b.h),s=sin(b.h),f=(x,z)=>[(x-b.x)*c+(z-b.z)*s,(x-b.x)*s-(z-b.z)*c],[ax,az]=f(eye[0],eye[2]),[bx,bz]=f(p[0],p[2])
  let t0=0,t1=1;for(const [a,d,h] of [[ax,bx-ax,b.w/2],[az,bz-az,b.l/2]]){if(abs(d)<1e-9){if(abs(a)>h){t0=2;break}}else{const u=(-h-a)/d,v=(h-a)/d;t0=max(t0,min(u,v));t1=min(t1,max(u,v))}}
  if(t0<t1&&max(eye[1]+(p[1]-eye[1])*t0,eye[1]+(p[1]-eye[1])*t1)<b.top)return true
 }
 return false
}
const town=r=>[...Array(60)].map(()=>({x:(r()-.5)*260,z:(r()-.5)*260,h:r()*PI*2,w:6+r()*16,l:6+r()*12,top:4+r()*14}))
test('whatever is hidden is behind a house at every point, tried against lines of sight',()=>{
 const r=random(5),ring=horizon();let hidden=0,asked=0
 for(let n=0;n<40;n++){
  const houses=town(r),eye=[(r()-.5)*200,1+r()*(n%4?2:18),(r()-.5)*200]
  if(!ring.look(...eye,packBoxes(houses)))continue
  for(let k=0;k<250;k++){
   const x=(r()-.5)*500,z=(r()-.5)*500,R=.3+r()*3,top=r()*5;asked++
   if(!ring.hides(x,z,R,top))continue
   hidden++
   for(let q=0;q<24;q++){const a=q/24*2*PI;for(const y of [0,top/2,top])assert.ok(blocked(eye,[x+R*cos(a),y,z+R*sin(a)],houses),`town ${n}, thing ${k}: open to the eye`)}
  }
 }
 assert.ok(hidden>1500,`too few hidden for a proof: ${hidden} of ${asked}`)
})
test('the answer does not depend on what was asked before',()=>{
 const r=random(9),A=packBoxes(town(r)),B=packBoxes(town(r)),one=horizon(),two=horizon(),ask=h=>[...Array(300)].map((_,i)=>h.hides((i*37%400)-200,(i*91%400)-200,1,2))
 one.look(3,1.5,4,A);const first=ask(one);one.look(-50,2,9,B);ask(one);one.look(3,1.5,4,A);two.look(3,1.5,4,A)
 assert.deepEqual(ask(one),first);assert.deepEqual(ask(two),first);assert.ok(first.includes(true)&&first.includes(false))
})
test('nothing is hidden without houses, next to the eye, inside a house or over the roofs',()=>{
 const ring=horizon(),wall=packBoxes([{x:0,z:-20,h:0,w:40,l:6,top:9}])
 assert.equal(ring.look(0,1.5,0,packBoxes([])),false);assert.equal(ring.hides(0,-60,1,2),false)
 assert.equal(ring.look(0,1.5,0,wall),true);assert.equal(ring.hides(0,-60,1,2),true)
 assert.equal(ring.hides(0,-10,1,2),false,'in front of the house');assert.equal(ring.hides(0,-60,1,40),false,'taller than the house')
 assert.equal(ring.hides(120,-60,1,2),false,'beside the house');assert.equal(ring.hides(0,60,1,2),false,'behind the eye');assert.equal(ring.hides(0,-2,1,1),false)
 assert.equal(ring.look(0,1.5,-20,wall),false,'eye inside the house');assert.equal(ring.look(0,30,0,wall),false,'eye over the roofs')
 assert.ok(STEPS.every((v,i)=>!i||v>STEPS[i-1]))
})
