// Hall 5: engine, files and geometry of the truck hall in Node, without a browser.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as C from '../src/truck-core.js'
import {readPolicy as readCar,actor as carActor} from '../src/look-core.js'
import * as G from '../src/truck-geometry.js'
import {fleetOf,layout} from '../src/truck-layout.js'
const file=n=>{const b=fs.readFileSync(new URL('../public/'+n,import.meta.url));return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)},module=await WebAssembly.compile(fs.readFileSync(new URL('../public/truck-engine-base.wasm',import.meta.url)))
const body=()=>C.readBody(file(fs.existsSync(new URL('../public/truck-body.bin',import.meta.url))?'truck-body.bin':'look-body.bin')),brain=()=>C.readPolicy(file(fs.existsSync(new URL('../public/truck-policy.bin',import.meta.url))?'truck-policy.bin':'look-policy.bin'))
async function hall(blocks,fleet){
 const e=await C.engine(module),x=e.x,[head,at]=C.unpack(file('truck-cabs.bin')),all=file('truck-cabs.bin'),part=([o,n])=>all.slice(at+o,at+o+n),b=body(),p=brain(),nb=x.tg_show_init(e.put(part(head.cabs[0].model)),e.put(part(head.cabs[0].plans)),blocks,b.h1,b.h2,p.h1,p.h2,7)
 for(let k=1;k<9;k++)assert.equal(x.tl_cab(e.put(part(head.cabs[k].model)),e.put(part(head.cabs[k].plans))),k);const set=(at_,v)=>e.f32(at_,v.length).set(v);set(x.tg_show_params(),C.bodyActor(b));set(x.tg_show_mean(),b.mean);set(x.tg_show_scale(),b.scale);set(x.tl_show_params(),C.actor(p));set(x.tl_show_mean(),p.mean);set(x.tl_show_scale(),p.scale);fleet.forEach((v,k)=>x.tl_vehicle(k,v));x.tl_head(0)
 return {e,x,nb,n:blocks*4,row:i=>e.f32(x.tg_info()+4*i*C.ROW,C.ROW)}
}
test('older brains fit: the new inputs have weight 0',()=>{
 const a=readCar(file('look-policy.bin')),b=C.readPolicy(file('look-policy.bin')),x=new Float32Array(C.OBS).map((_,i)=>Math.sin(i*1.7)),run=(p,w,n)=>{let r=0;const h=Array.from({length:p.h1},(_,j)=>{let s=0;for(let i=0;i<n;i++)s+=w[r+j*n+i]*(x[i]-p.mean[i])*p.scale[i];return s});return h},ha=run(a,carActor(a),227),hb=run(b,C.actor(b),C.OBS)
 for(let j=0;j<a.h1;j++)assert.ok(Math.abs(ha[j]-hb[j])<1e-4);const w=C.writePolicy(b);assert.deepEqual(C.readPolicy(w).params,b.params);assert.throws(()=>C.readPolicy(file('look-body.bin')))
})
test('nine driver places: numbers of the files are the formulas of the page',()=>{
 const [head]=C.unpack(file('truck-cabs.bin'));assert.equal(head.cabs.length,9);head.cabs.forEach((c,k)=>{const w=G.cabAt(k/8).wheel;assert.ok(Math.abs(c.lam-k/8)<1e-6&&Math.abs(c.R-w.R)<1e-4&&Math.abs(c.tilt-w.tilt)<1e-3&&Math.abs(c.centre[0]-w.x)<1e-4,k+' '+JSON.stringify(c)+JSON.stringify(w))})
 const [rig]=C.unpack(file('truck-rig.bin'));for(const s of ['van','truck']){const q=rig.info[s],a=G.cabAt(q.lam);assert.ok(Math.abs(q.W-a.W)<1e-3&&Math.abs(q.MID-a.MID)<1e-3&&Math.abs(q.LIFT-a.LIFT)<1e-3);for(const [n,m] of [['l',0],['r',1],['lw',3],['rw',4]]){const f=G.mirrorAt(m,q.lam),v=q.mirrors[n];for(let i=0;i<3;i++){assert.ok(Math.abs(v[i]-f.c[i])<.02,s+n+' centre '+v+' '+f.c);assert.ok(Math.abs(v[3+i]-f.n[i])<.01,s+n+' normal')}}}
})
test('mirrors show the road beside and behind the vehicle',()=>{
 for(const l of [.25,.5,.75,1])for(const [m,want] of [[0,169.93],[1,-172.5],[3,150.1],[4,-153]]){const d=G.reflect(m,l,G.mirrorAt(m,l).c),a=Math.atan2(d[1],d[0])*180/Math.PI;assert.ok(Math.abs(a-want)<.1,`mirror ${m} at ${l}: ${a}`)}
})
test('the whole family drives in one hall',async()=>{
 const fleet=[0,2,4,6,8,10,12,14,16],h=await hall(9,fleet),{x}=h;let bad=0;for(let t=0;t<1500;t++){x.tg_show_step(0);if(t%50===0)for(let i=0;i<h.n;i++)for(const v of h.row(i))if(!Number.isFinite(v))bad++}
 assert.equal(bad,0);let moved=0,tried=0,fell=0;for(let i=0;i<h.n;i++){const v=C.view(h.row(i));assert.equal(v.which,fleet[i>>2]);assert.equal(v.cab,G.cabOf(v.which));assert.ok(Math.abs(v.eye-G.eyeOf(v.which)[2])<1e-3);assert.equal(v.LT>0,v.which>7);if(v.v>1)moved++;tried+=v.right+v.wrong;if(v.fallen)fell++}
 assert.ok(moved>h.n*.3,'moving '+moved);assert.ok(tried>h.n*.8,'tries '+tried);assert.ok(fell<=1,'fallen '+fell)
})
test('the shipped driver drives the car, the road train and a bus it never practised with',async()=>{
 // 16 robots in each vehicle for 100 s, both networks and all contacts. The long tests are in docs/notes-truck; the limits here only find a broken or exchanged file
 const fleet=[0,0,0,0,16,16,16,16,18,18,18,18],h=await hall(12,fleet),{x}=h,falls=[0,0,0],down=new Uint8Array(h.n);for(let t=0;t<5000;t++){x.tg_show_step(0);if(t%5===0)for(let i=0;i<h.n;i++){const f=C.view(h.row(i)).fallen?1:0;if(f&&!down[i])falls[i>>4]++;down[i]=f}}
 for(let g=0;g<3;g++){let r=0,w=0;for(let i=16*g;i<16*g+16;i++){const v=C.view(h.row(i));r+=v.right;w+=v.wrong}const say=`vehicle ${fleet[4*g]}: ${r} right, ${w} wrong, ${falls[g]} lost wheels`;assert.ok(r+w>40,say);assert.ok(r/(r+w)>.65,say);assert.ok(falls[g]<=2,say)}
})
test('changing the vehicle of a group',async()=>{
 const h=await hall(2,[0,16]),{x}=h;for(let t=0;t<100;t++)x.tg_show_step(0);assert.equal(C.view(h.row(5)).which,16);x.tl_vehicle(0,20);x.tl_vehicle(1,18);for(let t=0;t<100;t++)x.tg_show_step(0);assert.equal(C.view(h.row(0)).which,20);assert.equal(C.view(h.row(0)).cab,8);assert.equal(C.view(h.row(4)).which,18);for(let i=0;i<8;i++)assert.ok([...h.row(i)].every(Number.isFinite))
})
test('layout: groups of four behind each other, vehicles grow from left to right',()=>{
 for(const n of [12,36,72]){const f=fleetOf(n),l=layout(n);assert.equal(f.length,n/4);assert.equal(l.st.length,n);assert.equal(f[0],0);assert.equal(f[Math.min(f.length,9)-1],16);for(let i=0;i<n;i++)for(let j=0;j<i;j++)assert.ok(Math.hypot(l.st[i].x-l.st[j].x,l.st[i].z-l.st[j].z)>4.7)}
})
