// TanitRLGym: engine, driver place, shipped policies, page. The robot physics runs here exactly as in the browser (WebAssembly).
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync,statSync} from 'node:fs'
import {engine,readPolicy,writePolicy,weightNames,OBS,ACT,DT,paramCount} from '../src/gym-core.js'
import model from '../public/gym-model.js'
const file=p=>readFileSync(new URL('../'+p,import.meta.url)),buf=p=>{const b=file(p);return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}
const module=await WebAssembly.compile(buf('public/gym-engine-base.wasm')),robot=buf('public/gym-g1.bin'),drives=buf('public/gym-drives.bin')
const make=()=>engine(module,robot,drives)
const goals=['full drive','steering','pedals','smooth','strong wheel']
// The policy drives, without exploration noise, a list of [drive, start second]. Returns the mean errors after the first two seconds.
async function run(policy,list,{secs=18,ffb=2,noise=0}={}){
 const e=await make(),{x}=e,p=readPolicy(buf(policy)),W=x.tg_width(),blocks=Math.ceil(list.length/W),n=blocks*W;x.tg_show_init(e.model,e.traces,blocks,p.h1,p.h2,3)
 e.f32(x.tg_show_weights(),weightNames.length).set(e.f32(x.tg_goal(p.goal),weightNames.length));e.f32(x.tg_show_weights(),weightNames.length)[weightNames.indexOf('noise')]=noise
 e.f32(x.tg_show_params(),p.params.length).set(p.params);e.f32(x.tg_show_mean(),OBS).set(p.mean);e.f32(x.tg_show_scale(),OBS).set(p.scale)
 for(let i=0;i<n;i++){const [k,t]=list[i%list.length];x.tg_show_set(i,k,t,1,ffb)}
 const sum=[0,0,0];let lost=0,m=0;for(let s=0;s<secs*50;s++){x.tg_show_step(0,0);const q=e.f32(x.tg_info(),n*16);for(let i=0;i<list.length;i++){if(q[i*16+13]<0)lost++;if(s<100)continue;m++;for(let k=0;k<3;k++)sum[k]+=(q[i*16+k]-q[i*16+3+k])**2}}
 const r=sum.map(v=>Math.sqrt(v/m));return {steer:r[0]*180/Math.PI,throttle:r[1],brake:r[2],lost}
}
test('the engine carries the official robot: 44 bodies, 43 motors, 34.4 kg with the hands',async()=>{
 assert.equal(model.nb,44);assert.equal(model.bodies.length,44);assert.equal(ACT,43);assert.equal(OBS,159);assert.equal(DT,.02)
 const e=await make();assert.ok(e.bytes()>0);assert.ok(file('public/gym-engine.wasm').length<120e3,'the whole engine stays below 120 kB')
 const b=file('public/gym-g1.bin'),v=new DataView(b.buffer,b.byteOffset,b.byteLength),ni=v.getInt32(4,true),nb=v.getInt32(12,true);let kg=0;for(let i=0;i<nb;i++)kg+=v.getFloat32(12+4*ni+48*nb+4*i,true);assert.ok(Math.abs(kg-34.394)<.01,'mass of the robot: '+kg)
})
test('sole and pedal plate are parallel and no gap is left for the toes',()=>{
 assert.ok(robot.byteLength<9000,'robot model below 9 kB')
 // foot angle 56 degrees above the floor, plate 90-56 = 34 degrees from the vertical
 assert.ok(Math.abs(model.faceTilt*180/Math.PI-34)<.01,'plate leans away from the driver like the sole');assert.ok(model.faceHalf[2]>.08)
 const low=model.pivot[2]+model.face[2]-model.faceHalf[2]*Math.cos(model.faceTilt)-model.heelZ;assert.ok(low>.005&&low<.024,'gap under the plate '+(low*1000).toFixed(0)+' mm is smaller than the toes (24 mm)')
})
test('the same seed gives exactly the same training',async()=>{
 const go=async()=>{const e=await make(),{x}=e;x.tg_init(e.model,e.traces,4,24,32,32,7,0);let a;for(let i=0;i<3;i++)a=[...e.f64(x.tg_collect(),16)];return a}
 assert.deepEqual(await go(),await go())
})
test('policy files are read, written and refused when damaged',()=>{
 const b=buf('public/gym-policy-0.bin'),p=readPolicy(b);assert.equal(p.params.length,paramCount(p.h1,p.h2));assert.ok(p.steps>1e7)
 assert.deepEqual(new Uint8Array(writePolicy(p)),new Uint8Array(b))
 assert.throws(()=>readPolicy(b.slice(0,1000)),/damaged/);assert.throws(()=>readPolicy(new ArrayBuffer(8)),/not a TanitGym/)
 const c=b.slice(0);new DataView(c).setFloat32(4000,NaN,true);assert.throws(()=>readPolicy(c),/damaged/)
 const d=b.slice(0);new DataView(d).setInt32(8,12,true);assert.throws(()=>readPolicy(d),/another robot/)
})
for(const [i,name] of goals.entries())test('shipped policy "'+name+'" belongs to its goal and fits the hall',()=>{
 const p=readPolicy(buf(`public/gym-policy-${i}.bin`));assert.equal(p.goal,i);assert.deepEqual([p.h1,p.h2],[128,128])
})
// Drives behind number 'train' were never used in the training. Several starts in each.
const unseen=[...Array(drives.byteLength?new DataView(drives).getInt32(4,true)-model.train:0)].flatMap((_,k)=>[0,14,28,40].map(t=>[model.train+k,t]))
test('the robot follows drives it has never seen: wheel within 1 degree, pedals within 6 %, no lost wheel',async()=>{
 const r=await run('public/gym-policy-0.bin',unseen);console.log('unseen drives',r);assert.equal(r.lost,0);assert.ok(r.steer<1,'steering '+r.steer);assert.ok(r.throttle<.06,'throttle '+r.throttle);assert.ok(r.brake<.06,'brake '+r.brake)
})
test('strong force feedback (8 N m per rad) is held by the policy made for it',async()=>{
 const r=await run('public/gym-policy-4.bin',unseen,{ffb:8});console.log('strong wheel',r);assert.equal(r.lost,0);assert.ok(r.steer<1.5,'steering '+r.steer)
})
test('an untrained robot fails at the same task',async()=>{
 const r=await run('public/gym-policy-0-beginner.bin',unseen);console.log('first tries',r);assert.ok(r.steer>8||r.lost>0)
})
test('page, films and pictures of the hall are complete',()=>{
 for(const f of ['gym.html','src/gym.css','public/gym-g1.glb','public/gym-place.glb','public/gym-shadow.png',...Array.from({length:8},(_,i)=>`public/gym-drive${i}.webm`)])assert.ok(existsSync(new URL('../'+f,import.meta.url)),f)
 const total=[...Array(8)].reduce((a,_,i)=>a+statSync(new URL(`../public/gym-drive${i}.webm`,import.meta.url)).size,0);assert.ok(total<40e6,'films below 40 MB')
 const html=file('gym.html').toString();assert.doesNotMatch(html,/https?:\/\/(?!127|localhost|www\.w3)/,'nothing is loaded from the internet')
 assert.match(file('index.html').toString(),/id="gymLaunch"/)
})
