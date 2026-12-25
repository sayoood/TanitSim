// TaniWorld RL core: networks, optimiser, normalisation and PPO, SAC, TD3, DQN, CEM and ES behind one interface.
// Pure maths on typed arrays. No DOM, no clock, no Math.random: a seed fixes every number.
const {sqrt,exp,log,tanh,min,max,abs,PI,floor,sin,cos}=Math
const clamp=(v,l,h)=>v<l?l:v>h?h:v
const HALF_LOG_2PI=.5*log(2*PI)
// ---------------------------------------------------------------- random
export function rng(seed=1){
 let a=seed|0,spare=null
 const r={
  next(){a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296},
  normal(){if(spare!==null){const v=spare;spare=null;return v};let u=0;while(u<1e-12)u=r.next();const m=sqrt(-2*log(u)),t=2*PI*r.next();spare=m*sin(t);return m*cos(t)},
  int(n){return floor(r.next()*n)},
  shuffle(x){for(let i=x.length-1;i>0;i--){const j=r.int(i+1),t=x[i];x[i]=x[j];x[j]=t};return x},
  get state(){return [a,spare]},set state(v){a=v[0];spare=v[1]}
 }
 return r
}
// ---------------------------------------------------------------- network
const ACT={tanh:{f:Math.tanh,d:y=>1-y*y},relu:{f:x=>x>0?x:0,d:y=>y>0?1:0}}
// Fully connected net with flat parameters p and gradients g, batched. Layer l: W[out][in] then b[out].
export class MLP{
 constructor(sizes,{act='tanh',outAct=false,gain=1,rng:r=rng(1)}={}){
  this.sizes=sizes.slice();this.act=act;this.outAct=outAct;this.L=sizes.length-1
  this.off=[];let n=0
  for(let l=0;l<this.L;l++){this.off.push(n);n+=sizes[l]*sizes[l+1]+sizes[l+1]}
  this.n=n;this.p=new Float64Array(n);this.g=new Float64Array(n);this.cap=0
  for(let l=0;l<this.L;l++){
   const i=sizes[l],o=sizes[l+1],last=l===this.L-1&&!outAct
   const s=(last?gain:act==='relu'?sqrt(2):1)/sqrt(i)
   for(let k=0;k<i*o;k++)this.p[this.off[l]+k]=r.normal()*s
  }
 }
 ensure(B){
  if(B<=this.cap)return
  this.cap=B;this.a=this.sizes.map(s=>new Float64Array(B*s));this.d=this.sizes.map(s=>new Float64Array(B*s))
 }
 forward(x,B=1){
  this.ensure(B);this.x=x;const f=ACT[this.act].f
  for(let l=0;l<this.L;l++){
   const i=this.sizes[l],o=this.sizes[l+1],W=this.off[l],bo=W+i*o,inp=l?this.a[l]:x,out=this.a[l+1],p=this.p,act=l<this.L-1||this.outAct
   for(let b=0;b<B;b++)for(let j=0;j<o;j++){
    let s=p[bo+j];const w=W+j*i,q=b*i
    for(let k=0;k<i;k++)s+=p[w+k]*inp[q+k]
    out[b*o+j]=act?f(s):s
   }
  }
  return this.a[this.L].subarray(0,B*this.sizes[this.L])
 }
 // Accumulates into g and returns the gradient with respect to the input.
 backward(dy,B=1){
  const d=ACT[this.act].d,top=this.d[this.L]
  for(let k=0;k<B*this.sizes[this.L];k++)top[k]=dy[k]
  for(let l=this.L-1;l>=0;l--){
   const i=this.sizes[l],o=this.sizes[l+1],W=this.off[l],bo=W+i*o,inp=l?this.a[l]:this.x,out=this.a[l+1],dl=this.d[l+1],dp=this.d[l],p=this.p,g=this.g
   if(l<this.L-1||this.outAct)for(let k=0;k<B*o;k++)dl[k]*=d(out[k])
   dp.fill(0,0,B*i)
   for(let b=0;b<B;b++)for(let j=0;j<o;j++){
    const z=dl[b*o+j];if(z===0)continue
    g[bo+j]+=z;const w=W+j*i,q=b*i
    for(let k=0;k<i;k++){g[w+k]+=z*inp[q+k];dp[q+k]+=z*p[w+k]}
   }
  }
  return this.d[0].subarray(0,B*this.sizes[0])
 }
 zero(){this.g.fill(0)}
 copy(o){this.p.set(o.p)}
 soft(o,tau){for(let k=0;k<this.n;k++)this.p[k]+=tau*(o.p[k]-this.p[k])}
}
export class Adam{
 constructor(n,{lr=3e-4,b1=.9,b2=.999,eps=1e-8,clip=0}={}){Object.assign(this,{lr,b1,b2,eps,clip,t:0});this.m=new Float64Array(n);this.v=new Float64Array(n)}
 step(p,g,lr=this.lr){
  let s=1
  if(this.clip>0){let q=0;for(let k=0;k<g.length;k++)q+=g[k]*g[k];q=sqrt(q);if(q>this.clip)s=this.clip/(q+1e-12)}
  const t=++this.t,c1=1-this.b1**t,c2=1-this.b2**t
  for(let k=0;k<p.length;k++){
   const x=g[k]*s;this.m[k]=this.b1*this.m[k]+(1-this.b1)*x;this.v[k]=this.b2*this.v[k]+(1-this.b2)*x*x
   p[k]-=lr*(this.m[k]/c1)/(sqrt(this.v[k]/c2)+this.eps)
  }
 }
 save(){return {t:this.t,m:Array.from(this.m),v:Array.from(this.v)}}
 load(s){this.t=s.t;this.m.set(s.m);this.v.set(s.v)}
}
export class Norm{
 constructor(n,{clip=10}={}){this.n=n;this.clip=clip;this.mean=new Float64Array(n);this.var=new Float64Array(n).fill(1);this.count=1e-4}
 update(x){
  const c=this.count,t=c+1
  for(let k=0;k<this.n;k++){const d=x[k]-this.mean[k];this.mean[k]+=d/t;this.var[k]=(this.var[k]*c+d*d*c/t)/t}
  this.count=t
 }
 apply(x,out=new Float64Array(this.n)){for(let k=0;k<this.n;k++)out[k]=clamp((x[k]-this.mean[k])/sqrt(this.var[k]+1e-8),-this.clip,this.clip);return out}
 save(){return {mean:Array.from(this.mean),var:Array.from(this.var),count:this.count,clip:this.clip}}
 load(s){this.mean.set(s.mean);this.var.set(s.var);this.count=s.count}
}
// Running standard deviation of a discounted return, to scale rewards without changing their sign.
class Scale{
 constructor(gamma){this.g=gamma;this.m=0;this.v=1;this.c=1e-4;this.ret=new Map()}
 push(env,r,done){
  const x=(this.ret.get(env)??0)*this.g+r;this.ret.set(env,done?0:x)
  const t=this.c+1,d=x-this.m;this.m+=d/t;this.v=(this.v*this.c+d*d*this.c/t)/t;this.c=t
 }
 get std(){return sqrt(this.v+1e-8)}
}
const arr=x=>Array.from(x)
// ---------------------------------------------------------------- serialisation
const b64=u=>{let s='';for(let i=0;i<u.length;i+=0x8000)s+=String.fromCharCode.apply(null,u.subarray(i,i+0x8000));return btoa(s)}
export const enc=(f,T=Float64Array)=>b64(new Uint8Array(T.from(f).buffer))
export const dec=(s,T=Float64Array)=>{const t=atob(s),u=new Uint8Array(t.length);for(let i=0;i<t.length;i++)u[i]=t.charCodeAt(i);return new T(u.buffer)}
// ---------------------------------------------------------------- replay
class Replay{
 constructor(cap,od,ad){Object.assign(this,{cap,od,ad,n:0,i:0});this.o=new Float32Array(cap*od);this.a=new Float32Array(cap*ad);this.r=new Float32Array(cap);this.o2=new Float32Array(cap*od);this.d=new Float32Array(cap)}
 add(o,a,r,o2,d){
  const i=this.i,{od,ad}=this
  for(let k=0;k<od;k++){this.o[i*od+k]=o[k];this.o2[i*od+k]=o2[k]}
  if(typeof a==='number')this.a[i]=a;else for(let k=0;k<ad;k++)this.a[i*ad+k]=a[k]
  this.r[i]=r;this.d[i]=d;this.i=(i+1)%this.cap;this.n=min(this.n+1,this.cap)
 }
 sample(B,r,norm){
  const {od,ad}=this,s=new Float64Array(B*od),s2=new Float64Array(B*od),a=new Float64Array(B*ad),rw=new Float64Array(B),d=new Float64Array(B),t=new Float64Array(od),u=new Float64Array(od)
  for(let b=0;b<B;b++){
   const j=r.int(this.n)
   for(let k=0;k<od;k++){t[k]=this.o[j*od+k];u[k]=this.o2[j*od+k]}
   if(norm){norm.apply(t,t);norm.apply(u,u)}
   s.set(t,b*od);s2.set(u,b*od)
   for(let k=0;k<ad;k++)a[b*ad+k]=this.a[j*ad+k]
   rw[b]=this.r[j];d[b]=this.d[j]
  }
  return {s,s2,a,r:rw,d,B}
 }
}
const concat=(s,a,B,od,ad)=>{const x=new Float64Array(B*(od+ad));for(let b=0;b<B;b++){for(let k=0;k<od;k++)x[b*(od+ad)+k]=s[b*od+k];for(let k=0;k<ad;k++)x[b*(od+ad)+od+k]=a[b*ad+k]};return x}
const parts=n=>n.parts??[n]
// ---------------------------------------------------------------- behaviour cloning
// Supervised fit of the first dims outputs of a net. kind: tanh (action=tanh(out)), linear, softmax (Y = class indices).
export function fitBC(net,X,Y,{dims,kind='tanh',epochs=30,lr=1e-3,batch=128,seed=1}={}){
 const od=net.sizes[0],n=X.length/od,k=dims,top=net.sizes.at(-1),opt=new Adam(net.n,{lr,clip:1}),r=rng(seed),idx=Array.from({length:n},(_,i)=>i)
 let last=0
 for(let e=0;e<epochs;e++){
  r.shuffle(idx);let tot=0
  for(let s=0;s<n;s+=batch){
   const B=min(batch,n-s),x=new Float64Array(B*od),dy=new Float64Array(B*top)
   for(let b=0;b<B;b++)x.set(X.subarray(idx[s+b]*od,idx[s+b]*od+od),b*od)
   const out=net.forward(x,B);net.zero()
   for(let b=0;b<B;b++){
    const j=idx[s+b]
    if(kind==='softmax'){
     let m=-1e30;for(let q=0;q<k;q++)m=max(m,out[b*top+q]);let z=0;for(let q=0;q<k;q++)z+=exp(out[b*top+q]-m)
     for(let q=0;q<k;q++){const p=exp(out[b*top+q]-m)/z;dy[b*top+q]=(p-(q===Y[j]?1:0))/B}
     tot-=log(exp(out[b*top+Y[j]]-m)/z+1e-12)/n
    }else for(let q=0;q<k;q++){
     const o=out[b*top+q],p=kind==='tanh'?tanh(o):o,e0=p-Y[j*k+q]
     dy[b*top+q]=e0*(kind==='tanh'?1-p*p:1)/B;tot+=.5*e0*e0/n
    }
   }
   net.backward(dy,B);opt.step(net.p,net.g)
  }
  last=tot
 }
 return last
}
// ---------------------------------------------------------------- agents
class Base{
 constructor(name,{obs,act,config={},seed=1},defaults){
  this.name=name;this.obs=obs;this.actDim=act;this.seed=seed;this.cfg={...defaults,...config};this.rng=rng(seed)
  this.discrete=!!this.cfg.discrete;this.norm=new Norm(obs,{clip:this.cfg.obsClip??10});this.stats={steps:0,updates:0,episodes:0}
  this.x=new Float64Array(obs)
 }
 // Normalised copy of an observation. Statistics follow the data only while learning.
 nz(o,learn=false){
  if(!this.cfg.normObs){for(let k=0;k<this.obs;k++)this.x[k]=o[k];return this.x}
  if(learn&&this.freeze!==true)this.norm.update(o)
  return this.norm.apply(o,this.x)
 }
 nets(){return {}}
 extra(){return {}}
 setExtra(){}
 save(){
  const nets={};for(const [k,n] of Object.entries(this.nets()))nets[k]=parts(n).map(m=>enc(m.p))
  return {schema:'tanitrl-agent/1',algo:this.name,obs:this.obs,act:this.actDim,seed:this.seed,config:this.cfg,stats:{...this.stats},norm:this.norm.save(),nets,extra:this.extra(),rng:this.rng.state}
 }
 load(s){
  if(s.schema!=='tanitrl-agent/1'||s.algo!==this.name||s.obs!==this.obs||s.act!==this.actDim)throw Error('Saved agent does not match')
  for(const [k,n] of Object.entries(this.nets()))parts(n).forEach((m,i)=>m.p.set(dec(s.nets[k][i])))
  this.norm.load(s.norm);Object.assign(this.stats,s.stats);this.setExtra(s.extra);this.rng.state=s.rng;this.sync?.()
  return this
 }
 // Standalone deterministic policy description, see makePolicy.
 spec(n,post,actOut=this.actDim){
  const L=n.sizes.length-1
  let sizes=n.sizes.slice(),p=Array.from(n.p)
  if(n.sizes[L]!==actOut){ // keep the mean head only
   const i=n.sizes[L-1],o=n.sizes[L],W=n.off[L-1];p=Array.from(n.p.subarray(0,W+actOut*i)).concat(Array.from(n.p.subarray(W+o*i,W+o*i+actOut)));sizes[L]=actOut
  }
  const nz=this.norm
  return {schema:'tanitrl-policy/1',algo:this.name,sizes,act:n.act,post,obs:this.obs,actions:this.actDim,discrete:this.discrete,
   norm:this.cfg.normObs?{mean:Array.from(nz.mean),std:Array.from(nz.var,v=>sqrt(v+1e-8)),clip:nz.clip}:null,params:enc(p,Float32Array),dtype:'f32'}
 }
 // Behaviour cloning: X observations (arrays), Y actions (arrays) or class indices for discrete agents.
 pretrain(X,Y,o={}){
  const od=this.obs,A=this.actDim
  if(this.cfg.normObs){this.norm=new Norm(od,{clip:this.cfg.obsClip??10});for(const x of X)this.norm.update(x)}
  const Xn=new Float64Array(X.length*od),t=new Float64Array(od)
  for(let i=0;i<X.length;i++){this.cfg.normObs?this.norm.apply(X[i],t):t.set(X[i]);Xn.set(t,i*od)}
  let Yf=Y;if(!this.discrete){Yf=new Float64Array(X.length*A);Y.forEach((y,i)=>Yf.set(y,i*A))}
  const loss=this.fitPolicy(Xn,Yf,o);this.sync?.();return loss
 }
}
// ---- PPO
class PPO extends Base{
 constructor(o){
  super('ppo',o,{hidden:[64,64],activation:'tanh',lr:3e-4,vfLr:1e-3,gamma:.99,lambda:.95,clip:.2,epochs:8,batch:64,nSteps:2048,entropy:0,maxGrad:.5,targetKl:.03,initStd:.5,normObs:true,scaleReward:true,anneal:false,totalSteps:0,discrete:false})
  const c=this.cfg,r=this.rng,A=this.actDim
  this.pi=new MLP([this.obs,...c.hidden,A],{act:c.activation,gain:.01,rng:r});this.vf=new MLP([this.obs,...c.hidden,1],{act:c.activation,rng:r})
  this.ls=new Float64Array(A).fill(log(c.initStd));this.gls=new Float64Array(A)
  this.oPi=new Adam(this.pi.n,{lr:c.lr,clip:c.maxGrad});this.oVf=new Adam(this.vf.n,{lr:c.vfLr,clip:c.maxGrad});this.oLs=new Adam(A,{lr:c.lr})
  this.traj=new Map();this.last=new Map();this.count=0;this.scale=new Scale(c.gamma)
 }
 nets(){return {pi:this.pi,vf:this.vf}}
 extra(){return {ls:Array.from(this.ls),scale:[this.scale.m,this.scale.v,this.scale.c]}}
 setExtra(e){this.ls.set(e.ls);[this.scale.m,this.scale.v,this.scale.c]=e.scale}
 act(obs,explore=true,env=0){
  const A=this.actDim,x=this.nz(obs,explore),mu=this.pi.forward(x,1),a=new Array(A)
  if(this.discrete){
   const p=softmax(mu,A);let k=0
   if(explore){let u=this.rng.next();for(k=0;k<A-1;k++){u-=p[k];if(u<0)break}}else for(let j=1;j<A;j++)if(p[j]>p[k])k=j
   if(explore)this.last.set(env,{x:Float64Array.from(x),a:k,logp:log(p[k]+1e-12),v:this.vf.forward(x,1)[0]})
   return k
  }
  let logp=0;const raw=new Float64Array(A)
  for(let k=0;k<A;k++){
   const s=exp(this.ls[k]),e=explore?this.rng.normal():0;raw[k]=mu[k]+s*e;logp+=-.5*e*e-this.ls[k]-HALF_LOG_2PI
   a[k]=clamp(raw[k],-1,1)
  }
  if(explore)this.last.set(env,{x:Float64Array.from(x),a:raw,logp,v:this.vf.forward(x,1)[0]})
  return a
 }
 observe(t){
  const env=t.env??0,rec=this.last.get(env);if(!rec)return
  const done=t.terminated||t.truncated||t.done;let r=t.reward
  this.stats.steps++;if(done)this.stats.episodes++
  if(this.cfg.scaleReward){this.scale.push(env,r,done);r/=this.scale.std}
  let tr=this.traj.get(env);if(!tr)this.traj.set(env,tr=[])
  const nx=Float64Array.from(this.cfg.normObs?this.norm.apply(t.next,new Float64Array(this.obs)):t.next)
  if(done&&!t.terminated)r+=this.cfg.gamma*this.vf.forward(nx,1)[0]
  tr.push({...rec,r,done:!!done,nx:done?null:nx});this.count++;this.last.delete(env)
 }
 ready(){return this.count>=this.cfg.nSteps}
 update(){
  if(!this.ready())return null
  const c=this.cfg,A=this.actDim,od=this.obs,xs=[],as=[],lp=[],adv=[],ret=[]
  for(const tr of this.traj.values()){
   const n=tr.length;let g=0
   const nextV=!tr[n-1].done?this.vf.forward(tr[n-1].nx,1)[0]:0,a=new Float64Array(n)
   for(let i=n-1;i>=0;i--){
    const s=tr[i],cont=!s.done,nv=i===n-1?nextV:tr[i+1].v
    const d=s.r+(cont?c.gamma*nv:0)-s.v;g=d+(cont?c.gamma*c.lambda*g:0);a[i]=g
   }
   for(let i=0;i<n;i++){xs.push(tr[i].x);as.push(tr[i].a);lp.push(tr[i].logp);adv.push(a[i]);ret.push(a[i]+tr[i].v)}
  }
  const N=xs.length;let m=0,v=0;for(const q of adv)m+=q;m/=N;for(const q of adv)v+=(q-m)**2;const sd=sqrt(v/N+1e-8)
  const X=new Float64Array(N*od);xs.forEach((x,i)=>X.set(x,i*od))
  const idx=Array.from({length:N},(_,i)=>i),lr=c.anneal&&c.totalSteps?max(.05,1-this.stats.steps/c.totalSteps):1
  const st={loss:0,pl:0,vl:0,ent:0,kl:0,clipfrac:0};let nb=0,stop=false
  for(let e=0;e<c.epochs&&!stop;e++){
   this.rng.shuffle(idx)
   for(let s=0;s<N;s+=c.batch){
    const B=min(c.batch,N-s);if(B<4)continue
    const b={B,x:new Float64Array(B*od),a:new Float64Array(B*(this.discrete?1:A)),logp:new Float64Array(B),adv:new Float64Array(B),ret:new Float64Array(B)}
    for(let j=0;j<B;j++){const i=idx[s+j];b.x.set(X.subarray(i*od,i*od+od),j*od);if(this.discrete)b.a[j]=as[i];else b.a.set(as[i],j*A);b.logp[j]=lp[i];b.adv[j]=(adv[i]-m)/sd;b.ret[j]=ret[i]}
    const r=this.ppoGrad(b)
    this.oPi.step(this.pi.p,this.pi.g,c.lr*lr);this.oVf.step(this.vf.p,this.vf.g,c.vfLr*lr);if(!this.discrete)this.oLs.step(this.ls,this.gls,c.lr*lr)
    for(const k in st)st[k]+=r[k];nb++
    if(c.targetKl>0&&r.kl>1.5*c.targetKl){stop=true;break}
   }
  }
  for(const k in st)st[k]/=max(1,nb)
  this.traj.clear();this.count=0;this.stats.updates++;Object.assign(this.stats,st,{std:exp(this.ls[0])})
  return this.stats
 }
 ppoGrad(b){
  const {B}=b,A=this.actDim,c=this.cfg,lo=1-c.clip,hi=1+c.clip,ec=c.entropy
  this.pi.zero();this.vf.zero();this.gls.fill(0)
  const out=this.pi.forward(b.x,B),dout=new Float64Array(B*A)
  let pl=0,ent=0,kl=0,cf=0
  for(let i=0;i<B;i++){
   let logp=0,h=0,p
   if(this.discrete){p=softmax(out.subarray(i*A,i*A+A),A);const k=b.a[i];logp=log(p[k]+1e-12);for(let j=0;j<A;j++)h-=p[j]*log(p[j]+1e-12)}
   else for(let k=0;k<A;k++){const z=(b.a[i*A+k]-out[i*A+k])/exp(this.ls[k]);logp+=-.5*z*z-this.ls[k]-HALF_LOG_2PI;h+=this.ls[k]+HALF_LOG_2PI+.5}
   const ratio=exp(logp-b.logp[i]),ad=b.adv[i],clipped=(ad>=0&&ratio>hi)||(ad<0&&ratio<lo)
   pl+=-(clipped?clamp(ratio,lo,hi)*ad:ratio*ad);ent+=h;kl+=b.logp[i]-logp;cf+=clipped?1:0
   const g=clipped?0:-ad*ratio/B
   if(this.discrete){for(let j=0;j<A;j++)dout[i*A+j]=g*((j===b.a[i]?1:0)-p[j])+ec/B*p[j]*(log(p[j]+1e-12)+h)}
   else for(let k=0;k<A;k++){const s2=exp(2*this.ls[k]),d=b.a[i*A+k]-out[i*A+k];dout[i*A+k]=g*d/s2;this.gls[k]+=g*(d*d/s2-1)-ec/B}
  }
  this.pi.backward(dout,B)
  const v=this.vf.forward(b.x,B),dv=new Float64Array(B);let vl=0
  for(let i=0;i<B;i++){const e=v[i]-b.ret[i];dv[i]=e/B;vl+=.5*e*e/B}
  this.vf.backward(dv,B)
  return {loss:pl/B+vl-ec*ent/B,pl:pl/B,vl,ent:ent/B,kl:kl/B,clipfrac:cf/B}
 }
 fitPolicy(X,Y,o){this.ls.fill(log(this.cfg.initStd));return fitBC(this.pi,X,Y,{dims:this.actDim,kind:this.discrete?'softmax':'linear',...o,seed:this.seed})}
 policy(){return this.spec(this.pi,this.discrete?'argmax':'clip')}
}
function softmax(l,n){const p=new Float64Array(n);let m=-1e30,z=0;for(let k=0;k<n;k++)m=max(m,l[k]);for(let k=0;k<n;k++){p[k]=exp(l[k]-m);z+=p[k]};for(let k=0;k<n;k++)p[k]/=z;return p}
// ---- off-policy base: replay, twin critics, target networks
class OffPolicy extends Base{
 constructor(name,o,d){
  super(name,o,{hidden:[64,64],activation:'relu',lr:3e-4,gamma:.99,tau:.005,batch:64,start:1000,buffer:100000,utd:1,every:1,normObs:true,freezeAt:20000,...d})
  this.buf=new Replay(this.cfg.buffer,this.obs,this.discrete?1:this.actDim);this.due=0
 }
 critic(){const c=this.cfg;return new MLP([this.obs+this.actDim,...c.hidden,1],{act:c.activation,rng:this.rng})}
 ready(){return this.buf.n>=max(this.cfg.start,this.cfg.batch)}
 observe(t){
  const done=t.terminated||t.truncated||t.done;this.stats.steps++;if(done)this.stats.episodes++
  if(this.stats.steps>=this.cfg.freezeAt)this.freeze=true
  this.buf.add(t.obs,t.action,t.reward,t.next,t.terminated?1:0)
  this.due+=this.cfg.utd/this.cfg.every
 }
 update(){
  let st=null
  while(this.due>=1&&this.ready()){this.due-=1;st=this.learn(this.buf.sample(this.cfg.batch,this.rng,this.cfg.normObs?this.norm:null));this.stats.updates++}
  if(this.due>4)this.due=4
  return st
 }
 critGrad(q,b,y){
  const {B}=b,od=this.obs,ad=this.actDim,x=concat(b.s,b.a,B,od,ad);q.zero()
  const out=q.forward(x,B),dy=new Float64Array(B);let l=0
  for(let i=0;i<B;i++){const e=out[i]-y[i];dy[i]=e/B;l+=.5*e*e/B}
  q.backward(dy,B);return l
 }
}
// ---- SAC
const LS_LO=-5,LS_HI=2
class SAC extends OffPolicy{
 constructor(o){
  super('sac',o,{autoAlpha:true,alpha:.2,targetEntropy:null})
  const c=this.cfg,A=this.actDim
  this.pi=new MLP([this.obs,...c.hidden,2*A],{act:c.activation,gain:.1,rng:this.rng});this.q1=this.critic();this.q2=this.critic();this.t1=this.critic();this.t2=this.critic()
  this.sync();this.logAlpha=new Float64Array([log(c.alpha)]);this.gAlpha=new Float64Array(1)
  this.oPi=new Adam(this.pi.n,{lr:c.lr});this.o1=new Adam(this.q1.n,{lr:c.lr});this.o2=new Adam(this.q2.n,{lr:c.lr});this.oA=new Adam(1,{lr:c.lr})
  this.target=c.targetEntropy??-A
 }
 sync(){this.t1.copy(this.q1);this.t2.copy(this.q2)}
 nets(){return {pi:this.pi,q1:this.q1,q2:this.q2}}
 extra(){return {logAlpha:this.logAlpha[0]}}
 setExtra(e){this.logAlpha[0]=e.logAlpha}
 get alpha(){return exp(this.logAlpha[0])}
 // Squashed Gaussian sample; sg and tr are kept for the backward pass.
 sample(raw,eps,B){
  const A=this.actDim,a=new Float64Array(B*A),logp=new Float64Array(B),sg=new Float64Array(B*A),tr=new Float64Array(B*A)
  for(let i=0;i<B;i++)for(let k=0;k<A;k++){
   const mu=raw[i*2*A+k],t=tanh(raw[i*2*A+A+k]),ls=LS_LO+.5*(LS_HI-LS_LO)*(t+1),s=exp(ls),e=eps[i*A+k],u=mu+s*e,y=tanh(u)
   a[i*A+k]=y;sg[i*A+k]=s;tr[i*A+k]=t;logp[i]+=-.5*e*e-ls-HALF_LOG_2PI-log(1-y*y+1e-6)
  }
  return {a,logp,sg,tr}
 }
 act(obs,explore=true){
  const A=this.actDim,x=this.nz(obs,explore),raw=this.pi.forward(x,1),a=new Array(A)
  if(explore&&this.buf.n<this.cfg.start){for(let k=0;k<A;k++)a[k]=this.rng.next()*2-1;return a}
  const eps=new Float64Array(A);if(explore)for(let k=0;k<A;k++)eps[k]=this.rng.normal()
  const s=this.sample(raw,eps,1)
  for(let k=0;k<A;k++)a[k]=explore?s.a[k]:tanh(raw[k])
  return a
 }
 targets(b,eps2){
  const {B}=b,A=this.actDim,od=this.obs,s=this.sample(this.pi.forward(b.s2,B),eps2,B),x=concat(b.s2,s.a,B,od,A),y=new Float64Array(B),al=this.alpha
  const q1=this.t1.forward(x,B),q2=this.t2.forward(x,B)
  for(let i=0;i<B;i++)y[i]=b.r[i]+this.cfg.gamma*(1-b.d[i])*(min(q1[i],q2[i])-al*s.logp[i])
  return y
 }
 // Loss of the actor for fixed noise. Gradients land in pi.g.
 actorGrad(b,eps){
  const {B}=b,A=this.actDim,od=this.obs,al=this.alpha;this.pi.zero()
  const raw=this.pi.forward(b.s,B),s=this.sample(raw,eps,B),x=concat(b.s,s.a,B,od,A)
  const o1=this.q1.forward(x,B),o2=this.q2.forward(x,B),d1=new Float64Array(B),d2=new Float64Array(B);let loss=0,lp=0
  for(let i=0;i<B;i++){const m=min(o1[i],o2[i]);loss+=(al*s.logp[i]-m)/B;lp+=s.logp[i]/B;if(o1[i]<=o2[i])d1[i]=-1/B;else d2[i]=-1/B}
  this.q1.zero();this.q2.zero()
  const g1=Float64Array.from(this.q1.backward(d1,B)),g2=this.q2.backward(d2,B),dr=new Float64Array(B*2*A),w=od+A
  for(let i=0;i<B;i++)for(let k=0;k<A;k++){
   const y=s.a[i*A+k],e=eps[i*A+k],sg=s.sg[i*A+k],tr=s.tr[i*A+k],c=2*y*(1-y*y)/(1-y*y+1e-6),dA=g1[i*w+od+k]+g2[i*w+od+k]
   const du=dA*(1-y*y)+al/B*c,dls=du*sg*e-al/B
   dr[i*2*A+k]=du;dr[i*2*A+A+k]=dls*.5*(LS_HI-LS_LO)*(1-tr*tr)
  }
  this.pi.backward(dr,B);this.q1.zero();this.q2.zero()
  return {loss,logp:lp}
 }
 learn(b){
  const {B}=b,A=this.actDim,c=this.cfg
  const e2=new Float64Array(B*A),e1=new Float64Array(B*A);for(let k=0;k<B*A;k++){e2[k]=this.rng.normal();e1[k]=this.rng.normal()}
  const y=this.targets(b,e2),l1=this.critGrad(this.q1,b,y);this.o1.step(this.q1.p,this.q1.g)
  const l2=this.critGrad(this.q2,b,y);this.o2.step(this.q2.p,this.q2.g)
  const a=this.actorGrad(b,e1);this.oPi.step(this.pi.p,this.pi.g)
  if(c.autoAlpha){this.gAlpha[0]=-(a.logp+this.target);this.oA.step(this.logAlpha,this.gAlpha);this.logAlpha[0]=clamp(this.logAlpha[0],-10,3)}
  this.t1.soft(this.q1,c.tau);this.t2.soft(this.q2,c.tau)
  Object.assign(this.stats,{qLoss:(l1+l2)/2,piLoss:a.loss,alpha:this.alpha,entropy:-a.logp})
  return this.stats
 }
 fitPolicy(X,Y,o){return fitBC(this.pi,X,Y,{dims:this.actDim,kind:'tanh',...o,seed:this.seed})}
 policy(){return this.spec(this.pi,'tanh')}
}
// ---- TD3
class TD3 extends OffPolicy{
 constructor(o){
  super('td3',o,{noise:.15,policyNoise:.2,noiseClip:.5,delay:2,start:2000})
  const c=this.cfg,A=this.actDim
  this.pi=new MLP([this.obs,...c.hidden,A],{act:c.activation,gain:.1,rng:this.rng});this.tp=new MLP(this.pi.sizes,{act:c.activation});this.q1=this.critic();this.q2=this.critic();this.t1=this.critic();this.t2=this.critic()
  this.sync();this.oPi=new Adam(this.pi.n,{lr:c.lr});this.o1=new Adam(this.q1.n,{lr:c.lr});this.o2=new Adam(this.q2.n,{lr:c.lr});this.k=0
 }
 sync(){this.tp.copy(this.pi);this.t1.copy(this.q1);this.t2.copy(this.q2)}
 nets(){return {pi:this.pi,q1:this.q1,q2:this.q2}}
 act(obs,explore=true){
  const A=this.actDim,x=this.nz(obs,explore),out=this.pi.forward(x,1),a=new Array(A)
  if(explore&&this.buf.n<this.cfg.start){for(let k=0;k<A;k++)a[k]=this.rng.next()*2-1;return a}
  for(let k=0;k<A;k++)a[k]=clamp(tanh(out[k])+(explore?this.cfg.noise*this.rng.normal():0),-1,1)
  return a
 }
 targets(b,noise){
  const {B}=b,A=this.actDim,od=this.obs,c=this.cfg,o=this.tp.forward(b.s2,B),a2=new Float64Array(B*A)
  for(let k=0;k<B*A;k++)a2[k]=clamp(tanh(o[k])+clamp(c.policyNoise*noise[k],-c.noiseClip,c.noiseClip),-1,1)
  const x=concat(b.s2,a2,B,od,A),q1=this.t1.forward(x,B),q2=this.t2.forward(x,B),y=new Float64Array(B)
  for(let i=0;i<B;i++)y[i]=b.r[i]+c.gamma*(1-b.d[i])*min(q1[i],q2[i])
  return y
 }
 actorGrad(b){
  const {B}=b,A=this.actDim,od=this.obs,o=this.pi.forward(b.s,B),a=new Float64Array(B*A);this.pi.zero()
  for(let k=0;k<B*A;k++)a[k]=tanh(o[k])
  const q=this.q1.forward(concat(b.s,a,B,od,A),B),dq=new Float64Array(B);let loss=0
  for(let i=0;i<B;i++){loss-=q[i]/B;dq[i]=-1/B}
  this.q1.zero();const g=this.q1.backward(dq,B),w=od+A,dr=new Float64Array(B*A)
  for(let i=0;i<B;i++)for(let k=0;k<A;k++)dr[i*A+k]=g[i*w+od+k]*(1-a[i*A+k]**2)
  this.pi.backward(dr,B);this.q1.zero()
  return loss
 }
 learn(b){
  const {B}=b,A=this.actDim,c=this.cfg,n=new Float64Array(B*A);for(let k=0;k<B*A;k++)n[k]=this.rng.normal()
  const y=this.targets(b,n),l1=this.critGrad(this.q1,b,y);this.o1.step(this.q1.p,this.q1.g)
  const l2=this.critGrad(this.q2,b,y);this.o2.step(this.q2.p,this.q2.g)
  if(++this.k%c.delay===0){
   const l=this.actorGrad(b);this.oPi.step(this.pi.p,this.pi.g)
   this.tp.soft(this.pi,c.tau);this.t1.soft(this.q1,c.tau);this.t2.soft(this.q2,c.tau);this.stats.piLoss=l
  }
  this.stats.qLoss=(l1+l2)/2;return this.stats
 }
 fitPolicy(X,Y,o){return fitBC(this.pi,X,Y,{dims:this.actDim,kind:'tanh',...o,seed:this.seed})}
 policy(){return this.spec(this.pi,'tanh')}
}
// ---- DQN with double and dueling options. The dueling heads are linear, so a trained net folds into one plain MLP.
class Duel{
 constructor(i,h,A,act,r){this.trunk=new MLP([i,...h],{act,outAct:true,rng:r});this.v=new MLP([h.at(-1),1],{act,rng:r});this.a=new MLP([h.at(-1),A],{act,gain:.1,rng:r});this.parts=[this.trunk,this.v,this.a];this.A=A;this.sizes=[i,...h,A];this.act=act}
 forward(x,B){
  const f=this.trunk.forward(x,B),v=this.v.forward(f,B),a=this.a.forward(f,B),A=this.A;this.out=new Float64Array(B*A)
  for(let b=0;b<B;b++){let m=0;for(let k=0;k<A;k++)m+=a[b*A+k]/A;for(let k=0;k<A;k++)this.out[b*A+k]=v[b]+a[b*A+k]-m}
  return this.out
 }
 backward(dq,B){
  const A=this.A,dv=new Float64Array(B),da=new Float64Array(B*A)
  for(let b=0;b<B;b++){let s=0;for(let k=0;k<A;k++)s+=dq[b*A+k];dv[b]=s;for(let k=0;k<A;k++)da[b*A+k]=dq[b*A+k]-s/A}
  const f1=Float64Array.from(this.v.backward(dv,B)),f2=this.a.backward(da,B),h=this.trunk.sizes.at(-1),df=new Float64Array(B*h)
  for(let k=0;k<B*h;k++)df[k]=f1[k]+f2[k]
  return this.trunk.backward(df,B)
 }
 zero(){for(const p of this.parts)p.zero()}
 copy(o){this.parts.forEach((p,i)=>p.copy(o.parts[i]))}
 soft(o,t){this.parts.forEach((p,i)=>p.soft(o.parts[i],t))}
 // One plain MLP with the same outputs.
 fold(){
  const h=this.trunk.sizes.at(-1),A=this.A,m=new MLP([...this.sizes],{act:this.act}),t=this.trunk.n
  m.p.set(this.trunk.p);const Wv=this.v.p,Wa=this.a.p,bo=t+h*A
  for(let k=0;k<A;k++){
   for(let i=0;i<h;i++){let mean=0;for(let j=0;j<A;j++)mean+=Wa[j*h+i]/A;m.p[t+k*h+i]=Wa[k*h+i]-mean+Wv[i]}
   let mb=0;for(let j=0;j<A;j++)mb+=Wa[h*A+j]/A;m.p[bo+k]=Wa[h*A+k]-mb+Wv[h]
  }
  return m
 }
}
class DQN extends OffPolicy{
 constructor(o){
  super('dqn',{...o,config:{...o.config,discrete:true}},{hidden:[64,64],lr:1e-3,tau:1,targetEvery:500,double:true,dueling:false,epsStart:1,epsEnd:.05,epsSteps:20000,start:1000,huber:1,gamma:.99,batch:64,every:2,activation:'tanh'})
  const c=this.cfg,mk=()=>c.dueling?new Duel(this.obs,c.hidden,this.actDim,c.activation,this.rng):new MLP([this.obs,...c.hidden,this.actDim],{act:c.activation,rng:this.rng,gain:.1})
  this.q=mk();this.qt=mk();this.sync();this.opts=parts(this.q).map(p=>new Adam(p.n,{lr:c.lr,clip:10}));this.lastSync=0
 }
 sync(){this.qt.copy(this.q)}
 nets(){return {q:this.q}}
 get eps(){const c=this.cfg;return max(c.epsEnd,c.epsStart-(c.epsStart-c.epsEnd)*this.stats.steps/c.epsSteps)}
 act(obs,explore=true){
  const x=this.nz(obs,explore)
  if(explore&&(this.rng.next()<this.eps||this.buf.n<this.cfg.start*.2))return this.rng.int(this.actDim)
  const q=this.q.forward(x,1);let k=0;for(let j=1;j<this.actDim;j++)if(q[j]>q[k])k=j;return k
 }
 targets(b){
  const {B}=b,A=this.actDim,qt=this.qt.forward(b.s2,B).slice(),y=new Float64Array(B)
  const qo=this.cfg.double?this.q.forward(b.s2,B).slice():qt
  for(let i=0;i<B;i++){let k=0;for(let j=1;j<A;j++)if(qo[i*A+j]>qo[i*A+k])k=j;y[i]=b.r[i]+this.cfg.gamma*(1-b.d[i])*qt[i*A+k]}
  return y
 }
 qGrad(b,y){
  const {B}=b,A=this.actDim,dl=this.cfg.huber;this.q.zero()
  const q=this.q.forward(b.s,B),dq=new Float64Array(B*A);let l=0
  for(let i=0;i<B;i++){const k=b.a[i],e=q[i*A+k]-y[i],ae=abs(e);l+=(ae<=dl?.5*e*e:dl*(ae-.5*dl))/B;dq[i*A+k]=clamp(e,-dl,dl)/B}
  this.q.backward(dq,B);return l
 }
 learn(b){
  const y=this.targets(b),l=this.qGrad(b,y)
  parts(this.q).forEach((p,i)=>this.opts[i].step(p.p,p.g))
  const c=this.cfg
  if(c.tau>=1){if(this.stats.steps-this.lastSync>=c.targetEvery){this.sync();this.lastSync=this.stats.steps}}else this.qt.soft(this.q,c.tau)
  Object.assign(this.stats,{qLoss:l,epsilon:this.eps});return this.stats
 }
 fitPolicy(X,Y,o){
  const net=this.cfg.dueling?this.q.fold():this.q
  const l=fitBC(net,X,Y,{dims:this.actDim,kind:'softmax',...o,seed:this.seed})
  if(this.cfg.dueling){this.q.trunk.p.set(net.p.subarray(0,this.q.trunk.n));this.q.v.p.fill(0);this.q.a.p.set(net.p.subarray(this.q.trunk.n))}
  return l
 }
 policy(){return this.spec(this.cfg.dueling?this.q.fold():this.q,'argmax')}
}
// ---- CEM and ES: population search on the flat parameters of a deterministic policy
class Evo extends Base{
 constructor(name,o,d){
  super(name,o,{hidden:[32,32],activation:'tanh',pop:24,episodes:1,sigma:.3,normObs:true,normGens:3,...d})
  const c=this.cfg
  this.net=new MLP([this.obs,...c.hidden,this.actDim],{act:c.activation,rng:this.rng})
  this.mean=Float64Array.from(this.net.p);this.std=new Float64Array(this.net.n).fill(c.sigma);this.gen=0;this.slots=new Map();this.loaded=-2
  this.opt=new Adam(this.net.n,{lr:c.lr??.05});this.begin()
 }
 nets(){return {pi:this.net}}
 extra(){return {mean:enc(this.mean),std:enc(this.std),gen:this.gen}}
 setExtra(e){this.mean.set(dec(e.mean));this.std.set(dec(e.std));this.gen=e.gen;this.loaded=-2}
 begin(){
  const {pop,episodes}=this.cfg,N=this.net.n,r=this.rng
  this.cand=new Float64Array(pop*N);this.eps=new Float64Array(pop*N)
  for(let i=0;i<pop;i++){
   const mirror=this.name==='es'&&i%2===1
   for(let k=0;k<N;k++){
    this.eps[i*N+k]=mirror?-this.eps[(i-1)*N+k]:r.normal()
    this.cand[i*N+k]=this.mean[k]+this.std[k]*this.eps[i*N+k]
   }
  }
  if(this.name==='cem')this.cand.set(this.mean,0)
  this.queue=[];for(let e=0;e<episodes;e++)for(let i=0;i<pop;i++)this.queue.push(i)
  this.fit=new Float64Array(pop);this.finished=0;this.total=pop*episodes
 }
 load1(i){if(this.loaded===i)return;this.net.p.set(i<0?this.mean:this.cand.subarray(i*this.net.n,(i+1)*this.net.n));this.loaded=i}
 act(obs,explore=true,env=0){
  let s=null
  if(explore){s=this.slots.get(env);if(!s){s={cand:this.queue.length?this.queue.shift():-1,ret:0};this.slots.set(env,s)}}
  const x=this.nz(obs,explore&&this.gen<this.cfg.normGens);this.load1(explore?s.cand:-1)
  const out=this.net.forward(x,1),A=this.actDim
  if(this.discrete){let k=0;for(let j=1;j<A;j++)if(out[j]>out[k])k=j;return k}
  return Array.from(out,tanh)
 }
 observe(t){
  const s=this.slots.get(t.env??0);if(!s)return
  s.ret+=t.reward;this.stats.steps++
  if(t.terminated||t.truncated||t.done){
   this.slots.delete(t.env??0);this.stats.episodes++
   if(s.cand>=0){this.fit[s.cand]+=s.ret/this.cfg.episodes;this.finished++}
  }
 }
 ready(){return this.finished>=this.total}
 update(){
  if(!this.ready())return null
  const {pop}=this.cfg,N=this.net.n,order=Array.from({length:pop},(_,i)=>i).sort((a,b)=>this.fit[b]-this.fit[a])
  const best=this.fit[order[0]],avg=this.fit.reduce((x,y)=>x+y,0)/pop
  if(this.name==='cem'){
   const ne=max(2,Math.ceil(pop*(this.cfg.elite??.25))),m=new Float64Array(N),v=new Float64Array(N)
   for(let e=0;e<ne;e++)for(let k=0;k<N;k++)m[k]+=this.cand[order[e]*N+k]/ne
   for(let e=0;e<ne;e++)for(let k=0;k<N;k++)v[k]+=(this.cand[order[e]*N+k]-m[k])**2/ne
   const extra=(this.cfg.noise??.02)*.9**this.gen
   for(let k=0;k<N;k++){this.mean[k]=m[k];this.std[k]=.3*this.std[k]+.7*sqrt(v[k])+extra}
  }else{
   const rank=new Float64Array(pop);order.forEach((i,r)=>rank[i]=.5-r/(pop-1))
   const g=new Float64Array(N)
   for(let i=0;i<pop;i+=2)for(let k=0;k<N;k++)g[k]+=(rank[i]-rank[i+1])*this.eps[i*N+k]
   for(let k=0;k<N;k++)g[k]=-g[k]/(pop*this.cfg.sigma)
   this.opt.step(this.mean,g)
  }
  this.gen++;this.stats.updates=this.gen;Object.assign(this.stats,{best,mean:avg,gen:this.gen,sigma:this.std.reduce((x,y)=>x+y,0)/N})
  this.loaded=-2;this.begin();return this.stats
 }
 fitPolicy(X,Y,o){
  this.net.p.set(this.mean)
  const l=fitBC(this.net,X,Y,{dims:this.actDim,kind:this.discrete?'softmax':'tanh',...o,seed:this.seed});this.mean.set(this.net.p);this.loaded=-2;this.begin();return l
 }
 policy(){this.net.p.set(this.mean);this.loaded=-2;return this.spec(this.net,this.discrete?'argmax':'tanh')}
}
class CEM extends Evo{constructor(o){super('cem',o,{elite:.25,pop:32,sigma:.4})}}
class ES extends Evo{constructor(o){super('es',o,{pop:32,sigma:.1,lr:.03})}}
export const ALGOS={ppo:PPO,sac:SAC,td3:TD3,dqn:DQN,cem:CEM,es:ES}
export const names=Object.keys(ALGOS)
// create(name,{obs,act,config,seed}). act is the action dimension, or the number of actions when config.discrete (DQN always).
export function create(name,o){
 const K=ALGOS[name];if(!K)throw Error('Unknown algorithm '+name)
 if(!o||!(o.obs>0)||!(o.act>0))throw Error('create needs obs and act')
 return new K({seed:1,config:{},...o})
}
// Default hyperparameters per algorithm, for forms and docs.
export function defaults(name){return JSON.parse(JSON.stringify(create(name,{obs:2,act:2,config:{buffer:8}}).cfg))}
// ---------------------------------------------------------------- standalone policies
export function makePolicy(spec){
 const net=new MLP(spec.sizes,{act:spec.act}),flat=spec.dtype==='int8'?dequantize(spec):dec(spec.params,Float32Array)
 net.p.set(flat);const nz=spec.norm,x=new Float64Array(spec.obs),A=spec.actions
 const f=obs=>{
  for(let k=0;k<spec.obs;k++)x[k]=nz?clamp((obs[k]-nz.mean[k])/nz.std[k],-nz.clip,nz.clip):obs[k]
  const o=net.forward(x,1)
  if(spec.post==='argmax'){let k=0;for(let j=1;j<A;j++)if(o[j]>o[k])k=j;return k}
  const a=new Array(A);for(let k=0;k<A;k++)a[k]=spec.post==='tanh'?tanh(o[k]):clamp(o[k],-1,1)
  return a
 }
 f.spec=spec;return f
}
// 8 bit quantisation, one scale per tensor (weights and biases of each layer).
export function quantize(spec){
 const p=dec(spec.params,Float32Array),q=new Int8Array(p.length),scales=[],sz=spec.sizes;let o=0
 for(let l=0;l<sz.length-1;l++)for(const n of [sz[l]*sz[l+1],sz[l+1]]){
  let m=0;for(let k=0;k<n;k++)m=max(m,abs(p[o+k]));const s=m/127||1;scales.push(s)
  for(let k=0;k<n;k++)q[o+k]=Math.round(p[o+k]/s);o+=n
 }
 return {...spec,dtype:'int8',params:b64(new Uint8Array(q.buffer)),scales}
}
export function dequantize(spec){
 const t=atob(spec.params),q=new Int8Array(t.length),sz=spec.sizes,p=new Float64Array(t.length)
 for(let i=0;i<t.length;i++)q[i]=t.charCodeAt(i)<<24>>24
 let o=0,s=0
 for(let l=0;l<sz.length-1;l++)for(const n of [sz[l]*sz[l+1],sz[l+1]]){for(let k=0;k<n;k++)p[o+k]=q[o+k]*spec.scales[s];o+=n;s++}
 return p
}
