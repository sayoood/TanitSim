// The learner of the car halls: reinforcement learning (PPO, SPO, AWR, A2C) or distillation from a teacher over all threads, in its own worker. Same method and numbers as gym/engine/carmain.cpp.
import {engine,paramCount,ALL,ACT,NS} from './rig-core.js'
let W=[],me,o,P,om,ov,on,grads,it=0,steps=0,seconds=0,lr,run=false,busy=null,bytes=0,last=0,shared
const all=(msg,each)=>Promise.all(W.map((w,i)=>new Promise((ok,no)=>{w.onmessage=({data})=>data.op==='error'?no(Error(data.text)):ok(data);w.onerror=e=>no(Error(e.message||'A learning thread stopped.'));const m={...msg,...each?.(i)};if(!shared&&msg.op!=='boot')m.params=P;w.postMessage(m)})))
function norm(){const mean=shared?shared.mean:new Float32Array(ALL),scale=shared?shared.scale:new Float32Array(ALL);fill(mean,scale);return shared?{}:{mean,scale}}
// mean and scale of every input; a new skill keeps those of the old skills, digit for digit
function fill(mean,scale){if(o.column){mean.set(o.policy.mean);scale.set(o.policy.scale)}else for(let i=0;i<ALL;i++){mean[i]=om[i];scale[i]=1/Math.sqrt(ov[i]+1e-4)}}
function statistics(r){
 if(o.column){return}                                                        // a new column learns: the old units must see their inputs as before
 let n=0;const s=new Float64Array(ALL),q=new Float64Array(ALL);for(const m of r){n+=m.st[NS+4];for(let i=0;i<ALL;i++){s[i]+=m.os[i];q[i]+=m.os2[i]}}
 const cap=Math.min(on,4e6),tot=cap+n;for(let i=0;i<ALL;i++){const m=s[i]/n,v=q[i]/n-m*m,d=m-om[i];ov[i]=(ov[i]*cap+v*n+d*d*cap*n/tot)/tot;om[i]+=d*n/tot}on=tot
}
const snapshot=()=>{const mean=new Float32Array(ALL),scale=new Float32Array(ALL);fill(mean,scale);return {cols:o.cols??null,h1:o.h1,h2:o.h2,c1:o.c1,c2:o.c2,task:o.task,algorithm:o.teacher?4:o.algorithm??0,iters:it,steps,mean,scale,params:new Float32Array(P)}}
async function iteration(){
 const t0=performance.now(),nm=norm(),c=await all({op:'collect',...nm}),t1=performance.now(),n=o.robots*o.steps
 const st=Array(NS+7).fill(0),bins=new Float32Array(40);for(const m of c){m.st.forEach((v,i)=>st[i]+=v);m.bins.forEach((v,i)=>bins[i]+=v/c.length)}bytes=c.reduce((a,m)=>a+m.bytes,0)
 const am=st[NS+5]/n,asd=1/Math.sqrt(st[NS+6]/n-am*am+1e-8);let kl=0,k=0,off=0
 for(let ep=0;ep<o.epochs;ep++)for(let mb=0;mb<o.mbs;mb++){
  const r=await all({op:'gradient',mb,mbs:o.mbs,am,asd,N:n/o.mbs});let q=0,cn=0;const g=me.f32(me.gp,P.length)
  r.forEach((m,i)=>{const s=shared?grads[i]:m.grad;if(!i)g.set(s);else for(let j=0;j<s.length;j++)g[j]+=s[j];q+=m.r[0];cn+=m.r[1];off+=m.r[3]})
  q/=cn;kl+=q;k++;if(o.teacher);else if(q>o.kl*2&&lr>1e-5)lr/=1.5;else if(q<o.kl*.5&&lr<2e-3)lr*=1.5
  me.f32(me.pp,P.length).set(P);me.x.tg_adam(me.pp,me.gp,lr,o.h1,o.h2);P.set(me.f32(me.pp,P.length))
 }
 statistics(c);it++;steps+=st[NS+1];const t2=performance.now();seconds+=(t2-t0)/1000
 postMessage({op:'iteration',it,steps,seconds,st:st.slice(0,NS+4),bins,kl:kl/k,lr,off:o.teacher?Math.sqrt(off/(n*o.epochs*ACT)):null,sim:(t1-t0)/1000,learn:(t2-t1)/1000,n,bytes:bytes+me.bytes()})
 if(t2-last>o.show){last=t2;const p=snapshot();postMessage({op:'policy',policy:p},[p.params.buffer,p.mean.buffer,p.scale.buffer])}
}
async function loop(){while(run)await iteration()}
const ops={
 async boot(m){
  o=m;me=await engine(m.module,m.parts)                                     // first the engine: it knows how many inputs this hall has
  const np=paramCount(o.h1,o.h2,o.c1,o.c2),share=typeof SharedArrayBuffer!=='undefined'&&self.crossOriginIsolated,buf=n=>new Float32Array(share?new SharedArrayBuffer(4*n):4*n)
  P=buf(np);shared=share?{params:P,mean:buf(ALL),scale:buf(ALL)}:null;lr=o.lr;it=0;steps=0;seconds=0
  me.pp=me.x.tg_alloc(4*np);me.gp=me.x.tg_alloc(4*np);me.x.tg_adam_init(np)
  if(m.policy){P.set(m.policy.params);om=Float64Array.from(m.policy.mean);ov=Float64Array.from(m.policy.scale,s=>1/(s*s)-1e-4);on=4e6;it=m.policy.iters;steps=m.policy.steps;for(let i=np-ACT;i<np;i++)P[i]=Math.max(P[i],Math.log(m.std))}
  else{om=new Float64Array(ALL);ov=new Float64Array(ALL).fill(1);on=1;me.x.tg_start(me.pp,o.h1,o.h2,o.c1,o.c2,m.std,o.seed);P.set(me.f32(me.pp,np))}
  const nm=norm();grads=[];W=Array.from({length:o.threads},()=>new Worker(new URL('./rig-worker.js',import.meta.url),{type:'module'}))
  const r=await all({op:'boot',kind:'learn',module:m.module,parts:m.parts,h1:o.h1,h2:o.h2,c1:o.c1,c2:o.c2,steps:o.steps,only:o.only,drive:o.drive,serve:o.serve,finish:o.finish,cols:o.cols,column:o.column,algorithm:o.algorithm,teacher:o.teacher,weights:o.weights,params:P,...nm},i=>{if(share)grads[i]=buf(np);return {seed:o.seed*1000+i,blocks:o.blocks,shared:share?{...shared,grad:grads[i]}:null}})
  o.robots=o.threads*o.blocks*r[0].width;bytes=r.reduce((a,q)=>a+q.bytes,0)
  postMessage({op:'ready',robots:o.robots,threads:o.threads,bytes:bytes+me.bytes(),shared:share,parameters:np});postMessage({op:'policy',policy:snapshot()})
 },
 async run(){if(run)return;run=true;busy=loop();await busy},
 async pause(){run=false;await busy;postMessage({op:'paused',policy:snapshot()})},
 async weights(m){const go=run;run=false;await busy;o.weights=m.weights;for(const w of W)w.postMessage({op:'weights',weights:m.weights});if(go){run=true;busy=loop();await busy}}
}
onmessage=async({data:m})=>{try{await ops[m.op](m)}catch(err){run=false;postMessage({op:'error',text:String(err?.message??err)})}}
