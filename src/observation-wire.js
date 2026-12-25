// Four full JPEGs per observation. Frame lengths include all bytes up to
// and including EOI. No camera state carries over between observations.
export const format='tani-jpeg-1'
const headerBytes=24,utf8=new TextEncoder()
const names=['CAM_F0','CAM_L0','CAM_R0','CAM_B0']
const jpegPrefix='data:image/jpeg;base64,'
let enabled=false
export function learnWire(response){
 enabled=response.ok&&response.headers?.get?.('Tani-Transport')===format
}
export function binaryReady(){return enabled}
export function jpegBytes(url){
 const encoded=url.slice(url.indexOf(',')+1)
 if(typeof Uint8Array.fromBase64==='function')return Uint8Array.fromBase64(encoded)
 return Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))
}
export function stepBody(packet,binary){
 if(!binary)return {type:'application/json',body:JSON.stringify(packet),transport:'json'}
 if(packet.protocol!=='tani.observation/1'||packet.cameras.length!==4)throw Error('Missing C1 cameras')
 const frames=[]
 const cameras=packet.cameras.map(({jpeg,...cam},i)=>{
  if(cam.name!==names[i]||cam.width!==960||cam.height!==512)throw Error('Unexpected C1 rig')
  if(typeof jpeg==='string'&&!jpeg.startsWith(jpegPrefix))throw Error('Expected JPEG')
  const b=typeof jpeg==='string'?jpegBytes(jpeg):jpeg
  if(!(b instanceof Uint8Array)||b.length<4||b[0]!==255||b[1]!==216||
     b.at(-2)!==255||b.at(-1)!==217)throw Error('Invalid C1 image')
  frames.push(b)
  return cam
 })
 const meta=utf8.encode(JSON.stringify({...packet,cameras}))
 const size=frames.reduce((n,f)=>n+f.length,headerBytes+meta.length)
 if(meta.length>65536||size>12*1024*1024)throw Error('Oversized C1 observation')
 const body=new Uint8Array(size),dv=new DataView(body.buffer)
 body.set([84,87,74,49]) // TWJ1
 dv.setUint32(4,meta.length,true)
 body.set(meta,headerBytes)
 let offset=headerBytes+meta.length
 for(const [i,raw] of frames.entries()){
  dv.setUint32(8+4*i,raw.length,true)
  body.set(raw,offset)
  offset+=raw.length
 }
 return {type:'application/octet-stream',body,transport:format,frames}
}
