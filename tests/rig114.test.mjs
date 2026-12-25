// TanitRLGym halls 2 and 3: engine, door, shipped policies, library, page. The physics runs here exactly as in the browser (WebAssembly).
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {engine,readPolicy,writePolicy,actor,paramCount,algorithms,weightNames,stages,stageOf,LENGTH,OBS,ALL,ACT,NS,INFO,DT} from '../src/rig-core.js'
import {library,trained} from '../src/rig-log.js'
import {layout,PLATE,PX,PZ} from '../src/rig-layout.js'
import model from '../public/rig-model.js'
const file=p=>readFileSync(new URL('../'+p,import.meta.url)),buf=p=>{const b=file(p);return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}
const module=await WebAssembly.compile(buf('public/rig-engine-base.wasm')),parts={model:buf('public/rig-model.bin'),plans:buf('public/rig-plans.bin'),drives:buf('public/gym-drives.bin')},make=()=>engine(module,parts)
// robots in the hall mode: starts [direction, plan, second], returns the engine and a function that gives the numbers of robot i
async function hall(policy,starts,{drive=0}={}){
 const e=await make(),{x}=e,p=readPolicy(buf(policy)),W=x.tg_width(),blocks=Math.ceil(starts.length/W);x.tg_show_init(e.model,e.plans,drive?e.drives:0,blocks,p.h1,p.h2,5,drive);const a=actor(p);e.f32(x.tg_show_params(),a.length).set(a);e.f32(x.tg_show_mean(),ALL).set(p.mean);e.f32(x.tg_show_scale(),ALL).set(p.scale)
 starts.forEach(([d,k,t],i)=>x.tg_show_set(i,d,k,t));return {x,step:(n=1,explore=0)=>{for(let i=0;i<n;i++)x.tg_show_step(explore)},info:i=>e.f32(x.tg_info(),(i+1)*INFO).slice(i*INFO,(i+1)*INFO)}
}
const twelve=d=>Array.from({length:12},(_,k)=>[d,k,d>0?0:LENGTH])
test('engine: sizes, small file, own memory only',async()=>{
 const {x}=await make();assert.deepEqual([0,1,2,3,4,5].map(k=>x.tg_size(k)),[OBS,ALL,ACT,NS,weightNames.length,INFO]);assert.ok(file('public/rig-engine.wasm').length<130e3,'engine below 130 kB');assert.equal(DT,.02)
})
test('the same seed gives exactly the same training',async()=>{
 const go=async()=>{const e=await make(),{x}=e;x.tg_init(e.model,e.plans,e.drives,4,24,32,32,32,32,7,0,.3);let a;for(let i=0;i<3;i++)a=[...e.f64(x.tg_collect(),NS+4)];return a};assert.deepEqual(await go(),await go())
})
test('door: it stays locked without a hand, a robot opens it by pulling, and it is locked again at the end',async()=>{
 const h=await hall('public/rig-policy-2.bin',[[1,0,0]]);h.step(40);assert.equal(h.info(0)[12],1,'locked while the robot walks');let most=0,open=false;for(let i=0;i<22*50&&!h.info(0)[20];i++){h.step();const q=h.info(0);most=Math.max(most,q[3]);open||=q[12]===0}assert.ok(open,'latch opened');assert.ok(most>.85&&most<1.25,'opened to '+(most*57.3).toFixed(0)+' degrees');const q=h.info(0);assert.equal(q[20],1,'one time in');assert.equal(q[12],1,'locked');assert.ok(Math.abs(q[3])<.01);assert.ok(q[11]>100,'sits on the seat')
})
// since 0.115 the plan waits until a hand is at its place: in after 21.9 s, out after 24.2 s, whole trip after 68.3 s (0.114: 19.0, 21.2 and 62.4 s)
test('trained policy: gets in and out with all 12 motion plans, at most one robot fails',async()=>{
 for(const [d,name,k] of [[1,'in',20],[-1,'out',21]]){const h=await hall('public/rig-policy-2.bin',twelve(d));h.step(27*50);const ok=twelve(d).filter((_,i)=>h.info(i)[k]>0).length;console.log('gets '+name+': '+ok+' of 12');assert.ok(ok>=11,name+' '+ok)}
})
test('first tries fall, the trained robot does not',async()=>{
 const falls=async p=>{const h=await hall(p,twelve(1));h.step(12*50);return twelve(1).reduce((a,_,i)=>a+h.info(i)[23],0)},a=await falls('public/rig-policy-2-beginner.bin'),b=await falls('public/rig-policy-2.bin');console.log('falls',a,b);assert.ok(a>=6,'beginner '+a);assert.ok(b<=1,'trained '+b)
})
// a trip only counts when the robot really steered: until 0.115 a robot that only held the wheel passed
test('hall 3: one network gets in, drives and gets out again',async()=>{
 const h=await hall('public/rig-policy-3.bin',twelve(1),{drive:.3});let err=0,n=0;const e=new Float64Array(12),m=new Float64Array(12);for(let s=0;s<72*50;s++){h.step();for(let i=0;i<12;i++){const q=h.info(i);if(Math.abs(q[6])<.5&&q[13]<.5&&q[19]>1){const d=(q[0]-q[16])**2;err+=d;n++;e[i]+=d;m[i]++}}}
 const all=twelve(1).filter((_,i)=>{const q=h.info(i);return q[20]>0&&q[21]>0&&q[22]>0&&m[i]>100&&57.3*Math.sqrt(e[i]/m[i])<5}).length,deg=57.3*Math.sqrt(err/n);console.log('whole trip',all,'of 12, steering error',deg.toFixed(1));assert.ok(all>=9,'whole trip '+all);assert.ok(deg<3,'steering '+deg)
})
test('hall 3: a robot that never learned to drive does not pass the trip',async()=>{
 const h=await hall('public/rig-policy-2.bin',twelve(1),{drive:.3});let err=0,n=0;for(let s=0;s<44*50;s++){h.step();for(let i=0;i<12;i++){const q=h.info(i);if(Math.abs(q[6])<.5&&q[13]<.5&&q[19]>1){err+=(q[0]-q[16])**2;n++}}}const deg=57.3*Math.sqrt(err/n);console.log('door expert at the wheel: steering error',deg.toFixed(0),'degrees');assert.ok(n>1000&&deg>10,'steering '+deg)
})
test('policy files are read, written and refused when damaged',()=>{
 const b=buf('public/rig-policy-2.bin'),p=readPolicy(b);assert.equal(p.params.length,paramCount(p.h1,p.h2,p.c1,p.c2));assert.deepEqual(new Uint8Array(writePolicy(p)),new Uint8Array(b));assert.throws(()=>readPolicy(b.slice(0,1000)),/damaged/);assert.throws(()=>readPolicy(new ArrayBuffer(8)),/not a policy/);const c=b.slice(0);new DataView(c).setFloat32(4000,NaN,true);assert.throws(()=>readPolicy(c),/damaged/);const d=b.slice(0);new DataView(d).setInt32(8,12,true);assert.throws(()=>readPolicy(d),/another robot/)
})
test('distillation: a small network comes closer to its teacher in every round',async()=>{
 const e=await make(),{x}=e,t=readPolicy(buf('public/rig-policy-2.bin')),np=x.tg_init(e.model,e.plans,e.drives,16,24,48,32,32,32,3,0,0),a=actor(t),k=a.length-ACT,q=x.tg_teacher(t.h1,t.h2);e.f32(q,k).set(a.subarray(0,k));e.f32(q+4*k,ALL).set(t.mean);e.f32(q+4*(k+ALL),ALL).set(t.scale);e.f32(x.tg_mean(),ALL).set(t.mean);e.f32(x.tg_scale(),ALL).set(t.scale);x.tg_algorithm(0,-1);x.tg_adam_init(np)
 const off=[];for(let i=0;i<12;i++){x.tg_collect();x.tg_shuffle();let s=0;for(let m=0;m<4;m++){s+=e.f64(x.tg_gradient(m,4,0,1,16*x.tg_width()*24/4),4)[3];x.tg_adam(x.tg_params(),x.tg_grad(),2e-3,48,32)}off.push(Math.sqrt(s/(16*x.tg_width()*24*ACT)))}
 console.log('distance to the teacher',off[0].toFixed(3),'->',off.at(-1).toFixed(3));assert.ok(off.at(-1)<off[0]*.75)
})
test('every learning method changes the policy and keeps all numbers finite',async()=>{
 for(const k of [0,1,2,3]){const e=await make(),{x}=e,np=x.tg_init(e.model,e.plans,e.drives,8,24,32,32,32,32,3,0,.2);x.tg_algorithm(k,0);x.tg_adam_init(np);const before=e.f32(x.tg_params(),np).slice();for(let i=0;i<3;i++){const st=[...e.f64(x.tg_collect(),NS+7)],n=8*x.tg_width()*24,am=st[NS+5]/n,asd=1/Math.sqrt(st[NS+6]/n-am*am+1e-8);x.tg_shuffle();for(let m=0;m<2;m++){x.tg_gradient(m,2,am,asd,n/2);x.tg_adam(x.tg_params(),x.tg_grad(),5e-4,32,32)}}const after=e.f32(x.tg_params(),np);assert.ok(after.every(Number.isFinite),algorithms[k]);assert.ok(after.some((v,i)=>Math.abs(v-before[i])>1e-4),algorithms[k])}
})
test('library: every model has a readable file, a method and honest numbers',()=>{
 assert.ok(library.length>=12);assert.ok(new Set(library.map(m=>m.algorithm)).size>=5,'at least five methods');assert.equal(new Set(library.map(m=>m.file)).size,library.length);for(const m of library){assert.ok(existsSync(new URL('../public/'+m.file,import.meta.url)),m.file);if(m.hall===1)continue;const p=readPolicy(buf('public/'+m.file));assert.equal(algorithms[p.algorithm],m.algorithm,m.name);for(const k of ['enter','leave','chain'])assert.ok(m[k]===null||m[k]>=0&&m[k]<=100,m.name)}
 for(const k of [2,3]){const t=trained[k];assert.ok(t.steps>1e8&&t.curve.length>8);assert.ok(Math.abs(t.speed-t.steps/t.seconds)<t.speed*.02)}
 // what people read on the cards: whole sentences, no values that were lost on the way
 for(const m of library)for(const k of ['name','note','algorithm','net','time','practice','size']){assert.equal(typeof m[k],'string',m.name+' '+k);assert.doesNotMatch(m[k],/\[object|undefined|NaN|null/,m.name+' '+k)}
 for(const m of library)assert.match(m.note,/^[A-Z].*\.$/,m.name)
})
test('stages of the task are complete and the places do not overlap',()=>{
 assert.equal(stages[0][0],0);assert.equal(stages.at(-1)[1],LENGTH);stages.forEach((s,i)=>{if(i)assert.equal(s[0],stages[i-1][1]);assert.equal(s.length,4)});assert.equal(stageOf(0),0);assert.equal(stageOf(1),stages.length-1);assert.ok(PLATE.w<PX&&PLATE.d<PZ);for(const n of [4,12,48,144,240]){const L=layout(n);assert.equal(L.st.length,n);for(let i=0;i<n;i++)for(let j=0;j<i;j++)assert.ok(Math.abs(L.st[i].x-L.st[j].x)>PX-.01||Math.abs(L.st[i].z-L.st[j].z)>PZ-.01)}
 assert.equal(model.bodies.length,44);assert.equal(model.hinge.length>=2,true)
})
test('page: complete, linked with the other halls, nothing from the internet',()=>{
 for(const f of ['rig.html','src/rig.css','public/gym-rig.glb','public/gym-rig-shadow.png','public/gym-g1.glb'])assert.ok(existsSync(new URL('../'+f,import.meta.url)),f);const html=file('rig.html').toString();assert.doesNotMatch(html,/https?:\/\/(?!127|localhost|www\.w3)/);const ids=new Set([...html.matchAll(/id="([\w-]+)"/g)].map(m=>m[1]));for(const m of file('src/rig-main.js').toString().matchAll(/\$\('([\w-]+)'\)/g))assert.ok(ids.has(m[1])||m[1].endsWith('-'),'missing element '+m[1]);assert.match(file('gym.html').toString(),/rig\.html\?hall=2[\s\S]*rig\.html\?hall=3/);assert.match(file('server.mjs').toString(),/rig\\\.html/);assert.ok(file('public/gym-rig.glb').length<6e6,'car below 6 MB')
})
