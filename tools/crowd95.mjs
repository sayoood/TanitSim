// Prepare the CC0 character meshes for TaniWorld. Keep original UVs,
// surface normals, triangle topology and colour. Share cloth BRDF settings.
import fs from 'node:fs'
import assert from 'node:assert/strict'
const assets=["man-in-shorts","indian-businessman-in-suit","chinese-man-in-casual-clothes","female-office-worker","man-in-jeans"]
const height=[1.81,1.79,1.74,1.68,1.86]
for(const [i,n] of assets.entries()){
 const b=fs.readFileSync('references/mint/'+n+'.glb')
 const end=20+b.readUInt32LE(12)
 const g=JSON.parse(b.subarray(20,end).toString())
 const a=g.accessors[g.meshes[0].primitives[0].attributes.POSITION]
 const scale=height[i]/(a.max[1]-a.min[1])
 const positions=g.bufferViews[a.bufferView],soles=[[],[]]
 for(let j=0;j<a.count;j++){
  const u=end+8+positions.byteOffset+(a.byteOffset||0)+j*(positions.byteStride||12)
  const [x,y,z]=[0,4,8].map((k,l)=>scale*(l===1?b.readFloatLE(u+k)-a.min[l]:(a.max[l]+a.min[l])*.5-b.readFloatLE(u+k)))
  if(y<.108)soles[x>=0?0:1].push([x,y,z])
 }
 const ankle=soles.map(s=>{
  const min=j=>Math.min(...s.map(p=>p[j])),max=j=>Math.max(...s.map(p=>p[j]))
  return [0,min(1),min(2)*.3+max(2)*.7,(min(0)+max(0))*.5,max(2)-min(2)].map(v=>+v.toFixed(5))
 })
 assert.equal(g.images[0].bufferView,4);assert.equal(g.textures[0].source,0)
 const width=scale*(a.max[0]-a.min[0]),length=scale*(a.max[2]-a.min[2])
 console.log(JSON.stringify([n,+width.toFixed(4),height[i],+length.toFixed(4),ankle]))
 g.materials=[{pbrMetallicRoughness:{baseColorTexture:{index:0},metallicFactor:0,roughnessFactor:.82}}]
 g.textures.length=1;g.images.length=1;g.bufferViews.length=5
 const bin=g.buffers[0].byteLength=(g.bufferViews[4].byteOffset+g.bufferViews[4].byteLength+3)&~3
 const raw=Buffer.from(JSON.stringify(g)),len=(raw.length+3)&~3
 const dest=Buffer.alloc(28+len+bin,32)
 b.copy(dest,0,0,20);dest.writeUInt32LE(dest.length,8);dest.writeUInt32LE(len,12)
 raw.copy(dest,20);dest.writeUInt32LE(bin,20+len);dest.writeUInt32LE(0x004e4942,24+len)
 b.copy(dest,28+len,end+8,end+8+bin)
 fs.writeFileSync('public/'+n+'.glb',dest)
}
