// Runs the robots of hall 5 in web workers. Every group of four robots has its own vehicle and its own driver place; clock and exchange of the pictures are those of halls 2 to 4.
import {LookShow} from './look-show.js'
import {actor,bodyActor,longer} from './truck-core.js'
export class TruckShow extends LookShow{
 constructor(n,core,stations,{fleet,...o}={}){super(n,core,stations,{hall:5,...o});this.fleet=fleet}
 async start(){
  const blocks=Math.ceil(this.n/4/this.threads),jobs=[],b0=this.core.body;let at=0
  for(let i=0;i<this.threads&&at<this.n;i++){const b=Math.min(blocks,Math.ceil((this.n-at)/4)),w=new Worker(new URL('./truck-worker.js',import.meta.url),{type:'module'});this.workers.push(w);this.first.push(at);w.count=Math.min(b*4,this.n-at);w.group=at/4;w.groups=b;at+=b*4;this.spare.push([])
   jobs.push(new Promise((ok,no)=>{w.onmessage=({data:m})=>{if(m.op==='ready')ok(m);else if(m.op==='error')no(Error(m.text))};w.onerror=e=>no(Error(e.message||'A thread of the hall did not start. The server must send the same two headers (COOP and COEP) for src/truck-*.js as for truck.html, see server.mjs.'));w.postMessage({op:'boot',kind:'show',module:this.core.module,parts:this.core.parts,blocks:b,b1:b0.h1,b2:b0.h2,h1:this.h1,h2:this.h2,seed:77+i*31,fleet:this.fleet.slice(w.group,w.group+b)})}))}
  await Promise.all(jobs);this.workers.forEach((w,i)=>w.onmessage=({data:m})=>{if(m.op==='step'){const f=this.frames.get(m.id);if(!f)return;f.parts[i]=m.frame;this.ms=Math.max(this.ms*.98,m.ms);if(!--f.left)f.done?.()}else if(m.op==='error')this.onError(m.text)});this.body(b0)
 }
 body(b){const params=bodyActor(b);for(const w of this.workers)w.postMessage({op:'body',params,mean:b.mean,scale:b.scale})}
 policy(p,head=0){this.now=p;const params=actor(p);for(const w of this.workers){w.postMessage({op:'policy',params,mean:p.mean,scale:p.scale,longer:longer(p)});w.postMessage({op:'head',head});w.postMessage({op:'tally'})}}
 // fleet: vehicle of every group of four robots
 vehicles(fleet){this.fleet=fleet;for(const w of this.workers)w.postMessage({op:'vehicle',list:Array.from({length:w.groups},(_,k)=>[k,fleet[w.group+k]])})}
 own(){}
 sense(){}
}
