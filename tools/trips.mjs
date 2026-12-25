import {beginTrip,planRoute,origins,destinations} from '../src/navigator.js'
import {navigation,pilot,step} from '../src/sim.js'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const empty={density:0,walkers:0,sideTraffic:0,promenade:0,transit:0,circleCars:0,overhead:0,bike:0}
const opts=process.argv.slice(2),light=opts.includes('--clear')
const numbers=opts.filter(x=>/^\d+-\d+$/.test(x)).map(x=>x.split('-').map(Number))
const rows=[]
for(const a of origins)for(const b of destinations)if(a!==b){
 const p=planRoute(a,b)
 assert.ok(p.distance>12&&p.distance<6700)
 for(let i=1;i<p.path.length;i++)assert.ok(p.path[i].m>p.path[i-1].m)
}
const pairs=opts.includes('--all')?origins.flatMap(a=>destinations.filter(b=>a!==b).map(b=>[a,b])):numbers.length?numbers:[[0,7],[9,8],[6,8],[2,11],[2,12],[0,1],[1,3],[8,10],[10,0],[7,2],[8,1],[3,13],[4,14],[5,6],[1,12],[6,7],[0,11],[14,8],[13,1]]
for(const [a,b] of pairs){
 const cfg=light?{...empty}:opts.includes('--anticipate')?{oncoming:'anticipate'}:{}
 if(opts.includes('--audi'))cfg.egoModel='a6'
 if(opts.includes('--q4'))cfg.egoModel='q4'
 const s=beginTrip(a,b,'pilot',cfg)
 let maxError=0,maxBrake=0
 const commands=[]
 while(s.trip.status==='driving'&&s.tick<60*(s.trip.distance/3+120)){
  const e=s.ego,n=navigation(e.s,e)
  if(commands.at(-1)?.[1]!==n.command)commands.push([s.tick,n.command,n.text])
  step(s,pilot(s));maxError=Math.max(e.route.error,maxError);maxBrake=Math.max(-e.acc,maxBrake)
 }
 const r={from:a,to:b,...(s.ego.model?{model:s.ego.model}:{}),status:s.trip.status,tick:s.tick,meters:s.meters,length:s.trip.distance,maxError,maxBrake,contacts:s.contacts,clamps:s.emergencyClamps,interventions:s.interventions,event:s.event,x:s.ego.x,z:s.ego.z,v:s.ego.v,remaining:s.ego.route.remaining,commands}
 rows.push(r)
 console.log(a,b,r.status,r.tick,Math.round(r.meters),r.maxError.toFixed(2),r.maxBrake.toFixed(2),r.contacts,r.clamps,r.event, Math.round(r.x),Math.round(r.z))
}
const filename=opts.find(x=>x.startsWith('--file='))?.slice(7)
if(filename)await writeFile(filename,JSON.stringify(rows,null,2))
if(rows.some(r=>r.status!=='arrived'))process.exitCode=1
