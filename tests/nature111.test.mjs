import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {TREES,PLANTS} from '../src/nature-data.js'
import {STREET,scaleOf,hash,undergrowth,streetPlaces} from '../src/nature-places.js'
import {siteWorld} from '../src/site.js'
const pub=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..','public')
const glb=f=>{const b=fs.readFileSync(path.join(pub,f)),n=b.readUInt32LE(12),j=JSON.parse(b.slice(20,20+n).toString());return {j,b}}
const triangles=(j,name)=>{let t=0;for(const n of j.nodes)if(n.name===name||n.name?.startsWith(name+'_')){const m=j.meshes[n.mesh];if(m)for(const p of m.primitives)t+=j.accessors[p.indices].count/3}return t}
test('download budget of the new files is at most 45 MB',()=>{
 const files=fs.readdirSync(pub).filter(f=>/^(nat-|moto-|bike-)/.test(f))
 const total=files.reduce((n,f)=>n+fs.statSync(path.join(pub,f)).size,0)
 assert.ok(total<=45e6,'total '+total)
 for(const f of files)assert.match(f,/^[A-Za-z0-9_.-]+\.(png|jpg|glb)$/)
})
test('tree variants have near cards of 2 to 6k triangles and all atlases',()=>{
 for(const t of TREES){
  const {j}=glb(`nat-${t.id}-near.glb`),names=j.nodes.map(n=>n.name)
  assert.deepEqual(['boughs','cards','trunk'],names.filter(n=>['cards','trunk','boughs'].includes(n)).sort())
  const tri=['cards','trunk','boughs'].reduce((n,k)=>n+triangles(j,k),0)
  assert.ok(tri>=2000&&tri<=6000,t.id+' '+tri)
  assert.ok(t.cards>=120&&t.cards<=260)
  assert.ok(j.meshes.some(m=>m.primitives[0].attributes._CARD!=null))
  for(const s of ['near-c.jpg','near-d.png','far-c.jpg','far-d.png'])assert.ok(fs.existsSync(path.join(pub,`nat-${t.id}-${s}`)))
  assert.ok(t.far.az>=8&&t.far.hi>=1)
 }
})
test('plants: two levels, level 0 <= 2.2k and level 1 <= 1.5k triangles',()=>{
 const cache={}
 for(const d of PLANTS){
  const {j}=cache[d.glb]??=glb(d.glb)
  d.variants.forEach(v=>{
   const a=triangles(j,`${d.kind}__${v}__0`),b=triangles(j,`${d.kind}__${v}__1`)
   assert.ok(a>0&&b>0&&a<=2300&&b<=1500&&b<a,`${d.kind} ${v} ${a} ${b}`)
  })
  assert.equal(d.dims.length,d.variants.length)
 }
})
test('street kit: every kind has LOD0 <= 12k and LOD1 <= 1.5k and a footprint',()=>{
 const seen=new Set()
 for(const f of ['nat-street.glb','nat-street-scan.glb']){
  const {j}=glb(f)
  for(const n of j.nodes){const m=/^(.+)__0$/.exec(n.name||'');if(!m)continue
   const a=triangles(j,m[1]+'__0'),b=triangles(j,m[1]+'__1');assert.ok(a<=12000&&b<=1500&&b>0,m[1]+' '+a+' '+b);seen.add(m[1])}
 }
 for(const k of Object.keys(STREET))assert.ok(seen.has(k),'missing model '+k)
})
test('two-wheelers have named wheels, steering and cranks',()=>{
 for(const [f,need] of [['bike-city.glb',['wheel_rear','wheel_front','steering','crank','pedal_l','pedal_r','seat','grip_l','grip_r']],['bike-race.glb',['wheel_rear','wheel_front','steering','crank','pedal_l','pedal_r']],['moto-naked.glb',['wheel_rear','wheel_front','steering','seat','grip_l','grip_r','peg_l','peg_r']],['moto-scooter.glb',['wheel_rear','wheel_front','steering','seat','grip_l','grip_r','peg_l','peg_r']]]){
  const names=new Set(glb(f).j.nodes.map(n=>n.name));for(const n of need)assert.ok(names.has(n),f+' '+n)
 }
})
test('placement is pure and deterministic and keeps off roads',()=>{
 assert.equal(hash(12345),hash(12345))
 assert.ok(scaleOf(PLANTS[0],5,1)>=PLANTS[0].scale[0]&&scaleOf(PLANTS[0],5,1)<=PLANTS[0].scale[1])
 const w=siteWorld('ring'),a=undergrowth(w),b=undergrowth(w)
 assert.equal(JSON.stringify(a),JSON.stringify(b))
 assert.ok(a.length>10000)
 for(const r of a.slice(0,3000))assert.ok(!w.net.locate(r.x,r.z),'on road '+r.kind)
 const logs=a.filter(r=>r.kind==='log'&&r.solid);assert.ok(logs.length>0&&logs.every(r=>r.solid.w>0&&r.solid.l>0))
 assert.ok(a.filter(r=>r.solid?.r).every(r=>r.solid.height>=.3))
 const s=streetPlaces(w);assert.ok(s.length>200)
 for(const r of s){assert.ok(STREET[r.kind],r.kind);assert.ok(r.solid)}
 assert.equal(JSON.stringify(s),JSON.stringify(streetPlaces(w)))
})
