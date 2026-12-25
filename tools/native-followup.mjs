// Verify both halves as one continuous plan/control history at integration rate.
import {strict as assert} from 'node:assert'
import {readFile,writeFile} from 'node:fs/promises'
import {unpack} from '../src/data.js'
import {createSim,step,overlaps} from '../src/sim.js'
import {motionProbe,measures,summarize} from '../src/analysis.js'
import {forecast} from '../src/commands.js'
import {curbHit} from '../src/contact.js'
import {dimensions,variant} from '../src/catalog.js'
const name='circle-calibrated-curb'
const load=async suffix=>unpack(new Blob([await readFile('evidence/REFe-'+suffix+'.zip')]))
const [{meta:a},{meta:b}]=await Promise.all([load(name),load(name+'-next')])
assert.equal(a.config.curbMode,'profile')
assert.deepEqual(a.config,b.config)
assert.deepEqual(a.frames.at(-1).ego,b.frames[0].ego)
const frames=[...a.frames.slice(0,-1),...b.frames]
const sim=createSim(a.zone,{shopWalkers:0,walkways:false,...a.config}),rows=frames.map(measures(a))
const nearestCar=(ego,cars)=>{
 const results=cars.filter(c=>Math.hypot(ego.x-c.x,ego.z-c.z)<16).map(c=>({
  id:c.id,track:c.trackId,kind:variant(c.kind,c.id),x:c.x,z:c.z,h:c.h,v:c.v,brake:c.brake,yieldTo:c.yieldTo,
  gap:motionProbe(ego,dimensions.concept,c,dimensions[variant(c.kind,c.id)]).clearance}))
 return results.sort((u,v)=>u.gap-v.gap)[0]??null
}
const audit={states:0,cars:0,decisions:0,acceptedOverlaps:0,acceptedCurbHits:0,
 maxEgoError:0,maxTrafficError:0,events:[],warnings:[],summary:summarize(rows),meterLog:[]}
for(const f of frames){
 assert.equal(f.tick,sim.tick)
 const same=(u,v,key)=>{
  for(const name of new Set([...Object.keys(u),...Object.keys(v)])){
   const a=u[name],b=v[name]
   if(typeof a==='number'&&typeof b==='number'){
    const gap=Math.abs(a-b)
    audit[key]=Math.max(audit[key],gap)
    assert.ok(gap<=1e-10,'state mismatch '+name+' tick '+sim.tick+' diff '+gap)
   }else assert.deepEqual(a,b)
  }
 }
 same(f.ego,sim.ego,'maxEgoError')
 assert.equal(f.cars.length,sim.cars.length)
 sim.cars.forEach((c,j)=>same(f.cars[j],c,'maxTrafficError'))
 assert.equal(f.contacts,sim.contacts)
 audit.states++;audit.cars+=sim.cars.length
 if(f.tick%30===0){
  const {x,z,h,v,steer,throttle,braking}=sim.ego
  audit.meterLog.push({tick:sim.tick,x,z,h,v,steer,throttle,braking,contacts:sim.contacts,meters:sim.meters,closest:nearestCar(sim.ego,sim.cars)})
 }
 if(f===frames.at(-1))break
 const cmd=f.result??frames[audit.states-2].result
 assert.equal(cmd.tick,Math.floor(f.tick/6)*6)
 if(f.result){
  audit.decisions++
  const risk=forecast(f.ego,f.result.plan.trajectory,undefined,'profile')
  if(risk)audit.warnings.push({tick:sim.tick,...risk})
 }
 for(let i=0;i<3;i++){
  const n=sim.contacts
  step(sim,cmd)
  if(curbHit(sim.ego))audit.acceptedCurbHits++
  if(sim.cars.some(c=>overlaps(sim.ego,c)))audit.acceptedOverlaps++
  if(sim.contacts>n){
   const impact=sim.impacts.at(-1)
   const acc=cmd.throttle*4.3-impact.v**2*.00115-cmd.brake*9.5-.13
   const wheelTravel=sim.ego.wheelTravel+Math.max(0,impact.v+acc/60)/60
   audit.events.push({...impact,wheelTravel,command:cmd.tick,closest:nearestCar(sim.ego,sim.cars)})
  }
 }
}
assert.equal(audit.acceptedCurbHits,0);assert.equal(audit.acceptedOverlaps,0)
const out='evidence/native-curb.json'
await writeFile(out,JSON.stringify(audit,null,2))
console.log(out,audit.states,audit.cars,audit.decisions,audit.events.map(e=>[e.tick,e.event,e.feature,e.part,e.actor,e.v]),audit.meterLog.at(-1))

