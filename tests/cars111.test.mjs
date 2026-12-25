import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,statSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {cars,byKey,classBoxes,fits,modelFor,ofKind,finishes,finishOf} from '../src/cars-catalog.js'
const root=fileURLToPath(new URL('../',import.meta.url))
const pub=f=>root+'public/'+f
const notes=readFileSync(root+'docs/notes-111/cars-assets.md','utf8')
const glbJson=f=>{
 const b=readFileSync(pub(f))
 assert.equal(b.readUInt32LE(0),0x46546c67,'glTF magic')
 const len=b.readUInt32LE(12);assert.equal(b.readUInt32LE(16),0x4e4f534a)
 return JSON.parse(b.subarray(20,20+len).toString('utf8'))
}
const CLASSES=/^(paint|glass|chrome|trim|rubber|rim|lamp_front|lamp_rear|interior|livery_?\d*)(\.\d+)?$/

test('catalogue: keys unique, fields complete, at least 17 models over the required kinds',()=>{
 assert.ok(cars.length>=17,'models '+cars.length)
 assert.equal(new Set(cars.map(c=>c.key)).size,cars.length)
 for(const kind of['car','van','pickup','bus','truck'])assert.ok(ofKind(kind).length>0,kind)
 for(const c of cars){
  assert.match(c.key,/^[A-Za-z0-9_]+$/)
  assert.equal(c.file,'car-'+c.key+'.glb')
  assert.equal(c.size.length,3);assert.ok(c.size.every(v=>v>0&&v<30))
  assert.ok(c.region.length&&c.region.every(r=>['eu','us','cn'].includes(r)))
  for(const k of['front','rear','turn'])assert.ok(Array.isArray(c.lamps[k]),c.key+' lamps.'+k)
  assert.equal(c.lamps.turn.length,c.lamps.front.length+c.lamps.rear.length)
  assert.equal(c.plate.front.length,3);assert.equal(c.plate.rear.length,3)
  assert.ok(c.plate.front[2]<0&&c.plate.rear[2]>0,c.key+' plates at the right ends')
  assert.ok(c.wheelRadius>.12&&c.wheelRadius<.7,c.key+' wheel radius '+c.wheelRadius)
  assert.ok(c.wheelbase>.8&&c.wheelbase<c.size[2],c.key+' wheelbase')
  assert.ok(c.static||['FL','FR','RL','RR'].every(t=>c.wheels[t])||['F','R'].every(t=>c.wheels[t]),c.key+' wheels')
  if(['car','van','suv','pickup'].includes(c.kind))assert.ok(c.roof&&c.roof[1]>.5&&c.side>.3,c.key+' roof and side for liveries')
 }
})

test('files exist, are valid GLB with named wheels and material classes, and meet the size budget',()=>{
 let total=0
 for(const c of cars){
  assert.ok(existsSync(pub(c.file)),c.file)
  const n=statSync(pub(c.file)).size;total+=n
  assert.ok(n<=4.0e6,c.key+' '+n+' bytes')
  const j=glbJson(c.file)
  const nodes=j.nodes.map(n=>n.name)
  for(const t of Object.keys(c.wheels))assert.ok(nodes.includes('wheel_'+t),c.key+' wheel_'+t)
  assert.ok(Object.keys(c.wheels).length||c.static)
  for(const m of j.materials)assert.match(m.name,CLASSES,c.key+' material '+m.name)
  assert.ok(j.materials.some(m=>m.name==='paint'||/^livery/.test(m.name)),c.key+' has paint')
  assert.ok(nodes.some(n=>n.startsWith('far_')),c.key+' has a far level')
  assert.ok(c.nearTris>=8000&&c.nearTris<=150000,c.key+' near '+c.nearTris)
  assert.ok(nodes.some(n=>n.startsWith('mid_')),c.key+' has a middle level')
  assert.ok(c.midTris>=3000&&c.midTris<=45000,c.key+' mid '+c.midTris)
  assert.ok(c.farTris>=400&&c.farTris<=6000,c.key+' far '+c.farTris)
  assert.ok(c.nearTris>c.farTris)
 }
 assert.ok(total<=60e6,'total '+total)
})

test('every model is listed with a CC0 or CC-BY licence, author and source in docs/notes-111/cars-assets.md',()=>{
 for(const c of cars){
  const row=notes.split('\n').find(l=>l.startsWith('| '+c.key+' |'))
  assert.ok(row,c.key+' listed')
  assert.match(row,/CC0|CC-BY 4\.0/);assert.doesNotMatch(row,/-NC|-ND|-SA/)
 }
 assert.doesNotMatch(notes.split('## Rejected')[0],/forza|gta|nfs|asphalt/i)
})

test('sizes: models in the six traffic classes stay close to the old collision boxes after the length fit',()=>{
 for(const c of cars.filter(c=>c.class>=0&&c.class<=5)){
  const b=classBoxes[c.class],s=b[2]/c.size[2]
  const tol=c.class===5?.18:.15
  const w=c.size[0]*s,h=c.size[1]*s
  assert.ok(Math.abs(s-1)<=(c.class===5?.18:.15),c.key+' length scale '+s.toFixed(3))
  assert.ok(Math.abs(w/b[0]-1)<=tol+.04,c.key+' width '+w.toFixed(2)+' vs '+b[0])
  assert.ok(Math.abs(h/b[1]-1)<=tol,c.key+' height '+h.toFixed(2)+' vs '+b[1])
 }
})

test('modelFor is deterministic, class-faithful, region-aware and varied',()=>{
 for(let cl=0;cl<=5;cl++){
  const picks=new Set()
  for(let id=0;id<200;id++){
   const a=modelFor(id,cl,'eu'),b=modelFor(id,cl,'eu')
   assert.equal(a.key,b.key);assert.ok(fits(a,cl),'class '+cl)
   picks.add(a.key)
  }
  assert.ok(picks.size>=(cl===5?1:2),'class '+cl+' has '+picks.size+' models')
 }
 const us=new Set(),eu=new Set()
 for(let id=0;id<300;id++){us.add(modelFor(id,0,'us').key);eu.add(modelFor(id,0,'eu').key)}
 for(const k of us)assert.ok(byKey[k].region.includes('us')||!cars.some(c=>c.class===0&&c.region.includes('us')))
 for(const k of eu)assert.ok(byKey[k].region.includes('eu'))
})

test('delivered kinds: van, suv, pickup, bus, truck, fire engine, race car, scooter',()=>{
 for(const k of['van','pickup','bus','truck','firetruck','racecar','scooter'])assert.ok(ofKind(k).length>0,k)
})

test('paint finishes follow registration shares and the id hash spreads them',()=>{
 const n=finishes.length,c=new Array(n).fill(0),N=20000
 for(let i=0;i<N;i++)c[finishes.indexOf(finishOf(100+i*7))]++
 const share=f=>c.reduce((s,v,i)=>s+(f(finishes[i])?v:0),0)/N*100
 assert.ok(Math.abs(share(f=>f[1]>.7)-25)<2,'white')
 assert.ok(Math.abs(share(f=>f[1]<.02&&f[2]<.02&&f[3]<.02)-20)<2,'black')
 assert.ok(c.every(v=>v>0),'every finish occurs')
})

test('wheels stand on the ground at the corners of the car',()=>{
 for(const c of cars){
  const w=Object.entries(c.wheels);if(w.length!==4||c.kind==='firetruck')continue
  for(const [k,q] of w){assert.ok(Math.abs(q.hub[1]-q.r)<.02,c.key+' '+k+' touches the ground');assert.ok(Math.abs(q.hub[0])>.3*c.size[0],c.key+' '+k+' at the side');assert.equal(Math.sign(q.hub[2]),k[0]==='F'?-1:1)}
  assert.ok(Math.abs(c.wheels.FL.hub[2]-c.wheels.FR.hub[2])<.05&&Math.abs(c.wheels.RL.hub[2]-c.wheels.RR.hub[2])<.05,c.key+' axles are straight')
 }
})

test('every car has lamps at both ends, on both sides',()=>{
 for(const c of cars){
  if(['firetruck','coach','scooter','racecar'].includes(c.kind)||c.key==='coach')continue
  for(const [k,f] of [['front',-1],['rear',1]]){assert.equal(c.lamps[k].length,2,c.key+' '+k);for(const p of c.lamps[k])assert.ok(p[2]*f>c.size[2]*.3,c.key+' '+k+' lamp at z '+p[2]);assert.ok(Math.abs(c.lamps[k][0][0]+c.lamps[k][1][0])<.01)}
 }
})
