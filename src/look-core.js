// Engine of hall 4 (C++ compiled to WebAssembly) for one web worker: the looking brain (learns here) and the body with the hands-and-feet brain of hall 3.
import * as rig from './rig-core.js'
export const OBS=227,ALL=419,ACT=8,NS=233,INFO=24,LOOK=44,CARS=16,MEM=12,ROW=INFO+LOOK+CARS*8+MEM*4,PER=21,PLACES=6,NAVS=11,DT=.02
export const situations=['Follow the car ahead','Change to the left lane','Change to the right lane','Merge before the lane ends','Straight over the crossing','Turn right','Turn left','Zebra crossing','Pass a van in the way','Roundabout','Make way for the ambulance'],short=['Follow','Lane left','Lane right','Merge','Crossing','Turn right','Turn left','Zebra','Pass','Roundabout','Ambulance']
export const rules=['No sign','Give way','Priority road','Red light','Green light','No sign: right before left','Zebra crossing'],places=['Left window','Left mirror','Road','Cabin mirror','Right mirror','Right window'],reasons=['','Crash','Cut somebody off','Red light','Body fell','Held up the ambulance'],weather=['Day','Dusk','Night','Rain','Fog']
export const kinds=['','car','truck','bike','person','motorcycle','ambulance']
// index: number of the head in the engine; a policy file carries 20 + this number
export const heads=['Free: learns where to look','Fixed on the road','Always the same round','Told about every car, no looking','As a driving school teaches it']
export async function engine(module,parts={}){
 const memory=new WebAssembly.Memory({initial:64,maximum:32768}),x=(await WebAssembly.instantiate(module,{env:{memory}})).exports
 const put=b=>{const p=x.tg_alloc(b.byteLength);new Uint8Array(memory.buffer,p,b.byteLength).set(new Uint8Array(b));return p}
 const size=[OBS,ALL,ACT,NS,ROW,INFO,LOOK,CARS,MEM,rig.OBS,rig.ALL,rig.ACT,PER,PLACES,NAVS];if(size.some((v,i)=>x.tg_size(i)!==v))throw Error('The engine and the page have different versions.')
 return {x,memory,f32:(p,n)=>new Float32Array(memory.buffer,p,n),f64:(p,n)=>new Float64Array(memory.buffer,p,n),model:parts.model?put(parts.model):0,plans:parts.plans?put(parts.plans):0,bytes:()=>x.tg_bytes()}
}
const net=(i,a,b,o)=>a*(i+1)+b*(a+1)+o*(b+1)
export const paramCount=(h1,h2,c1,c2)=>net(OBS,h1,h2,ACT)+(c1?net(ALL,c1,c2,1):0)+ACT
// Policy file 'TGP2' as in the other halls; task 20: free head, 21: fixed, 22: always the same round, 23: told about every car, 24: driving school
export function readPolicy(buf){
 const v=new DataView(buf);if(buf.byteLength<56||String.fromCharCode(...new Uint8Array(buf,0,4))!=='TGP2')throw Error('This is not a policy file of hall 4.')
 const [obs,act,h1,h2,n,task,iters]=[...Array(7)].map((_,i)=>v.getInt32(4+4*i,true)),steps=v.getFloat64(32,true),[nc,c1,c2,algorithm]=[0,1,2,3].map(i=>v.getInt32(40+4*i,true))
 if(obs!==OBS||act!==ACT||nc!==ALL)throw Error('This policy was made for another hall.')
 if(!(h1>0&&h1<=512&&h2>0&&h2<=512&&c1>=0&&c1<=512&&c2>=0&&c2<=512)||n!==paramCount(h1,h2,c1,c2)||buf.byteLength!==56+4*(2*ALL+n))throw Error('This policy file is damaged.')
 const all=new Float32Array(buf.slice(56));for(const q of all)if(!Number.isFinite(q))throw Error('This policy file is damaged.')
 return {h1,h2,c1,c2,task,iters,steps,algorithm,mean:all.slice(0,ALL),scale:all.slice(ALL,2*ALL),params:all.slice(2*ALL)}
}
export function writePolicy(p){
 const buf=new ArrayBuffer(56+4*(2*ALL+p.params.length)),v=new DataView(buf);new Uint8Array(buf).set([84,71,80,50]);[OBS,ACT,p.h1,p.h2,p.params.length,p.task??20,p.iters].forEach((q,i)=>v.setInt32(4+4*i,q,true));v.setFloat64(32,p.steps,true);[ALL,p.c1,p.c2,p.algorithm??0].forEach((q,i)=>v.setInt32(40+4*i,q,true))
 const a=new Float32Array(buf,56);a.set(p.mean);a.set(p.scale,ALL);a.set(p.params,2*ALL);return buf
}
export const actor=p=>{const n=net(OBS,p.h1,p.h2,ACT),a=new Float32Array(n+ACT);a.set(p.params.subarray(0,n));a.set(p.params.subarray(p.params.length-ACT),n);return a}
export const bodyActor=rig.actor,readBody=rig.readPolicy
export async function loadEngine(base='public/'){
 const get=async p=>{const r=await fetch(base+p);if(!r.ok)throw Error('Cannot load '+p);return r.arrayBuffer()}
 const relaxed=WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,15,1,13,0,65,1,253,15,65,2,253,15,253,128,2,11]))
 const [w,model,plans,body]=await Promise.all([get('look-engine'+(relaxed?'':'-base')+'.wasm'),get('rig-model.bin'),get('rig-plans.bin'),get('look-body.bin')])
 return {module:await WebAssembly.compile(w),parts:{model,plans},body:rig.readPolicy(body),relaxed}
}
// numbers of one robot in the hall by name; r: its row after the poses of the body
export const view=r=>{const q=r.subarray(INFO,INFO+LOOK);return {wheel:r[0],gas:r[1],brake:r[2],fallen:r[13]>1.5,wheelWanted:r[16],gasWanted:r[17],brakeWanted:r[18],right:r[20],wrong:r[21],steerError:r[23],x:q[0],y:q[1],psi:q[2],v:q[3],yaw:q[4],yawv:q[5],nav:q[6],rule:q[7],go:q[8]>.5,done:q[9]>.5,line:q[10],laneEnd:q[11],light:q[12],why:q[13],t:q[14],scene:q[15],will:q[16],slow:q[17],ask:q[18]>.5,fade:q[19],lastNav:q[20],last:q[21],lastAge:q[22],sign:q[23],ages:[...q.subarray(24,30)],looked:q[30],since:q[31],gaze:q[34],vref:q[35],path:q[36],signAge:q[38],side:q[39],sky:q[40],lastWhy:q[41],siren:q[42],off:q[43]}}
export const zone=a=>{a*=57.29578;return a>70?0:a>28?1:a>-16?2:a>-46?3:a>-81?4:5}
