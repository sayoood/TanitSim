// Reconstruct from actual commands at 60 Hz. Browser and command samples are separate.
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {buildIndex} from '../src/timeline.js'
import {unpack} from '../src/data.js'
import {beginTrip} from '../src/navigator.js'
import {navigation,step} from '../src/sim.js'
import {frequency,periods} from '../src/cadence.js'

async function verify(ticks){
 const base='evidence/REFe-nav-0-7-trt-graph-fast-ticks'+ticks
 const info=JSON.parse(await readFile(base+'.json','utf8'))
 const files=[],parts=[],frames=[]
 assert.equal(ticks,info.syncTicks)
 for(let i=1;i<=info.parts;i++){
  const path=base+'-'+i+'.zip',raw=await readFile(path)
  const blob=new Blob([raw])
  files.push({path,bytes:raw.byteLength,sha256:createHash('sha256').update(raw).digest('hex')})
  parts.push(blob)
  const {meta}=await unpack(blob)
  frames.push(...meta.frames)
  assert.equal(meta.engine,'trt-graph')
  assert.equal(meta.syncTicks,ticks)
  assert.ok(meta.rig.length===4&&meta.rig.every(c=>c.fps===10&&c.width===960&&c.height===512))
 }
 const {rows,meta,summary}=await buildIndex(parts.reverse())
 assert.equal(rows.length,frames.length)
 const s=beginTrip(0,7,'refe',meta.config)
 const end=meta.route.end
 if(end)assert.equal(info.status,end.status)
 let cmd,images=0,count=0,steps=0,peakError=0,maxDelta=0,peakDecel=0,highestSpeed=0
 const audit=f=>{
  maxDelta=Math.max(maxDelta,Math.hypot(s.ego.x-f.x,s.ego.z-f.z),Math.abs(s.ego.h-f.h))
 }
 const integrate=()=>{
  assert.equal(cmd.tick,s.tick-s.tick%ticks)
  step(s,cmd);steps++
  peakError=Math.max(peakError,s.ego.route.error)
  peakDecel=Math.min(peakDecel,s.ego.acc)
  highestSpeed=Math.max(highestSpeed,s.ego.v)
 }
 for(const [i,f] of frames.entries()){
  assert.equal(f.tick,3*i)
  while(s.tick<f.tick)integrate()
  audit(f.ego)
  assert.equal(navigation(s.ego.s,s.ego).command,f.nav.command)
  assert.equal(s.contacts,f.contacts)
  const n=Object.keys(f.paths).length
  assert.equal(n,f.tick%6?0:4)
  images+=n
  if(f.result){
   assert.equal(f.tick,ticks*count++)
   cmd=f.result
  }
 }
 while(s.tick<info.tick)integrate()
 if(end)audit(end.pose)
 assert.ok(maxDelta<1e-7)
 assert.equal(steps,info.tick)
 assert.equal(s.trip.status,info.status)
 assert.equal(count,info.predictions)
 assert.equal(images,info.samples)
 const events={}
 for(const e of summary.events)events[e.code]=(events[e.code]||0)+1
 const sorted=frames.filter(f=>f.result).map(f=>f.result.latencyMs).sort((a,b)=>a-b)
 const pct=q=>{
  const i=(sorted.length-1)*q,a=Math.floor(i),b=Math.ceil(i)
  return sorted[a]+(i-a)*(sorted[b]-sorted[a])
 }
 const out={ticks,rate:frequency(ticks),files,steps,states:rows.length,images,decisions:count,status:s.trip.status,
  fullSeconds:s.time,wallSeconds:info.wallThroughSave_s,rtf:info.rtf,end,peakError,peakDecel,highestSpeed,maxDelta,
  contacts:s.contacts,clamps:s.emergencyClamps,events,clearance:summary.gap,minTTC:summary.ttc,
  medianLatency:pct(.5),p95Latency:pct(.95),maxLatency:sorted.at(-1),overPeriod:sorted.filter(v=>v>ticks/60*1000).length,
  replyWithin100:sorted.filter(v=>v<=100).length}
 console.log(out.rate,out.status,out.rtf,out.states,out.images,out.decisions,out.peakError,out.peakDecel,out.events)
 return out
}
const args=process.argv.slice(2)
const results=[]
for(const t of args.length?args.map(Number):periods)results.push(await verify(t))
if(!args.length)await writeFile('evidence/cadence-34.json',JSON.stringify(results,null,2))
