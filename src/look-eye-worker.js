// Web worker with the detector of hall 4 (src/look-eye.js, gym/engine/eyewasm.cpp).
import {EyeNet,toStreet,signOf} from './look-eye.js'
let net
const pasts={}      // older pictures of every robot that is looked at
const get=async u=>{const r=await fetch(u);if(!r.ok)throw Error('Cannot load '+u.split('/').pop());return r.arrayBuffer()}
const ops={
 async load(m){const relaxed=WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,15,1,13,0,65,1,253,15,65,2,253,15,253,128,2,11])),[w,b]=await Promise.all([get(m.base+'look-eye'+(relaxed?'':'-base')+'.wasm'),get(m.base+'look-eye.bin')]);net=await EyeNet.make(w,b);postMessage({op:'ready'})},
 forget(){for(const k in pasts)delete pasts[k]},
 see({s,buf}){const t=performance.now(),old=pasts[s.i];net.past=old?.scene===s.scene?old.past:[];const found=net.run(buf,s,{flip:true});pasts[s.i]={scene:s.scene,past:net.past};const {rows,rule}=toStreet(found,s);postMessage({op:'seen',s,found,rows,sign:signOf(rule),ms:performance.now()-t,buf},[buf.buffer])}
}
onmessage=async({data:m})=>{try{await ops[m.op](m)}catch(e){postMessage({op:'error',text:String(e?.message??e)})}}
