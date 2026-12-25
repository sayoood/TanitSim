// Runs the robots of halls 2 and 3 in web workers and feeds a RigStations object. Each robot has its own physics and repeats the whole task for ever.
import {DT,LENGTH,SERVICE_LENGTH,actor} from './rig-core.js'
import gym from '../public/gym-model.js'
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
export class RigShow{
 constructor(n,core,stations,{hall=2,threads,h1=256,h2=192,onError=()=>{}}={}){Object.assign(this,{n,core,stations,hall,h1,h2,onError,id:0,frames:new Map(),time:0,shown:-1,workers:[],first:[],spare:[],ms:0,rtf:1,explore:0,paused:false,threads:threads??clamp(Math.ceil(n/40),1,clamp((navigator.hardwareConcurrency||4)>>1,1,8))})}
 async start(){
  const blocks=Math.ceil(this.n/4/this.threads),jobs=[];let at=0
  for(let i=0;i<this.threads&&at<this.n;i++){const b=Math.min(blocks,Math.ceil((this.n-at)/4)),w=new Worker(new URL('./rig-worker.js',import.meta.url),{type:'module'});this.workers.push(w);this.first.push(at);w.count=Math.min(b*4,this.n-at);at+=b*4;this.spare.push([])
   jobs.push(new Promise((ok,no)=>{w.onmessage=({data:m})=>{if(m.op==='ready')ok(m);else if(m.op==='error')no(Error(m.text))};w.onerror=e=>no(Error(e.message||'A thread of the hall stopped.'));w.postMessage({op:'boot',kind:'show',module:this.core.module,parts:this.core.parts,blocks:b,h1:this.h1,h2:this.h2,seed:77+i*31,drive:this.hall===3?.3:0})}))}
  await Promise.all(jobs);const F=gym.films;if(this.hall===3)this.workers.forEach((w,k)=>w.postMessage({op:'films',list:Array.from({length:w.count},(_,i)=>F[(this.first[k]+i)%F.length].trace)}));this.workers.forEach((w,i)=>w.onmessage=({data:m})=>{if(m.op==='step'){const f=this.frames.get(m.id);if(!f)return;f.parts[i]=m.frame;this.ms=Math.max(this.ms*.98,m.ms);if(!--f.left)f.done?.()}else if(m.op==='error')this.onError(m.text)})
 }
 policy(p){if(p.h1!==this.h1||p.h2!==this.h2)throw Error('This policy has another size than the network of the hall.');this.now=p;const params=actor(p);for(const w of this.workers)w.postMessage({op:'policy',params,mean:p.mean,scale:p.scale,cols:p.cols})}
 // how: 'mixed' spreads the robots over the whole task, so there is always something to see; 'start' lets all begin in front of the door
 place(how='mixed'){const c=[];for(let i=0;i<this.n;i++){const u=(i*.61803)%1,v=(i*.7548)%1;if(this.hall===3&&how!=='start'&&(how==='service'||u>.42)){const d=u%.2<.1?2:3;c.push([d,Math.floor(v*5)/5*SERVICE_LENGTH[d-2]*.9]);continue}c.push(how==='start'?[1,0]:u<(this.hall===3?.22:.55)?[1,i%3?Math.floor(v*4)*4.4:0]:this.hall===3&&u<.34?[0,LENGTH]:[-1,i%3?LENGTH-Math.floor(v*3)*4.6:LENGTH])}
  this.workers.forEach((w,k)=>{const list=[];for(let i=0;i<w.count;i++){const j=this.first[k]+i;list.push([i,c[j][0],j*7+3,c[j][1]])}w.postMessage({op:'place',list})})}
 request(){const id=this.id++,f={parts:[],left:this.workers.length};f.ready=new Promise(r=>f.done=r);this.frames.set(id,f);this.workers.forEach((q,i)=>{const b=this.spare[i].pop();q.postMessage({op:'step',id,explore:this.explore,back:b},b?[b.buffer]:[])});return f}
 take(){const f=this.frames.get(this.shown+1);if(!f||f.left)return false;this.stations.push(f.parts,this.first);f.parts.forEach((p,i)=>this.spare[i].push(p));this.frames.delete(++this.shown);return true}
 // Real time: a few physics steps are computed ahead of the picture. Returns the position between two physics steps.
 tick(dt){
  this.films();if(this.paused)return this.time-Math.floor(this.time);while(this.id<this.shown+5)this.request()
  const t0=this.time;let want=t0+dt/DT;while(want>=this.shown)if(!this.take()){want=Math.min(want,Math.max(this.shown-1e-4,0));break}
  this.time=Math.max(t0,want);this.rtf+=((this.time-t0)*DT/Math.max(dt,1e-3)-this.rtf)*.03;return this.time-Math.floor(this.time)
 }
 // The recorded drives on the screens of hall 3 run with the clock of the physics.
 get clock(){return Math.max(0,this.time)*DT%60}
 films(){const t=this.clock;for(const {video:v,texture:x} of this.stations.films??[]){if(v.readyState<2)continue;if(this.paused){if(!v.paused)v.pause();continue}const d=v.currentTime-t;if(v.paused&&!v.ended||v.ended&&t<2)v.play().catch(()=>{});if(Math.abs(d)>.6&&!v.seeking&&performance.now()-(v.at??0)>2000){v.at=performance.now();v.currentTime=Math.min(t+.1,59.9)}else v.playbackRate=clamp(this.rtf-d*.6,.25,2)}}
 // Exact time for films: waits for the physics.
 async advance(dt){const want=this.time+dt/DT;while(want>=this.shown){while(this.id<this.shown+3)this.request();await this.frames.get(this.shown+1).ready;this.take()}this.time=want;return want-Math.floor(want)}
 stop(){for(const w of this.workers)w.terminate();this.workers=[]}
}
