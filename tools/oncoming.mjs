// Replay held inputs with the original and revised traffic responses.
import {beginTrip} from '../src/navigator.js'
import {step,opposingRoom} from '../src/sim.js'
import {unpack} from '../src/data.js'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const commands=[]
for(let n=1;n<3;n++){
 const data=await unpack(new Blob([await readFile('evidence/REFe-nav-2-11-smooth-'+n+'.zip')]))
 for(const f of data.meta.frames)if(f.result)commands.push(f.result)
}
function run(oncoming){
 const s=beginTrip(2,11,'refe',{rolling:'smooth',oncoming})
 const c=s.cars.find(a=>a.id===9)
 const rows=[]
 let maxBrake=0,minRange=Infinity
 for(let i=0;i<946;i++){
  const prior=c.v,command=commands[Math.floor(i/6)]
  assert.equal(command.tick,6*Math.floor(i/6))
  step(s,command)
  const e=s.ego
  const gap=Math.hypot(e.x-c.x,e.z-c.z)
  maxBrake=Math.max(maxBrake,(prior-c.v)*60)
  minRange=Math.min(gap,minRange)
  if(i>=720&&(s.tick%6===0||s.tick===946))rows.push({tick:s.tick,ego:{x:e.x,z:e.z,h:e.h,v:e.v},
   oncoming:{x:c.x,z:c.z,h:c.h,v:c.v,brake:c.brake},decel:(prior-c.v)*60,gap,room:opposingRoom(c,e)})
  if(s.contact)break
 }
 const info={oncoming,tick:s.tick,contacts:s.contacts,clamps:s.emergencyClamps,maxBrake,minRange,speed:c.v,interventions:s.interventions}
 console.log(info)
 return {info,rows}
}
const old=run('legacy'),now=run('anticipate')
assert.equal(old.info.contacts,1)
assert.equal(old.info.clamps,2)
assert.equal(now.info.contacts,0)
assert.equal(now.info.clamps,0)
assert.ok(now.info.maxBrake<=7.20001)
await writeFile('evidence/oncoming.json',JSON.stringify({mode:'fixed recorded controls through tick 946, no new inference',old,now},null,2))

