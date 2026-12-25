import test from 'node:test'
import assert from 'node:assert/strict'
import {siteWorld,groundAt} from '../src/site.js'
import {solidsNear} from '../src/site.js'
const w=siteWorld('ring'),{net}=w,o=net.origin
test('no solid object stands on a lane of the second world',()=>{
 const bad=[]
 for(const b of w.solids){
  // Columns of the petrol station and barriers belong to the road.
  if(['pump','column','jersey','guard','parapet'].includes(b.kind))continue
  const n=Math.max(1,Math.ceil((b.l??0)/3)),m=Math.max(1,Math.ceil((b.w??0)/3)),c=Math.cos(b.h??0),s=Math.sin(b.h??0)
  for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
   const u=b.r?0:(j/m-.5)*b.w,v=b.r?0:(i/n-.5)*b.l,q=net.locate(b.x+u*c-v*s,b.z+u*s+v*c)
   if(q&&['driving','shoulder','entry','exit'].includes(q.lane?.type)&&Math.abs((b.y??0)-(q.y??b.y??0))<4)bad.push([b.kind,Math.round(b.x-o.x),Math.round(o.z-b.z),q.road?.name].join(' '))
  }
 }
 assert.deepEqual([...new Set(bad)].slice(0,8),[])
})
test('no tree grows through a building',()=>{
 const big=w.solids.filter(b=>b.kind==='building')
 const inside=w.trees.filter(t=>big.some(b=>{const dx=t.x-b.x,dz=t.z-b.z;if(Math.abs(dx)>90||Math.abs(dz)>90)return false;const c=Math.cos(b.h),s=Math.sin(b.h);return Math.abs(dx*c+dz*s)<b.w/2&&Math.abs(-dx*s+dz*c)<b.l/2}))
 assert.equal(inside.length,0)
})
test('the proving ground has a town at its crossing and a closed barrier',()=>{
 const near=w.buildings.filter(b=>Math.hypot(b.x-o.x-760,o.z-b.z-90)<230),styles=new Set(near.map(b=>b.style))
 assert.ok(near.length>40,near.length+' buildings');for(const k of ['us','de','cn'])assert.ok(styles.has(k),k)
 assert.ok(w.solids.filter(b=>b.kind==='jersey').length>300)
 assert.ok(solidsNear(w,o.x+722,o.z-300,8).some(b=>b.event==='Tower contact'))
})
test('every named area exists with its own content',()=>{
 const count=(x,y,r,f)=>f.filter(b=>Math.hypot(b.x-o.x-x,o.z-b.z-y)<r).length
 assert.ok(count(-760,1060,260,w.buildings)>30,'Little Germany')
 assert.ok(count(-755,50,330,w.buildings)>30,'Little America')
 assert.ok(count(0,-1086,330,w.buildings)>20,'Little China')
 assert.ok(w.areas.some(a=>a.kind==='drift')&&w.line.n>500,'race track')
 assert.ok(w.trail.length>600,'trail')
 assert.ok(w.props.filter(p=>p.kind==='pump').length>=3,'petrol pumps')
})

test('every road user has a finite place and height, also on a crossing',async()=>{
 const S=await import('../src/sim.js')
 for(const zone of [25,26,27]){
  const s=S.createSim(zone,{seed:8,density:20,walkers:46,robots:.4,smoothTraffic:true});let seen=0
  for(let i=0;i<1500;i++){
   S.step(s,S.pilot(s));if(i%50)continue
   for(const p of s.people){
    assert.ok([p.x,p.z,p.h,p.ground].every(Number.isFinite),'person '+p.id+' in zone '+zone)
    if(p.crossing){const e=s.world.net.foot.edges[p.edge];if(e.cross){seen++;const q=p.ground-e.flat;assert.ok(q>=0&&q<=.17,'height on the crossing '+q)}}
   }
   for(const c of s.cars)assert.ok([c.x,c.z,c.h].every(Number.isFinite),'car '+c.id)
  }
  assert.ok(seen>5,'walkers on crossings in zone '+zone+': '+seen)
 }
})

test('people and robots stand on the ground of the actor and are not lifted a second time',async()=>{
 const {readFileSync}=await import('node:fs'),read=f=>readFileSync(new URL('../src/'+f,import.meta.url),'utf8')
 // The group is placed at actor.ground. The pose therefore takes no height.
 assert.match(read('actors.js'),/function pose\(o,a,sim,distance,night\)/)
 assert.equal(read('actors.js').match(/ud\.step\([^\n]*,0\)/g).length,3)
 assert.match(read('view.js'),/actors\.pose\(o,a,sim,Math\.hypot/)
})

test('ground that is drawn as paving also drives like paving, and the paddock margin is grass',()=>{
 const seen={us:0,cn:0,paddock:0}
 for(const p of w.pads.filter(p=>p.name in seen))for(let i=1;i<40;i++)for(let j=1;j<40;j++){
  const x=o.x+p.x0+(p.x1-p.x0)*i/40,z=o.z-p.y0-(p.y1-p.y0)*j/40,g=groundAt(w,x,z)
  if(g.at||w.floors.some(f=>x>f.x0&&x<f.x1&&z>f.z0&&z<f.z1))continue
  seen[p.name]++;assert.equal(g.type,p.name==='paddock'?'grass':'paving',p.name)
 }
 assert.ok(Object.values(seen).every(n=>n>50),JSON.stringify(seen))
})
