// The TanitGym engine (C++ compiled to WebAssembly) for one web worker. No other library.
export const OBS=159,ACT=43,DT=.02
// Goal numbers in the order of struct Goal in gym/engine/gym.h
export const weightNames=['steer','throttle','brake','grip','slip','rate','torque','speed','posture','foot','lost','both','ampLo','ampHi','ffbLo','ffbHi','muLo','muHi','noise','push','horizon','touch']
export async function engine(module,model,traces){
 const memory=new WebAssembly.Memory({initial:64,maximum:32768}),x=(await WebAssembly.instantiate(module,{env:{memory}})).exports
 const put=b=>{const p=x.tg_alloc(b.byteLength);new Uint8Array(memory.buffer,p,b.byteLength).set(new Uint8Array(b));return p}
 // The memory can grow, so a view is made at each use.
 const f32=(p,n)=>new Float32Array(memory.buffer,p,n),f64=(p,n)=>new Float64Array(memory.buffer,p,n)
 return {x,memory,f32,f64,model:put(model),traces:put(traces),bytes:()=>x.tg_bytes()}
}
export const paramCount=(h1,h2)=>{const net=o=>h1*(OBS+1)+h2*(h1+1)+o*(h2+1);return net(ACT)+net(1)+ACT}
// Policy file: 'TGP1', observations, actions, h1, h2, parameters, goal, iterations (int32), steps (float64), mean, scale, parameters
export function readPolicy(buf){
 const v=new DataView(buf);if(buf.byteLength<40||String.fromCharCode(...new Uint8Array(buf,0,4))!=='TGP1')throw Error('This is not a TanitGym policy file.')
 const [obs,act,h1,h2,n,goal,iters]=[...Array(7)].map((_,i)=>v.getInt32(4+4*i,true))
 if(obs!==OBS||act!==ACT)throw Error('This policy was made for another robot or driver place.')
 if(!(h1>0&&h1<=512&&h2>0&&h2<=512)||n!==paramCount(h1,h2)||buf.byteLength!==40+4*(2*OBS+n))throw Error('This policy file is damaged.')
 const all=new Float32Array(buf.slice(40));for(const q of all)if(!Number.isFinite(q))throw Error('This policy file is damaged.')
 return {h1,h2,goal,iters,steps:v.getFloat64(32,true),mean:all.slice(0,OBS),scale:all.slice(OBS,2*OBS),params:all.slice(2*OBS)}
}
export function writePolicy(p){
 const buf=new ArrayBuffer(40+4*(2*OBS+p.params.length)),v=new DataView(buf);new Uint8Array(buf).set([84,71,80,49])
 ;[OBS,ACT,p.h1,p.h2,p.params.length,p.goal,p.iters].forEach((q,i)=>v.setInt32(4+4*i,q,true));v.setFloat64(32,p.steps,true)
 const a=new Float32Array(buf,40);a.set(p.mean);a.set(p.scale,OBS);a.set(p.params,2*OBS);return buf
}
// Everything a page needs: compiled engine (with or without relaxed SIMD), robot, recorded drives, standard rewards.
export async function loadEngine(base='public/'){
 const get=async p=>{const r=await fetch(base+p);if(!r.ok)throw Error('Cannot load '+p);return r.arrayBuffer()}
 const relaxed=WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,15,1,13,0,65,1,253,15,65,2,253,15,253,128,2,11]))
 const [w,model,drives]=await Promise.all([get('gym-engine'+(relaxed?'':'-base')+'.wasm'),get('gym-g1.bin'),get('gym-drives.bin')]),module=await WebAssembly.compile(w),e=await engine(module,model,drives)
 return {module,model,drives,relaxed,goal:i=>e.f32(e.x.tg_goal(i),weightNames.length).slice()}
}
