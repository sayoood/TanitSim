import {tasks,garageZone} from '../src/garage.js'
import {createSim,step,pilot} from '../src/sim.js'
import {build} from '../src/build.js'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const rows=[]
for(const [parkingTask,job] of tasks.entries()){
 const s=createSim(garageZone,{parkingTask,egoModel:'q4'}),e=s.ego
 let lowest=e.parking.clearance,finish=null,maxSpeed=0
 for(let tick=0;tick<1200;tick++){
  step(s,pilot(s))
  lowest=Math.min(lowest,e.parking.clearance);maxSpeed=Math.max(maxSpeed,Math.abs(e.v))
  if(!e.parking.parked)finish=null
  else finish??=s.tick
 }
 assert.equal(s.contacts,0);assert.equal(e.parking.parked,1);assert.ok(maxSpeed*3.6<=10)
 rows.push({task:job.name,level:e.parking.level,finish,contacts:s.contacts,gear:e.gear,peak_mps:+maxSpeed.toFixed(3),
  min_clearance_m:+lowest.toFixed(4),final_distance_m:+e.parking.distance.toFixed(4),yaw_deg:+e.parking.angle.toFixed(4)})
}
console.table(rows)
writeFileSync('evidence/garage97-results.json',JSON.stringify({build,controller:'parkingPilot',vehicle:'q4',hz:60,ticks:1200,rows},null,2))
