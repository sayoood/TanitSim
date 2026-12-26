// Hall 5: proof that a changed engine still does exactly what the old one did in hall 4. Both drive the same robots with the same policies; every number of every robot is compared bit by bit, in the hall and while learning.
//   node gym/tools/truck-same.mjs <old.wasm> <new.wasm> [seconds=60]
import {readFileSync} from 'node:fs'
import {engine,readPolicy,readBody,actor,bodyActor,ALL,ROW,NS} from '../../src/look-core.js'
import {ALL as BALL} from '../../src/rig-core.js'
const [a,b,sec=60]=process.argv.slice(2),pub=new URL('../../public/',import.meta.url),file=p=>{const d=readFileSync(p);return d.buffer.slice(d.byteOffset,d.byteOffset+d.length)},pol=readPolicy(file(new URL('look-policy.bin',pub))),body=readBody(file(new URL('look-body.bin',pub))),parts={model:file(new URL('rig-model.bin',pub)),plans:file(new URL('rig-plans.bin',pub))}
const run=async path=>{
 const m=await WebAssembly.compile(file(path)),e=await engine(m,parts),x=e.x,B=4,nb=x.tg_show_init(e.model,e.plans,B,body.h1,body.h2,pol.h1,pol.h2,77),n=B*x.tg_width(),bp=bodyActor(body),lp=actor(pol)
 e.f32(x.tg_show_params(),bp.length).set(bp);e.f32(x.tg_show_mean(),BALL).set(body.mean);e.f32(x.tg_show_scale(),BALL).set(body.scale);e.f32(x.tl_show_params(),lp.length).set(lp);e.f32(x.tl_show_mean(),ALL).set(pol.mean);e.f32(x.tl_show_scale(),ALL).set(pol.scale)
 // learning: two rounds with one gradient each
 const f=await engine(m),y=f.x,np=y.tg_init(4,32,pol.h1,pol.h2,pol.c1,pol.c2,5,0,-1);f.f32(y.tg_params(),np).set(pol.params);f.f32(y.tg_mean(),ALL).set(pol.mean);f.f32(y.tg_scale(),ALL).set(pol.scale)
 return {step(){x.tg_show_step(.3);return [e.f32(x.tg_pose(),n*nb*8),e.f32(x.tg_info(),n*ROW)]},learn(){const s=Float64Array.from(f.f64(y.tg_collect(),NS+7));y.tg_shuffle();y.tg_gradient(0,4,0,1,128);return [s,f.f32(y.tg_grad(),np)]}}
}
const [A,C]=await Promise.all([run(a),run(b)]);let other=0,seen=0,first=-1
const compare=(p,q,k)=>p.forEach((v,i)=>{const w=q[i];seen+=v.length;const u=new Uint8Array(v.buffer,v.byteOffset,v.byteLength),z=new Uint8Array(w.buffer,w.byteOffset,w.byteLength);if(Buffer.compare(u,z)){for(let j=0;j<v.length;j++)if(!Object.is(v[j],w[j]))other++;if(first<0)first=k}})
for(let k=0;k<sec*50;k++)compare(A.step(),C.step(),k);const hall=seen;for(let k=0;k<2;k++)compare(A.learn(),C.learn(),-2-k)
console.log(`${sec} s of 16 robots: ${hall} numbers; learning: ${seen-hall} numbers; different: ${other}${other?', first at step '+first:''}`);process.exit(other?1:0)
