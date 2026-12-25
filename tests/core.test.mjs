import test from 'node:test'
import assert from 'node:assert/strict'
import {createSim,step,pilot,length,at,delta,project,wrap,crosses,signal,zones,navigation,DT,overlaps,sideSignal} from '../src/sim.js'
import {camera,calibrate,due,refeRig,observation,Controller,validateControl,Recording,unpack} from '../src/data.js'
test('route loop and nearest station continuity',()=>{
 for(let s=0;s<length;s+=1.5){
  const p=at(s,1.8),q=project(p,s-1)
  assert.ok(Math.abs(delta(s,q.s))<.03)
  assert.ok(Math.abs(q.d-1.8)<.03)
  assert.ok(Math.abs(wrap(p.h-at(s+1).h))<.11)
 }
})
test('keyboard dynamics, gear, collision impulse, deterministic seed',()=>{
 let a=createSim(0,{density:0}),b=createSim(0,{density:0})
 for(let i=0;i<100;i++)for(let s of [a,b])step(s,{throttle:1,brake:0,steer:0})
 assert.deepEqual(a,b);assert.ok(a.ego.v>6)
 for(let i=0;i<60;i++)step(a,{throttle:0,brake:1,steer:0})
 assert.equal(a.ego.v,0);step(a,{throttle:1,brake:0,steer:0,reverse:true});assert.ok(a.ego.v<0)
 for(let i=0;i<220&&!b.contact;i++){
  const prior=b.ego.v
  step(b,{throttle:1,brake:0,steer:.22})
  if(b.contact)assert.equal(b.ego.acc,-prior/DT)
 }
 assert.ok(b.contact)
})
test('pilot completes a lap, traffic holds stop lines and merges',()=>{
 const s=createSim();let red=0,overlap=0,ped=0
 for(let i=0;i<60*450;i++){
  step(s,pilot(s))
  for(let c of s.cars){
   if(s.cars.some(a=>a.id>c.id&&(c.cross||a.cross||c.orbit!=null||a.orbit!=null?overlaps(c,a):Math.abs(a.d-c.d)<1.9&&Math.abs(delta(a.s,c.s))<4.4)))overlap++
   if(s.people.some(a=>c.cross?overlaps(c,a):Math.abs(a.d-c.d)<1.15&&Math.abs(delta(a.s,c.s))<2.35))ped++
   if(c.cross){
    if(c.x*c.dir> -15&&c.x*c.dir-c.v*DT<=-15&&sideSignal(c.cross,s.time)==='red')red++
    continue
   }
   for(const x of crosses){
    const d=delta(x,c.s)*c.dir-12.69
    if(d<0&&d+c.v/60>=0&&signal(x,s.time)==='red')red++
   }
  }
 }
 console.log({meters:s.meters,contacts:s.contacts,red,overlap,ped})
 assert.ok(s.meters>length);assert.deepEqual([s.contacts,red,overlap,ped],[0,0,0,0])
})
test('traffic brakes behind stationary ego',()=>{
 const s=createSim(0,{density:5})
 for(let i=0;i<600;i++)step(s,{throttle:0,steer:0,brake:1})
 const c=s.cars.find(c=>c.id===4)
 assert.ok(c.v<.5&&delta(c.s,s.ego.s)<-4.5)
})
test('rig timing, pinhole and no ground truth in model packet',()=>{
 for(let hz=1;hz<=60;hz++){
  let n=0
  for(let i=0;i<600;i++)if(due(i,hz))n++
  assert.equal(n,hz*10)
 }
 const c=camera();c.fov=90;assert.ok(Math.abs(calibrate(c).K[0][0]-480)<1e-8)
 const packet=observation(createSim(),{},refeRig())
 assert.deepEqual(Object.keys(packet).sort(),['cameras','ego','navigation','protocol','t_us','tick'])
 assert.equal(packet.cameras.length,6);assert.equal(packet.navigation.one_hot.length,4)
 assert.deepEqual(Object.keys(packet.ego),['vx','vy','ax','ay','yaw_rate'])
})
test('closed loop rejects malformed, mismatched and stale responses',()=>{
 const c=new Controller(),ok={steer:0,brake:0,throttle:1,tick:16}
 assert.throws(()=>validateControl(ok,15));assert.throws(()=>validateControl({...ok,steer:NaN},16))
 assert.throws(()=>validateControl({...ok,throttle:1.5},16))
 c.last={tick:16,control:validateControl(ok,16),sent:performance.now()}
 assert.equal(c.get(17).throttle,1);assert.equal(c.get(41).brake,1)
 c.clear();assert.equal(c.get(16).brake,1)
})
test('archive round trip, manifest, truncated ZIP rejection',async()=>{
 const s=createSim(),r=new Recording(s,[camera()],'Manual',[])
 r.push(s,{},null,{front:'data:image/jpeg;base64,AQID'})
 const blob=await r.zip('test'),{meta,files}=await unpack(blob)
 assert.deepEqual(meta.frames[0].nav,{...navigation(0),lanes:{lanes:2,current:1,target:null,turn:false,reason:'Through lanes',text:'Either lane'}})
 assert.deepEqual([...files[meta.frames[0].paths.front]],[1,2,3])
 await assert.rejects(unpack(blob.slice(0,blob.size-64)))
})
