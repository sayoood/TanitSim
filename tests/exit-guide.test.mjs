import test from 'node:test'
import assert from 'node:assert/strict'
import {beginTrip} from '../src/navigator.js'
import {step,navigation,pilot} from '../src/sim.js'
import {trackTrip} from '../src/route-track.js'
import {checkTrip} from '../src/trip-check.js'
import {observation,c1Rig} from '../src/data.js'
import {hub,crossing} from '../src/round.js'
for(const [to,arm,turn] of [[11,1,'right'],[12,3,'left'],[3,2,'straight']]){
 test('Navigator holds exit '+arm+' through a spurious physical arm change',()=>{
  const s=beginTrip(2,to,'refe'),t=s.trip,e=s.ego
  const frames=[]
  for(let m=0;m<hub.distance(arm)+5;m+=.15){
   t.cursor=t.path.findIndex(p=>p.m>=t.circle+m)-1
   Object.assign(e,crossing(m,0,arm),{s:516,spur:m%2>1?null:{t:m,arm:arm===2?1:4-arm}})
   trackTrip(s)
   const nav=navigation(e.s,e)
   const cmd=observation(s,{},c1Rig()).navigation
   assert.equal(cmd.command,nav.command)
   if(m<hub.distance(arm)-3.2)assert.equal(cmd.command,turn)
   if(m>hub.distance(arm)-2.8)assert.equal(cmd.command,'straight')
   frames.push(structuredClone({ego:e,nav,tick:s.tick}))
   s.tick+=3
  }
  const meta={mode:'External · sync',build:'TaniWorld 0.36.0',zone:2,route:t.spec,frames}
  checkTrip(meta)
  for(const patch of [{exitArm:arm===2?3:4-arm},{toEntry:1},{arm:1},{toExit:NaN},{toExit:0},{exitArm:null,toExit:null},{toCircle:3}]){
   const altered=structuredClone(meta)
   Object.assign(altered.frames[12].ego.route,patch)
   assert.throws(()=>checkTrip(altered))
  }
 })
 if(arm===2)continue
 test('pilot reaches '+to+' and preserves exit instruction on the way',()=>{
  const s=beginTrip(2,to,'pilot')
  let turns=0,straight=0
  while(s.tick<8000&&s.trip.status==='driving'){
   const n=navigation(s.ego.s,s.ego)
   if(n.command===turn){turns++;assert.equal(straight,0)}
   else {assert.equal(n.command,'straight');straight++}
   step(s,pilot(s))
  }
  assert.equal(s.trip.status,'arrived')
  assert.equal(s.contacts,0)
  assert.ok(turns>60&&straight>60)
 })
}
