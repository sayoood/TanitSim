import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {meadowGeometry,meadow} from '../src/meadow.js'
import {guidepost} from '../src/guidepost.js'

test('guideposts extend into the soil and present outward-facing reflectors',()=>{
 const g=guidepost()
 g.computeBoundingBox()
 assert.ok(g.boundingBox.min.y<-.18&&g.boundingBox.max.y>1)
 assert.ok(g.index.count/3<600)
 for(const dir of [-1,1]){
  const mesh=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true}))
  const ray=new T.Raycaster(new T.Vector3(.012,.83,dir),new T.Vector3(0,0,-dir))
  const hit=ray.intersectObject(mesh)[0]
  assert.ok(Math.abs(hit.point.z-dir*.057)<1e-6)
  assert.ok(g.attributes.color.getX(hit.face.a)>.5)
 }
})

test('grass is repeatable 3D geometry with anchored roots and tapered tips',()=>{
 for(const fine of [false,true]){
  const g=meadowGeometry(fine),a=g.attributes.position
  assert.deepEqual(a.array,meadowGeometry(fine).attributes.position.array)
  assert.ok(g.index.count<=(fine?1000:220)*3)
  const p=new T.Vector3(),q=new T.Vector3(),r=new T.Vector3()
  for(let i=0;i<g.index.count;i+=3){
   p.fromBufferAttribute(a,g.index.getX(i))
   q.fromBufferAttribute(a,g.index.getX(i+1))
   r.fromBufferAttribute(a,g.index.getX(i+2))
   assert.ok(q.sub(p).cross(r.sub(p)).lengthSq()>1e-14)
  }
  g.computeBoundingBox()
  assert.ok(g.boundingBox.min.y<0&&g.boundingBox.max.y>.7)
  assert.ok(g.boundingBox.max.x-g.boundingBox.min.x>.75&&g.boundingBox.max.z-g.boundingBox.min.z>.75)
  for(let i=0;i<a.count;i++)if(a.getY(i)<0)assert.equal(g.attributes.uv.getY(i),0)
 }
})

test('camera labels and colour share wind, distance, snow, and visibility',()=>{
 const scene=new T.Scene(),v=meadow(scene)
 for(const i of [0,1,2])v.add(416,i,0,0,1,1,.43,i===1,i===2,{x:.35,z:.04})
 v.finish()
 const w={rain:.25,wind:12,snow:.13,season:'summer',hour:17}
 const show=(x,gate,campus)=>{
  v.update({ego:{x,z:0},courtyards:gate,time:7},w,campus)
  return scene.children.filter(m=>m.visible)
 }
 assert.equal(show(0,false,false).length,6)
 assert.equal(show(0,true,false).length,4)
 assert.equal(show(0,true,true).length,2)
 assert.equal(show(45,true,true).length,1)
 assert.equal(show(112,false,false).length,0)
 const shader=()=>({uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <normal_fragment_begin>'})
 for(const inst of show(0,false,false)){
  const a=shader(),b=shader()
  inst.material.onBeforeCompile(a)
  inst.customDepthMaterial.onBeforeCompile(b)
  assert.equal(a.vertexShader,b.vertexShader)
  assert.equal(a.uniforms.plantWind,b.uniforms.plantWind)
  assert.equal(a.uniforms.plantSnow.value,.13)
  assert.ok(a.uniforms.plantWind.value>0)
  assert.equal(inst.material.map,null)
  const m=new T.Matrix4()
  inst.getMatrixAt(0,m)
  const q=new T.Vector3(.57,0,-.08).applyMatrix4(m),o=new T.Vector3().applyMatrix4(m)
  assert.ok(Math.abs(q.y-.35*(q.x-o.x)-.04*(q.z-o.z))<1e-6)
 }
})
