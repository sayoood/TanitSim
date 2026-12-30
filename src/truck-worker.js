// One thread of hall 5. "learn": owns a group of drivers in traffic, collects their experience and computes gradients. "show": moves the robots of the hall with body, vehicle and traffic.
import {engine,ALL,NS,ROW,BODY} from './truck-core.js'
let e,x,o,np,shared
const ops={
 async boot(m){
  e=await engine(m.module);x=e.x;o=m
  if(m.kind==='learn'){np=x.tg_init(m.blocks,m.steps,m.h1,m.h2,m.c1,m.c2,m.seed,m.head??0,m.only??-1);if(!np)throw Error('Not enough memory for the robots.');shared=m.shared;x.tl_range(m.lo??0,m.hi??16,m.edge??0);x.tl_second(m.longer??0);ops.sync(m)}
  else{const {models,plans}=m.parts;o.nb=x.tg_show_init(e.put(models[0]),e.put(plans[0]),m.blocks,m.b1,m.b2,m.h1,m.h2,m.seed);for(let k=1;k<models.length;k++)if(x.tl_cab(e.put(models[k]),e.put(plans[k]))!==k)throw Error('A driver place does not fit.');m.fleet.forEach((v,k)=>x.tl_vehicle(k,v));o.n=m.blocks*x.tg_width();o.row=o.nb*8+ROW;o.pool=[]}
  postMessage({op:'ready',width:x.tg_width(),bodies:o.nb,bytes:e.bytes(),np})
 },
 sync(m){e.f32(x.tg_params(),np).set(shared?shared.params:m.params);const s=shared??m;if(s.mean){e.f32(x.tg_mean(),ALL).set(s.mean);e.f32(x.tg_scale(),ALL).set(s.scale)}},
 collect(m){
  ops.sync(m);if(m.range)x.tl_range(...m.range);x.tl_lead(m.fine,m.open,m.price,m.lasting??0);x.tl_coach(m.role,m.dare);x.tl_shape(m.shape,m.know);if(m.odds)e.f32(x.tl_odds(),m.odds.length).set(m.odds);x.tl_focus(m.odds?m.focus:0);const t=performance.now(),st=[...e.f64(x.tg_collect(),NS+7)],os=e.f64(x.tg_os(),ALL).slice(),os2=e.f64(x.tg_os2(),ALL).slice()
  postMessage({op:'collect',st,os,os2,ms:performance.now()-t,bytes:e.bytes()},[os.buffer,os2.buffer])
 },
 gradient(m){
  const t=performance.now();ops.sync(m);if(!m.mb)x.tg_shuffle();const r=[...e.f64(x.tg_gradient(m.mb,m.mbs,m.am,m.asd,m.N),4)],g=e.f32(x.tg_grad(),np)
  if(shared){shared.grad.set(g);postMessage({op:'gradient',r,ms:performance.now()-t})}else{const c=g.slice();postMessage({op:'gradient',r,grad:c,ms:performance.now()-t},[c.buffer])}
 },
 // hall: "body" moves hands and feet, "policy" decides where to look and when to go, "vehicle" gives groups of four robots another vehicle
 body(m){e.f32(x.tg_show_params(),m.params.length).set(m.params);e.f32(x.tg_show_mean(),BODY.ALL).set(m.mean);e.f32(x.tg_show_scale(),BODY.ALL).set(m.scale)},
 policy(m){x.tl_second(m.longer??0);e.f32(x.tl_show_params(),m.params.length).set(m.params);e.f32(x.tl_show_mean(),ALL).set(m.mean);e.f32(x.tl_show_scale(),ALL).set(m.scale)},
 vehicle(m){for(const [k,v] of m.list)x.tl_vehicle(k,v)},
 head(m){x.tl_head(m.head)},
 only(m){for(const [i,nav,rule,sky,now] of m.list)x.tl_only(i,nav,rule,sky,now)},
 seed(m){for(const [i,s] of m.list)x.tl_seed(i,s)},
 tally(){x.tl_tally()},
 step(m){
  if(m.back)o.pool.push(m.back);const t=performance.now();x.tg_show_step(m.explore);const out=o.pool.pop()??new Float32Array(o.n*o.row),p8=o.nb*8,pose=e.f32(x.tg_pose(),o.n*p8),info=e.f32(x.tg_info(),o.n*ROW)
  for(let i=0;i<o.n;i++){const q=i*o.row;out.set(pose.subarray(i*p8,(i+1)*p8),q);out.set(info.subarray(i*ROW,(i+1)*ROW),q+p8)}
  postMessage({op:'step',id:m.id,frame:out,ms:performance.now()-t},[out.buffer])
 }
}
onmessage=async({data:m})=>{try{await ops[m.op](m)}catch(err){postMessage({op:'error',text:String(err?.message??err)})}}
