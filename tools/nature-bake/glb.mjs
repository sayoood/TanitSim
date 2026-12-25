// Minimal GLB writer: meshes = [{name, attrs:{POSITION:Float32Array,...}, index:Uint32Array|Uint16Array}]
import fs from 'node:fs'
export function writeGlb(file,meshes,generator='nature-bake'){
 const bufs=[],views=[],acc=[],mesh=[],nodes=[]
 let off=0
 const push=(arr,target)=>{const b=Buffer.from(arr.buffer,arr.byteOffset,arr.byteLength),pad=(4-b.length%4)%4;views.push({buffer:0,byteOffset:off,byteLength:b.length,target});bufs.push(b,Buffer.alloc(pad));off+=b.length+pad;return views.length-1}
 for(const m of meshes){
  const attributes={}
  for(const [k,a] of Object.entries(m.attrs)){
   const n=k==='TEXCOORD_0'?2:k==='_CARD'?1:3,bv=push(a,34962),cnt=a.length/n
   let min=null,max=null
   if(k==='POSITION'){min=[1e9,1e9,1e9];max=[-1e9,-1e9,-1e9];for(let i=0;i<a.length;i+=3)for(let j=0;j<3;j++){min[j]=Math.min(min[j],a[i+j]);max[j]=Math.max(max[j],a[i+j])}}
   acc.push({bufferView:bv,componentType:5126,count:cnt,type:n===1?'SCALAR':n===2?'VEC2':'VEC3',...(min?{min,max}:{})});attributes[k]=acc.length-1
  }
  const I=m.index,bv=push(I,34963);acc.push({bufferView:bv,componentType:I instanceof Uint16Array?5123:5125,count:I.length,type:'SCALAR'})
  mesh.push({name:m.name,primitives:[{attributes,indices:acc.length-1,mode:4}]});nodes.push({name:m.name,mesh:mesh.length-1})
 }
 const json={asset:{version:'2.0',generator},scene:0,scenes:[{nodes:nodes.map((_,i)=>i)}],nodes,meshes:mesh,accessors:acc,bufferViews:views,buffers:[{byteLength:off}]}
 let js=Buffer.from(JSON.stringify(json));js=Buffer.concat([js,Buffer.alloc((4-js.length%4)%4,0x20)])
 const bin=Buffer.concat(bufs),total=12+8+js.length+8+bin.length,h=Buffer.alloc(12);h.writeUInt32LE(0x46546C67,0);h.writeUInt32LE(2,4);h.writeUInt32LE(total,8)
 const c1=Buffer.alloc(8);c1.writeUInt32LE(js.length,0);c1.writeUInt32LE(0x4E4F534A,4);const c2=Buffer.alloc(8);c2.writeUInt32LE(bin.length,0);c2.writeUInt32LE(0x004E4942,4)
 fs.writeFileSync(file,Buffer.concat([h,c1,js,c2,bin]));return total
}
