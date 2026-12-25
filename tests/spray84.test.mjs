import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {createSim,step,pilot} from '../src/sim.js'
import {Recording,camera,due} from '../src/data.js'
import {openTimeline} from '../src/timeline.js'
import {impressions,trackHistory,capacity} from '../src/imprints.js'
import {sprayPackets,maxPackets} from '../src/spray-path.js'
import {tyreWake} from '../src/spray.js'

const wet={roadWeather:true,tyreSpray:true,rain:.84,wind:6,snow:0,hour:15}
function moving(n=1,speed=10){
 const s={tick:0,ego:{x:0,z:0,h:0,model:'q4'},cars:Array.from({length:n},(_,i)=>
  ({id:5+i,kind:'car',h:Math.PI/2,x:-7,z:-7+i*.5,trackId:99+i}))}
 for(;s.tick<=120;s.tick++){
  s.ego.z=-speed*s.tick/60
  for(const c of s.cars)c.x=-7+speed*s.tick/60
  impressions(s,0,.84)
 }
 s.tick--
 return s
}
function packets(s,w=wet){
 const rows=[]
 assert.equal(sprayPackets(s,w,(...row)=>rows.push(row)),rows.length)
 return rows
}
test('spray starts on the fitted van wheel centres and Q4 tread bands in world coordinates',()=>{
 const s=moving(),rows=packets(s)
 const latest=rows.filter(a=>a[7]===0)
 assert.equal(latest.length,4)
 for(const [x,z,sn,cs,side,speed,scale,age,seed,snow,id] of latest){
  assert.ok(Math.abs(speed-10)<.01&&scale>0&&!snow)
  const expected=id===-1?[side*.81,-20+1.324]:[13-1.57,-7+(side===1?.753:-.758)]
  assert.ok(Math.hypot(x-expected[0],z-expected[1])<.006)
 }
 assert.deepEqual(packets(structuredClone(s)),rows)
 assert.ok(rows.every(a=>a[7]<1.3&&a[7]>=0))
 assert.equal(new Set(rows.map(a=>a[8])).size,rows.length)
})
test('no dry, legacy, slow, elevated, recycled or teleport wakes',()=>{
 const s=moving()
 for(const opts of [{rain:0},{tyreSpray:undefined},{tyreSpray:false},{roadWeather:false}])
  assert.equal(packets(s,{...wet,...opts}).length,0)
 for(const v of [-10,0,1.8,58])assert.equal(packets(moving(1,v)).length,0)
 for(const patch of [{elevated:true},{trackId:301},{born:s.tick}]){
  const copy=structuredClone(s)
  Object.assign(copy.cars[0],patch)
  assert.ok(packets(copy).every(row=>row[10]===-1))
 }
 impressions(s,.9,0)
 assert.equal(s.snowTracks.length,1)
 assert.equal(packets(s,{...wet,snow:.9}).length,0)
 impressions(s,0,0)
 assert.equal(s.snowTracks,undefined)
})
test('fixed instance bounds, no writes into solid depth, wind drift and ballistic settling',()=>{
 const s=moving(36),scene=new Scene(),apply=tyreWake(scene)
 assert.equal(s.snowTracks.length,16)
 assert.ok(packets(s).length<=maxPackets&&packets(s).length>capacity*70)
 apply(s,wet,1)
 const [mist,drops]=scene.children
 const centres=m=>m.geometry.getAttribute('centre')
 for(const m of [mist,drops]){
  assert.equal(m.material.depthWrite,false)
  assert.ok(m.visible&&m.geometry.instanceCount>0&&m.geometry.instanceCount<=centres(m).count)
  for(let i=0;i<m.geometry.instanceCount;i++)assert.ok(centres(m).getY(i)>0)
 }
 const x=centres(mist).getX(0)
 apply(s,{...wet,wind:0},1)
 assert.ok(centres(mist).getX(0)<x)
 apply(s,wet,1)
 assert.equal(centres(mist).getX(0),x)
 apply(s,{...wet,tyreSpray:false},1)
 for(const m of [mist,drops])assert.ok(!m.visible&&m.geometry.instanceCount===0)
})
test('wet axle history reproduces all 20 Hz replay rows including standalone continuations',async()=>{
 const state=createSim(3,{density:3,walkers:1,promenade:0})
 const expected=new Map(),session=2284,parts=[],rig=[camera()]
 for(let i=0;i<2;i++){
  const rec=new Recording(state,rig,'Route pilot',[])
  Object.assign(rec.meta,{part:i+1,scheduleOrigin:0,session,tyreSpray:true,roadWeather:true})
  for(let n=0;n<228;n++){
   const tick=state.tick
   if(tick>0)impressions(state,0,wet.rain)
   if(tick%3===0){
    rec.push(state,wet,null,due(tick,10)?{front:'data:image/jpeg;base64,AQID'}:{})
    expected.set(tick,packets(state))
   }
   step(state,pilot(state))
  }
  parts.push(await rec.zip(i?'manual':'continuation'))
 }
 assert.ok([...expected.values()].some(a=>a.length>0))
 for(const source of [[parts[1],parts[0]],[parts[1]]]){
  const run=await openTimeline(source)
  for(const [i,row] of [...run.rows.entries()].reverse()){
   await run.ensure(i)
   const pose={...run.get(i),snowTracks:trackHistory(run.rows,i)}
   assert.deepEqual(packets(pose,pose.weather),expected.get(row.tick),'tick '+row.tick)
  }
 }
})
async function clip(part,option,row=option,minor=84){
 const sim=createSim(2,{smoothTraffic:true})
 const advance=()=>step(sim,pilot(sim))
 if(part===2)for(let t=0;t<12;t++)advance()
 const rec=new Recording(sim,[camera()],'Route pilot',[])
 const w={orchardWear:true,streetReflections:true,crossLight:true,sideLighting:true,lensGlare:true,windscreen:true,unmarked:false,amberSignals:false,coachwork:true,roadFilm:1,fittedTrim:true,frontOptics:true,rollingWheels:true,roadWeather:true,tyreSpray:option}
 Object.assign(rec.meta,{part,scheduleOrigin:0,session:881,build:'TaniWorld 0.'+minor+'.0',...w})
 for(let n=0;n<12;n++){
  if(n%3===0)rec.push(sim,{hour:12,snow:.85,rain:0,...w,tyreSpray:n===6?row:option},null,due(n,10)?{front:'data:image/jpeg;base64,AQID'}:{})
  advance()
 }
 return rec.zip(part===1?'continuation':'manual')
}
test('tyre spray choice survives split recordings and legacy imports',async()=>{
 for(const option of [true,false,undefined]){
  const part=n=>clip(n,option,option,option==null?83:84)
  const run=await openTimeline([await part(1),await part(2)])
  assert.equal(run.meta.tyreSpray,option)
  assert.equal(run.rows.length,8)
 }
})
test('reject corrupt spray fields and inconsistent parts',async()=>{
 const first=await clip(1,true)
 await assert.rejects(openTimeline([first,await clip(2,false)]),/different runs/)
 for(const bad of [await clip(2,true,false),await clip(2,1),await clip(2,undefined)])
  await assert.rejects(openTimeline([first,bad]),/tyre spray/)
})
