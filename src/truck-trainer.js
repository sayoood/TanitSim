// The learner of hall 5: that of hall 4 (look-trainer.js) with a curriculum over the vehicles. "morph": the vehicle grows from the car to the truck while they learn; otherwise all drivers get the vehicles lo..hi.
import {engine,paramCount,ALL,ACT,NS,NAVS,PER,longer} from './truck-core.js'
export const RECIPE={coach:0,coachend:.3,wander:0,wanderend:.6,dare:0,dare0:.5,dareend:.75,calm0:.15,calm1:.8,price:.05,price0:.5,price1:.8,shape:0,know:0,shapeend:.8,focus:.4,lasting:2}
let W=[],me,o,P,om,ov,on,grads,it=0,steps=0,seconds=0,lr,run=false,busy=null,bytes=0,last=0,shared,tried=[],went=[]
const all=(msg,each)=>Promise.all(W.map((w,i)=>new Promise((ok,no)=>{w.onmessage=({data})=>data.op==='error'?no(Error(data.text)):ok(data);w.onerror=e=>no(Error(e.message||'A learning thread stopped.'));const m={...msg,...each?.(i)};if(!shared&&msg.op!=='boot')m.params=P;w.postMessage(m)})))
function norm(){const mean=shared?shared.mean:new Float32Array(ALL),scale=shared?shared.scale:new Float32Array(ALL);for(let i=0;i<ALL;i++){mean[i]=om[i];scale[i]=1/Math.sqrt(ov[i]+1e-4)}return shared?{}:{mean,scale}}
function statistics(r){
 let n=0;const s=new Float64Array(ALL),q=new Float64Array(ALL);for(const m of r){n+=m.st[NS+4];for(let i=0;i<ALL;i++){s[i]+=m.os[i];q[i]+=m.os2[i]}}
 const cap=Math.min(on,4e6),tot=cap+n;for(let i=0;i<ALL;i++){const m=s[i]/n,v=q[i]/n-m*m,d=m-om[i];ov[i]=(ov[i]*cap+v*n+d*d*cap*n/tot)/tot;om[i]+=d*n/tot}on=tot
}
const snapshot=()=>{const mean=new Float32Array(ALL),scale=new Float32Array(ALL);for(let i=0;i<ALL;i++){mean[i]=om[i];scale[i]=1/Math.sqrt(ov[i]+1e-4)}return {h1:o.h1,h2:o.h2,c1:o.c1,c2:o.c2,task:20+(o.head??0),algorithm:o.longer<<4,iters:it,steps,mean,scale,params:new Float32Array(P)}}
// chances of the situations in the tries that practise weak points, added up to 1: the share that went wrong lately, never quite 0
function weak(){const q=Array.from({length:NAVS},(_,i)=>tried[i]>50?1.02-went[i]/tried[i]:1),sum=q.reduce((a,b)=>a+b,0);let at=0;return q.map(v=>at+=v/sum)}
async function iteration(){
 // The recipe of gym/engine/lookmain.cpp (docs/notes-117/gym.md): situations that go wrong more often come more often; the trying out becomes calmer, the price for eyes off the road comes when they can drive, the learning rate falls. Helpers are possible, but were not needed in the tests (all 0): coach (drivers that are told about everybody at the beginning), wander (eyes that jump by chance), dare (some looks chosen blindly), shape (points for noticing somebody)
 const part=o.policy?1:seconds/o.calm,from=(a,b)=>Math.min(1,Math.max(0,(part-a)/(b-a))),R=RECIPE,free=!o.head&&!o.policy,others=o.threads-1,share=(a,end)=>free?Math.floor(o.threads*a*Math.min(1,Math.max(0,2*(1-part/end)))+.5):0,told=Math.min(others,share(R.coach,R.coachend)),lost=Math.min(others,told+share(R.wander,R.wanderend)),dare=free?R.dare*Math.min(1,Math.max(0,(R.dareend-part)/(R.dareend-R.dare0))):0,fine=3+from(.5,.9),open=.01*.05**from(R.calm0,R.calm1),most=2e-3*.05**from(.3,.9),noise=.8*(.15/.8)**from(R.calm0,R.calm1),price=o.head?0:R.price*from(R.price0,R.price1),fall=free?Math.min(1,Math.max(0,(R.shapeend-part)/(.4*R.shapeend))):0,shape=R.shape*fall,know=R.know*fall,t0=performance.now(),nm=norm(),odds=o.only>=0?null:weak(),top=o.morph?Math.min(o.hi,Math.round(o.lo+(o.hi-o.lo)*Math.min(1,seconds/(o.grow??240)))):o.hi,c=await all({op:'collect',range:[o.lo,top,o.morph?.5:0],odds,focus:R.focus,lasting:R.lasting,fine,open,price,shape,know,dare,...nm},i=>({role:i<told?1:i<lost?2:0}))
 const t1=performance.now(),n=o.robots*o.steps,st=Array(NS+7).fill(0);for(const m of c)m.st.forEach((v,i)=>st[i]+=v);for(let i=0;i<NAVS;i++){const k=2+i*PER;tried[i]=(tried[i]??0)*.98+st[k];went[i]=(went[i]??0)*.98+st[k+1]}bytes=c.reduce((a,m)=>a+m.bytes,0)
 const am=st[NS+5]/n,asd=1/Math.sqrt(st[NS+6]/n-am*am+1e-8);let kl=0,k=0
 for(let ep=0;ep<o.epochs;ep++)for(let mb=0;mb<o.mbs;mb++){
  const r=await all({op:'gradient',mb,mbs:o.mbs,am,asd,N:n/o.mbs});let q=0,cn=0;const g=me.f32(me.gp,P.length);r.forEach((m,i)=>{const s=shared?grads[i]:m.grad;if(!i)g.set(s);else for(let j=0;j<s.length;j++)g[j]+=s[j];q+=m.r[0];cn+=m.r[1]})
  q/=cn;kl+=q;k++;if(q>o.kl*2&&lr>1e-5)lr/=1.5;else if(q<o.kl*.5&&lr<2e-3)lr*=1.5;lr=Math.min(lr,most)
  me.f32(me.pp,P.length).set(P);me.x.tg_adam(me.pp,me.gp,lr,o.h1,o.h2,Math.log(noise));P.set(me.f32(me.pp,P.length))
 }
 statistics(c);it++;steps+=st[NS+1];const t2=performance.now();seconds+=(t2-t0)/1000;postMessage({op:'iteration',it,steps,seconds,st:st.slice(0,NS+4),kl:kl/k,lr,sim:(t1-t0)/1000,learn:(t2-t1)/1000,n,vehicle:top,bytes:bytes+me.bytes()})
 if(t2-last>o.show){last=t2;const p=snapshot();postMessage({op:'policy',policy:p},[p.params.buffer,p.mean.buffer,p.scale.buffer])}
}
async function loop(){while(run)await iteration()}
const ops={
 async boot(m){
  o={calm:300,...m,longer:m.policy?longer(m.policy):0};const np=paramCount(o.h1,o.h2,o.c1,o.c2),share=typeof SharedArrayBuffer!=='undefined'&&self.crossOriginIsolated,buf=n=>new Float32Array(share?new SharedArrayBuffer(4*n):4*n);P=buf(np);shared=share?{params:P,mean:buf(ALL),scale:buf(ALL)}:null;lr=o.lr;it=0;steps=0;seconds=0;tried=[];went=[]
  me=await engine(m.module);me.pp=me.x.tg_alloc(4*np);me.gp=me.x.tg_alloc(4*np);me.x.tg_adam_init(np)
  if(m.policy){P.set(m.policy.params);om=Float64Array.from(m.policy.mean);ov=Float64Array.from(m.policy.scale,s=>1/(s*s)-1e-4);on=4e6;it=m.policy.iters;steps=m.policy.steps;for(let i=np-ACT;i<np;i++)P[i]=Math.max(P[i],Math.log(m.std))}
  else{om=new Float64Array(ALL);ov=new Float64Array(ALL).fill(1);on=1;me.x.tg_start(me.pp,o.h1,o.h2,o.c1,o.c2,m.std,o.seed);P.set(me.f32(me.pp,np))}
  const nm=norm();grads=[];W=Array.from({length:o.threads},()=>new Worker(new URL('./truck-worker.js',import.meta.url),{type:'module'}))
  const r=await all({op:'boot',kind:'learn',module:m.module,parts:{},h1:o.h1,h2:o.h2,c1:o.c1,c2:o.c2,steps:o.steps,head:o.head,only:o.only,lo:o.lo,hi:o.hi,edge:0,longer:o.longer,params:P,...nm},i=>{if(share)grads[i]=buf(np);return {seed:o.seed*1000+i,blocks:o.blocks,shared:share?{...shared,grad:grads[i]}:null}})
  o.robots=o.threads*o.blocks*r[0].width;bytes=r.reduce((a,q)=>a+q.bytes,0);postMessage({op:'ready',robots:o.robots,threads:o.threads,bytes:bytes+me.bytes(),shared:share,parameters:np});postMessage({op:'policy',policy:snapshot()})
 },
 async run(){if(run)return;run=true;busy=loop();await busy},
 async pause(){run=false;await busy;postMessage({op:'paused',policy:snapshot()})}
}
onmessage=async({data:m})=>{try{await ops[m.op](m)}catch(err){run=false;postMessage({op:'error',text:String(err?.message??err)})}}
