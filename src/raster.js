// Lossless 16-bit grayscale PNGs. Big endian, top row first, Sub filter.
// Do not use the Canvas 2D image decoder, which reduces depth to eight bits.
import {zlibSync,unzlibSync} from '../vendor/fflate.js'
import {crc32} from './stored.js'

const magic=Uint8Array.of(137,80,78,71,13,10,26,10)
const maxPixels=5888*3072
function bounded(W,H){
 if(!Number.isInteger(W)||!Number.isInteger(H)||W<1||H<1||W>5888||H>3072||W*H>maxPixels)throw Error('Invalid map dimensions')
}
export function encodeMap(rgba,W,H,channel){
 bounded(W,H)
 if(rgba.length!==4*W*H||![0,2].includes(channel))throw Error('Invalid pixel buffer')
 const rows=new Uint8Array((1+2*W)*H)
 let k=0
 for(let y=H-1;y>=0;y--){
  rows[k++]=1
  let hi=0,lo=0
  for(let i=4*y*W+channel,end=i+4*W;i<end;i+=4){
   rows[k++]=rgba[i]-hi;rows[k++]=rgba[i+1]-lo
   hi=rgba[i];lo=rgba[i+1]
  }
 }
 const body=zlibSync(rows,{level:1}),out=new Uint8Array(57+body.length)
 const data=new DataView(out.buffer)
 out.set(magic);k=8
 const section=(name,n,payload)=>{
  data.setUint32(k,n);k+=4
  const begin=k
  for(let i=0;i<4;i++)out[k++]=name.charCodeAt(i)
  if(payload)out.set(payload,k)
  k+=n
  data.setUint32(k,crc32(out.subarray(begin,k)));k+=4
 }
 const info=new Uint8Array(13),vh=new DataView(info.buffer)
 vh.setUint32(0,W);vh.setUint32(4,H);info[8]=16
 section('IHDR',13,info);section('IDAT',body.length,body);section('IEND',0)
 return out
}
export function mapPayload(bytes,W,H,checkCRC=false){
 bounded(W,H)
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
 const fail=()=>{throw Error('Invalid depth or instance PNG')}
 if(bytes.length<63||bytes.length>(2*W+1)*H*1.1+4096||!magic.every((x,i)=>bytes[i]===x))fail()
 function verify(offset,kind,n){
  if(v.getUint32(offset)!==n||v.getUint32(offset+4)!==kind)fail()
  if(checkCRC&&crc32(bytes.subarray(offset+4,offset+8+n))!==v.getUint32(offset+8+n))fail()
 }
 verify(8,0x49484452,13)
 if(v.getUint32(16)!==W||v.getUint32(20)!==H||bytes[24]!==16||v.getUint32(25)!==0)fail()
 verify(33,0x49444154,bytes.length-57)
 verify(bytes.length-12,0x49454e44,0)
 return bytes.subarray(41,bytes.length-16)
}
export function decodeMap(bytes,W,H){
 const compressed=mapPayload(bytes,W,H,true)
 const total=(2*W+1)*H
 const rows=unzlibSync(compressed,{out:new Uint8Array(total+1)})
 if(rows.length!==total)throw Error('Wrong map length')
 const out=new Uint16Array(W*H)
 let k=0,i=0
 for(let y=0;y<H;y++){
  if(rows[k++]!==1)throw Error('Wrong map row filter')
  let hi=0,lo=0
  for(let x=0;x<W;x++){
   hi=(hi+rows[k++])&255;lo=(lo+rows[k++])&255
   out[i++]=hi*256+lo
  }
 }
 return out
}
export const rasterPath=(plane,name,tick)=>plane+'/'+name+'/'+String(tick).padStart(9,'0')+'.png'

export function decodePair(z,ids,width,height){
 const depth=decodeMap(z,width,height),instance=decodeMap(ids,width,height)
 const stats=new Map()
 for(let i=0;i<instance.length;i++){
  const v=instance[i]
  if(v===0)continue
  if(depth[i]===0)throw Error('Actor without a depth value')
  let entry=stats.get(v)
  if(!entry)stats.set(v,entry={count:0,min:65536,max:0})
  entry.count++
  entry.min=Math.min(entry.min,depth[i])
  entry.max=Math.max(entry.max,depth[i])
 }
 return {depth,instance,stats}
}
