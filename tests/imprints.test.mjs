import test from 'node:test'
import assert from 'node:assert/strict'
import {createSim,step,pilot} from '../src/sim.js'
import {Recording,camera,due} from '../src/data.js'
import {openTimeline} from '../src/timeline.js'
import {impressions,trackHistory,checkTracks,strokes} from '../src/imprints.js'

test('rotated, actual tire paths exclude elevated vehicles, teleports and new tracks',()=>{
 const s={tick:1,ego:{x:4,z:9,h:Math.PI/2},cars:[
  {x:4,z:4,h:0,id:1,elevated:true},{x:6,z:4,h:0,id:2},{x:7,z:4,h:0,id:3,trackId:3}
 ]}
 impressions(s,1)
 s.ego.x++;s.cars[1].z=-40;s.cars[2].x+=.5;s.cars[2].trackId=10003;s.tick+=6
 impressions(s,1)
 assert.equal(s.snowTracks[0].tracks.length,3)
 const lines=[]
 strokes(s.snowTracks,(...v)=>lines.push(v))
 assert.equal(lines.length,2)
 for(const [x,z,u,v,age,dual,id] of lines){
  assert.ok(Math.abs(x-2.6)<.0008&&Math.abs(z-9)>.809&&Math.abs(z-9)<.811)
  assert.ok(Math.abs(u-x-1)<.0001)
  assert.equal(z,v);assert.equal(age,0);assert.equal(dual,false);assert.equal(id,-1)
 }
 impressions(s,0)
 assert.equal(s.snowTracks,undefined)
})
test('snow tracks survive arbitrary seeks in a reordered set and standalone continuation',async()=>{
 const state=createSim(3,{density:3,walkers:1,promenade:0})
 const expected=new Map(),session=2252,parts=[],rig=[camera()]
 for(let i=0;i<2;i++){
  const rec=new Recording(state,rig,'Route pilot',[])
  Object.assign(rec.meta,{part:i+1,scheduleOrigin:0,session})
  for(let n=0;n<327;n++){
   const tick=state.tick,snow=tick>361&&tick<380?0:.8
   impressions(state,snow)
   if(tick%3===0){
    rec.push(state,{hour:12,snow},null,due(tick,10)?{front:'data:image/jpeg;base64,AQID'}:{})
    if(snow)expected.set(tick,structuredClone(state.snowTracks))
   }
   step(state,pilot(state))
  }
  parts.push(await rec.zip(i?'manual':'continuation'))
 }
 for(const source of [[parts[1],parts[0]],[parts[1]]]){
  const run=await openTimeline(source)
  for(const [i,r] of [...run.rows.entries()].reverse()){
   if(!expected.has(r.tick))continue
   assert.deepEqual(trackHistory(run.rows,i),expected.get(r.tick),'tick '+r.tick)
  }
 }
})
test('replay rejects duplicate owners, discontinuous history and oversized coordinate ranges',()=>{
 const row={tick:120,tracks:[[-1,0,20,1900,81]]}
 checkTracks({tick:120,imprints:[row]})
 for(const bad of [[row,row],[{...row,tracks:row.tracks.concat(row.tracks)}],
  [{...row,tracks:[[1,1e9,0,0,81]]}],[{...row,tick:114}]]){
  assert.throws(()=>checkTracks({tick:120,resetImprints:true,imprints:bad}),/tire/)
 }
})

