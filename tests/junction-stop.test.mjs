import test from 'node:test'
import assert from 'node:assert/strict'
import {observeJunctionStop,junctionContact,junctionStopCue} from '../src/junction-stop.js'

function scenario(){
 return {tick:580,meters:53.33,event:'',ego:{x:7.12,z:-51.1,h:.946,v:0,gear:1}}
}
function wait(s,n,keyboard=true){
 for(let i=0;i<n;i++){s.tick++;observeJunctionStop(s,keyboard)}
}
const cue=(s,arrows=true,held=[])=>junctionStopCue(s,arrows,new Set(held))
test('a stopped keyboard turn gets a control cue after two simulation seconds',()=>{
 const s=scenario()
 wait(s,120)
 assert.equal(cue(s),'')
 wait(s,1)
 assert.match(cue(s),/Stopped in Drive.*↑ to move when clear/)
 assert.match(cue(s,false),/W to move/)
 for(const brake of ['s',' ','arrowdown'])assert.equal(cue(s,true,[brake]),'Brake held')
 assert.equal(cue(s,true,['arrowup']),'')
 s.ego.gear=-1
 assert.match(cue(s),/Check behind.*↑/)
 s.ego.v=-.01
 wait(s,1)
 assert.equal(cue(s),'')
 s.ego.v=0
 wait(s,1)
 assert.equal(cue(s),'')
})
test('an impact keeps priority over a neutral hint after the contact message timeout',()=>{
 const s=scenario()
 s.event='Side street curb'
 wait(s,1)
 s.event=''
 wait(s,8300)
 assert.equal(junctionContact(s),true)
 assert.equal(cue(s),'')
 s.ego.v=-.2
 wait(s,1)
 assert.equal(junctionContact(s),false)
})
test('no neutral hint outside the turned crossing, for other drivers or after a reset',()=>{
 for(const patch of [{v:.005},{x:25},{z:-36},{x:0},{u:1},{h:0}]){
  const s=scenario()
  Object.assign(s.ego,patch)
  wait(s,400)
  assert.equal(cue(s),'')
 }
 const s=scenario()
 wait(s,210,false)
 assert.equal(cue(s),'')
 wait(s,300)
 assert.ok(cue(s))
 s.tick=0
 wait(s,1)
 assert.equal(cue(s),'')
 wait(s,300)
 wait(s,1,false)
 assert.equal(cue(s),'')
})