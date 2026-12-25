import test from 'node:test'
import assert from 'node:assert/strict'
import {createSim,step} from '../src/sim.js'
import {Recording,validateManifest,camera} from '../src/data.js'
import {actorsAt} from '../src/labels.js'
import {wardrobe,outfit} from '../src/pedestrians.js'
import {footPose} from '../src/footfall.js'
import {dimensions,variant} from '../src/catalog.js'
test('changing clothes leaves motion and spawning deterministic',()=>{
 const sims=[0,1,2].map(wardrobe=>createSim(0,{wardrobe,seed:122}))
 const cast=s=>s.people.filter(a=>a.id<1400)
 const ids=s=>new Set(cast(s).map(a=>a.appearance??variant(a.kind,a.id)))
 assert.deepEqual(sims.map(s=>ids(s).size),[7,5,2])
 for(const s of sims)for(let k=0;k<131;k++)step(s,{steer:0,throttle:0,brake:1})
 const poses=s=>cast(s).map(({appearance,...a})=>a)
 assert.deepEqual(poses(sims[0]),poses(sims[1]))
 assert.deepEqual(poses(sims[0]),poses(sims[2]))
})
test('new shoe frames plant independently on flat ground',()=>{
 for(const [name,w,h,d,frames] of wardrobe){
  assert.deepEqual(dimensions[name],[w,h,d])
  for(let leg=0;leg<2;leg++){
   const p={id:1000,walk:1,stride:(.27+leg*.5)*2*Math.PI,h:0,d:1,s:1}
   const foot=footPose(p,leg,()=>0,frames[leg])
   assert.ok(foot.stance&&Math.abs(foot.y+frames[leg][1])<1e-6&&Math.abs(foot.z+frames[leg][2])<1e-6)
   assert.ok(Math.abs(foot.x+frames[leg][3]-foot.center)<1e-6)
  }
 }
})
test('pedestrian identity survives recording and appears in active tracks',()=>{
 const s=createSim(0,{wardrobe:1})
 const r=new Recording(s,[camera()],0,[])
 r.push(s,{hour:12},null,{})
 r.files['manifest.json']=new Uint8Array(4)
 const f=r.meta.frames[0],p=f.people.find(a=>a.appearance)
 assert.ok(outfit.has(p.appearance))
 assert.equal(r.meta.variants[p.id],p.appearance)
 assert.ok(actorsAt(r.meta,f).tracks.some(t=>outfit.has(t.appearance)))
 validateManifest(r.meta,r.files)
 p.appearance='bogus'
 assert.throws(()=>validateManifest(r.meta,r.files),/appearance/)
})
