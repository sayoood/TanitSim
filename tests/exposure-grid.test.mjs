import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {exposedSurface} from '../src/exposure-grid.js'
import {settledCover} from '../src/settled-cover.js'

test('vertical depth selects an exposed roof and a sheltered lower panel regardless of winding',()=>{
 const deck=[-1,2,-1, 1,2,-1, 0,2,1, 0,1,0, .04,1,0, 0,1,.04, 0,2,0]
 const p=new T.Float32BufferAttribute(deck,3)
 for(const i of [[0,1,2,3,4,5],[2,1,0,5,4,3],[3,4,5,0,1,2]]){
  const u=exposedSurface(p,new T.Uint16BufferAttribute(i,1))
  assert.deepEqual([...u],[255,255,255,0,0,0,255])
 }
 assert.deepEqual([...exposedSurface(new T.Float32BufferAttribute(deck.slice(0,18),3),null)],[255,255,255,0,0,0])
})
test('uncovered vertices and vertical triangles remain finite in a degenerate projection',()=>{
 const p=new T.Float32BufferAttribute([1,0,1,1,2,1,1,3,1],3)
 assert.deepEqual([...exposedSurface(p,null)],[255,255,255])
})
test('parked vehicles share exposure and a dedicated finish without altering moving paint, mesh coordinates or index',()=>{
 const g=new T.BoxGeometry(2,1.5,4),m=new T.MeshStandardMaterial(),p=g.attributes.position.array.slice(),index=g.index.array.slice()
 const moving=new T.Mesh(g,m)
 const parked=[0,1].map(id=>({id,c:new T.Group().add(new T.Mesh(g,m))}))
 const film=settledCover(parked)
 assert.equal(parked[0].c.children[0].material,m)
 film.update(.8)
 assert.deepEqual(film.stats,{bodies:2,types:1,materials:1,bytes:g.attributes.position.count})
 assert.equal(g.attributes.snowSky.normalized,true)
 assert.equal(moving.material,m)
 const finish=parked[0].c.children[0].material
 assert.notEqual(finish,m)
 assert.equal(finish.rasterSource,m)
 assert.equal(parked[1].c.children[0].material,finish)
 const s={uniforms:{},vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader}
 finish.onBeforeCompile(s)
 assert.match(s.fragmentShader,/float cover=smoothstep/)
 assert.match(s.vertexShader,/attribute float snowSky/)
 for(const n of [0,.5,1,.2,0]){
  film.update(n)
  assert.equal(s.uniforms.streetSnow.value,n)
  assert.equal(parked[0].c.children[0].material,n?finish:m)
 }
 assert.deepEqual(g.attributes.position.array,p)
 assert.deepEqual(g.index.array,index)
})
