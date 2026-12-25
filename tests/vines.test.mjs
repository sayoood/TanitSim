import test from 'node:test'
import assert from 'node:assert/strict'
import {parcels,rows,ridge,furrow,parcel,delineators,farmsteads} from '../src/parcels.js'
import {at,width,zones,createSim,step,pilot} from '../src/sim.js'

test('every trunk follows its own row in the parcel, inside the cultivated area',()=>{
 const field=rows()
 assert.equal(field.length,450)
 for(const {p,sites} of field){
  for(const [j,a] of sites.entries()){
   assert.equal(parcel(a.s,p.side),p)
   const q=at(a.s)
   assert.ok(Math.hypot(a.x-q.x,a.z-q.z)>width(a.s)+3.6)
   const [u,,mask]=furrow(a.s,a.d,p.side)
   assert.ok(Math.abs(u-Math.round(u))<1e-8)
   assert.ok(mask>.99)
   if(j===0)continue
   const b=sites[j-1]
   const spacing=Math.hypot(a.x-b.x,a.z-b.z)
   assert.ok(spacing>.84&&spacing<.945)
  }
 }
})
test('fields transition to flat land before each farm and clear the road',()=>{
 for(const p of parcels){
  for(let s=p.a-12;s<p.b+12;s+=.53){
   assert.equal(ridge(s,0,p.side),0)
   assert.equal(ridge(s,1.52,p.side),0)
   assert.equal(ridge(s,37.5,p.side),0)
  }
  for(const x of farmsteads[p.side])assert.ok(x<p.a-18||x>p.b+18)
 }
})
test('delineation is outside each horizontal bend, with room for the sign faces',()=>{
 const d=delineators()
 assert.equal(d.length,44)
 assert.equal(d.filter(a=>a.arrow).length,9)
 for(const m of d){
  const before=at(m.s-14),after=at(m.s+14)
  const turn=Math.sin(after.h-before.h)
  assert.ok(m.side*turn<-.025)
  const a=at(m.s)
  assert.ok(Math.hypot(m.point.x-a.x,m.point.z-a.z)-(m.arrow?.31:.1)>width(m.s)+.88)
 }
})
test('the Les Vignes entry reaches Stone Lane in traffic without contact',()=>{
 assert.equal(zones[14].name,'Les Vignes')
 const state=createSim(14)
 for(let i=0;i<2790;i++)step(state,pilot(state))
 assert.ok(state.ego.s>zones[5].s)
 assert.equal(state.contacts,0)
 assert.equal(state.emergencyClamps,0)
})
