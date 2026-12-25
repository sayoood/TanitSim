// Records drives of the TaniWorld pilot without a picture, for the driver places of TanitRLGym.
//   node gym/tools/record-drives.mjs <out folder>
// Writes drives.json: 25 Hz tracks of hand wheel angle (rad, + = right turn), throttle, brake, speed, position. The same start point, seed and
// options give the same drive again, so the film of a monitor can be made later (gym/tools/film-drives.mjs).
import {writeFileSync,mkdirSync} from 'fs'
import {pathToFileURL} from 'url'
import {createSim,step,pilot,zones,DT} from '../../src/sim.js'
export const SECS=60,WARM=4,HZ=25
export const options=(seed,density)=>({workCrew:true,smoothTraffic:true,orbitPreview:true,refeMode:'original',repeaters:false,egoModel:'q4',seed,density})
// Progressive steer-by-wire: 13:1 around the centre, lock at about 140 degrees, so that both hands can stay on the wheel
export const handWheel=r=>Math.sign(r)*2.6*(1-Math.exp(-5*Math.abs(r)))
const smooth=(a,sg)=>{const n=Math.ceil(3*sg),k=Array.from({length:2*n+1},(_,i)=>Math.exp(-.5*((i-n)/sg)**2)),s=k.reduce((x,y)=>x+y);return a.map((_,i)=>{let v=0;for(let j=-n;j<=n;j++)v+=k[j+n]*a[Math.max(0,Math.min(a.length-1,i+j))];return v/s})}
export function drive(zone,seed,density=32,secs=SECS){
 const s=createSim(zone,options(seed,density)),n=60*(secs+WARM+1),r=[]
 for(let i=0;i<n;i++){step(s,pilot(s));const e=s.ego;r.push([handWheel(e.steer),e.throttle,e.braking,e.v,e.x,e.z,e.h])}
 // a driver turns the wheel and moves the foot smoothly: zero phase filter, 0.12 s
 const col=k=>r.map(x=>x[k]),w=smooth(col(0),7),t=smooth(col(1),6),b=smooth(col(2),6)
 const at=(a,q)=>{const i=Math.floor(q),f=q-i;return a[i]*(1-f)+a[Math.min(i+1,a.length-1)]*f}
 const out={wheel:[],throttle:[],brake:[],v:[],x:[],z:[],h:[]}
 for(let i=0;i<secs*HZ;i++){const q=(WARM+i/HZ)*60;out.wheel.push(at(w,q));out.throttle.push(at(t,q));out.brake.push(at(b,q));out.v.push(at(col(3),q));out.x.push(at(col(4),q));out.z.push(at(col(5),q));out.h.push(r[Math.round(q)][6])}
 const d=(a)=>a.slice(1).map((v,i)=>Math.abs(v-a[i])*HZ)
 return {zone,name:zones[zone].name,seed,density,...out,contacts:s.contacts,stat:{maxWheel:Math.max(...out.wheel.map(Math.abs)),rate:Math.max(...d(out.wheel)),rms:Math.sqrt(out.wheel.reduce((a,v)=>a+v*v,0)/out.wheel.length),meters:out.v.reduce((a,v)=>a+v/HZ,0),brakes:out.brake.filter(v=>v>.05).length/out.brake.length,thr:Math.max(...out.throttle),brk:Math.max(...out.brake),both:out.brake.filter((v,i)=>v>.05&&out.throttle[i]>.05).length/HZ}}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const dir=process.argv[2];mkdirSync(dir,{recursive:true});const all=[]
 for(let z=0;z<zones.length;z++)for(const seed of [11,12]){
  try{const d=drive(z,seed);all.push(d);const s=d.stat;console.log(String(z).padStart(2),seed,d.name.padEnd(22),'wheel max',(s.maxWheel*57.3).toFixed(0).padStart(4),'deg rms',(s.rms*57.3).toFixed(0).padStart(3),'rate',(s.rate*57.3).toFixed(0).padStart(4),'deg/s  m',s.meters.toFixed(0).padStart(5),'throttle',s.thr.toFixed(2),'brake',s.brk.toFixed(2),'braking',(100*s.brakes).toFixed(0)+'%','both',s.both.toFixed(1)+'s','contacts',d.contacts)}
  catch(e){console.log(z,seed,zones[z].name,'failed',e.message)}
 }
 writeFileSync(dir+'/drives.json',JSON.stringify(all,(k,v)=>typeof v==='number'?+v.toFixed(4):v));console.log(all.length,'drives')
}
