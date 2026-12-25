// One thread of hall 4. "learn": owns a group of drivers in traffic, collects their experience and computes gradients. "show": moves the robots of the hall with body and traffic.
import {engine,ALL,NS,ROW} from './look-core.js'
import {ALL as BALL} from './rig-core.js'
let e,x,o,np,shared
const ops={
 async boot(m){
  e=await engine(m.module,m.parts);x=e.x;o=m
  if(m.kind==='learn'){np=x.tg_init(m.blocks,m.steps,m.h1,m.h2,m.c1,m.c2,m.seed,m.head??0,m.only??-1);if(!np)throw Error('Not enough memory for the robots.');shared=m.shared;ops.sync(m)}
  else{o.nb=x.tg_show_init(e.model,e.plans,m.blocks,m.b1,m.b2,m.h1,m.h2,m.seed);o.n=m.blocks*x.tg_width();o.row=o.nb*8+ROW;o.pool=[]}
  postMessage({op:'ready',width:x.tg_width(),bodies:o.nb,bytes:e.bytes(),np})
 },
 sync(m){e.f32(x.tg_params(),np).set(shared?shared.params:m.params);const s=shared??m;if(s.mean){e.f32(x.tg_mean(),ALL).set(s.mean);e.f32(x.tg_scale(),ALL).set(s.scale)}},
 collect(m){
  ops.sync(m);x.tl_lead(m.fine,m.open,m.price,m.lasting??0);x.tl_coach(m.role,m.dare);x.tl_shape(m.shape,m.know);if(m.odds)e.f32(x.tl_odds(),m.odds.length).set(m.odds);x.tl_focus(m.odds?m.focus:0);const t=performance.now(),st=[...e.f64(x.tg_collect(),NS+7)],os=e.f64(x.tg_os(),ALL).slice(),os2=e.f64(x.tg_os2(),ALL).slice()
  postMessage({op:'collect',st,os,os2,ms:performance.now()-t,bytes:e.bytes()},[os.buffer,os2.buffer])
 },
 gradient(m){
  const t=performance.now();ops.sync(m);if(!m.mb)x.tg_shuffle();const r=[...e.f64(x.tg_gradient(m.mb,m.mbs,m.am,m.asd,m.N),4)],g=e.f32(x.tg_grad(),np)
  if(shared){shared.grad.set(g);postMessage({op:'gradient',r,ms:performance.now()-t})}else{const c=g.slice();postMessage({op:'gradient',r,grad:c,ms:performance.now()-t},[c.buffer])}
 },
 // hall: "body" moves hands and feet, "policy" decides where to look and when to go
 body(m){e.f32(x.tg_show_params(),m.params.length).set(m.params);e.f32(x.tg_show_mean(),BALL).set(m.mean);e.f32(x.tg_show_scale(),BALL).set(m.scale)},
 policy(m){e.f32(x.tl_show_params(),m.params.length).set(m.params);e.f32(x.tl_show_mean(),ALL).set(m.mean);e.f32(x.tl_show_scale(),ALL).set(m.scale)},
 head(m){x.tl_head(m.head)},
 only(m){for(const [i,nav,rule,sky,now] of m.list)x.tl_only(i,nav,rule,sky,now)},
 // robot i sees with the real detector (on) or with the model of its errors; sense: what the detector has found in one picture
 own(m){x.tl_own(m.i,m.on)},
 sense(m){const n=Math.min(24,m.rows.length),d=e.f32(x.tl_det(),24*8);m.rows.slice(0,n).forEach((q,k)=>d.set([q.x,q.y,q.vx,q.vy,q.sp,q.sv,q.kind,q.flag],k*8));x.tl_sense(m.i,n,m.sign,m.t,m.scene)},
 seed(m){for(const [i,s] of m.list)x.tl_seed(i,s)},
 tally(){x.tl_tally()},
 step(m){
  if(m.back)o.pool.push(m.back);const t=performance.now();x.tg_show_step(m.explore);const out=o.pool.pop()??new Float32Array(o.n*o.row),p8=o.nb*8,pose=e.f32(x.tg_pose(),o.n*p8),info=e.f32(x.tg_info(),o.n*ROW)
  for(let i=0;i<o.n;i++){const q=i*o.row;out.set(pose.subarray(i*p8,(i+1)*p8),q);out.set(info.subarray(i*ROW,(i+1)*ROW),q+p8)}
  postMessage({op:'step',id:m.id,frame:out,ms:performance.now()-t},[out.buffer])
 }
}
onmessage=async({data:m})=>{try{await ops[m.op](m)}catch(err){postMessage({op:'error',text:String(err?.message??err)})}}
