// One box leaves the area: its cell lies outside the table. What happens?
import fs from 'node:fs'
import {js} from './js.mjs'
const SIDE=8,N=40,box=new Float32Array(N*6);for(let i=0;i<N;i++)box.set([(i%8)*3.5+3,(i>>3)*4+3,1,0,2,1],i*6);box[1]=500
let right=0;for(let i=0;i<N;i++)for(let j=i+1;j<N;j++){const dx=Math.abs(box[i*6]-box[j*6]),dy=Math.abs(box[i*6+1]-box[j*6+1]);if(dx<=4&&dy<=2)right++}console.log('right number of contacts:',right)
for(const f of process.argv.slice(2)){
 if(f==='js'){const h=new Uint32Array(SIDE*SIDE+1),l=new Uint32Array(N);let r;try{r=js.k_contacts(box,h,l,SIDE)>>>16}catch(x){r='STOPS '+x.message}console.log(f.padEnd(22),'result',r,' numbers in the list that are no box:',[...l].filter(v=>v>=N).length);continue}
 const m=await WebAssembly.instantiate(fs.readFileSync(f),{}),e=m.instance.exports;e.__wasm_call_ctors?.();let top=(e.__heap_base?.value??0)+64&~63;const room=n=>{if(e.blood_alloc)return e.blood_alloc(n,16);const p=top;top+=n+63&~63;return p}
 const b=room(box.byteLength),h=room((SIDE*SIDE+1)*4),l=room(N*4),guard=room(8192);new Float32Array(e.memory.buffer,b,box.length).set(box);new Uint8Array(e.memory.buffer,guard,8192).fill(0)
 let r;try{r=e.k_contacts(b,box.length,h,SIDE*SIDE+1,l,N,SIDE)>>>16}catch(x){r='STOPS ('+x.message+')'}
 const hurt=new Uint8Array(e.memory.buffer,guard,8192).filter(v=>v!==0).length;console.log(f.padEnd(22),'result',r,' foreign memory changed:',hurt,'bytes')}
