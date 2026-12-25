// speed and equality of the browser engine in Node:  node gym/tools/wasm-test.mjs <tanitgym.wasm> <g1.bin> <drives.bin>
import {readFileSync} from 'fs'
const [,,w,m,t]=process.argv,mod=await WebAssembly.compile(readFileSync(w))
export async function make(){const memory=new WebAssembly.Memory({initial:64,maximum:32768}),x=(await WebAssembly.instantiate(mod,{env:{memory}})).exports;const put=b=>{const p=x.tg_alloc(b.length);new Uint8Array(memory.buffer,p,b.length).set(b);return p};return{x,memory,model:put(readFileSync(m)),traces:put(readFileSync(t))}}
const a=await make(),{x}=a;const nb=32,T=24;const np=x.tg_init(a.model,a.traces,nb,T,128,128,1,0);console.log('width',x.tg_width(),'parameters',np,'memory',(x.tg_bytes()/1048576).toFixed(1),'MB for',nb*x.tg_width(),'robots')
let c=performance.now();const N=20;for(let i=0;i<N;i++)x.tg_collect();c=(performance.now()-c)/1000;const n=N*nb*x.tg_width()*T;console.log('simulate',(n/c).toFixed(0),'control steps/s,',(4*n/c/1e6).toFixed(2),'M physics steps/s in one thread')
x.tg_shuffle();let g=performance.now();for(let i=0;i<N;i++)x.tg_gradient(0,1,0,1,n/N);g=(performance.now()-g)/1000;console.log('learn',(n/g).toFixed(0),'samples/s per epoch in one thread');const v=new Float64Array(a.memory.buffer,x.tg_collect(),13);console.log([...v].map(q=>+q.toFixed(3)))
