import test from 'node:test'
import assert from 'node:assert/strict'
import {createSim,step,pilot,overlaps,width,motorway,zones,defaults} from '../src/sim.js'
import {kinds,reserved,cast,validIncidents,summary} from '../src/incidents.js'
import {conditions,describe} from '../src/conditions.js'
import {dimensions,variant} from '../src/catalog.js'
import {outfit} from '../src/pedestrians.js'
import {actorsAt} from '../src/labels.js'
import {Recording,camera,due,validateManifest} from '../src/data.js'
import {openTimeline} from '../src/timeline.js'
import {skies} from '../src/skies.js'

const base={workCrew:true,smoothTraffic:true,orbitPreview:true,refeMode:'original',repeaters:false,egoModel:'q4'}
const run=(s,n)=>{for(let i=0;i<n;i++)step(s,pilot(s));return s}
const everyone=s=>[...s.cars,...s.people,...(s.objects??[])]
const trace=s=>JSON.stringify([s.tick,s.ego,s.cars,s.people,s.objects,s.incidents])

test('110 • events stay off by default and leave the reference drive untouched',()=>{
 assert.ok(!('incidents' in defaults))
 for(const zone of [0,3,5]){
  const a=createSim(zone,base),b=createSim(zone,{...base,incidents:0})
  assert.equal(a.incidents,undefined);assert.equal(a.objects,undefined)
  run(a,900);run(b,900)
  assert.equal(trace(a),trace(b))
 }
 assert.throws(()=>createSim(0,{...base,incidents:3}),/street event/)
})
test('110 • earlier starts keep their numbers and the event starts follow',()=>{
 assert.deepEqual([0,6,13,14,20,21].map(i=>zones[i].name),['Central Boulevard','Market Crossing','Freight Pass','Les Vignes','3DGS City','Tanit Garage'])
 assert.deepEqual(zones.slice(22,25).map(z=>z.name),['Street Life','Open Motorway','Wild Meadow'])
 for(const zone of [22,23,24])assert.equal(createSim(zone,base).cfg.incidents,2)
 assert.ok([1,2,3,4].some(seed=>createSim(22,{...base,seed}).incidents.active.length>0))
})
test('110 • one seed repeats the drive exactly, another seed changes it',()=>{
 const drive=seed=>trace(run(createSim(22,{...base,seed}),1500))
 assert.equal(drive(5),drive(5));assert.notEqual(drive(5),drive(6))
})
test('110 • every kind of event occurs, without contacts, deadlocks or shared IDs',()=>{
 const seen=new Set()
 for(const [zone,seed] of [[22,1],[22,3],[22,9],[23,2],[24,1],[24,4]]){
  const s=createSim(zone,{...base,seed})
  let still=0
  for(let i=0;i<4200;i++){
   step(s,pilot(s))
   still=Math.abs(s.ego.v)<.05?still+1:0
   assert.ok(still<60*32,'deadlock '+zone+'/'+seed+' at '+s.ego.s)
   if(i%30)continue
   for(const e of s.incidents.active)seen.add(e.type)
   assert.ok(validIncidents(summary(s.incidents)))
   const ids=everyone(s).map(a=>a.id);assert.equal(new Set(ids).size,ids.length)
   for(const a of everyone(s)){
    assert.ok([a.x,a.z,a.h,a.v,a.s,a.d].every(Number.isFinite))
    assert.ok(dimensions[a.appearance??variant(a.kind,a.id)])
   }
   const gone=everyone(s).filter(a=>a.id>=reserved[0]&&a.id<=reserved[1]&&!s.incidents.active.some(e=>e.ids.includes(a.id)))
   assert.equal(gone.length,0,'abandoned event actor')
  }
  assert.equal(s.contacts,0,zone+'/'+seed+' '+JSON.stringify(s.impacts))
 }
 for(const k of kinds)assert.ok(seen.has(k),'never saw '+k)
})
test('110 • a stranded car clears the motorway rail and passing traffic moves over',()=>{
 let checked=0
 for(let seed=1;seed<4;seed++){
  const s=createSim(23,{...base,seed})
  for(let i=0;i<2700;i++){
   step(s,pilot(s))
   const car=s.cars.find(a=>a.id===8920)
   if(!car||!motorway(car.s))continue
   checked++
   assert.ok(car.d+dimensions[variant('car',8920)][0]/2<width(car.s)+.10)
   assert.ok(s.people.find(p=>p.id===8906).d>width(car.s)+.5)
   assert.ok(!s.cars.some(a=>a!==car&&overlaps(a,car)))
  }
 }
 assert.ok(checked>600)
})
test('110 • a manual driver who ignores a pedestrian is held responsible',()=>{
 let hit=0
 for(let seed=1;seed<14&&!hit;seed++){
  const s=createSim(22,{...base,seed})
  for(let i=0;i<2400;i++){
   const p=pilot(s),near=s.incidents.active.some(e=>(e.type==='jaywalk'||e.type==='occluded')&&e.phase==='active')
   step(s,near?{...p,throttle:.5,brake:0}:p)
  }
  hit+=s.impacts.some(i=>i.event==='Pedestrian contact')
 }
 assert.ok(hit)
})
async function part(n,{incidents=2,sodium=true,row=sodium,change}={}){
 const s=createSim(22,{...base,seed:3,incidents})
 if(n===2)run(s,60)
 const rec=new Recording(s,[camera()],'Route pilot',[]),w={...skies,sodium}
 const {photo,landLight,rollingWheels,rearOptics,frontOptics,fittedTrim,roadFilm,coachwork,amberSignals,unmarked,windscreen,crossLight,sideLighting,lensGlare,streetReflections,orchardWear,roadWeather,tyreSpray}=skies
 Object.assign(rec.meta,{part:n,scheduleOrigin:0,session:1110,build:'TaniWorld 0.110.0',photo,landLight,sodium,rollingWheels,rearOptics,frontOptics,fittedTrim,roadFilm,coachwork,amberSignals,unmarked,windscreen,crossLight,sideLighting,lensGlare,streetReflections,orchardWear,roadWeather,tyreSpray})
 for(let i=0;i<60;i++){
  if(i%3===0)rec.push(s,{...w,sodium:i===30?row:sodium},null,due(s.tick,10)?{front:'data:image/jpeg;base64,AQID'}:{})
  step(s,pilot(s))
 }
 change?.(rec.meta)
 return rec.zip(n===1?'continuation':'manual')
}
test('110 • events, actors and lamp colour survive a split recording',async()=>{
 const run=await openTimeline([await part(1),await part(2)])
 assert.equal(run.meta.sodium,true)
 assert.equal(run.rows.length,40)
 let seen=0
 for(let i=0;i<run.rows.length;i++){
  await run.ensure(i)
  const f=run.get(i)
  assert.ok(validIncidents(f.incidents));seen+=f.incidents.length
  for(const e of f.incidents)for(const id of e.ids)assert.ok(everyone(f).some(a=>a.id===id))
 }
 assert.ok(seen>0)
 for(const id in cast)assert.ok(outfit.has(run.meta.variants[id]))
})
test('110 • corrupt or inconsistent event data is rejected',async()=>{
 const bad=(change,message)=>assert.rejects(async()=>openTimeline([await part(1,{change}),await part(2,{change})]),message)
 await bad(m=>delete m.frames[3].incidents,/street events/)
 await bad(m=>{m.frames[3].incidents=[{serial:1,type:'meteor',phase:'active',s:1,since:0,ids:[]}]},/street events/)
 await bad(m=>{m.config.incidents=7},/street event setting/)
 await bad(m=>{delete m.sodium},/street lamp/)
 await bad(m=>{m.frames[2].objects.push({object:true,id:8820,kind:'football',variant:'football',x:0,z:0,h:0,s:0,d:0,ground:0,spin:0,v:0,vd:0,vy:0})},/encounter object/)
 await assert.rejects(openTimeline([await part(1),await part(2,{sodium:false})]),/different runs/)
 await assert.rejects(openTimeline([await part(1),await part(2,{row:false})]),/street lamp/)
})
test('121 • the switch for the light outdoors is part of a recording, and older ones keep their light',async()=>{
 const both=async change=>openTimeline([await part(1,{change}),await part(2,{change})])
 assert.equal((await both()).meta.landLight,true)
 const old=m=>{delete m.landLight;for(const f of m.frames)delete f.weather.landLight},run=await both(old);assert.equal(run.meta.landLight,undefined)
 await assert.rejects(both(m=>{m.frames[4].weather.landLight=false}),/outdoor light/);await assert.rejects(both(m=>{old(m);m.build='TaniWorld 0.121.0'}),/outdoor light/)
 await assert.rejects(openTimeline([await part(1),await part(2,{change:old})]),/different runs/)
})
test('110 • labels name stationary, warning and emergency vehicles',()=>{
 const found=new Set()
 for(const [zone,seed] of [[23,1],[23,2],[22,4]]){
  const s=createSim(zone,{...base,seed})
  for(let i=0;i<3000;i++){
   step(s,pilot(s))
   if(i%60)continue
   for(const t of actorsAt({},s).tracks)for(const k of ['hazard_lights','emergency','stationary'])if(t[k])found.add(k)
  }
 }
 assert.deepEqual([...found].sort(),['emergency','hazard_lights','stationary'])
})
test('110 • seeded conditions repeat, stay in range and cover the year and the day',()=>{
 const names=new Set(),seasons=new Set(),hours=new Set()
 let sodium=0
 for(let seed=1;seed<=600;seed++){
  const a=conditions(seed);assert.deepEqual(a,conditions(seed))
  const {w}=a
  assert.ok(w.hour>=0&&w.hour<24)
  for(const k of ['clouds','rain','snow','fog'])assert.ok(w[k]>=0&&w[k]<=1,k)
  assert.ok(!(w.rain&&w.snow)&&(!w.snow||w.season==='winter'))
  assert.match(describe(a),/ · \d\d:\d\d$/)
  names.add(a.name);seasons.add(w.season);hours.add(Math.floor(w.hour/3));sodium+=w.sodium
 }
 assert.equal(names.size,6);assert.equal(seasons.size,4);assert.equal(hours.size,8)
 assert.ok(sodium>120&&sodium<270)
})
