// One thread of the car halls. "learn": owns a group of robots, collects their experience and computes gradients. "show": moves the robots of the hall.
import {engine,ALL,NS,INFO,weightNames} from './rig-core.js'
let e,x,o,np,shared
const ops={
 async boot(m){
  e=await engine(m.module,m.parts);x=e.x;o=m;if(e.service)x.tg_service(e.model,...e.service,m.serve??0,m.finish??.5);e.columns(m.cols)
  if(m.kind==='learn'){
   np=x.tg_init(e.model,e.plans,e.drives,m.blocks,m.steps,m.h1,m.h2,m.c1,m.c2,m.seed,m.only,m.drive);if(!np)throw Error('Not enough memory for the robots.')
   x.tg_algorithm(m.algorithm??0,m.teacher?-1:0);const t=m.teacher;if(t){const n=t.params.length,p=x.tg_teacher(t.h1,t.h2);e.f32(p,n).set(t.params);e.f32(p+4*n,ALL).set(t.mean);e.f32(p+4*(n+ALL),ALL).set(t.scale)}
   if(m.column)x.tg_train_column(m.column);shared=m.shared;ops.weights(m);ops.sync(m)
  }else{
   o.nb=x.tg_show_init(e.model,e.plans,m.drive>0?e.drives:0,m.blocks,m.h1,m.h2,m.seed,m.drive);o.n=m.blocks*x.tg_width();o.row=o.nb*8+INFO;o.pool=[]
  }
  postMessage({op:'ready',width:x.tg_width(),bodies:o.nb,bytes:e.bytes(),np})
 },
 // serve, finish: how often the parts of the service are practised. This belongs to the task and not to the sliders
 weights(m){if(!m.weights)return;const w=e.f32(x.tg_weights(),m.weights.length);w.set(m.weights);if(e.service){w[weightNames.indexOf('serve')]=o.serve??0;w[weightNames.indexOf('finish')]=o.finish??.5}},
 sync(m){e.f32(x.tg_params(),np).set(shared?shared.params:m.params);const s=shared??m;if(s.mean){e.f32(x.tg_mean(),ALL).set(s.mean);e.f32(x.tg_scale(),ALL).set(s.scale)}},
 collect(m){
  ops.sync(m);const t=performance.now(),st=[...e.f64(x.tg_collect(),NS+7)],os=e.f64(x.tg_os(),ALL).slice(),os2=e.f64(x.tg_os2(),ALL).slice(),bins=e.f32(x.tg_bins(),40).slice()
  postMessage({op:'collect',st,os,os2,bins,ms:performance.now()-t,bytes:e.bytes()},[os.buffer,os2.buffer])
 },
 gradient(m){
  const t=performance.now();ops.sync(m);if(!m.mb)x.tg_shuffle()
  const r=[...e.f64(x.tg_gradient(m.mb,m.mbs,m.am,m.asd,m.N),4)],g=e.f32(x.tg_grad(),np)
  if(shared){shared.grad.set(g);postMessage({op:'gradient',r,ms:performance.now()-t})}else{const c=g.slice();postMessage({op:'gradient',r,grad:c,ms:performance.now()-t},[c.buffer])}
 },
 // hall
 policy(m){e.columns(m.cols);e.f32(x.tg_show_params(),m.params.length).set(m.params);e.f32(x.tg_show_mean(),ALL).set(m.mean);e.f32(x.tg_show_scale(),ALL).set(m.scale)},
 place(m){for(const [i,dir,plan,t] of m.list)x.tg_show_set(i,dir,plan,t)},
 films(m){m.list.forEach((k,i)=>x.tg_show_film(i,k))},
 step(m){
  if(m.back)o.pool.push(m.back);const t=performance.now();x.tg_show_step(m.explore)
  const out=o.pool.pop()??new Float32Array(o.n*o.row),pose=e.f32(x.tg_pose(),o.n*o.nb*8),info=e.f32(x.tg_info(),o.n*INFO),p8=o.nb*8
  for(let i=0;i<o.n;i++){const q=i*o.row;out.set(pose.subarray(i*p8,(i+1)*p8),q);out.set(info.subarray(i*INFO,(i+1)*INFO),q+p8)}
  postMessage({op:'step',id:m.id,frame:out,ms:performance.now()-t},[out.buffer])
 }
}
onmessage=async({data:m})=>{try{await ops[m.op](m)}catch(err){postMessage({op:'error',text:String(err?.message??err)})}}
