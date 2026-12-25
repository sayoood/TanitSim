// The learner of TanitRLGym: proximal policy optimisation over all threads. It runs in its own worker, so the page stays smooth.
// Same method and numbers as gym/engine/main.cpp.
import {engine,paramCount,OBS,ACT,DT} from './gym-core.js'
let W=[],me,o,P,om,ov,on,grads,it=0,steps=0,seconds=0,lr,run=false,busy=null,bytes=0,last=0,shared
const all=(msg,each)=>Promise.all(W.map((w,i)=>new Promise((ok,no)=>{w.onmessage=({data})=>data.op==='error'?no(Error(data.text)):ok(data);w.onerror=e=>no(Error(e.message||'A learning thread stopped.'));const m={...msg,...each?.(i)};if(!shared&&msg.op!=='boot'&&msg.op!=='restart')m.params=P;w.postMessage(m)})))
function norm(){const mean=shared?shared.mean:new Float32Array(OBS),scale=shared?shared.scale:new Float32Array(OBS);for(let i=0;i<OBS;i++){mean[i]=om[i];scale[i]=1/Math.sqrt(ov[i]+1e-4)}return shared?{}:{mean,scale}}
function statistics(r){
 let n=0;const s=new Float64Array(OBS),q=new Float64Array(OBS);for(const m of r){n+=m.st[10];for(let i=0;i<OBS;i++){s[i]+=m.os[i];q[i]+=m.os2[i]}}
 const cap=Math.min(on,4e6),tot=cap+n;for(let i=0;i<OBS;i++){const m=s[i]/n,v=q[i]/n-m*m,d=m-om[i];ov[i]=(ov[i]*cap+v*n+d*d*cap*n/tot)/tot;om[i]+=d*n/tot}on=tot
}
const snapshot=()=>{const mean=new Float32Array(OBS),scale=new Float32Array(OBS);for(let i=0;i<OBS;i++){mean[i]=om[i];scale[i]=1/Math.sqrt(ov[i]+1e-4)}return {h1:o.h1,h2:o.h2,goal:o.goal,iters:it,steps,mean,scale,params:new Float32Array(P)}}
async function iteration(){
 const t0=performance.now(),nm=norm(),c=await all({op:'collect',...nm}),t1=performance.now(),n=o.robots*o.steps
 const st=Array(13).fill(0);for(const m of c)m.st.forEach((v,i)=>st[i]+=v);bytes=c.reduce((a,m)=>a+m.bytes,0)
 const am=st[11]/n,asd=1/Math.sqrt(st[12]/n-am*am+1e-8);let kl=0,k=0
 for(let ep=0;ep<o.epochs;ep++)for(let mb=0;mb<o.mbs;mb++){
  const r=await all({op:'gradient',mb,mbs:o.mbs,am,asd,N:n/o.mbs});let q=0,cn=0;const g=me.f32(me.gp,P.length)
  r.forEach((m,i)=>{const s=shared?grads[i]:m.grad;if(!i)g.set(s);else for(let j=0;j<s.length;j++)g[j]+=s[j];q+=m.r[0];cn+=m.r[1]})
  q/=cn;kl+=q;k++;if(q>o.kl*2&&lr>1e-5)lr/=1.5;else if(q<o.kl*.5&&lr<3e-3)lr*=1.5
  me.f32(me.pp,P.length).set(P);me.x.tg_adam(me.pp,me.gp,lr,o.h1,o.h2);P.set(me.f32(me.pp,P.length))
 }
 statistics(c);it++;steps+=st[1];const t2=performance.now();seconds+=(t2-t0)/1000
 const len=Math.max(st[5],1),eps=st[2]
 postMessage({op:'iteration',it,steps,seconds,reward:st[0]/st[1],eps,fails:st[3],len:st[5],e2:[st[6],st[7],st[8]],slip:st[9]/st[1],kl:kl/k,lr,sim:(t1-t0)/1000,learn:(t2-t1)/1000,n,bytes:bytes+me.bytes()})
 if(t2-last>o.show){last=t2;const p=snapshot();postMessage({op:'policy',policy:p},[p.params.buffer,p.mean.buffer,p.scale.buffer])}
}
async function loop(){while(run)await iteration()}
const ops={
 async boot(m){
  o=m;const np=paramCount(o.h1,o.h2),share=typeof SharedArrayBuffer!=='undefined'&&self.crossOriginIsolated;const buf=n=>new Float32Array(share?new SharedArrayBuffer(4*n):4*n)
  P=buf(np);shared=share?{params:P,mean:buf(OBS),scale:buf(OBS)}:null;grads=W.length?grads:[];lr=o.lr;it=0;steps=0;seconds=0
  me=await engine(m.module,m.model,m.traces);me.pp=me.x.tg_alloc(4*np);me.gp=me.x.tg_alloc(4*np);me.x.tg_adam_init(np)
  if(m.policy){P.set(m.policy.params);om=Float64Array.from(m.policy.mean);ov=Float64Array.from(m.policy.scale,s=>1/(s*s)-1e-4);on=4e6;it=m.policy.iters;steps=m.policy.steps;if(m.std)for(let i=np-ACT;i<np;i++)P[i]=Math.max(P[i],Math.log(m.std))}
  else{om=new Float64Array(OBS);ov=new Float64Array(OBS).fill(1);on=1;me.x.tg_start(me.pp,o.h1,o.h2,m.std??.7,o.seed);P.set(me.f32(me.pp,np))}
  const nm=norm();grads=[];W=Array.from({length:o.threads},()=>new Worker(new URL('./gym-worker.js',import.meta.url),{type:'module'}))
  const r=await all({op:'boot',kind:'learn',module:m.module,model:m.model,traces:m.traces,h1:o.h1,h2:o.h2,steps:o.steps,goal:o.goal,weights:o.weights,params:P,...nm},i=>{if(share)grads[i]=buf(np);return {seed:o.seed*1000+i,blocks:o.blocks,shared:share?{...shared,grad:grads[i]}:null}})
  o.robots=o.threads*o.blocks*r[0].width;bytes=r.reduce((a,q)=>a+q.bytes,0)
  postMessage({op:'ready',robots:o.robots,threads:o.threads,bytes:bytes+me.bytes(),shared:share,parameters:np});const p=snapshot();postMessage({op:'policy',policy:p})
 },
 async run(){if(run)return;run=true;busy=loop();await busy},
 async pause(){run=false;await busy;postMessage({op:'paused',policy:snapshot()})},
 // The user moves a reward slider: the change counts from the next iteration.
 async weights(m){const go=run;run=false;await busy;o.weights=m.weights;for(const w of W)w.postMessage({op:'goal',weights:m.weights});if(go){run=true;busy=loop();await busy}}
}
onmessage=async({data:m})=>{try{await ops[m.op](m)}catch(err){run=false;postMessage({op:'error',text:String(err?.message??err)})}}
