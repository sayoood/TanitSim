import test from 'node:test'
import assert from 'node:assert/strict'
import {streetPlane} from '../src/plane-trees.js'
import {fallStrip,fallenLeaves} from '../src/leaf-fall.js'
import {crosses,delta} from '../src/sim.js'

function canopy(seed){
 const wood=[],leaves=[]
 streetPlane(seed,(...args)=>wood.push(args),(...args)=>leaves.push(args))
 return {wood,leaves}
}
test('deciduous street trees have attached branch roots and bounded, repeatable geometry',()=>{
 const shapes=new Set()
 for(let kind=0;kind<3;kind++){
  const tree=canopy(kind)
  assert.deepEqual(canopy(kind),tree)
  const {wood,leaves}=tree
  const joints=new Set()
  let triangles=0
  for(const [path,radii,facets] of wood){
   if(joints.size)assert.ok(joints.has(path[0]))
   assert.equal(path.length,radii.length)
   assert.ok(radii.every(v=>Number.isFinite(v)&&v>0))
   triangles+=2*facets*(path.length-1)
   for(const p of path){
    assert.ok(p.length===3&&p.every(Number.isFinite))
    // At minimum street scale these distal points are above the car roof.
    if(p[0]>.19)assert.ok(p[1]>.341)
    joints.add(p)
   }
  }
  assert.ok(triangles<5800)
  assert.equal(leaves.length,120)
  for(const [root,angle,tilt,w,h,id] of leaves){
   assert.ok(joints.has(root))
   assert.ok([angle,tilt,w,h].every(Number.isFinite)&&h>0&&w>0)
   assert.ok([0,1,2,3].includes(id))
  }
  const span=Math.max(...Array.from(joints,p=>p[0]))
  assert.ok(span>.59&&span<.75)
  shapes.add(span)
 }
 assert.equal(shapes.size,3)
})
test('curled leaves stay on the asphalt, away from curbs and crossing approaches',()=>{
 for(let k=0;k<4;k++){
  const g=fallStrip(k)
  assert.deepEqual(g.attributes.position.array,fallStrip(k).attributes.position.array)
  g.computeBoundingBox()
  const {min,max}=g.boundingBox
  assert.ok(min.x>0&&max.x<9.70&&min.z> -7.5&&max.z<7.5)
  assert.ok(min.y>.006&&max.y<.03&&g.index.count<10000)
  assert.ok(g.attributes.normal.array.every(Number.isFinite))
 }
 const draws=[],geom={}
 const set=fallenLeaves(geom,(...args)=>draws.push(args),{affect(){}},()=>{})
 assert.equal(Object.keys(geom).length,4)
 assert.ok(draws.length>30)
 const mat=draws[0][1]
 for(const [name,m,x,y,z] of draws){
  assert.ok(geom[name]&&m===mat)
  assert.equal(x,0);assert.equal(y,0)
  for(const c of crosses)assert.ok(Math.abs(delta(-z,c))>18.6)
 }
 for(const [season,snow,visible] of [['autumn',0,true],['spring',0,false],['summer',0,false],['autumn',.8,false],['winter',0,false],['autumn',.1,true]]){
  set({season,snow,rain:.45})
  assert.equal(mat.visible,visible)
 }
})

import {lampStation} from '../src/plane-trees.js'
test('complete light assemblies stay on the sidewalk outside the intersections',()=>{
 for(const side of [-1,1]){
  const stations=[]
  for(let s=-224;s<290;s+=30){
   if(crosses.some(c=>Math.abs(delta(s,c))<12))continue
   const x=lampStation(s,side)
   assert.ok(x>=-241&&x<290)
   assert.ok(crosses.every(c=>Math.abs(delta(x,c))>=13))
   if(side>0)assert.ok([21,33,234].every(k=>Math.abs(x-k)>=1.25))
   if(stations.length)assert.ok(x-stations.at(-1)>=15)
   stations.push(x)
  }
  assert.equal(stations.length,17)
 }
})
