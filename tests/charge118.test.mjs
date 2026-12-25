// Hall 3, the integration hall: charging in the physics, one policy for the whole mission, new skills that leave the old ones alone. The physics runs here exactly as in the browser (WebAssembly).
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import * as C from '../src/rig-core.js'
import {layout,DIMS,PLATE} from '../src/charge-layout.js'
const file=p=>readFileSync(new URL('../'+p,import.meta.url)),buf=p=>{const b=file(p);return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}
const module=await WebAssembly.compile(buf('public/charge-engine-base.wasm')),parts={model:buf('public/charge-model.bin'),plans:buf('public/rig-plans.bin'),drives:buf('public/gym-drives.bin'),service:[buf('public/charge-plans-2.bin'),buf('public/charge-plans-3.bin')]}
async function hall(p,starts,drive=.35){
 const e=await C.engine(module,parts),{x}=e;x.tg_service(e.model,...e.service,.5,.5);e.columns(p.cols);const W=x.tg_width(),blocks=Math.ceil(starts.length/W);x.tg_show_init(e.model,e.plans,e.drives,blocks,p.h1,p.h2,5,drive);const a=C.actor(p);e.f32(x.tg_show_params(),a.length).set(a);e.f32(x.tg_show_mean(),C.ALL).set(p.mean);e.f32(x.tg_show_scale(),C.ALL).set(p.scale)
 starts.forEach(([d,k,t],i)=>x.tg_show_set(i,d,k,t));return {x,e,step:(n=1)=>{for(let i=0;i<n;i++)x.tg_show_step(0)},info:i=>e.f32(x.tg_info(),(i+1)*C.INFO).slice(i*C.INFO,(i+1)*C.INFO),pose:()=>e.f32(x.tg_pose(),starts.length*3*8).slice()}
}
const first=await C.engine(module,parts),trip=C.readPolicy(buf('public/rig-policy-3.bin')),twelve=d=>Array.from({length:12},(_,k)=>[d,k,0]),sum=(h,n,k)=>Array.from({length:n},(_,i)=>h.info(i)[k]).reduce((a,b)=>a+b,0)
test('engine of the integration hall: sizes, own memory only, small file',()=>{assert.deepEqual([0,1,2,5].map(k=>first.x.tg_size(k)),[270,280,31,44]);assert.equal(first.x.tg_size(4),C.weightNames.length);assert.ok(file('public/charge-engine.wasm').length<175e3)})
test('a policy of hall 2 works here unchanged: its new inputs have weight 0',()=>{assert.equal(trip.mean.length,280);for(let j=0;j<trip.h1;j++)for(let i=238;i<270;i++)assert.equal(trip.params[j*270+i],0)})
test('a new skill adds nodes and leaves every older weight as it is',()=>{
 const g=C.growPolicy(trip,128,96,C.SERVICE);assert.deepEqual(g.cols,{at1:[256,384],at2:[192,288],gate:[C.SERVICE]});for(let j=0;j<trip.h1;j+=17)for(let i=0;i<270;i+=7)assert.equal(g.params[j*270+i],trip.params[j*270+i])
 const w=C.readPolicy(C.writePolicy(g));assert.deepEqual(w.cols,g.cols);assert.deepEqual([...w.params.slice(0,99)],[...g.params.slice(0,99)]);const two=C.growPolicy(g,32,32,C.FINISH);assert.deepEqual(two.cols.gate,[C.SERVICE,C.FINISH]);const b=C.writePolicy(g);assert.throws(()=>C.readPolicy(b.slice(0,b.byteLength-4)),/damaged/)
})
test('old skills with new nodes: the same movement, digit for digit',async()=>{
 const run=async p=>{const h=await hall(p,[...twelve(1).slice(0,4),...[0,1,2,3].map(k=>[-1,k,18]),...[0,1,2,3].map(k=>[0,k,0])]);h.step(400);return [...Array(12)].flatMap((_,i)=>[...h.info(i)])};assert.deepEqual(await run(C.growPolicy(trip,128,96,C.SERVICE)),await run(trip))
})
test('the plug rests in its holder, and the flap stays shut, when nobody touches them',async()=>{const h=await hall(trip,twelve(2));h.step();const s=h.info(0)[27];h.step(20);const a=h.info(0).slice(25,28);assert.ok(s-a[2]>-.001&&s-a[2]<.009,'its weight takes up the play of the holder, not more');h.step(60);for(let i=0;i<12;i++){const q=h.info(i);if(q[6]!==2||q[13])continue;assert.equal(q[32],1);assert.ok(q[24]<.01);assert.ok(Math.hypot(q[25]-a[0],q[26]-a[1],q[27]-a[2])<.002)}})
test('steps of the mission have names and grow without a gap',()=>{let m=-1;const q=new Float32Array(44);for(const [d,p,s] of [[1,0,.2],[1,.9,.2],[0,.5,.2],[-1,1,.2],[-1,.1,.2],[2,0,.2],[2,.99,.2],[3,.01,.2],[3,.01,.9],[3,.5,1],[3,.99,1]]){q[6]=d;q[5]=p;q[35]=s;const v=C.missionOf(q);assert.ok(v>=m&&v<6,`${d} ${p}`);m=v;assert.ok(C.doing(q).length>4)}for(const l of C.service)l.forEach(([t],i)=>assert.ok(i===0||t>l[i-1][0]))})
test('places of the hall do not overlap, with room for flap, cable and station',()=>{for(const n of [4,48,96,240]){const {st}=layout(n);assert.equal(st.length,n);for(const a of st)for(const b of st)if(a.i<b.i)assert.ok(Math.abs(a.x-b.x)>=PLATE.w||Math.abs(a.z-b.z)>=PLATE.d)}assert.ok(DIMS.PX>PLATE.w&&DIMS.PZ>PLATE.d)})
if(existsSync(new URL('../public/charge-policy-2.bin',import.meta.url))){
 const one=C.readPolicy(buf('public/charge-policy-1.bin')),two=C.readPolicy(buf('public/charge-policy-2.bin'))
 test('the skills were added one after the other: older weights are the same in all three policies',()=>{for(const [a,b] of [[trip,one],[one,two]]){let same=true;for(let j=0;j<a.h1;j++)for(let i=0;i<270;i++)same&&=a.params[j*270+i]===b.params[j*270+i];assert.ok(same)}assert.deepEqual(two.cols.gate,[C.SERVICE,C.FINISH])})
 test('plug in: flap open, plug in the car, locked, battery fills',async()=>{const h=await hall(two,twelve(2));h.step(1500);console.log('plugged in',sum(h,12,41),'of 12, falls',sum(h,12,23));assert.ok(sum(h,12,41)>=10)})
 test('finish: stop, pull out, put back, shut the flap',async()=>{const h=await hall(two,twelve(3));h.step(2300);console.log('finished',sum(h,12,42),'of 12, falls',sum(h,12,23));assert.ok(sum(h,12,42)>=10)})
 test('one policy does the whole mission',async()=>{const h=await hall(two,twelve(1));h.step(50*170);console.log('in',sum(h,12,20),'out',sum(h,12,21),'plugged in',sum(h,12,41),'finished',sum(h,12,42),'falls',sum(h,12,23));assert.ok(sum(h,12,42)>=9)})
}
