// Engine of hall 5 (C++ compiled to WebAssembly with -DHALL5) for one web worker: one looking brain and one hands-and-feet brain for a whole family of vehicles, from the car of hall 4 to a 40 t road train.
// Brains of halls 3 and 4 also work here: the new inputs (what the robot is told about its vehicle) get weight 0, so they do exactly what they did in the car.
import {ACT,INFO,CARS,MEM,PER,PLACES,NAVS,view as car} from './look-core.js'
export * from './look-core.js'
export const OBS=243,ALL=435,NS=275,LOOK=60,ROW=INFO+LOOK+CARS*8+MEM*4,CABS=9,FAMILY=17,VEHICLES=21
export const BODY={OBS:248,ALL:258,ACT:31}
// vehicle k of the engine: 0 car .. 16 road train, then four that no training has ever shown
export const strangers=['Delivery van','City bus, 12 m','Tractor alone','Longer trailer'],nameOf=k=>k>=FAMILY?strangers[k-FAMILY]:k===0?'Car':k<3?'Large car':k<7?'Van':k<9?'Lorry':k<16?'Tractor with trailer':'Road train, 40 t'
export const short=k=>k>=FAMILY?['Van','Bus','Solo','Long'][k-FAMILY]:k===0?'Car':k===16?'40 t':String(k)
export async function engine(module){
 const memory=new WebAssembly.Memory({initial:64,maximum:32768}),x=(await WebAssembly.instantiate(module,{env:{memory}})).exports
 const put=b=>{const p=x.tg_alloc(b.byteLength);new Uint8Array(memory.buffer,p,b.byteLength).set(new Uint8Array(b));return p}
 const size=[OBS,ALL,ACT,NS,ROW,INFO,LOOK,CARS,MEM,BODY.OBS,BODY.ALL,BODY.ACT,PER,PLACES,NAVS];if(size.some((v,i)=>x.tg_size(i)!==v)||x.tl_family(1)!==FAMILY||x.tl_family(2)!==VEHICLES)throw Error('The engine and the page have different versions.')
 return {x,memory,put,f32:(p,n)=>new Float32Array(memory.buffer,p,n),f64:(p,n)=>new Float64Array(memory.buffer,p,n),bytes:()=>x.tg_bytes()}
}
const net=(i,a,b,o)=>a*(i+1)+b*(a+1)+o*(b+1)
export const paramCount=(h1,h2,c1,c2)=>net(OBS,h1,h2,ACT)+(c1?net(ALL,c1,c2,1):0)+ACT
// S: sizes in this hall, O: sizes of the older hall whose files are taken too
function read(buf,S,O){
 const bad='This policy file is damaged.',v=new DataView(buf);if(buf.byteLength<56||String.fromCharCode(...new Uint8Array(buf,0,4))!=='TGP2')throw Error('This is not a policy file.')
 const [obs,act,h1,h2,n,task,iters]=[...Array(7)].map((_,i)=>v.getInt32(4+4*i,true)),steps=v.getFloat64(32,true),[nc,c1,c2,algorithm]=[0,1,2,3].map(i=>v.getInt32(40+4*i,true)),from=[S,O].find(q=>q.OBS===obs&&q.ALL===nc)
 if(!from||act!==S.ACT)throw Error('This policy was made for another hall.')
 if(!(h1>0&&h1<=512&&h2>0&&h2<=512&&c1>=0&&c1<=512&&c2>=0&&c2<=512)||n!==net(obs,h1,h2,act)+(c1?net(nc,c1,c2,1):0)+act||buf.byteLength<56+4*(2*nc+n))throw Error(bad)
 const all=new Float32Array(buf.slice(56,56+4*(2*nc+n)));for(const q of all)if(!Number.isFinite(q))throw Error(bad)
 const p={h1,h2,c1,c2,task,iters,steps,algorithm,mean:all.slice(0,nc),scale:all.slice(nc,2*nc),params:all.slice(2*nc)};return from===S?p:widen(p,O,S)
}
// the new inputs lie behind the old ones and before those that only the critic sees
export function widen(p,O,S){
 const d=S.OBS-O.OBS,mean=new Float32Array(S.ALL),scale=new Float32Array(S.ALL).fill(1),a0=net(O.OBS,p.h1,p.h2,S.ACT),out=new Float32Array(net(S.OBS,p.h1,p.h2,S.ACT)+(p.c1?net(S.ALL,p.c1,p.c2,1):0)+S.ACT);let r=0,w=0
 for(let i=0;i<O.ALL;i++){const j=i<O.OBS?i:i+d;mean[j]=p.mean[i];scale[j]=p.scale[i]}
 for(let j=0;j<p.h1;j++,r+=O.OBS,w+=S.OBS)out.set(p.params.subarray(r,r+O.OBS),w);let n=a0-p.h1*O.OBS;out.set(p.params.subarray(r,r+n),w);r+=n;w+=n
 if(p.c1){for(let j=0;j<p.c1;j++,r+=O.ALL,w+=S.ALL){out.set(p.params.subarray(r,r+O.OBS),w);out.set(p.params.subarray(r+O.OBS,r+O.ALL),w+S.OBS)}n=net(O.ALL,p.c1,p.c2,1)-p.c1*O.ALL;out.set(p.params.subarray(r,r+n),w);r+=n;w+=n}
 out.set(p.params.subarray(r),w);return {...p,mean,scale,params:out}
}
const HERE={OBS,ALL,ACT},HALL4={OBS:227,ALL:419,ACT},HALL3={OBS:238,ALL:248,ACT:31}
export const readPolicy=buf=>read(buf,HERE,HALL4),readBody=buf=>read(buf,BODY,HALL3)
// What this driver learned with at a right turn (SECOND_LOOK in gym/engine/truck.h). 1: it decides a second time before the cycle path, 2: it expects cyclists to stay on the cycle path, 4: it judges how hard a cyclist would have to brake, 8: it knows how long it has looked to the right.
// Its file says so in the field "algorithm" (times 16).
// Older drivers have 0 there and keep the rules they learned with, so their numbers stay the same
export const longer=p=>(p.algorithm??0)>>4&15
export function writePolicy(p){
 const buf=new ArrayBuffer(56+4*(2*ALL+p.params.length)),v=new DataView(buf);new Uint8Array(buf).set([84,71,80,50]);[OBS,ACT,p.h1,p.h2,p.params.length,p.task??20,p.iters].forEach((q,i)=>v.setInt32(4+4*i,q,true));v.setFloat64(32,p.steps,true);[ALL,p.c1,p.c2,p.algorithm??0].forEach((q,i)=>v.setInt32(40+4*i,q,true))
 const a=new Float32Array(buf,56);a.set(p.mean);a.set(p.scale,ALL);a.set(p.params,2*ALL);return buf
}
const cut=(p,obs,act)=>{const n=net(obs,p.h1,p.h2,act),a=new Float32Array(n+act);a.set(p.params.subarray(0,n));a.set(p.params.subarray(p.params.length-act),n);return a}
export const actor=p=>cut(p,OBS,ACT),bodyActor=p=>cut(p,BODY.OBS,BODY.ACT)
// head (JSON) and body of a packed file (gym/tools/truck-pack.py)
export const unpack=b=>{const n=new DataView(b).getUint32(0,true);return [JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,n))),4+n]}
export async function loadEngine(base='public/',body='truck-body.bin'){
 const get=async p=>{const r=await fetch(base+p);if(!r.ok)throw Error('Cannot load '+p);return r.arrayBuffer()}
 const relaxed=WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,15,1,13,0,65,1,253,15,65,2,253,15,253,128,2,11]))
 const [w,c,b]=await Promise.all([get('truck-engine'+(relaxed?'':'-base')+'.wasm'),get('truck-cabs.bin'),get(body)]),[head,at]=unpack(c),part=([o,n])=>c.slice(at+o,at+o+n)
 return {module:await WebAssembly.compile(w),parts:{models:head.cabs.map(q=>part(q.model)),plans:head.cabs.map(q=>part(q.plans))},cabs:head.cabs,body:readBody(b),relaxed}
}
// numbers of one robot by name: those of hall 4 and what is new here. gam: angle between tractor and trailer; tx, ty, th: middle and direction of the trailer; roll: share of the sideways force at which it would tip over
export const view=r=>{const q=r.subarray(INFO,INFO+LOOK);return {...car(r),which:q[44],lam:q[45],gam:q[46],th:q[47],tx:q[48],ty:q[49],brakes:q[50],engine:q[51],ay:q[52],roll:q[53],LT:q[54],HL:q[55],HR:q[56],half:q[57],eye:q[58],cab:q[59]}}
