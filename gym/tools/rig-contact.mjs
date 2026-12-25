// Do the hands really hold the wheel, and is the body calm? Measures what a person sees in halls 2 and 3, with the engine of the page.
//   node gym/tools/rig-contact.mjs [--policy=public/rig-policy-3.bin] [--engine=public/rig-engine.wasm] [--model= --plans= --drives=] [--robots=96] [--seconds=70] [--hall=2: no driving] [--dump=<file for gym/model/look_through.py>] [--json]
// Hands: distance from the middle of the closed hand to the core of the rim, in the whole time of driving. Calm: turning rate of the pelvis against the plan.
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL,fileURLToPath} from 'node:url'
import path from 'node:path'
import * as I from '../../src/rig-core.js'
const root=path.join(path.dirname(fileURLToPath(import.meta.url)),'../..'),buf=p=>{const b=readFileSync(path.resolve(root,p));return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}
const turn=(q,v)=>{const [X,Y,Z,w]=q,a=Y*v[2]-Z*v[1]+w*v[0],b=Z*v[0]-X*v[2]+w*v[1],c=X*v[1]-Y*v[0]+w*v[2];return [v[0]+2*(Y*c-Z*b),v[1]+2*(Z*a-X*c),v[2]+2*(X*b-Y*a)]}
const mul=(a,b)=>[a[3]*b[0]+a[0]*b[3]+a[1]*b[2]-a[2]*b[1],a[3]*b[1]-a[0]*b[2]+a[1]*b[3]+a[2]*b[0],a[3]*b[2]+a[0]*b[1]-a[1]*b[0]+a[2]*b[3],a[3]*b[3]-a[0]*b[0]-a[1]*b[1]-a[2]*b[2]]
export const quantile=(a,f)=>a.length?Float64Array.from(a).sort()[Math.min(a.length-1,Math.floor(f*a.length))]:NaN
export const rms=a=>Math.sqrt(a.reduce((s,v)=>s+v*v,0)/Math.max(1,a.length))
/** runs robots through whole trips (in, drive, out) without exploration. start: 0 from the door, or 'drive', 'leave' */
export async function measure({engine='public/rig-engine.wasm',model='public/rig-model.bin',plans='public/rig-plans.bin',drives='public/gym-drives.bin',policy='public/rig-policy-3.bin',robots=96,seconds=70,start='enter',hall=3,each=null,explore=0}={}){
 const G=(await import(pathToFileURL(path.join(root,'public/rig-model.js')).href)).default,e=await I.engine(await WebAssembly.compile(buf(engine)),{model:buf(model),plans:buf(plans),drives:buf(drives)}),{x}=e,p=I.readPolicy(buf(policy)),W=x.tg_width(),n=Math.ceil(robots/W)*W,nb=G.bodies.length
 x.tg_show_init(e.model,e.plans,e.drives,n/W,p.h1,p.h2,5,hall===2?0:.3);const a=I.actor(p);e.f32(x.tg_show_params(),a.length).set(a);e.f32(x.tg_show_mean(),I.ALL).set(p.mean);e.f32(x.tg_show_scale(),I.ALL).set(p.scale);for(let i=0;i<n;i++)x.tg_show_set(i,start==='enter'?1:start==='leave'?-1:0,i%12,start==='enter'?0:18)
 const c=G.wheel.center,t=G.wheel.tilt,ax=[Math.cos(t),0,-Math.sin(t)],hands=[[],[]],grip=[[],[]],steer=[],first=[],stage={},last=[],since=new Float64Array(n),H=[22,36],HAND=[G.bodies.indexOf('left_wrist_yaw_link'),G.bodies.indexOf('right_wrist_yaw_link')];let drivesDone=0,drivesBegun=0,falls=0
 for(let s=0;s<seconds*50;s++){x.tg_show_step(explore);const B=e.f32(x.tg_pose(),n*nb*8),F=e.f32(x.tg_info(),n*I.INFO);each?.(s,B,F,n,nb)
  for(let i=0;i<n;i++){const o=i*I.INFO,dir=F[o+6],was=last[i];if(F[o+13]>.5){if(was&&!was.down){falls++}last[i]={down:true};continue}
   const drive=Math.abs(dir)<.5,at=b=>{const k=(i*nb+b)*8;return [[B[k],B[k+1],B[k+2]],[B[k+4],B[k+5],B[k+6],B[k+7]]]}
   if(drive){const begun=!was?.drive;if(begun){drivesBegun++;since[i]=s}const off=HAND.map((b,h)=>{const [P,q]=at(b),g=turn(q,[.106,h?.038:-.038,0]),d=[0,1,2].map(j=>P[j]+g[j]-c[j]),z=d[0]*ax[0]+d[1]*ax[1]+d[2]*ax[2];return 1e3*Math.hypot(z,Math.hypot(...d.map((v,j)=>v-z*ax[j]))-G.wheel.R)});if(begun)first.push(off);off.forEach((v,h)=>{hands[h].push(v);grip[h].push(F[o+8+h])});if(s-since[i]>50)steer.push(57.2958*(F[o]-F[o+16]))}else if(was?.drive)drivesDone++
   const [,q]=at(0);if(!drive){const k=I.stageOf(F[o+5]),name=(dir>0?'in: ':'out: ')+I.stages[k][dir>0?2:3];if(was&&!was.down&&!was.drive&&was.q){const d=mul(q,[-was.q[0],-was.q[1],-was.q[2],was.q[3]]),r=2*57.2958/.02;(stage[name]??={tilt:[],turn:[]}).tilt.push(Math.hypot(d[0],d[1])*r);stage[name].turn.push(Math.abs(d[2])*r)}}last[i]={drive,q}}}
 return {hands,grip,steer,first,stage,drivesBegun,drivesDone,falls,robots:n}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const arg=(k,d)=>process.argv.find(a=>a.startsWith('--'+k+'='))?.slice(k.length+3)??d,o={};for(const k of ['engine','model','plans','drives','policy','start'])if(arg(k,''))o[k]=arg(k,'');for(const k of ['robots','seconds','hall','explore'])if(arg(k,''))o[k]=+arg(k,'')
 const dump=arg('dump',''),rows=[],every=+arg('every',10),keep=+arg('keep',12);if(dump)o.each=(s,B,F,n,nb)=>{if(s%every)return;for(let i=0;i<Math.min(n,keep);i++)rows.push(Float32Array.from([s*.02,i,...F.subarray(i*I.INFO,(i+1)*I.INFO),...B.subarray(i*nb*8,(i+1)*nb*8)]))}
 const m=await measure(o);if(dump){const w=rows[0].length,b=new Float32Array(rows.length*w);rows.forEach((r,k)=>b.set(r,k*w));writeFileSync(dump,Buffer.from(b.buffer));console.log('written',rows.length,'postures of',w,'numbers')}
 const r=v=>+v.toFixed(1),side=h=>({median:r(quantile(m.hands[h],.5)),p99:r(quantile(m.hands[h],.99)),off:r(100*m.hands[h].filter(v=>v>40).length/Math.max(1,m.hands[h].length)),grip:r(quantile(m.grip[h],.5)),loose:r(100*m.grip[h].filter(v=>v<.5).length/Math.max(1,m.grip[h].length))})
 const out={left:side(0),right:side(1),start:m.first.filter(v=>Math.max(...v)<40).length+' of '+m.first.length,steer:{median:+quantile(m.steer.map(Math.abs),.5).toFixed(2),p90:+quantile(m.steer.map(Math.abs),.9).toFixed(2),rms:+rms(m.steer).toFixed(2)},drives:m.drivesDone+' of '+m.drivesBegun,falls:m.falls,stages:Object.fromEntries(Object.entries(m.stage).map(([k,v])=>[k,{tilt:r(rms(v.tilt)),tilt99:r(quantile(v.tilt,.99)),turn:r(rms(v.turn))}]))}
 if(process.argv.includes('--json'))console.log(JSON.stringify(out));else{for(const h of ['left','right'])console.log(h.padEnd(5),'hand while driving: middle of the hand to the core of the rim',out[h].median,'mm (99 %:',out[h].p99+'), more than 40 mm away',out[h].off,'% of the time, grip',out[h].grip,'N, no contact',out[h].loose,'%');console.log('both hands on the rim when the drive begins:',out.start,'| steering error: median',out.steer.median,'deg, 90 %',out.steer.p90,', rms',out.steer.rms,'| drives finished',out.drives,'| falls',out.falls);for(const [k,v] of Object.entries(out.stages))console.log(k.padEnd(30),'tilting',String(v.tilt).padStart(5),'deg/s rms, 99 %',String(v.tilt99).padStart(5),'| turning',String(v.turn).padStart(5))}
}
