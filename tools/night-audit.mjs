// Reconstruct each gate crossing from the controls in the captured ZIPs.
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {unpack} from '../src/data.js'
import {beginTrip} from '../src/navigator.js'
import {step} from '../src/sim.js'
import assert from 'node:assert/strict'
const hash=data=>createHash('sha256').update(data).digest('hex')
const prefix=(v,t)=>'evidence/REFe-nav-winter-serial'+v+'-0-7-trt-graph-fast-ticks'+t
export async function inspect(v,ticks=24,keep=false,engine='trt-graph'){
 assert.ok(['reference','trt-graph'].includes(engine))
 const tag=v===49?'cross-side-lens-boulevard-':v===48?'side-lens-boulevard-':v===46?'boulevard-':v===47?'lens-boulevard-':''
 const path=prefix(v,ticks).replace('nav-winter','nav-'+tag+'winter').replace('trt-graph',engine)
 const r=JSON.parse(await readFile(path+'.json'))
 assert.equal(r.visualRevision,'TaniWorld 0.'+v+'.0')
 assert.equal(r.syncTicks,ticks)
 assert.equal(r.winterNight,true)
 const sim=beginTrip(0,7,'refe',{orbitPreview:r.orbitPreview})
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
  if(v>=47)assert.equal(meta.lensGlare,true)
  if(v>=48)assert.equal(meta.sideLighting,true)
  if(v>=49)assert.equal(meta.crossLight,true)
  assert.equal(meta.syncTicks,ticks)
  for(const f of meta.frames){
   advance(f.tick)
   assert.ok(Math.hypot(f.ego.x-sim.ego.x,f.ego.z-sim.ego.z)<1e-7)
   assert.equal(f.tick,states.length*3)
   states.push([f.tick,f.ego.x,f.ego.z,f.ego.h,f.ego.v])
   if(f.result){
    u=f.result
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
function compare(a,b){
 function group(k,field){
  const first=a[k],second=b[k],n=Math.min(first.length,second.length)
  let same=0,mismatch=null
  for(let i=0;i<n;i++){
   if(field(first[i])===field(second[i]))same++
   else if(!mismatch)mismatch=k==='samples'?{camera:first[i].cam,tick:first[i].tick}:{tick:first[i][0]}
  }
  return {same,n,mismatch,totals:[first.length,second.length]}
 }
 return {images:group('samples',s=>s.sha256),poses:group('states',s=>JSON.stringify(s)),controls:group('plans',p=>JSON.stringify(p.slice(0,5))),trajectories:group('plans',p=>JSON.stringify(p[5]))}
}
if(process.argv.includes('--native')){
 const fp32=await inspect(45,24,false,'reference'),graph=await inspect(45)
 const {r,zipped,crossings}=fp32
 const agreement=compare(fp32,graph)
 console.log(JSON.stringify({crossings,agreement}))
 await writeFile('evidence/night-native-45.json',JSON.stringify({r,zipped,crossings,agreement},null,2))
}
if(process.argv.includes('--audit')){
 const entries=[await inspect(44),await inspect(45)]
 const pairs=compare(...entries)
 const summary=entries.map(({r,zipped,crossings})=>({r,zipped,crossings}))
 console.log(JSON.stringify({pairs,crossings:summary.map(s=>s.crossings)},null,2))
 await writeFile('evidence/night-audit-45.json',JSON.stringify({summary,pairs},null,2))
}

if(process.argv.includes('--cadence')){
 const {r,zipped,crossings}=await inspect(45,6)
 console.log(JSON.stringify({crossings,r:{...r,waits:undefined}}))
 await writeFile('evidence/night-10Hz-45.json',JSON.stringify({r,zipped,crossings},null,2))
}

if(process.argv.includes('--boulevard')){
 const a=await inspect(45,6),b=await inspect(46,6)
 const {r,zipped,crossings}=b
 const agreement=compare(a,b)
 console.log(JSON.stringify({crossings,agreement}))
 await writeFile('evidence/night-boulevard-46.json',JSON.stringify({r,zipped,crossings,agreement},null,2))
}

if(process.argv.includes('--lens')){
 const a=await inspect(46,6),b=await inspect(47,6)
 const {r,zipped,crossings}=b
 const agreement=compare(a,b)
 console.log(JSON.stringify({crossings,agreement}))
 await writeFile('evidence/night-lens-47.json',JSON.stringify({r,zipped,crossings,agreement},null,2))
}

if(process.argv.includes('--side')){
 const a=await inspect(47,6),b=await inspect(48,6)
 const {r,zipped,crossings}=b
 const agreement=compare(a,b)
 console.log(JSON.stringify({crossings,agreement}))
 await writeFile('evidence/night-side-48.json',JSON.stringify({r,zipped,crossings,agreement},null,2))
}

if(process.argv.includes('--cross')){
 const a=await inspect(48,6),b=await inspect(49,6)
 const {r,zipped,crossings}=b
 const agreement=compare(a,b)
 console.log(JSON.stringify({crossings,agreement}))
 await writeFile('evidence/night-cross-49.json',JSON.stringify({r,zipped,crossings,agreement},null,2))
}
