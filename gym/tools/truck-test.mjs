// Whole system of hall 5 without a page: looking brain, traffic, vehicle, and the full body physics that turns the wheel and presses the pedals. Every vehicle gets the same situations.
//   node gym/tools/truck-test.mjs look=<brain>[,<brain> ...] [body=<hands and feet>[,...]] [veh=0,4,8,12,16,17,18,19,20] [robots=64] [seconds=300] [threads=6] [seed=1] [head=0] [ideal=1: simple model of hands and feet] [only=5: one situation, here the right turn] [json=<file>]
// right: share of the tries done right, mean of the situations. A try in which the robot loses the wheel is wrong. falls/h: lost wheels per hour of driving
// Several brains: every looking brain is tested with the body at the same place of the list (one body: the same for all).
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads'
import * as C from '../../src/truck-core.js'
const NAMES=['follow','left','right','merge','cross','turn','turnleft','zebra','pass','round','rescue'],R=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..'),f=n=>{const b=fs.readFileSync(n);return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)}
async function run({look,body,veh,robots,seconds,seed,head,ideal,only},module,cabs){
 const p=C.readPolicy(f(look)),b=C.readBody(f(body)),e=await C.engine(module),x=e.x,[H,at]=C.unpack(cabs),part=([o,n])=>cabs.slice(at+o,at+o+n),blocks=Math.ceil(robots/4),n=blocks*4;x.tg_show_init(e.put(part(H.cabs[0].model)),e.put(part(H.cabs[0].plans)),blocks,b.h1,b.h2,p.h1,p.h2,seed);for(let k=1;k<9;k++)x.tl_cab(e.put(part(H.cabs[k].model)),e.put(part(H.cabs[k].plans)))
 const set=(q,v)=>e.f32(q,v.length).set(v);set(x.tg_show_params(),C.bodyActor(b));set(x.tg_show_mean(),b.mean);set(x.tg_show_scale(),b.scale);set(x.tl_show_params(),C.actor(p));set(x.tl_show_mean(),p.mean);set(x.tl_show_scale(),p.scale);for(let k=0;k<blocks;k++)x.tl_vehicle(k,veh);x.tl_head(head);x.tl_second(C.longer(p));if(ideal)x.tl_ideal(1);if(only>=0)for(let i=0;i<n;i++)x.tl_only(i,only,-1,-1,1)
 const nav=C.situations.map(()=>[0,0]),last=new Float32Array(n).fill(-1),down=new Uint8Array(n),skip=new Uint8Array(n),why=Array(8).fill(0);let es=0,eg=0,k=0,falls=0,off=0
 for(let s=0;s<seconds*50;s++){x.tg_show_step(0);const I=e.f32(x.tg_info(),n*C.ROW);for(let i=0;i<n;i++){const v=C.view(I.subarray(i*C.ROW,(i+1)*C.ROW));const next=last[i]>=0&&v.scene!==last[i];
  // the wheel is lost: this try is wrong, whatever becomes of it. The rest of it, and what begins while the robot lies there, is not counted
  if(v.fallen&&!down[i]){falls++;if(!skip[i]){nav[next?v.lastNav:v.nav][0]++;why[4]++}skip[i]=1}
  else if(next){if(!skip[i]){nav[v.lastNav][0]++;if(v.last>0)nav[v.lastNav][1]++;else why[v.lastWhy]++}skip[i]=v.fallen?1:0}
  last[i]=v.scene;down[i]=v.fallen?1:0;if(s>100){es+=(v.wheel-v.wheelWanted)**2;eg+=Math.abs(v.gas-v.gasWanted)+Math.abs(v.brake-v.brakeWanted);k++}}}
 return {nav,why,es,eg,k,falls,hours:n*seconds/3600}
}
if(!isMainThread){const {module,cabs}=workerData;parentPort.on('message',async m=>{try{parentPort.postMessage({id:m.id,...await run(m.job,module,cabs)})}catch(err){parentPort.postMessage({id:m.id,error:String(err?.stack??err)})}})}
else{
 const a=Object.fromEntries(process.argv.slice(2).map(s=>{const i=s.indexOf('=');return [s.slice(0,i),s.slice(i+1)]})),looks=a.look.split(','),bodies=(a.body??R+'/public/look-body.bin').split(','),vs=(a.veh??'0,4,8,12,16,17,18,19,20').split(',').map(Number),robots=+a.robots||64,seconds=+a.seconds||300,threads=+a.threads||6
 const jobs=[];looks.forEach((look,q)=>vs.forEach(veh=>jobs.push({q,look,body:bodies[Math.min(q,bodies.length-1)],veh,robots,seconds,seed:+a.seed||1,head:+a.head||0,ideal:!!a.ideal,only:a.only===undefined?-1:+a.only})))
 const module=await WebAssembly.compile(f(R+'/public/truck-engine.wasm')),cabs=f(R+'/public/truck-cabs.bin'),out=Array(jobs.length),t0=performance.now();let next=0,left=jobs.length
 await new Promise((ok,no)=>{for(let t=0;t<Math.min(threads,jobs.length);t++){const w=new Worker(fileURLToPath(import.meta.url),{workerData:{module,cabs}});const go=()=>next<jobs.length?w.postMessage({id:next,job:jobs[next++]}):w.terminate();w.on('message',m=>{if(m.error)return no(Error(m.error));out[m.id]=m;if(--left)go();else{w.terminate();ok()}});w.on('error',no);go()}})
 console.log('look             body             veh  right  +-  tries wheel  pedals falls/h | '+NAMES.map(s=>s.padStart(8)).join(' '))
 const rows=jobs.map((j,i)=>{const r=out[i],per=r.nav.map(([n,g])=>n?g/n:NaN),ok=per.filter(Number.isFinite),right=100*ok.reduce((s,v)=>s+v,0)/ok.length,se=100*Math.sqrt(r.nav.reduce((s,[n,g])=>s+(n?g/n*(1-g/n)/n:0),0))/ok.length,row={look:path.basename(j.look),body:j.ideal?'simple model':path.basename(j.body),vehicle:j.veh,right,error:se,tries:r.nav.reduce((s,q)=>s+q[0],0),wheel:Math.sqrt(r.es/r.k)*57.2958,pedals:r.eg/r.k*50,falls:r.falls/r.hours,nav:r.nav,why:r.why}
  console.log(`${row.look.slice(0,16).padEnd(16)} ${row.body.slice(0,16).padEnd(16)} ${String(j.veh).padStart(3)}  ${right.toFixed(1).padStart(5)} ${se.toFixed(1)} ${String(row.tries).padStart(6)} ${row.wheel.toFixed(1).padStart(5)} ${row.pedals.toFixed(1).padStart(6)} ${row.falls.toFixed(1).padStart(7)} | `+per.map(v=>(100*v).toFixed(0).padStart(8)).join(' '));return row})
 console.log(`${jobs.length} tests in ${((performance.now()-t0)/1000).toFixed(0)} s`);if(a.json)fs.writeFileSync(a.json,JSON.stringify(rows));process.exit(0)
}
