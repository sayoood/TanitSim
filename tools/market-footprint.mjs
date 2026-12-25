// Replay the entire 0.58 applied control history twice. No future commands
// are invented: if a drive goes further, stop at the old impact tick.
import {readFile,writeFile} from 'node:fs/promises'
import {start,digest,measures} from './cases.mjs'
import {step} from '../src/sim.js'
import {unpack} from '../src/data.js'
import {cornerOutline} from '../src/corner.js'
import {slices,overlap} from '../src/contact.js'
import {tireAtCorner} from '../src/market-contact.js'
import {market} from '../src/q4-market.js'
import {hubs} from '../src/q4-profile.js'
import assert from 'node:assert/strict'
const data=JSON.parse(await readFile('evidence/q4-58-turn.json'))
const outline=cornerOutline().map(([x,z])=>[x,z+92])
// Clearance in the horizontal plane. For nonintersecting convex polygons
// the closest pair contains a vertex from one and an edge from the other.
function closest(vertices,edges){
 let best=Infinity
 for(const [x,z] of vertices){
  for(let i=0,j=edges.length-1;i<edges.length;j=i++){
   const [u,v]=edges[j],dx=edges[i][0]-u,dz=edges[i][1]-v
   const t=Math.max(0,Math.min(1,((x-u)*dx+(z-v)*dz)/(dx*dx+dz*dz)))
   const d=(x-u-t*dx)**2+(z-v-t*dz)**2
   if(d<best)best=d
  }
 }
 return Math.sqrt(best)
}
function clearance(p){
 let mm=Infinity,part=null
 const names=['body','front left','front right','rear left','rear right']
 for(const [i,tire] of slices(p,p.steer,'market',{hubs,market}).entries()){
  if(!tire.length)continue
  const d=overlap(tire,outline)?0:Math.min(closest(tire,outline),closest(outline,tire))
  if(1000*d<mm){mm=d*1000;part=names[i]}
 }
 return {mm,part}
}
const report={}
for(const key of ['original','updated']){
 const r=data[key],replies=new Map()
 let end
 for(const file of r.files){
  const payload=await readFile(file.path)
  assert.equal(digest(payload),file.sha256)
  const {meta}=await unpack(new Blob([payload]))
  for(const f of meta.frames)if(f.result)replies.set(f.tick,f.result)
  end=meta.route.end
 }
 const traces=[]
 for(const marketTires of [false,true]){
  const sim=start({...data.scenario,marketTires},'refe')
  let u,firstBody=null,lastBody=null,minimum=null
  while(sim.tick<end.tick&&sim.trip.status==='driving'){
   if(sim.tick%6===0)u=replies.get(sim.tick)
   assert.ok(u&&sim.tick-u.tick<6)
   step(sim,u)
   if(sim.ego.x>6&&overlap(slices(sim.ego,sim.ego.steer,'full')[0],outline)){
    firstBody??=sim.tick;lastBody=sim.tick
   }
   if(marketTires&&sim.ego.x>6&&sim.ego.z<108){
    const gap=clearance(sim.ego)
    if(!minimum||gap.mm<minimum.mm)minimum={tick:sim.tick,...gap}
   }
  }
  const impact=sim.impacts.at(-1)??null
  traces.push({marketTires,firstBody,lastBody,minimum,impact,end:measures(sim,data.scenario)})
  if(!marketTires){
   for(const k of ['actor','tick','event'])assert.equal(impact[k],end.impact[k])
   for(const k of ['v','x','z','h'])assert.ok(Math.abs(impact[k]-end.impact[k])<1e-10)
  }
 }
 const rejected={...end.impact,model:'q4'}
 rejected.steer=traces[0].end.steer
 report[key]={traces,oldTick:end.tick,tireAtRejectedPose:tireAtCorner(rejected,rejected.steer),gapAtRejectedPose:clearance(rejected)}
 assert.equal(traces[1].end.tick,end.tick)
 assert.equal(traces[1].end.status,key==='original'?'impact':'driving')
 if(key==='original')assert.equal(traces[1].impact.actor,end.impact.actor)
 console.log(key,traces.map(t=>[t.firstBody,t.end.tick,t.end.status,t.impact?.event]),report[key].tireAtRejectedPose)
}
await writeFile('evidence/market-footprint.json',JSON.stringify(report,null,2))
