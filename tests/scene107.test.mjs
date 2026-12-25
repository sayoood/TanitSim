import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {armLength,roadHalf,zc,end,hub,edge} from '../src/round.js'
import {vergeLoops,curbSection,vergeGeometry} from '../src/orchard-edges.js'
import {fitting} from '../src/orchard-mounts.js'
import {crown,plantPosition} from '../src/orchard-flowers.js'
import {orderPropMaterials} from '../src/prop-order.js'
import {Recording,validateManifest,camera} from '../src/data.js'
import {createSim} from '../src/sim.js'
import {skies} from '../src/skies.js'
import {build} from '../src/build.js'

test('prop material sorting follows input order and preserves shared textures',()=>{
 const tex=new T.Texture()
 const late=new T.MeshStandardMaterial({map:tex}),early=new T.MeshStandardMaterial({map:tex})
 const a={material:early},b={material:late},c={material:late},actor=new T.Group()
 assert.ok(a.material.id>b.material.id)
 orderPropMaterials([['a',[a]],['b',[b]],['actor',actor],['c',[c]]])
 assert.ok(a.material.id<b.material.id)
 assert.equal(a.material.map,tex)
 assert.equal(b.material,c.material)
 assert.equal(b.material.map,tex)
 assert.notEqual(a.material,b.material)
})

test('all return arcs have matching cross sections at tangencies and the asphalt follows the contact boundary',()=>{
 for(const cx of [0,-armLength,armLength]){
  const p=cx?end:hub,paths=vergeLoops(cx,p).filter(s=>s.kind==='edge')
  for(const d of [0,.032,.15,.93,2.43]){
   const ends=paths.flatMap(s=>[s.at(0,d),s.at(1,d)])
   const open=ends.filter((v,i)=>!ends.some((u,j)=>j!==i&&Math.hypot(u[0]-v[0],u[1]-v[1])<1e-8))
   assert.equal(open.length,cx?2:8)
   for(const [x,z] of open){
    const distance=Math.max(Math.abs(x-cx),Math.abs(z-zc))
    assert.ok(Math.abs(distance-(cx?31:46))<1e-8)
   }
  }
  for(const s of paths)for(let i=0;i<101;i++){
   const [x,z]=s.at(i/100,0),b=Math.abs(x-cx),a=Math.abs(z-zc)
   const r=Math.hypot(b,a)
   if(Math.abs(r-p.outer)<1e-8)continue
   const y=cx?b:Math.max(a,b)
   assert.ok(Math.abs((cx?a:Math.min(a,b))-edge(y,p))<1e-8)
  }
  const g=vergeGeometry(cx,p)
  assert.ok(g.index.array instanceof Uint16Array)
  assert.ok(g.attributes.normal.array.every(Number.isFinite))
  assert.ok(g.index.count/3<=29000)
 }
 assert.equal(Math.max(...curbSection().map(p=>p[0])),.15)
 assert.ok(curbSection().every(([d])=>d>=0&&d<=roadHalf))
})

test('new sign fittings sit behind the enamel and modeled crowns span all three axes',()=>{
 for(const [k,w,h] of [['map',4.79,2.609],['yield',1.403,1.403],['exit',2.924,.674],['plaque',1.326,.337],['splitter',.656,.656],['island',1.02,1.02]]){
  const g=fitting(k,w,h),box=g.boundingBox
  assert.ok(box.max.z<=.104&&box.min.z<-.022)
  assert.ok(box.max.x<=w*.503&&box.min.x>=-w*.503)
  assert.ok(box.max.y<=h*.505&&box.min.y>=-h*.505)
 }
 for(const i of [0,1,2,3,4]){
  const g=crown(i)
  assert.deepEqual(g.attributes.position.array,crown(i).attributes.position.array)
  const pos=g.attributes.position
  let extent=0
  for(let j=0;j<pos.count;j++)extent=Math.max(extent,Math.hypot(pos.getX(j)*.54,pos.getZ(j)*.56))
  for(const cx of [0,-armLength,armLength]){
   const p=cx?end:hub
   for(const w of [1.52,2.27]){
    const q=plantPosition(cx,{x:cx+p.inner-1.97,z:zc},w)
    assert.ok(q.x-cx+w*extent<p.inner-1.704)
   }
  }
  assert.ok(g.boundingBox.getSize(new T.Vector3()).toArray().every(d=>d>.5))
 }
})

test('current road recordings require physical curbs and older recordings work without them',()=>{
 const s=createSim(2),r=new Recording(s,[camera()],0,[])
 r.push(s,skies,null,{})
 const m=JSON.parse(JSON.stringify(r.meta))
 const files={'manifest.json':new Uint8Array(4)}
 Object.assign(m,skies,{build})
 assert.equal(m.frames[0].orchardDetails,true)
 validateManifest(m,files)
 delete m.frames[0].orchardDetails
 assert.throws(()=>validateManifest(m,files),/Orchard edge/)
 m.build='TaniWorld 0.103.0'
 validateManifest(m,files)
 m.frames[0].orchardDetails=1
 assert.throws(()=>validateManifest(m,files),/Orchard edge/)
})
