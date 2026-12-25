import test from 'node:test'
import assert from 'node:assert/strict'
import {createSim,step,pilot} from '../src/sim.js'
import {camera,Recording,due} from '../src/data.js'
import {openTimeline} from '../src/timeline.js'
import {schedule,wipe,bladeState,validateWash,bladePoint,heightOnGlass,amplitude} from '../src/wipers.js'
test('weather automatically selects four distinct regimes, with independent manual override',()=>{
 assert.equal(schedule({rain:.03}),null)
 assert.equal(schedule({rain:.1}).stroke,86)
 assert.equal(schedule({snow:1}).stroke,79)
 assert.equal(schedule({rain:.88}).stroke,53)
 assert.equal(schedule({rain:.98,wipers:'off'}),null)
 assert.equal(schedule({rain:0,wipers:'high'}).stroke,53)
})
test('finish a stroke on switch-off, latch faster rate at park, purge stale history',()=>{
 const s={tick:0}
 for(;s.tick<700;s.tick++){
  wipe(s,{wipers:s.tick===0?'interval':s.tick<100?'high':'off'})
  validateWash(s)
  const {angle,phase}=bladeState(s)
  assert.ok(angle>=0&&angle<=amplitude)
  if(s.tick===43)assert.equal(angle,amplitude)
  if(s.tick<86)assert.equal(phase,s.tick/86)
  if(s.tick===86||s.tick>=140)assert.equal(angle,0)
  if(s.tick>=87&&s.tick<140)assert.equal(phase,(s.tick-87)/53)
 }
 assert.equal(s.wash,undefined)
})
test('all blade points follow the pane with constant clearance from the fit',()=>{
 for(let x=-.68;x<=.58;x+=.02)for(let k=0;k<=64;k++){
  const z=-1.42+.045*Math.cos(9*x),y=heightOnGlass(x,z)+.007
  const [X,Y,Z]=bladePoint(x,y,z,amplitude*k/64)
  assert.ok(Math.abs((Y-heightOnGlass(X,Z))-.007)<1e-12)
  const r=(x,z)=>Math.hypot(x+.68154,(z+1.42722)*1.03)
  assert.ok(Math.abs(r(x,z)-r(X,Z))<1e-12)
 }
})
test('recorded wet starts and changes replay in reverse order without prior state',async()=>{
 const state=createSim(0,{density:1,walkers:1}),rec=new Recording(state,[camera()],'Route pilot',[])
 const live=[]
 for(let i=0;i<288;i++){
  const env={hour:13,rain:.91,wipers:i<79?'off':i<116?'high':i<183?'low':'off'}
  wipe(state,env)
  if(i%3===0){
   rec.push(state,env,null,due(i,10)?{front:'data:image/jpeg;base64,AQID'}:{})
   live.push(bladeState(state))
  }
  step(state,pilot(state))
 }
 const run=await openTimeline([await rec.zip('manual')])
 assert.equal(run.rows.length,96)
 for(let i=95;i>=0;i--)assert.deepEqual(bladeState(run.get(i)),live[i])
})
test('invalid or out of sequence wiper clocks are rejected on import',()=>{
 const a={start:351,stroke:53,lastEnd:350,lastStroke:79}
 const tick=400
 validateWash({tick,wash:a})
 for(const bad of [{start:348},{lastEnd:399},{stroke:11},{start:401},{stroke:0},{lastStroke:-1},{start:350.1}]){
  assert.throws(()=>validateWash({tick,wash:{...a,...bad}}))
 }
})
test('replay rejects disappearing, replaced or malformed active strokes and accepts a fresh start after long idle',()=>{
 const f={tick:123,wash:{start:91,stroke:53,lastEnd:-600,lastStroke:0}}
 for(const wash of [undefined,{...f.wash,start:126},{...f.wash,lastEnd:-12,lastStroke:86}]){
  assert.throws(()=>validateWash({tick:126,wash},f),/windshield/)
 }
 assert.throws(()=>validateWash({tick:126,wash:f.wash,weather:{wipers:'other'}},f))
 const previous={tick:624,wash:{start:null,stroke:53,lastEnd:144,lastStroke:53}}
 validateWash({tick:627,wash:{...f.wash,start:626}},previous)
 const s={tick:0};let prev=null
 for(;s.tick<5000;s.tick++){
  const t=s.tick%1200
  wipe(s,{wipers:t<16?'high':t<124?'low':t<495?'interval':'off'})
  if(s.tick%3===0){validateWash(s,prev);prev=structuredClone(s)}
 }
})
