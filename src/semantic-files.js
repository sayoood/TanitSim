// PNG and CSV writers for the semantic pictures. Pure, no three. Rows are top first.
//   label     8 bit grey, the value is the class id (Cityscapes ids, see semantic-classes.js)
//   color     8 bit RGB, Cityscapes colours
//   instance  16 bit grey, the value is actor id + 1 (the same number as the instance map of the rig cameras),
//             0 = no actor, 65535 = the ego car
import {zlibSync} from '../vendor/fflate.js'
import {crc32} from './stored.js'
import {palette,classes} from './semantic-classes.js'
const magic=Uint8Array.of(137,80,78,71,13,10,26,10)
function chunk(out,k,name,payload){
 const n=payload?payload.length:0,v=new DataView(out.buffer)
 v.setUint32(k,n);k+=4
 const begin=k
 for(let i=0;i<4;i++)out[k++]=name.charCodeAt(i)
 if(payload)out.set(payload,k)
 k+=n
 v.setUint32(k,crc32(out.subarray(begin,k)));return k+4
}
// data: Uint8Array (W*H*channels) for depth 8, or Uint16Array (W*H) for depth 16. type 0 grey, 2 RGB.
export function encodePNG(data,W,H,{depth=8,type=0,level=3}={}){
 const ch=type===2?3:1,bytes=depth/8,row=W*ch*bytes
 if(data.length!==W*H*ch)throw Error('Wrong pixel buffer')
 const raw=new Uint8Array((row+1)*H)
 for(let y=0;y<H;y++){
  raw[y*(row+1)]=0
  const o=y*(row+1)+1
  if(depth===8)raw.set(data.subarray(y*row,(y+1)*row),o)
  else for(let x=0;x<W;x++){const v=data[y*W+x];raw[o+2*x]=v>>8;raw[o+2*x+1]=v&255}
 }
 const body=zlibSync(raw,{level}),out=new Uint8Array(8+25+12+body.length+12)
 out.set(magic)
 const ih=new Uint8Array(13),v=new DataView(ih.buffer)
 v.setUint32(0,W);v.setUint32(4,H);ih[8]=depth;ih[9]=type
 let k=chunk(out,8,'IHDR',ih);k=chunk(out,k,'IDAT',body);chunk(out,k,'IEND',null)
 return out
}
export function colorize(label){
 const rgb=new Uint8Array(label.length*3)
 for(let i=0;i<label.length;i++){const c=3*label[i];rgb[3*i]=palette[c];rgb[3*i+1]=palette[c+1];rgb[3*i+2]=palette[c+2]}
 return rgb
}
export const semanticPath=(name,tick,plane)=>'semantic/'+name+'/'+String(tick).padStart(9,'0')+'_'+plane+'.png'
// result: {width,height,label:Uint8Array,instance:Uint16Array}. Returns {path:bytes}.
export function semanticFiles(result,name,tick){
 const {width:W,height:H}=result
 return {
  [semanticPath(name,tick,'label')]:encodePNG(result.label,W,H,{depth:8,type:0}),
  [semanticPath(name,tick,'color')]:encodePNG(colorize(result.label),W,H,{depth:8,type:2}),
  [semanticPath(name,tick,'instance')]:encodePNG(result.instance,W,H,{depth:16,type:0})
 }
}
export const legend=()=>classes.map(c=>({id:c.id,name:c.name,color:c.color}))
// Pixel share per class of a label picture.
export function histogram(label){
 const n=new Float64Array(256)
 for(let i=0;i<label.length;i++)n[label[i]]++
 const out={};for(const c of classes)if(n[c.id])out[c.name]=n[c.id]/label.length
 return out
}
