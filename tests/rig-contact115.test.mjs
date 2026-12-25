// Halls 2 and 3, what a person sees: hands on the wheel, hands on the handles, a calm body. Until build 0.114 only the angle of the wheel was tested,
// and the right hand hung in the air beside the rim without any test noticing it (docs/iteration-115.md).
import test from 'node:test'
import assert from 'node:assert/strict'
import {measure,quantile,rms} from '../gym/tools/rig-contact.mjs'
import {INFO} from '../src/rig-core.js'
// wait: longest time in which the door of a robot was shut but not locked while the robot pulled at it; push: largest force of a hand in the first half second
const wait=new Float64Array(24);let most=0,push=0
const locks=(s,B,F,n)=>{for(let i=0;i<n;i++){const q=F.subarray(i*INFO,(i+1)*INFO);if(q[6]>0&&q[5]>.85&&q[3]<.004&&q[12]<.5)most=Math.max(most,wait[i]+=.02);else wait[i]=0}},begin=(s,B,F,n)=>{if(s<25)for(let i=0;i<n;i++)push=Math.max(push,F[i*INFO+8],F[i*INFO+9])}
const trip=await measure({robots:24,seconds:62}),door=await measure({robots:24,seconds:24,hall:2,policy:'public/rig-policy-2.bin',each:locks}),out=await measure({robots:24,seconds:24,hall:2,start:'leave',policy:'public/rig-policy-2.bin',each:begin})
const share=(a,f)=>100*a.filter(f).length/a.length
test('hall 3: both hands hold the rim when the drive begins',()=>{
 const n=trip.first.filter(v=>Math.max(...v)<40).length;console.log('both hands on the rim',n,'of',trip.first.length);assert.ok(trip.first.length>=20);assert.ok(n>=trip.first.length*.95,n+' of '+trip.first.length)
})
test('hall 3: both hands stay on the rim during the whole drive',()=>{
 trip.hands.forEach((a,h)=>{const m=quantile(a,.5),off=share(a,v=>v>40),name=h?'right':'left';console.log(name,'hand: median',m.toFixed(1),'mm from the core of the rim, more than 40 mm away',off.toFixed(1),'% of the time');assert.ok(m<20,name+' '+m);assert.ok(off<3,name+' '+off)})
})
test('hall 3: both hands press on the rim, they do not hover',()=>{
 trip.grip.forEach((a,h)=>{const free=share(a,v=>v<.5),name=h?'right':'left';console.log(name,'hand without contact',free.toFixed(1),'% of the time');assert.ok(free<10,name+' '+free)})
})
test('hall 2: getting out and standing up is calm',()=>{
 for(const [k,limit] of [['out: Lift the legs out',45],['out: Stand up',45]]){const v=rms(out.stage[k].tilt);console.log(k,v.toFixed(1),'degrees per second');assert.ok(v<limit,k+' '+v)}
})
test('hall 2: getting in is calm',()=>{
 for(const [k,limit] of [['in: Sit down',45],['in: Lift the legs in',40]]){const v=rms(door.stage[k].tilt);console.log(k,v.toFixed(1),'degrees per second');assert.ok(v<limit,k+' '+v)}
})
test('hall 2: the door locks when it is shut, also while the hand still pulls',()=>{console.log('longest time shut but not locked',most.toFixed(2),'s');assert.ok(most<1,most+' s')})
test('hall 2: no hand starts inside the rim',()=>{console.log('largest force of a hand at the start',push.toFixed(0),'N');assert.ok(push<400,push+' N')})
