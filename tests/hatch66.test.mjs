import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {readFileSync} from 'node:fs'
import {mounts,alignPlate,alignLamps} from '../src/hatch.js'
import {vehicles} from '../src/catalog.js'
function car(type){
 const vehicle=new T.Group()
 vehicle.userData.variant=type
 vehicle.add(new T.Group(),new T.Mesh(new T.PlaneGeometry(.53,.116)))
 vehicle.children[1].position.set(0,.66,2.1)
 return vehicle
}
test('fitted carriers share geometry, preserve number UVs and restore original plates',()=>{
 let shared
 for(const [name] of vehicles){
  const v=car(name),mesh=v.children[1],geo=mesh.geometry
  const src=mesh.position.clone()
  alignPlate(v,true);alignPlate(v,true)
  if(!mounts[name]){
   assert.equal(name,'white-delivery-van')
   assert.equal(geo,mesh.geometry)
   continue
  }
  shared??=mesh.geometry
  assert.equal(mesh.geometry,shared)
  assert.notEqual(geo,mesh.geometry)
  const {normal,position,uv}=mesh.geometry.attributes
  let corners=0
  for(let j=0;j<position.count;j++)if(normal.getZ(j)>.9){
   corners++
   assert.ok(Math.abs(position.getZ(j))<1e-6)
   assert.ok(Math.abs(uv.getX(j)-(position.getX(j)/.53+.5))<1e-5)
   assert.ok(Math.abs(uv.getY(j)-(position.getY(j)/.116+.5))<1e-5)
  }
  assert.equal(corners,4)
  alignPlate(v,false);alignPlate(v,false)
  assert.equal(mesh.geometry,geo)
  assert.deepEqual(mesh.position,src)
  assert.equal(mesh.rotation.x,0)
 }
})
test('tail emitters switch to the new cover without losing headlights or front indicators',()=>{
 const v=car('luxury-station-wagon')
 v.userData.turns={}
 const all=[]
 for(const k of ['brake','running',1,-1]){
  const group=new T.Group()
  if(typeof k==='string') group.name=k
  else v.userData.turns[k]=group
  v.add(group)
  for(const z of [-2,2]){
   const m=new T.Group()
   m.position.z=z
   all.push(m)
   group.add(m)
  }
 }
 for(const on of [true,true,false,true,false]){
  alignLamps(v,on)
  for(const part of all)assert.equal(part.visible,!on||part.position.z<0)
 }
})
test('motor car plate locations reproduce the sampled mesh fit',()=>{
 const fit=JSON.parse(readFileSync(new URL('../evidence/plates66.json',import.meta.url)))
 assert.deepEqual(Object.keys(fit),Object.keys(mounts))
 for(const [name,[y,z,tilt]] of Object.entries(mounts)){
  const r=fit[name]
  assert.equal(y,r.y)
  assert.ok(Math.abs(z-r.z)<1e-6&&Math.abs(tilt-r.tilt)<1e-6)
  const faceUp=new T.Vector3(0,1,0).applyAxisAngle(new T.Vector3(1,0,0),tilt)
  assert.ok(Math.abs(faceUp.z/faceUp.y-r.slope)<1e-6)
  assert.ok(r.minGapMm>5.99&&r.maxGapMm<27)
  assert.ok(r.triangles>=3)
 }
})
