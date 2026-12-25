import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {utilities} from '../src/pavement.js'
import {at,width,crosses,delta} from '../src/sim.js'
import {boulevard,halfWidth,divider} from '../src/promenade.js'

test('packed utility has metric scale, independent lid and frame and all internal textures',()=>{
 const data=readFileSync('public/utility.glb')
 assert.equal(data.readUInt32LE(8),data.byteLength)
 const length=data.readUInt32LE(12)
 const gltf=JSON.parse(data.subarray(20,20+length))
 assert.equal(gltf.buffers[0].byteLength+length+28,data.length)
 assert.equal(gltf.buffers[0].uri,undefined)
 assert.equal(gltf.meshes.length,2)
 const extents=gltf.meshes.map(m=>gltf.accessors[m.primitives[0].attributes.POSITION])
 const frame=extents[0]
 assert.ok(frame.max[0]-frame.min[0]>.69&&frame.max[0]-frame.min[0]<.692)
 for(const a of extents){
  assert.ok(a.min[1]<.026&&a.max[1]>.026)
  assert.ok(a.max[1]-.026<.013)
 }
 assert.equal(gltf.images.length,3)
 for(const image of gltf.images){
  assert.equal(image.uri,undefined)
  const v=gltf.bufferViews[image.bufferView]
  assert.equal(data.readUInt16BE(28+length+v.byteOffset),0xffd8)
  assert.ok(v.byteOffset+v.byteLength<=gltf.buffers[0].byteLength)
 }
})

function locations(){
 let where
 const parts=[]
 const utility=new T.Group()
 const material=new T.MeshStandardMaterial({map:new T.Texture(),normalMap:new T.Texture(),metalnessMap:new T.Texture()})
 for(let i=0;i<2;i++)utility.add(new T.Mesh(new T.BoxGeometry(),material))
 const put=(shape,m,x,y,z,w,h,d,angle)=>{
  assert.ok(m.userData.noShadow&&m.userData.embedded)
  assert.ok([x,y,z,w,h,d,angle].every(Number.isFinite))
  if(shape==='lid'||shape==='box'&&d===.718)parts.push({...where,shape,x,y,z,w,h,d})
 }
 utilities({A:{utility},geom:{},put,illuminance:{affect(){}},cellAt:s=>{where={s}},linkAt:s=>{where={s,link:true}}})
 return parts
}
test('cover and inlet placements are repeatable, away from curbs, islands and intersections',()=>{
 const parts=locations()
 assert.deepEqual(locations(),parts)
 const lids=parts.filter(p=>p.shape==='lid')
 assert.ok(lids.length>30&&parts.length-lids.length>18)
 for(const [i,p] of lids.entries()){
  const {s,link}=p
  const a=link?boulevard(s):at(s)
  const r=Math.hypot(p.x-a.x,p.z-a.z)
  const half=link?halfWidth(s):width(s)
  assert.ok(r-.38>(link?divider(s):0)&&r+.38<half)
  if(!link)assert.ok(crosses.every(c=>Math.abs(delta(s,c))>10))
  for(const q of lids.slice(i+1))assert.ok(Math.hypot(p.x-q.x,p.z-q.z)>.76)
 }
})

