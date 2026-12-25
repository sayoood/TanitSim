// Reconstruct each gate crossing from the controls in the captured ZIPs.
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {unpack} from '../src/data.js'
import {beginTrip} from '../src/navigator.js'
import {step} from '../src/sim.js'
import assert from 'node:assert/strict'
const hash=data=>createHash('sha256').update(data).digest('hex')
export async function inspect(keep=false){
 const v=50,ticks=6,engine='trt-graph'
 const path='evidence/REFe-nav-sportback-pane-side-boulevard-serial50-0-7-trt-graph-fast-ticks6'
 const r=JSON.parse(await readFile(path+'.json'))
 assert.equal(r.visualRevision,'TaniWorld 0.'+v+'.0')
 assert.equal(r.syncTicks,ticks)
 assert.equal(r.egoModel,'a6')
 const sim=beginTrip(0,7,'refe',{orbitPreview:r.orbitPreview,egoModel:'a6'})
 const zipped=[],samples=[],states=[],plans=[],crossings=[]
 const goal=sim.trip.spec.goal
 let u
 function advance(tick){
  while(sim.tick<tick){
   assert.ok(u&&sim.tick-u.tick<ticks)
   const prev=sim.trip.gate,x=sim.ego.x
   step(sim,u)
   if(prev<0&&sim.trip.gate>=0){
    const e=sim.ego
    crossings.push({tick:sim.tick,atGate:x+(e.x-x)*(-prev)/(sim.trip.gate-prev)-goal.x,
     forward:sim.trip.gate,right:e.x-goal.x,error:e.route.error,headingCos:Math.cos(e.h),speed:e.v})
   }
  }
 }
 for(let part=1;part<=r.parts;part++){
  const name=path+'-'+part+'.zip',data=await readFile(name)
  zipped.push({name,sha256:hash(data),bytes:data.length})
  const {meta,files}=await unpack(new Blob([data]))
  assert.equal(meta.build,r.visualRevision)
  assert.equal(meta.part,part)
  assert.equal(meta.engine,engine)
  if(v>=46)assert.equal(meta.streetReflections,true)
  assert.equal(meta.variants.ego,'a6')
  if(v>=48)assert.equal(meta.sideLighting,true)
  assert.equal(meta.windscreen,true)
  assert.equal(meta.syncTicks,ticks)
  for(const f of meta.frames){
   advance(f.tick)
   assert.ok(Math.hypot(f.ego.x-sim.ego.x,f.ego.z-sim.ego.z)<1e-7)
   assert.equal(f.tick,states.length*3)
   states.push([f.tick,f.ego.x,f.ego.z,f.ego.h,f.ego.v])
   if(f.result){
    u=f.result
    assert.equal(u.plan.wheelbase_m,2.95)
    const [x,y]=u.plan.trajectory[5]
    const norm=Math.max(3,Math.fround(Math.fround(x*x)+Math.fround(y*y)))
    const cmd=Math.max(-.78,Math.min(.78,-Math.atan2(5.9*y,norm)/.57))
    assert.ok(Math.abs(cmd-u.steer)<1e-7)
    assert.equal(f.tick,plans.length*ticks)
    plans.push([f.tick,u.plan.index,u.steer,u.throttle,u.brake,u.plan.trajectory])
   }
   if(f.tick%6===0){
    assert.equal(Object.keys(f.paths).length,4)
    for(const cam of ['CAM_F0','CAM_L0','CAM_R0','CAM_B0']){
     const data=files[f.paths[cam]]
     samples.push({tick:f.tick,cam,sha256:hash(data),...(keep?{image:data,frame:f}:{})})
    }
   }
  }
 }
 advance(r.tick)
 assert.deepEqual(plans.map(p=>p[0]),r.waits.heldTicks)
 assert.equal(sim.trip.status,r.status)
 assert.equal(samples.length,r.samples)
 assert.equal(r.predictions,plans.length)
 return {r,zipped,crossings,states,samples,plans}
}

if(process.argv.includes('--audit')){
 const {r,zipped,crossings}=await inspect()
 console.log(crossings)
 await writeFile('evidence/a6-audit.json',JSON.stringify({r,zipped,crossings},null,2))
}
