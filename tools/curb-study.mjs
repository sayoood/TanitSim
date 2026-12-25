// Open-loop counterfactual. Feed exactly the archived inputs at 60 Hz
// to the legacy and proposed contact models, then test each rejected pose.
import {readFile,writeFile} from 'node:fs/promises'
import {createSim,step} from '../src/sim.js'
import {bounds,zc,hub} from '../src/round.js'
import {curbHit,slices} from '../src/contact.js'
import {forecast} from '../src/commands.js'
import {strict as assert} from 'node:assert'
const read=async s=>JSON.parse(await readFile('evidence/refe-'+s+'.json'))
function projectedGap(hit){
 // Conservative gap to a disc around the actual curb. The separating
 // direction is established by the closest point on any slice edge.
 let best=Infinity,part=-1
 for(const [k,hull] of slices(hit,hit.steer).entries()){
  for(let i=0,j=hull.length-1;i<hull.length;j=i++){
   const [x,z]=hull[j],dx=hull[i][0]-x,dz=hull[i][1]-z
   const u=Math.max(0,Math.min(1,-(dx*x+dz*(z-zc))/(dx*dx+dz*dz)))
   const gap=Math.hypot(x+dx*u,z-zc+dz*u)-hub.inner
   if(gap<best){best=gap;part=k}
  }
 }
 return {lowDiscGap:best,nearestSlice:part}
}
const summary=[]
for(const calibrated of [false,true]){
 const names=calibrated?['circle-calibrated','circle-calibrated-next']:['circle']
 const results=(await Promise.all(names.map(read))).flatMap(v=>v.results)
 const box=createSim(2,{curbMode:'rectangle'}),low=createSim(2)
 const info={names,commandCount:results.length,rectangle:[],profile:[],firstDifference:null,forecasts:[],trace:[]}
 const f=s=>({x:s.ego.x,z:s.ego.z,h:s.ego.h,v:s.ego.v,steer:s.ego.steer,wheelTravel:s.ego.wheelTravel})
 for(const cmd of results){
  assert.equal(cmd.tick,box.tick)
  if(info.firstDifference==null){
   const a=forecast(box.ego,cmd.plan.trajectory)
   const b=forecast(box.ego,cmd.plan.trajectory,undefined,'profile')
   if(a||b)info.forecasts.push({tick:box.tick,rectangle:a,profile:b})
  }
  for(let i=0;i<6;i++){
   for(const s of [box,low]){
    const n=s.contacts
    step(s,cmd)
    if(s===low)assert.equal(curbHit(s.ego),null,'accepted pose intersects geometry at '+s.tick)
    if(s.contacts>n){
     const acceleration=cmd.throttle*4.3-s.impacts.at(-1).v**2*.00115-cmd.brake*9.5-.13
     const attemptedTravel=s.ego.wheelTravel+Math.max(0,s.impacts.at(-1).v+acceleration/60)/60
     const hit={steer:s.ego.steer,...s.impacts.at(-1),wheelTravel:attemptedTravel}
     info[s.cfg.curbMode].push({...hit,rectangle:bounds(hit),profile:curbHit(hit),...(hit.event==='Island'?projectedGap(hit):{})})
    }
   }
   if(info.firstDifference==null&&(box.ego.x!==low.ego.x||box.ego.z!==low.ego.z||box.ego.h!==low.ego.h||box.ego.v!==low.ego.v))info.firstDifference=box.tick
   if(box.tick>=(calibrated?1728:732))info.trace.push({tick:box.tick,rectangle:f(box),profile:f(low)})
  }
 }
 info.meters=[box.meters,low.meters]
 assert.deepEqual(info.rectangle.map(h=>h.tick),calibrated?[1870,1891]:[856,880])
 assert.equal(info.firstDifference,info.rectangle[0].tick)
 assert.ok(info.rectangle.every(h=>!h.profile))
 console.log(names,info.firstDifference,info.meters,info.rectangle.map(h=>[h.tick,h.lowDiscGap]),info.profile.map(h=>[h.tick,h.feature,h.part,h.v]),info.forecasts.length,info.forecasts.filter(f=>f.profile).length)
 summary.push(info)
}
await writeFile('evidence/curb-study.json',JSON.stringify(summary,null,2))

