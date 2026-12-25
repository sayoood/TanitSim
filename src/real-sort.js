// Keeps the points of a real world in order without holding up the picture.
import {order} from './real-order.js'
let P=null,O=null,n=0,key=null
onmessage=({data:m})=>{
 if(m.points){P=m.points;O=m.objects;n=P.length/3;key=new Uint16Array(n);return}
 if(!P)return
 const out=m.out??new Uint32Array(n),live=order(P,O,n,m.eye,m.pose,out,key);postMessage({out,live},[out.buffer])
}
