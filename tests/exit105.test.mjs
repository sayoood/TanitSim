import test from 'node:test'
import assert from 'node:assert/strict'
import {beginTrip} from '../src/navigator.js'
import {pilot,step} from '../src/sim.js'
import {routeSteer,routePolyline} from '../src/route-polyline.js'
import {headingSteer} from '../tools/heading105.mjs'
test('route preview and speed-isolation control remain finite to the Mill Road gate',()=>{
 const s=beginTrip(2,12,'pilot',{egoModel:'q4',curbMode:'profile',refeMode:'feedback'})
 let peak=0,u
 while(s.tick<3000&&s.trip.status==='driving'){
  if(s.tick<1110)u=pilot(s)
  else{
   peak=Math.max(peak,s.ego.route.error)
   if(s.tick%6===0){
    const path=routePolyline(s)
    assert.equal(path.length,61)
    assert.ok(path.every(([x,y])=>Number.isFinite(x)&&Number.isFinite(y)))
    assert.ok(Math.hypot(...path[0])<1.1)
    const steer=routeSteer(path,s.ego.v,2.764)
    assert.ok(steer>=-1&&steer<=1)
    if(s.tick===1110)assert.ok(steer<-.25&&steer>-.32)
    u=steer
   }
   step(s,{...pilot(s),steer:u})
   continue
  }
  step(s,u)
 }
 assert.equal(s.contacts,0)
 assert.equal(s.trip.status,'arrived')
 assert.ok(peak<.7)
})
test('heading blend is odd in yaw, never increases lock on an unsupported stop and retains a straight path',()=>{
 const path=Array.from({length:20},(_,i)=>[i+1,0,.065*(i+1)])
 const flip=path.map(([x,y,a])=>[x,-y,-a])
 const s=headingSteer(path,6,2.764,-.1)
 assert.ok(s<-.1)
 assert.equal(-s,headingSteer(flip,6,2.764,.1))
 assert.equal(headingSteer(path,0,2.764,0),0)
 assert.equal(headingSteer([[.2,.2,1]],5,2.764,0),0)
 assert.equal(headingSteer(path.map(([x])=>[x,0,0]),6,2.764,0),0)
})
