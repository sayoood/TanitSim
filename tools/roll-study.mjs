// Open-loop counterfactual. Identical recorded controls after a common
// stationary state. The altered state is never represented as fresh inference.
import {readFile,writeFile} from 'node:fs/promises'
import {unpack} from '../src/data.js'
import {step} from '../src/sim.js'
import {beginTrip} from '../src/navigator.js'
import assert from 'node:assert/strict'
const root='evidence/REFe-nav-2-11-repeat'
const summary=JSON.parse(await readFile(root+'.json','utf8')),frames=[]
for(let n=1;n<=summary.parts;n++){
 const {meta}=await unpack(new Blob([await readFile(root+'-'+n+'.zip')]))
 frames.push(...meta.frames)
}
const commands=frames.flatMap(f=>f.result?[f.result]:[])
const start=commands.find(c=>c.tick>frames.findLast(f=>f.ego.v>0).tick).tick
const original=beginTrip(2,11,'refe',{oncoming:'legacy'})
for(let i=0;i<start;i++)step(original,commands[Math.floor(i/6)])
assert.equal(original.ego.v,0)
const smooth=structuredClone(original)
smooth.cfg.rolling='smooth'
const initial=original.meters,samples=[]
const pose=s=>({x:s.ego.x,z:s.ego.z,v:s.ego.v,meters:s.meters-initial,contacts:s.contacts,status:s.trip.status})
for(const cmd of commands.slice(start/6)){
 assert.equal(cmd.brake,0)
 assert.ok(cmd.throttle>0&&cmd.throttle*4.3<.13)
 assert.equal(original.tick,cmd.tick)
 for(const s of [original,smooth])for(let i=0;i<6;i++)step(s,cmd)
 samples.push({tick:original.tick,throttle:cmd.throttle,steer:cmd.steer,original:pose(original),smooth:pose(smooth)})
}
const result={source:root,mode:'recorded controls only',startTick:start,endTick:original.tick,commands:samples.length,original:pose(original),smooth:pose(smooth)}
assert.equal(result.original.meters,0)
assert.ok(result.smooth.meters>0&&result.smooth.meters<3)
console.log(result)
await writeFile('evidence/rolling-study.json',JSON.stringify({result,samples},null,2))
