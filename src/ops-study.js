// Study: how many systems can one operator watch at the same time? One shift of eight hours for many seeds and group sizes,
// judged with the limits that were fixed before the first measurement (ops-config.js, study). Runs in Node and in the page.
import {Center,HOUR} from './ops-center.js'
import {study} from './ops-config.js'
import {Rng,quantile} from './ops-random.js'
const {max,min,sqrt,round,floor}=Math
/** A mixed fleet for `n` systems in every operator's group: the shares of the default fleet (12 taxis, 10 bots, 4 humanoids). */
export function fleetFor(systems,mix={taxis:12,bots:10,humanoids:4}){
 const sum=mix.taxis+mix.bots+mix.humanoids,taxis=round(systems*mix.taxis/sum),bots=min(systems-taxis,round(systems*mix.bots/sum));return {taxis,bots,humanoids:systems-taxis-bots}
}
/** One shift. The hour before it counts as warm-up and is not measured. */
export function shift(config,{hours=8,warm=1,start=10}={}){
 const c=new Center(config,{start:(start-warm)*HOUR,record:'light',big:true,ready:true,rolling:true});c.advance(start*HOUR);
 // time in service, also of the state that lasts just now
 const inService=()=>c.k.hours+c.systems.reduce((a,s)=>a+(s.service?(c.t-s.since)/HOUR:0),0),k=c.k,n0={red:k.first.red.length,amber:k.first.amber.length,silent:k.silent.length,wrong:k.wrongP,released:k.released,asked:k.asked,alone:k.alone,km:k.km,hours:inService(),mrc:k.mrc,contacts:k.contacts,wait:k.wait.length,done:k.done.taxi+k.done.bot+k.done.humanoid},busy=o=>o.busy+(o.task?c.t-o.since:0),b0=c.crew.map(busy)
 const peaks=[];let last=b0.slice();for(let m=10;m<=hours*60;m+=10){c.advance(start*HOUR+m*60);c.crew.forEach((o,i)=>{const b=busy(o);peaks.push((b-last[i])/600);last[i]=b})}
 const red=k.first.red.slice(n0.red),amber=k.first.amber.slice(n0.amber),silent=k.silent.slice(n0.silent).map(q=>q[0]);for(const s of c.systems)if(s.silent&&c.t-s.silent.t>study.silent.seconds)silent.push(Infinity)
 // requests that still wait and are already too late count as too late
 for(const t of c.tasks.values()){const w=c.t-t.t0;if(t.first==null&&t.red&&w>study.red.seconds)red.push(Infinity);else if(t.first==null&&t.limit===30&&w>study.amber.seconds)amber.push(Infinity)}
 const T=hours*HOUR,ok=(l,s)=>l.filter(v=>v<=s).length
 return {red:[red.length,ok(red,study.red.seconds)],amber:[amber.length,ok(amber,study.amber.seconds)],silent:[silent.length,ok(silent,study.silent.seconds)],wrong:[k.released-n0.released,k.wrongP-n0.wrong],busy:c.crew.map((o,i)=>(busy(o)-b0[i])/T),peak:quantile(peaks,.95),
  asked:k.asked-n0.asked,alone:k.alone-n0.alone,km:k.km-n0.km,hours:inService()-n0.hours,mrc:k.mrc-n0.mrc,contacts:k.contacts-n0.contacts,done:k.done.taxi+k.done.bot+k.done.humanoid-n0.done,wait:quantile(k.wait.slice(n0.wait),.95),service:c.systems.filter(s=>s.service).length}
}
/** Red requests and hidden faults are rare, so one size alone gives a wide range. All tested sizes together give a narrow one:
 a line in the logit of the share over the group size, fitted by maximum likelihood, whole shifts drawn again for the 95 % range.
 levels: [{n, pairs:[[number, kept], …]}]. Returns for each size {p, low, high}. */
export function curve(levels,seed=1,draws=300){
 const fit=d=>{let a=3,b=0;for(let i=0;i<40;i++){let g0=0,g1=0,h0=1e-9,h1=0,h2=1e-9;for(const [n,m,k] of d){const x=n/20,p=1/(1+Math.exp(-(a+b*x))),w=m*p*(1-p),e=k-m*p;g0+=e;g1+=e*x;h0+=w;h1+=w*x;h2+=w*x*x}const D=h0*h2-h1*h1+1e-12,da=(h2*g0-h1*g1)/D,db=(h0*g1-h1*g0)/D,q=min(1,2/max(1e-9,Math.abs(da)+Math.abs(db)));a+=da*q;b+=db*q;if(Math.abs(da)+Math.abs(db)<1e-7)break}return n=>1/(1+Math.exp(-(a+b*n/20)))}
 const sum=l=>l.reduce((s,q)=>[s[0]+q[0],s[1]+q[1]],[0,0]),r=new Rng(seed),best=fit(levels.map(l=>[l.n,...sum(l.pairs)])),all=[]
 for(let i=0;i<draws;i++)all.push(fit(levels.map(l=>[l.n,...sum(l.pairs.map(()=>l.pairs[floor(r.u()*l.pairs.length)]))])))
 return levels.map(l=>{const v=all.map(f=>f(l.n));return {p:best(l.n),low:quantile(v,.025),high:quantile(v,.975)}})
}
/** Judges L1 and L5 with the curve over all sizes, when there are enough sizes. rows of a level: the results of shift(). */
export function smooth(levels){
 if(levels.length<4)return levels
 for(const [key,limit,name] of [['red',study.red.share,'L1'],['silent',study.silent.share,'L5']])curve(levels.map(l=>({n:l.n,pairs:l.pairs[key]}))).forEach((c,i)=>{levels[i][key]={...levels[i][key],fit:c};levels[i].ok[name]=c.low>=limit})
 return levels
}
export function wilson(k,n,z=1.96){if(!n)return [0,1];const p=k/n,d=1+z*z/n,m=p+z*z/2/n,w=z*sqrt(p*(1-p)/n+z*z/4/n/n);return [max(0,(m-w)/d),min(1,(m+w)/d)]}
/** Share over all shifts with the wider one of two 95 % ranges: single requests (Wilson) and whole shifts drawn again (bootstrap).
 sums: the second numbers are sums of probabilities, not counts, so only the bootstrap fits. */
export function share(pairs,seed=1,sums=false){
 let n=0,k=0;for(const [a,b] of pairs){n+=a;k+=b}if(!n)return {n:0,p:null,low:0,high:1}
 const r=new Rng(seed),W=wilson(k,n),B=[];for(let i=0;i<600;i++){let a=0,b=0;for(let j=0;j<pairs.length;j++){const q=pairs[floor(r.u()*pairs.length)];a+=q[0];b+=q[1]}if(a)B.push(b/a)}
 if(sums)return {n,p:k/n,low:quantile(B,.025),high:quantile(B,.975)}
 return {n,p:k/n,low:min(W[0],quantile(B,.025)),high:max(W[1],quantile(B,.975))}
}
export function average(list,seed=1){const r=new Rng(seed),m=l=>l.reduce((a,b)=>a+b,0)/l.length,B=[];for(let i=0;i<600;i++)B.push(m(list.map(()=>list[floor(r.u()*list.length)])));return {p:m(list),low:quantile(B,.025),high:quantile(B,.975)}}
/** The five limits for one group size. The unfavourable end of the 95 % range has to keep the limit. */
export function judge(rows){
 const red=share(rows.map(r=>r.red)),amber=share(rows.map(r=>r.amber)),silent=share(rows.map(r=>r.silent)),wrong=share(rows.map(r=>r.wrong),1,true),busy=average(rows.map(r=>r.busy.reduce((a,b)=>a+b,0)/r.busy.length)),sum=k=>rows.reduce((a,r)=>a+r[k],0)
 return {shifts:rows.length,pairs:{red:rows.map(r=>r.red),silent:rows.map(r=>r.silent)},red,amber,silent,wrong,busy,peak:average(rows.map(r=>r.peak)).p,wait:average(rows.map(r=>Number.isFinite(r.wait)?r.wait:0)).p,perHour:sum('asked')/sum('hours'),alone:sum('alone'),km:sum('km'),mrc:sum('mrc'),contacts:sum('contacts'),done:sum('done'),
  ok:{L1:red.low>=study.red.share,L2:amber.low>=study.amber.share,L3:busy.high<=study.busy,L4:wrong.high<=study.wrong,L5:silent.low>=study.silent.share}}
}
/** Shifts for one group size: every size gets the same number of system hours, so that small groups are not judged with less data. */
export const shiftsFor=(systems,exposure,{hours=8,least=20,most=600}={})=>max(least,min(most,Math.ceil(exposure/(systems*hours))))
/** Group sizes that keep all limits: the longest run of neighbouring tested sizes. levels: [{n, ok:{L1…L5}}], in growing order.
 n is the largest size of that run, from the smallest (operators with too little to do also make mistakes), stop what the next size breaks. */
export function capacity(levels,limits=['L1','L2','L3','L4','L5']){
 let best={n:0,from:0,stop:null,k:0},a=-1;const bad=q=>limits.filter(l=>!q.ok[l])
 levels.forEach((q,i)=>{if(bad(q).length){a=-1;return}if(a<0)a=i;if(i-a+1>=best.k)best={n:q.n,from:levels[a].n,k:i-a+1,stop:levels[i+1]?bad(levels[i+1]):null}})
 if(!best.n&&levels.length)best.stop=[...new Set(levels.flatMap(bad))];return best
}
