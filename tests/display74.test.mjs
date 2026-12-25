import test from 'node:test'
import assert from 'node:assert/strict'
import {detailBand,cut,height,span,upperPlane,panes,storefront,trades} from '../src/display-case.js'
import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'

test('the 8 upper facades retain the original UV interval and the merchandise atlas is pinned',async()=>{
 assert.equal(trades.length,8)
 const data=await readFile(new URL('../public/comptoir74.png',import.meta.url))
 assert.equal(createHash('sha256').update(data).digest('hex'),'218679565ee5d6fea2fa710f9189321e04e2e7b3a97582dbdf9f04ad642f5f25')
 for(const [i,y] of cut.entries()){
  const a=upperPlane(i).attributes.uv
  for(let j=0;j<a.count;j++)assert.ok(a.getY(j)===1||Math.abs(a.getY(j)-y)<1e-6)
 }
})

test('all 24 solids retain their boundary, front sign and back wall and use bounded shader inputs',()=>{
 let bytes=0
 for(const [type] of cut.entries()){
  const counts=[]
  for(let tier=0;tier<3;tier++){
   const g=storefront(type,tier),{position:p,normal:n,uv,color,finish:f}=g.attributes
   const {min,max}=g.boundingBox
   assert.equal(max.x,span/2);assert.equal(min.x,-span/2)
   assert.ok(max.y>=height&&max.y<height+.02&&min.y>=-.012)
   assert.ok(min.z<=-1.24&&min.z>=-1.26&&max.z>.3&&max.z<.4)
   const tiles=new Set()
   assert.ok(g.index.array.every(k=>k>=0&&k<p.count))
   bytes+=g.index.array.byteLength
   for(const a of Object.values(g.attributes)){
    bytes+=a.array.byteLength
    assert.equal(a.count,p.count)
    assert.ok(a.array.every(Number.isFinite))
   }
   for(let j=0;j<p.count;j++){
    const tile=f.getX(j)
    tiles.add(tile)
    assert.ok(Number.isInteger(tile)&&tile>=-2&&tile<=23)
    assert.ok(f.getY(j)>0&&f.getY(j)<=1&&f.getZ(j)>=0&&f.getZ(j)<=1&&f.getW(j)>=0&&f.getW(j)<=4)
    assert.ok(Math.abs(Math.hypot(n.getX(j),n.getY(j),n.getZ(j))-1)<.0001)
    assert.ok(uv.getY(j)<=1&&uv.getX(j)<=1&&color.getX(j)<=1)
   }
   assert.ok(tiles.has(16+type)&&tiles.has(15))
   counts.push(g.index.count)
  }
  assert.ok(counts[0]>=counts[1]&&counts[1]>counts[2])
 }
 assert.ok(bytes<12*1024*1024)
})

test('panes sit at two depths, with distance tiers independent of frame order',()=>{
 const g=panes()
 assert.equal(g.index.count/3,10)
 assert.ok(g.boundingBox.min.z<-.24&&g.boundingBox.max.z>.04)
 assert.deepEqual([41.9,42,87.9,88,0,500,67,0].map(d=>detailBand(d*d)),[0,1,1,2,0,2,1,0])
})