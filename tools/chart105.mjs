import {readFileSync,writeFileSync} from 'node:fs'
import {beginTrip} from '../src/navigator.js'
import {step,pilot} from '../src/sim.js'
const read=n=>JSON.parse(readFileSync('evidence/'+n+'.json'))
const summary=read('review105'),cases=[]
const sim=beginTrip(2,12,'pilot',{egoModel:'q4',curbMode:'profile',refeMode:'feedback'})
while(sim.tick<1110)step(sim,pilot(sim))
const centre=sim.trip.path.filter(p=>p.m>=sim.trip.station-6&&p.m<sim.trip.station+60).map(p=>[p.x,p.z])
for(const item of summary){
 const name=item.name,d=read('drive105-stage-'+name)
 const rows=d.rows.map((r,j)=>{
  const p=j===0?d.initial:d.rows[j-1].states.at(-1),a=r.answer
  return {x:p.x,z:p.z,v:p.v,tick:r.tick,error:p.error,remaining:p.remaining,cmd:r.navigation.command,brake:a.brake,gas:a.throttle,
    steer:a.steer,raw:a.arcSteer??a.original?.steer??a.steer}
 })
 const last=d.rows.at(-1).states.at(-1)
 rows.push({...rows.at(-1),...last,cmd:'end'})
 const label=d.lateral?d.branch?'Route steering + exit cue':'Route steering':d.exit?'20 m exit cue':d.assisted?'Route selection':d.heading?'Heading blend':d.current?'Standard':'Earlier scenery'
 cases.push({name,rows,label,light:d.hour<18?'Day':'Night',outcome:item.end.impact?.event??(item.end.status==='driving'?'Test horizon':item.end.status==='offRoute'?'Off route':item.end.status==='reached'?'Destination crossed':item.end.status),...item})
}
const data=JSON.stringify({cases,centre},(k,v)=>typeof v==='number'?Math.round(v*100000)/100000:v)
writeFileSync('docs/roundabout-data.js','const circleStudy='+data+'\n')
