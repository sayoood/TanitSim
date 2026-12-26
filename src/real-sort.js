// Keeps the points of a real world in order without holding up the picture. C++ with SIMD where the browser can do it, JavaScript otherwise.
import {order,fastOrder} from './real-order.js'
let P=null,O=null,L=null,n=0,key=null,fast=null,ready=null
onmessage=async({data:m})=>{
 if(m.points){P=m.points;O=m.objects;L=m.limits;n=P.length/3;ready=m.plain?Promise.resolve(null):fastOrder(P,O,n,L);fast=await ready;return}
 if(!P)return
 await ready
 const out=m.out??new Uint32Array(n),t=performance.now();let live;if(fast){live=fast.sort(m.eye,m.pose);out.set(fast.list())}else live=order(P,O,n,m.eye,m.pose,out,key??=new Uint16Array(n),null,-1e9,L)
 postMessage({out,live,ms:performance.now()-t,fast:!!fast},[out.buffer])
}
