import {test} from 'node:test'
import assert from 'node:assert/strict'
import {cornerMesh,cornerOutline} from '../src/corner.js'
import {market} from '../src/q4-market.js'
import {tireAtCorner,marketPatch,onCornerTile} from '../src/market-contact.js'
import {slices,overlap} from '../src/contact.js'
import {start,scenarios} from '../tools/cases.mjs'
import {step} from '../src/sim.js'

test('Q4 height cut clears body, preserves four swept tires and uses the visible convex outline',()=>{
 assert.deepEqual(market[0],[])
 assert.equal(market.length,5)
 for(const p of market.slice(1))assert.ok(p.length>=90)
 const outline=cornerOutline(),{pos}=cornerMesh(1,1)
 for(const [i,[x,z]] of outline.entries()){
  assert.ok(pos.some((v,j)=>j%3===0&&Math.fround(v)===x&&Math.fround(pos[j+2])===z))
  const [u,v]=outline.at(i-1),[p,q]=outline[(i+1)%outline.length]
  assert.ok((x-u)*(q-z)-(z-v)*(p-x)>=-1e-10)
 }
})
test('both Promenade entrances preserve rear wheel contact on all four corners',()=>{
 for(const z0 of [92,-186])for(const sign of [1,-1]){
  const p={model:'q4',x:9,z:z0+8.15*sign,h:sign===1?0:Math.PI}
  assert.equal(tireAtCorner(p,0),sign===1?'rear right':'rear left')
  assert.equal(tireAtCorner({...p,x:8.6},0),null)
  assert.equal(marketPatch({...p,model:'a6'}),null)
  const patch=marketPatch(p)
  assert.ok(onCornerTile(10,z0+8.8*sign,patch))
  assert.ok(!onCornerTile(16,z0+8.8*sign,patch))
  assert.ok(!onCornerTile(10,z0+11.7*sign,patch))
 }
})
test('front wheel rotation changes contact without changing body pose',()=>{
 const p={model:'q4',x:8.76,z:102,h:0}
 assert.equal(tireAtCorner(p,0),null)
 assert.equal(tireAtCorner(p,.57),'front right')
})
test('Market at tick 2085 clears the low curb despite the rear box corner',()=>{
 const p={model:'q4',x:11.047788724915181,z:98.09348473367254,h:.9529752280077142}
 const rearX=p.x+1.054*Math.cos(p.h)-2.294*Math.sin(p.h)
 const rearZ=p.z+1.054*Math.sin(p.h)+2.294*Math.cos(p.h)
 assert.ok(rearX>9.785&&rearZ>99.5)
 assert.equal(overlap(slices(p,.224,'full')[0],cornerOutline().map(([x,z])=>[x,z+92])),false)
 assert.equal(tireAtCorner(p,.224),null)
 // Recreate a stationary integration step at the rejected pose.
 for(const marketTires of [false,true]){
  const sim=start({...scenarios[1],version:59,egoModel:'q4',marketTires},'refe')
  Object.assign(sim.ego,p,{v:0,u:p.x,steer:.224,enter:true})
  sim.people=[];sim.cars=[]
  step(sim,{brake:1,throttle:0,steer:.224/.57})
  assert.equal(sim.impacts[0]?.event,marketTires?undefined:'Promenade curb')
 }
})

test('a rejected steering change logs the attempted tire pose and restores clear steering',()=>{
 const sim=start({...scenarios[1],version:59,egoModel:'q4',marketTires:true},'refe')
 Object.assign(sim.ego,{x:11,z:98.5798,h:Math.PI/2,u:11,v:0,steer:0,enter:true})
 sim.people=[];sim.cars=[]
 assert.equal(tireAtCorner(sim.ego,0),null)
 step(sim,{brake:1,throttle:0,steer:1})
 assert.equal(sim.impacts[0].part,'front right')
 assert.equal(sim.impacts[0].feature,'curb')
 assert.equal(sim.impacts[0].steer,1.55/60)
 assert.equal(sim.ego.steer,0)
 assert.equal(tireAtCorner(sim.ego,sim.ego.steer),null)
})
test('input recording cannot use non-boolean tire settings',async()=>{
 const {validateManifest}=await import('../src/data.js')
 for(const value of ['true',1,null,{}])assert.throws(()=>validateManifest({schema:'taniworld/1',frames:[{}],rig:[],config:{marketTires:value}},{}),/Q4 curb/)
})
