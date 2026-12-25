// One thread of TanitRLGym. "learn": owns a group of robots, collects their experience and computes gradients. "show": moves the robots of the hall.
import {engine,OBS,DT} from './gym-core.js'
let e,x,o,np,shared
const send=(m,t)=>postMessage(m,t??[])
const ops={
 async boot(m){
  e=await engine(m.module,m.model,m.traces);x=e.x;o=m
  if(m.kind==='learn'){
   np=x.tg_init(e.model,e.traces,m.blocks,m.steps,m.h1,m.h2,m.seed,m.goal);if(!np)throw Error('Not enough memory for the robots.')
   shared=m.shared;ops.goal(m);ops.sync(m)
  }else{
   const nb=x.tg_show_init(e.model,e.traces,m.blocks,m.h1,m.h2,m.seed);o.nb=nb;o.n=m.blocks*x.tg_width();o.row=nb*8+16;o.glow=new Float32Array(o.n).fill(.5);o.pool=[]
   ops.goal(m)
  }
  send({op:'ready',width:x.tg_width(),bodies:o.nb,bytes:e.bytes(),np})
 },
 goal(m){if(m.weights)e.f32(o.kind==='learn'?x.tg_weights():x.tg_show_weights(),m.weights.length).set(m.weights)},
 // new parameters and normalisation
 sync(m){const P=e.f32(x.tg_params(),np);P.set(shared?shared.params:m.params);const s=shared??m;if(s.mean){e.f32(x.tg_mean(),OBS).set(s.mean);e.f32(x.tg_scale(),OBS).set(s.scale)}},
 collect(m){
  ops.sync(m);const t=performance.now(),st=[...e.f64(x.tg_collect(),13)],os=e.f64(x.tg_os(),OBS).slice(),os2=e.f64(x.tg_os2(),OBS).slice()
  send({op:'collect',st,os,os2,ms:performance.now()-t,bytes:e.bytes()},[os.buffer,os2.buffer])
 },
 gradient(m){
  const t=performance.now();ops.sync(m);if(!m.mb)x.tg_shuffle()
  const r=[...e.f64(x.tg_gradient(m.mb,m.mbs,m.am,m.asd,m.N),3)],g=e.f32(x.tg_grad(),np)
  if(shared){shared.grad.set(g);send({op:'gradient',r,ms:performance.now()-t})}else{const c=g.slice();send({op:'gradient',r,grad:c,ms:performance.now()-t},[c.buffer])}
 },
 restart(){x.tg_restart();send({op:'restart'})},
 // hall
 policy(m){e.f32(x.tg_show_params(),m.params.length).set(m.params);e.f32(x.tg_show_mean(),OBS).set(m.mean);e.f32(x.tg_show_scale(),OBS).set(m.scale)},
 place(m){for(const [i,trace,t,amp,ffb] of m.list){x.tg_show_set(i,trace,t,amp,ffb);o.glow[i]=.5}},
 step(m){
  if(m.back)o.pool.push(m.back);const t=performance.now();x.tg_show_step(m.explore,m.mode)
  const out=o.pool.pop()??new Float32Array(o.n*o.row),pose=e.f32(x.tg_pose(),o.n*o.nb*8),info=e.f32(x.tg_info(),o.n*16),p8=o.nb*8
  for(let i=0;i<o.n;i++){
   const q=i*o.row,f=info[i*16+13],r=info[i*16+6];out.set(pose.subarray(i*p8,(i+1)*p8),q);out.set(info.subarray(i*16,(i+1)*16),q+p8)
   // the light on the monitor: slow average of reward against the best possible reward, dark red after a loss
   o.glow[i]=f?-.6:o.glow[i]+(Math.max(0,Math.min(1,(r-m.low)/(m.high-m.low)))-o.glow[i])*.045;out[q+p8+13]=o.glow[i]
  }
  send({op:'step',id:m.id,frame:out,ms:performance.now()-t},[out.buffer])
 }
}
onmessage=async({data:m})=>{try{await ops[m.op](m)}catch(err){send({op:'error',text:String(err?.message??err)})}}
