// Runs the robots of hall 4 in web workers: every robot has its own body, its own car and its own traffic. Clock and exchange of the pictures are those of halls 2 and 3.
import {RigShow} from './rig-show.js'
import {actor,bodyActor} from './look-core.js'
export class LookShow extends RigShow{
 constructor(n,core,stations,o={}){super(n,core,stations,{hall:4,h1:256,h2:160,...o})}
 async start(){
  const blocks=Math.ceil(this.n/4/this.threads),jobs=[],b0=this.core.body;let at=0
  for(let i=0;i<this.threads&&at<this.n;i++){const b=Math.min(blocks,Math.ceil((this.n-at)/4)),w=new Worker(new URL('./look-worker.js',import.meta.url),{type:'module'});this.workers.push(w);this.first.push(at);w.count=Math.min(b*4,this.n-at);at+=b*4;this.spare.push([])
   jobs.push(new Promise((ok,no)=>{w.onmessage=({data:m})=>{if(m.op==='ready')ok(m);else if(m.op==='error')no(Error(m.text))};w.onerror=e=>no(Error(e.message||'A thread of the hall stopped.'));w.postMessage({op:'boot',kind:'show',module:this.core.module,parts:this.core.parts,blocks:b,b1:b0.h1,b2:b0.h2,h1:this.h1,h2:this.h2,seed:77+i*31})}))}
  await Promise.all(jobs);this.workers.forEach((w,i)=>w.onmessage=({data:m})=>{if(m.op==='step'){const f=this.frames.get(m.id);if(!f)return;f.parts[i]=m.frame;this.ms=Math.max(this.ms*.98,m.ms);if(!--f.left)f.done?.()}else if(m.op==='error')this.onError(m.text)})
  const params=bodyActor(b0);for(const w of this.workers)w.postMessage({op:'body',params,mean:b0.mean,scale:b0.scale})
 }
 policy(p,head=0){this.now=p;const params=actor(p);for(const w of this.workers){w.postMessage({op:'policy',params,mean:p.mean,scale:p.scale});w.postMessage({op:'head',head});w.postMessage({op:'tally'})}}
 at(i){for(let k=this.workers.length-1;k>=0;k--)if(i>=this.first[k])return [this.workers[k],i-this.first[k]];return []}
 own(i,on){const [w,j]=this.at(i);w?.postMessage({op:'own',i:j,on})}
 sense(i,rows,sign,t,scene){const [w,j]=this.at(i);w?.postMessage({op:'sense',i:j,rows,sign,t,scene})}
 // list of [robot, situation, rule, weather, begin now]; -1: everything
 only(list){this.workers.forEach((w,k)=>{const l=list.filter(q=>q[0]>=this.first[k]&&q[0]<this.first[k]+w.count).map(q=>[q[0]-this.first[k],...q.slice(1)]);if(l.length)w.postMessage({op:'only',list:l})})}
 seed(list){this.workers.forEach((w,k)=>{const l=list.filter(q=>q[0]>=this.first[k]&&q[0]<this.first[k]+w.count).map(q=>[q[0]-this.first[k],q[1]]);if(l.length)w.postMessage({op:'seed',list:l})})}
 place(){}
 films(){}
}
