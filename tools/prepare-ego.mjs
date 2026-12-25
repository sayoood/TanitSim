// Source and licence in docs/assets.md. Never embed third-party trademarks.
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const glb=readFileSync('references/CarConcept.glb')
if(createHash('sha256').update(glb).digest('hex')!=='c272098089d78c5cd9fd9f24ff50ee8acf8d932c55f2d55fc10adb6c8998966b')throw Error('Unexpected asset revision')
const n=glb.readUInt32LE(12),j=JSON.parse(glb.subarray(20,20+n)),body=glb.subarray(20+n)
const removed=[3,10]
for(const source of removed){
 const v=j.bufferViews[j.images[source].bufferView]
 body.fill(0,8+v.byteOffset,8+v.byteOffset+v.byteLength)
}
const textures=j.textures.flatMap((v,i)=>removed.includes(v.source)?[i]:[])
function remap(o){
 if(!o||typeof o!=='object')return
 for(const [k,v] of Object.entries(o)){
  if(k.endsWith('Texture')&&Number.isInteger(v?.index)){
   if(textures.includes(v.index)){
    delete o[k]
    if(k==='emissiveTexture')delete o.emissiveFactor
   }else v.index-=textures.filter(i=>i<v.index).length
  }else remap(v)
 }
}
remap(j.materials)
j.images=j.images.filter((v,i)=>!removed.includes(i))
j.textures=j.textures.filter((v,i)=>!textures.includes(i))
for(const v of j.textures)v.source-=removed.filter(i=>i<v.source).length
const json=Buffer.from(JSON.stringify(j)),chunk=Buffer.alloc(Math.ceil(json.length/4)*4,32)
chunk.set(json)
const header=glb.subarray(0,20)
header.writeUInt32LE(chunk.length+20+body.length,8)
header.writeUInt32LE(chunk.length,12)
writeFileSync('public/concept.glb',Buffer.concat([header,chunk,body]))
