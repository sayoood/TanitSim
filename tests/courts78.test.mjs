import test from 'node:test'
import assert from 'node:assert/strict'
import {at,width,zones,createSim} from '../src/sim.js'
import {Recording,validateManifest,camera} from '../src/data.js'
import {planVillage,entrances,runs,driveway,setback,first,last} from '../src/court-layout.js'
import {gardenWalls,portal,ivy,drivewayMesh} from '../src/court-mesh.js'
import {house,housePose} from '../src/village-house.js'

const {houses,farms}=planVillage(),gates=entrances(houses)

test('each dwelling has one numbered opening clear of markers, utility poles and other openings',()=>{
 assert.deepEqual(entrances(planVillage().houses),gates)
 assert.equal(houses.length,89)
 assert.equal(farms.length,10)
 assert.equal(new Set(gates.map(g=>g.number)).size,89)
 assert.deepEqual(new Set(houses.map(h=>housePose(h).style)),new Set([0,1,2,3]))
 assert.deepEqual(new Set(gates.map(g=>g.style)),new Set([0,1,2]))
 for(const h of houses){
  const pair=gates.filter(g=>g.side===h.side&&h.s===g.house)
  assert.equal(pair.length,1)
  const {s,side,number}=pair[0]
  assert.equal(number%2,side<0?1:0)
  assert.ok(driveway(gates,s,side))
  assert.ok(Math.abs(s-22*Math.round(s/22))>=3.54)
  if(side<0){
   const u=s-(zones[4].s-90)
   assert.ok(Math.abs(u-37*Math.round(u/37))>=4.35)
   assert.ok(width(s)+1.9-setback(side)>.5)
  }
  assert.ok(gates.every(g=>g===pair[0]||g.side!==side||Math.abs(s-g.s)>=12))
 }
})
test('continuous masonry returns land inside the pillars, even on bends',()=>{
 for(const side of [-1,1]){
  const ordered=gates.filter(g=>g.side===side).sort((a,b)=>a.s-b.s)
  const paths=runs(gates,side)
  assert.equal(paths.length,ordered.length+1)
  assert.equal(paths[0][0].s,first)
  assert.equal(paths.at(-1).at(-1).s,last)
  for(const path of paths)for(const [i,p] of path.entries()){
   assert.ok(p.d-.218-width(p.s)>1)
   if(i)assert.ok(p.s>path[i-1].s&&p.s-path[i-1].s<1.741)
  }
  for(const [i,g] of ordered.entries()){
   const p=g.point
   for(const [sg,end] of [[-1,paths[i].at(-1)],[1,paths[i+1][0]]]){
    const b=at(end.s,end.d*side)
    assert.ok(Math.hypot(p.x+Math.sin(p.h)*sg*1.94-b.x,p.z-Math.cos(p.h)*sg*1.94-b.z)<.18)
   }
  }
 }
})
test('both faces of Stone Lane share continuous texture coordinates across section seams',()=>{
 const [a,b,c]=runs(gates,1)[0]
 const len=Math.hypot(b.s-a.s,b.d-a.d)
 const [m]=gardenWalls([{a,b,side:1,h:1,u:0},{a:b,b:c,side:1,h:1,u:len}])
 const {uv}=m.attributes
 assert.equal(uv.getX(0),uv.getX(33))
 assert.equal(uv.getX(17),uv.getX(48))
 assert.equal(uv.getX(17),uv.getX(0))
})
test('finite indexed geometry, inset glazing and solid trim across the four house and three gate designs',()=>{
 const all=drivewayMesh(gates)
 for(let i=0;i<3;i++)all.push(portal(i),ivy(i))
 for(let i=0;i<4;i++){
  const g=house(i),{position:p,uv}=g.attributes
  let behind=0,front=-Infinity
  for(let k=0;k<p.count;k++)if(uv.getX(k)<0){
   if(p.getZ(k)>2.8)behind++
   front=Math.max(front,p.getZ(k))
  }
  assert.ok(behind>=8&&g.boundingBox.max.z-front>.34)
  all.push(g)
 }
 for(const g of all){
  assert.ok(g.index.count>0&&g.index.count%3===0)
  assert.ok(g.index.array.every(v=>v<g.attributes.position.count))
  for(const attr of Object.values(g.attributes))assert.ok(attr.array.every(Number.isFinite))
 }
})
test('recorded Stone Lane declares its geometry and older captures may omit the flag',()=>{
 const s=createSim(5),rec=new Recording(s,[camera()],0,[])
 rec.push(s,{},null,{})
 const files={'manifest.json':new Uint8Array(4)}
 const m=JSON.parse(JSON.stringify(rec.meta))
 assert.equal(m.frames[0].courtyards,true)
 validateManifest(m,files)
 delete m.frames[0].courtyards
 validateManifest(m,files)
 m.frames[0].courtyards='true'
 assert.throws(()=>validateManifest(m,files),/Stone Lane/)
})
