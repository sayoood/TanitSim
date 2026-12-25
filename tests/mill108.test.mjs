import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {canvasPanel,stoneMill} from '../src/mill.js'
import {Recording,validateManifest,camera} from '../src/data.js'
import {createSim} from '../src/sim.js'
import {skies} from '../src/skies.js'
import {build} from '../src/build.js'

test('mill uses separate moving spars and cambered cloth in five indexed batches',()=>{
 const tex=new T.Texture(),{group,wheel}=stoneMill({stone:tex,stoneN:tex,wood:tex,forms:tex})
 assert.equal(wheel.parent,group)
 assert.equal(wheel.children.length,2)
 let n=0,triangles=0
 group.traverse(o=>{
  if(!o.isMesh)return
  n++
  const g=o.geometry
  triangles+=g.index.count/3
  for(const a of Object.values(g.attributes))assert.ok(a.array.every(Number.isFinite))
  g.computeBoundingBox()
  if(o.parent===wheel){
   const b=g.boundingBox,p=g.attributes.position
   assert.ok(b.max.z<1)
   // Maximum radius over a full revolution, including lattice corners.
   let r=0
   for(let k=0;k<p.count;k++)r=Math.max(r,Math.hypot(p.getX(k),p.getY(k)))
   assert.ok(r<wheel.position.y-1)
   if(o.name.startsWith('Tensioned'))assert.ok(b.min.z>.05&&b.max.z>.31)
  }
 })
 assert.equal(n,5)
 assert.ok(triangles<14000)
 assert.deepEqual(tex.repeat.toArray(),[1,1])
 const g=canvasPanel(),p=g.attributes.position
 // The section bows out between both attached edges.
 assert.ok(p.getZ(236)>(p.getZ(231)+p.getZ(241))*.5+.11)
})
test('new road recordings retain mill geometry and earlier versions can omit it',()=>{
 const s=createSim(2),r=new Recording(s,[camera()],0,[])
 r.push(s,skies,null,{})
 const m=JSON.parse(JSON.stringify(r.meta))
 Object.assign(m,skies,{build})
 const files={'manifest.json':new Uint8Array(4)}
 assert.equal(m.frames[0].millDetails,true)
 validateManifest(m,files)
 delete m.frames[0].millDetails
 assert.throws(()=>validateManifest(m,files),/mill version/)
 m.build='TaniWorld 0.107.0'
 validateManifest(m,files)
 m.frames[0].millDetails=1
 assert.throws(()=>validateManifest(m,files),/mill version/)
})
