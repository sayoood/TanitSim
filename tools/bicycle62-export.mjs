// Build a standalone copy from the exact runtime buffers, including vertex colors.
import {registerHooks} from 'node:module'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const hook=registerHooks({resolve(id,context,next){
 if(id==='three')return {url:new URL('../vendor/three.module.min.js',import.meta.url).href,shortCircuit:true}
 return next(id,context)
}})
const {bicycleParts}=await import('../src/bike-share.js').finally(()=>hook.deregister())
const mesh=bicycleParts()
const model={asset:{version:'2.0',generator:'TaniWorld • SAM 3 profile fit'},scene:0,scenes:[{nodes:[0,1,2]}],
 nodes:[],meshes:[],buffers:[{byteLength:0}],bufferViews:[],accessors:[],
 materials:[{name:'Cycle enamel',pbrMetallicRoughness:{metallicFactor:.18,roughnessFactor:.48}}]}
const blocks=[]
const tri={}
function encode(a,type,minmax={}){
 const b=Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength)
 const i=model.bufferViews.length
 assert.ok(a.array.every(Number.isFinite))
 model.bufferViews.push({buffer:0,byteOffset:model.buffers[0].byteLength,byteLength:b.length})
 model.accessors.push({bufferView:i,count:a.count,type,componentType:a.array instanceof Float32Array?5126:a.array instanceof Uint16Array?5123:5125,...minmax})
 const pad=Buffer.alloc((4-b.length%4)%4)
 blocks.push(b,pad)
 model.buffers[0].byteLength+=b.length+pad.length
 return i
}
for(const [name,g] of Object.entries(mesh)){
 const attr=g.attributes
 const POSITION=encode(attr.position,'VEC3',{min:g.boundingBox.min.toArray(),max:g.boundingBox.max.toArray()})
 const NORMAL=encode(attr.normal,'VEC3'),COLOR_0=encode(attr.color,'VEC3'),indices=encode(g.index,'SCALAR')
 assert.ok(g.index.array.every(v=>v<attr.position.count))
 model.nodes.push({name,mesh:model.meshes.length,translation:[0,name==='seat'?.94:0,0]})
 model.meshes.push({name,primitives:[{attributes:{POSITION,NORMAL,COLOR_0},indices,material:0}]})
 tri[name]=g.index.count/3
}
const json=Buffer.from(JSON.stringify(model))
const text=Buffer.concat([json,Buffer.alloc((4-json.length%4)%4,32)]),bin=Buffer.concat(blocks)
const words=(...v)=>Buffer.from(new Uint32Array(v).buffer)
const glb=Buffer.concat([words(0x46546c67,2,28+text.length+bin.length,text.length,0x4e4f534a),text,words(bin.length,0x004e4942),bin])
assert.equal(glb.length,glb.readUInt32LE(8))
await writeFile('evidence/TaniWorld-Share62.glb',glb)
console.log(tri,glb.length)
