import {test} from 'node:test'
import assert from 'node:assert/strict'
import {arrowOutline,receivingLanes,approachBands} from '../src/promenade-paint.js'
import {camera,Recording,observation} from '../src/data.js'
import {beginTrip} from '../src/navigator.js'
import {createSim,step,pilot} from '../src/sim.js'
import {openTimeline} from '../src/timeline.js'

test('arrow footprint fits only receiving lanes, clear of the pedestrian crossing and lane stripes',()=>{
 const b=approachBands()
 assert.equal(arrowOutline.length,7)
 assert.deepEqual(arrowOutline[3],[2,0])
 assert.equal(receivingLanes().length,4)
 for(const {x,offset} of receivingLanes())for(const [dx,dz] of arrowOutline){
  assert.ok(x+dx>b.start&&x+dx<b.end)
  assert.ok(offset+dz>b.centreWidth/2&&offset+dz<7.5)
  assert.ok(Math.abs(offset+dz-b.divider)>.07)
 }
})

test('old, enabled and disabled markings round trip and a conflicting frame is rejected',async()=>{
 for(const option of [undefined,true,false]){
  const s=createSim(9,option==null?{}:{flowPaint:option})
  const rec=new Recording(s,[camera()],'Manual',[])
  rec.push(s,{},null,{front:'data:image/jpeg;base64,AQID'})
  const read=async()=>openTimeline([await rec.zip('manual')])
  const replay=await read()
  assert.equal(replay.get(0).flowPaint,option)
  assert.equal(replay.meta.config.flowPaint,option)
  rec.meta.frames[0].flowPaint=!option
  await assert.rejects(read(),/Promenade markings/)
  rec.meta.frames[0].flowPaint=rec.meta.config.flowPaint='yes'
  await assert.rejects(read(),/Promenade markings/)
 }
})

test('direction marks do not alter motion, navigation or ego inputs at Market',()=>{
 const [a,b]=[false,true].map(flowPaint=>beginTrip(9,8,'pilot',{egoModel:'q4',flowPaint,marketTires:true,refeMode:'feedback'}))
 for(let i=0;i<2400&&a.trip.status==='driving';i++){
  if(i%6===0)assert.deepEqual(observation(a,{},[]),observation(b,{},[]))
  for(const s of [a,b])step(s,pilot(s))
 }
 assert.ok(a.ego.x>37)
 assert.deepEqual(a.ego,b.ego)
 assert.deepEqual(a.cars,b.cars)
 assert.deepEqual(a.people,b.people)
})
