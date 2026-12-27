// The working door of halls 2 and 3. The car model of halls 3 and 4 keeps both front doors in the same parts, so the page must turn only the one of the driver.
// (Until 0.118 both turned around the hinge of the driver, and the door of the passenger hung in the air behind the car.)
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {chunk} from '../src/rig-stations.js'
const G={hinge:[.6,.42],wheel:{easy:[0,0,0],tilt:.4,center:[.4,0,.8]},pivot:[.6,0,.4],pedalY:[-.1,.1]},at=p=>new URL('../public/'+p,import.meta.url)
// all corners of the triangles of the parts whose name fits
function corners(file,fits){
 const b=readFileSync(at(file)),n=b.readUInt32LE(12),j=JSON.parse(b.subarray(20,20+n)),bin=28+n,out=[]
 const read=i=>{const a=j.accessors[i],v=j.bufferViews[a.bufferView],size={5121:1,5123:2,5125:4,5126:4}[a.componentType],c=a.type==='VEC3'?3:1,step=v.byteStride??size*c,o=bin+(v.byteOffset??0)+(a.byteOffset??0),get={5121:'readUInt8',5123:'readUInt16LE',5125:'readUInt32LE',5126:'readFloatLE'}[a.componentType];return {n:a.count,v:(k,q=0)=>b[get](o+k*step+q*size)}}
 for(const m of j.nodes)if(m.mesh!==undefined&&fits.test(m.name))for(const p of j.meshes[m.mesh].primitives){const ix=read(p.indices),pos=read(p.attributes.POSITION);for(let i=0;i<ix.n;i+=3)out.push([0,1,2].map(k=>pos.v(ix.v(i+k),1)))}
 return out
}
test('only the door of the driver turns: points and normals of the other side stay with the car',()=>{
 const door=chunk('door',G),body=name=>door.slice(door.indexOf(`vec3 ${name}(vec3 p){`)).split('\n')[0]
 assert.match(body('placeP'),/return p\.y<0\.\?world\(p\):world\(rotZ\(/);assert.match(body('placeN'),/return position\.y<0\.\?worldN\(p\):worldN\(rotZ\(/)
 for(const kind of ['static','wheel','robot','flap'])assert.doesNotMatch(chunk(kind,{...G,flap:{point:[0,0,0],axis:[0,0,1]}}),/p\.y<0\./,kind)
})
// the car models are private files: whoever has none of them skips this
test('no part of a door reaches over the middle, so the page can tell the two apart',{skip:!existsSync(at('look-rig.glb'))||!existsSync(at('gym-rig.glb'))},()=>{
 const both=corners('look-rig.glb',/^(low_)?(door-|glassDoor)/),one=corners('gym-rig.glb',/^(low_)?(door-|glassDoor)/),left=t=>t.every(y=>y>.1),right=t=>t.every(y=>y<-.1)
 assert.ok(both.length>1e5);assert.ok(both.every(t=>left(t)||right(t)));const n=both.filter(left).length;assert.ok(n>both.length*.48&&n<both.length*.52,'two doors of the same size');assert.ok(one.length>1e4&&one.every(left),'the car of hall 2 has only the door of the driver')
})
