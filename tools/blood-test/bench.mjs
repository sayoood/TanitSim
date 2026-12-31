// node bench.mjs <rounds> name=file.wasm ...  Same input for every version, times in turns, result as a checksum
import fs from 'node:fs'
import {js} from './js.mjs'
const [rounds,...V]=process.argv.slice(2),R=+rounds,only=process.env.ONLY?.split(',')
let seed=7;const rnd=()=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x7fffffff}
const f32=(n,f)=>{const a=new Float32Array(n);for(let i=0;i<n;i++)a[i]=f(i);return a}
const N=600000,W=768,CARS=1500,ROWS=1024,BOX=6000,SIDE=52
const box=f32(BOX*6,()=>0);for(let i=0;i<BOX;i++){const h=rnd()*6.283;box.set([rnd()*400+2,rnd()*400+2,Math.cos(h),Math.sin(h),1.8+rnd()*.6,.85+rnd()*.2],i*6)}
const D={x:f32(N,()=>rnd()*300),y:f32(N,()=>rnd()*30),z:f32(N,()=>rnd()*300),cars:f32(CARS*6,i=>[rnd()*500,rnd()*40-20,rnd()-.5,5+rnd()*20,0,0][i%6]),w:f32(23816,()=>(rnd()-.5)*.35),inp:f32(ROWS*48,()=>rnd()*2-1),box}
const hash=a=>{const u=new Uint32Array(a.buffer,a.byteOffset,a.byteLength>>2);let h=2166136261;for(let i=0;i<u.length;i++){h^=u[i];h=Math.imul(h,16777619)}return (h>>>0).toString(16)}
// every task: arrays with their start values, then the call. out: which array is the result
const T={
 order:{a:{x:D.x,y:D.y,z:D.z,k:new Uint16Array(N),k2:new Uint16Array(N),one:new Uint32Array(N),two:new Uint32Array(N)},f:'k_order',s:[150,2,150],out:'one'},
 terrain:{a:{a:new Float32Array(W*W),b:new Float32Array(W*W)},f:'k_terrain',s:[W,W,10],out:'a'},
 noise:{a:{a:new Float32Array(W*W),b:new Float32Array(W*W)},f:'k_terrain',s:[W,W,0],out:'a'},
  cars:{a:{s:D.cars},f:'k_cars',s:[300],out:'s'},
 network:{a:{w:D.w,i:D.inp,o:new Float32Array(ROWS*8)},f:'k_policy',s:[],out:'o'},
 network4:{a:{w:D.w,i:D.inp,o:new Float32Array(ROWS*8)},f:'k_policy4',s:[],out:'o'},
 contacts:{a:{b:D.box,h:new Uint32Array(SIDE*SIDE+1),l:new Uint32Array(BOX)},f:'k_contacts',s:[SIDE],out:'l'}}
const load=async file=>{
 if(file==='js')return {run(t){const c={};for(const k in t.a)c[k]=t.a[k].slice();const f=js[t.f];if(!f)return null;return {go(){const s=performance.now();const r=f(...Object.values(c),...t.s);return [performance.now()-s,r]},set(){for(const k in t.a)c[k].set(t.a[k])},get:()=>c[t.out]}}}
 const m=await WebAssembly.instantiate(fs.readFileSync(file),{}),e=m.instance.exports;e.__wasm_call_ctors?.();let top=(e.__heap_base?.value??0)+64&~63
 const room=n=>{if(e.blood_alloc){const p=e.blood_alloc(n,16)>>>0;if(!p)throw Error('no memory');return p}const p=top;top=top+n+63&~63;if(top>e.memory.buffer.byteLength)throw Error('memory');return p}
 return {run(t){if(!e[t.f])return null;const p={};for(const k in t.a)p[k]=room(t.a[k].byteLength);const view=k=>new t.a[k].constructor(e.memory.buffer,p[k],t.a[k].length),args=[];for(const k in t.a)args.push(p[k],t.a[k].length);args.push(...t.s)
  return {go(){const s=performance.now();const r=e[t.f](...args);return [performance.now()-s,r]},set(){for(const k in t.a)view(k).set(t.a[k])},get:()=>view(t.out)}}}}
const L=[];for(const v of V){const [n,f]=v.split('=');L.push([n,await load(f)])}
const res={}
for(const [k,t] of Object.entries(T)){if(only&&!only.includes(k))continue
 const X=L.map(([n,l])=>[n,n.endsWith('tuned')?t.f==='k_terrain'?l.run({...t,f:'k_terrain2'}):null:l.run(t),[]]).filter(x=>x[1]);let sums={}
 for(let r=0;r<R+2;r++)for(const x of r%2?X:[...X].reverse()){x[1].set();const [ms,v]=x[1].go();if(r>1)x[2].push(ms);sums[x[0]]=hash(x[1].get())+(v===undefined?'':':'+(v>>>0))+'';if(r===R+1)x[3]=x[1].get().slice()}
 const ref=X[0][3];res[k]={};console.log('\n'+k)
 for(const [n,,m,o] of X){m.sort((a,b)=>a-b);let d=0;for(let i=0;i<o.length;i++){const q=Math.abs(o[i]-ref[i]);if(!(q<=d))d=q}
  const med=m[m.length>>1];res[k][n]={median:+med.toFixed(3),low:+m[0].toFixed(3),high:+m[Math.floor(m.length*.9)].toFixed(3),sum:sums[n],off:d};console.log(' ',n.padEnd(12),med.toFixed(2).padStart(8),'ms  low',m[0].toFixed(2).padStart(8),' 90 %',m[Math.floor(m.length*.9)].toFixed(2).padStart(8),' result',sums[n],sums[n]===sums[X[0][0]]?'same bits':'largest difference '+d.toExponential(2))}}
if(process.env.OUT)fs.writeFileSync(process.env.OUT,JSON.stringify(res,null,1))
