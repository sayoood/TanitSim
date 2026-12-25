// Runs the robots of the hall in web workers and feeds a Stations object. Each robot has its own physics and follows the film on its
// monitor. Used by the gym page and by the hall in TaniWorld.
import {FILMS} from './gym-stations.js'
import {DT} from './gym-core.js'
import model from '../public/gym-model.js'
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
export class Show{
 constructor(n,core,stations,{weights,threads,onError=()=>{}}={}){Object.assign(this,{n,core,stations,onError,goalWeights:weights??core.goal(0),id:0,frames:new Map(),time:0,shown:-1,workers:[],first:[],spare:[],ms:0,rtf:1,explore:0,paused:false,threads:threads??clamp(Math.ceil(n/200),1,clamp((navigator.hardwareConcurrency||4)>>1,1,8))})}
 async start(){
  const blocks=Math.ceil(this.n/4/this.threads),jobs=[];let at=0
  for(let i=0;i<this.threads&&at<this.n;i++){const b=Math.min(blocks,Math.ceil((this.n-at)/4)),w=new Worker(new URL('./gym-worker.js',import.meta.url),{type:'module'});this.workers.push(w);this.first.push(at);w.count=Math.min(b*4,this.n-at);at+=b*4;this.spare.push([])
   jobs.push(new Promise((ok,no)=>{w.onmessage=({data:m})=>{if(m.op==='ready')ok(m);else if(m.op==='error')no(Error(m.text))};w.onerror=e=>no(Error(e.message||'A thread of the hall stopped.'));w.postMessage({op:'boot',kind:'show',module:this.core.module,model:this.core.model,traces:this.core.drives,blocks:b,h1:128,h2:128,seed:77+i,weights:this.goalWeights})}))}
  await Promise.all(jobs);this.workers.forEach((w,i)=>w.onmessage=({data:m})=>{if(m.op==='step'){const f=this.frames.get(m.id);if(!f)return;f.parts[i]=m.frame;this.ms=Math.max(this.ms*.98,m.ms);if(!--f.left)f.done?.()}else if(m.op==='error')this.onError(m.text)})
 }
 policy(p){this.now=p;for(const w of this.workers)w.postMessage({op:'policy',params:p.params,mean:p.mean,scale:p.scale})}
 weights(w){this.goalWeights=w;for(const q of this.workers)q.postMessage({op:'goal',weights:w})}
 // all robots start their drive again at time t (seconds of the films)
 place(goal=0,t=0){this.workers.forEach((w,k)=>{const list=[];for(let i=0;i<w.count;i++)list.push([i,model.films[(this.first[k]+i)%FILMS].trace,t,goal===2?.1:1,goal===4?5.5:2.2]);w.postMessage({op:'place',list})})}
 request(){const id=this.id++,f={parts:[],left:this.workers.length},w=this.goalWeights,top=w[0]+w[1]+w[2]+w[3]+w[9];f.ready=new Promise(r=>f.done=r);this.frames.set(id,f);this.workers.forEach((q,i)=>{const b=this.spare[i].pop();q.postMessage({op:'step',id,explore:this.explore,mode:0,low:top*.70,high:top*.94,back:b},b?[b.buffer]:[])});return f}
 take(){const f=this.frames.get(this.shown+1);if(!f||f.left)return false;this.stations.push(f.parts,this.first);f.parts.forEach((p,i)=>this.spare[i].push(p));this.frames.delete(++this.shown);return true}
 // Real time: a few physics steps are computed ahead of the picture. Returns the position between two physics steps.
 tick(dt){
  if(this.paused){this.films();return this.time-Math.floor(this.time)}
  while(this.id<this.shown+5)this.request()
  const t0=this.time;let want=t0+dt/DT;while(want>=this.shown)if(!this.take()){want=Math.min(want,Math.max(this.shown-1e-4,0));break}
  this.time=Math.max(t0,want);this.rtf+=((this.time-t0)*DT/Math.max(dt,1e-3)-this.rtf)*.03;this.films();return this.time-Math.floor(this.time)
 }
 // Exact time for films: waits for the physics.
 async advance(dt){const want=this.time+dt/DT;while(want>=this.shown){while(this.id<this.shown+3)this.request();await this.frames.get(this.shown+1).ready;this.take()}this.time=want;return want-Math.floor(want)}
 films(){this.stations.films.forEach(({video:v},f)=>{if(f>=this.n||v.readyState<2||this.shown<1)return;if(this.paused){if(!v.paused)v.pause();return}const t=this.stations.info(f)[11],d=v.currentTime-t;if(v.paused)v.play().catch(()=>{});if(Math.abs(d)>.6&&!v.seeking&&performance.now()-(v.at??0)>2500){v.at=performance.now();v.currentTime=Math.min(t+.1*this.rtf,v.duration-.05)}else v.playbackRate=clamp(this.rtf*(1-d*.8),.25,2)})}
 stop(){for(const w of this.workers)w.terminate();this.workers=[];for(const {video} of this.stations.films)video.pause()}
}
