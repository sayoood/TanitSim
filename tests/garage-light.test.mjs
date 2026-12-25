import test from 'node:test'
import assert from 'node:assert/strict'
import {beams,lightRows,runs,mounting} from '../src/deck-field.js'
import {platform,H,Z,garageZone,tasks} from '../src/garage.js'
import {createSim,step,pilot} from '../src/sim.js'

test('the 27 aisle strips on each ceiling end inside the walls',()=>{
 assert.equal(lightRows.length*runs.length,27)
 assert.ok(lightRows.every(z=>Math.abs(z)+.14<25))
 assert.ok(runs.every(x=>x-1.1> -23&&x+1.1<10.5))
 assert.ok(mounting>3&&mounting<3.33)
})
test('on each ramp both low beams track the grade while retaining their vertical dip',()=>{
 for(const level of [0,1])for(const h of [0,Math.PI]){
  const pose=platform({x:15.4,z:Z,h},{y:H*(level+.5)})
  for(const s of [-1,1]){
   const {lamp,aim}=beams(pose,s)
   assert.ok(Math.abs((aim-lamp)-(22-2.35)*Math.tan(pose.grade)-(s<0?-1.27:-.92))<1e-8)
  }
 }
 assert.deepEqual(beams(undefined,-1),{lamp:.73,aim:-.54,light:439})
 assert.deepEqual(beams(null,1),{lamp:.73,aim:-.19,light:528})
})
test('the parking pilot still reaches each of the 15 targets without a collision',()=>{
 assert.equal(tasks.length,15)
 for(const [parkingTask,job] of tasks.entries()){
  const s=createSim(garageZone,{parkingTask,egoModel:'q4'})
  for(let i=0;i<1200;i++){
   step(s,pilot(s))
   assert.ok(Math.abs(s.ego.v)*3.6<=10,job.name)
  }
  assert.equal(s.contacts,0,job.name)
  assert.equal(s.ego.parking.parked,1,job.name)
 }
})

import {soundFrame,initialMix} from '../src/audio.js'
import {audioRenderer} from '../src/audio-export.js'
test('the garage suppresses outdoor rain and parked engines, with reproducible reflections',()=>{
 const s=createSim(garageZone,{parkingTask:0,egoModel:'q4'})
 s.ego.v=2.3;s.ego.throttle=.2
 const dry=soundFrame(s,{},'front',initialMix())
 const wet=soundFrame(s,{rain:1,wind:18,snow:.8},'front',initialMix())
 assert.deepEqual(wet,dry)
 assert.deepEqual(dry.vehicles,[])
 const direct=audioRenderer()({...dry,garage:false},9600),room=audioRenderer()(dry,9600)
 assert.deepEqual(audioRenderer()(wet,9600),room)
 assert.deepEqual(direct.slice(0,1200),room.slice(0,1200))
 assert.notDeepEqual(direct,room)
 assert.ok(room.some(x=>x!==0)&&room.every(x=>Math.abs(x)<32767))
})
