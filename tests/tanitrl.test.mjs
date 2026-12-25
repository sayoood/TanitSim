import test from 'node:test'
import assert from 'node:assert/strict'
import {episode,columns,settings,scenarios,terms} from '../src/tanitrl.js'
import {createFlow,template} from '../src/flow.js'
import {pilot,step,createSim} from '../src/sim.js'
import {tasks} from '../src/garage.js'
const stop=[0,-1,1]
function roll(env,action){
 let result
 do result=env.advance(action)
 while(!result.terminated&&!result.truncated)
 return result
}
test('reset and seeded action replay match the native simulator, including reverse and step repeat',()=>{
 for(const scenario of scenarios){
  const cfg={scenario,seed:1234,traffic:7,walkers:3,horizon:8}
  const a=episode(cfg),b=episode(cfg)
  assert.deepEqual(a.initial,b.initial)
  assert.equal(a.initial.observation.length,columns.length)
  for(let i=0;i<8;i++){
   const action=[-.1,.21,-1],r=a.advance(action)
   assert.deepEqual(r,b.advance(action))
   assert.equal(r.info.tick-r.info.start,(i+1)*6)
   assert.equal(r.observation[4],-1)
   assert.equal(r.truncated,i===7);assert.equal(r.terminated,false)
   assert.equal(r.reward,Object.values(r.info.parts).reduce((x,y)=>x+y))
  }
  assert.throws(()=>a.advance(stop),/Reset/)
 }
 const env=episode({scenario:'parking',task:3})
 const base=createSim(21,{parkingTask:3,egoModel:'q4',curbMode:'profile'})
 env.advance([.5,.4,-1])
 for(let i=0;i<6;i++)step(base,{steer:.5,throttle:.4,brake:0,reverse:true})
 assert.deepEqual(env.sim.ego,base.ego)
})
test('signal violation measured at the bumper on an internal physics tick',()=>{
 const env=episode({scenario:'signal',repeat:60})
 assert.equal(env.initial.observation[12],-1)
 const hit=roll(env,[0,.6,1])
 assert.equal(hit.info.reason,'red_light')
 assert.ok(hit.info.ticks<60&&hit.info.parts.red<0&&hit.observation[11]<=0)
 const wait=episode({scenario:'signal',repeat:60})
 for(let i=0;i<10;i++)wait.advance(stop)
 const green=roll(wait,[0,.5,1])
 assert.equal(green.info.reason,'success')
})
test('time limit, contact, lane departure and completion have different reasons',()=>{
 assert.equal(roll(episode({horizon:2}),stop).info.reason,'time_limit')
 assert.equal(roll(episode({scenario:'parking'}),[0,.62,1]).info.reason,'collision')
 assert.equal(roll(episode({scenario:'valley'}),[0,.6,1]).info.reason,'off_route')
 assert.equal(roll(episode({scenario:'boulevard'}),[0,.42,1]).info.reason,'success')
})
test('15 garage tasks accept physical actions and require at least half a second settled',()=>{
 for(let task=0;task<tasks.length;task++){
  const env=episode({scenario:'parking',task,repeat:1,horizon:1800})
  let a,first
  do{
   const cmd=pilot(env.sim)
   a=env.advance([cmd.steer,cmd.throttle-cmd.brake,cmd.reverse?-1:1])
   if(!env.sim.ego.parking.parked)first=undefined
   else first??=a.info.tick
  }while(!a.terminated&&!a.truncated)
  assert.equal(a.info.reason,'success',tasks[task].name)
  assert.equal(a.info.tick-first+1,30)
  assert.equal(a.info.parts.success,20)
 }
})
test('the return monitor accumulates every tick between sparse graph samples',()=>{
 const env=episode({scenario:'valley',repeat:6})
 const g=createFlow(template('TanitRL'),0,{},env.sim)
 let score=0
 for(let j=0;j<20;j++){
  const r=env.advance([.01,j?.29:0,1],s=>g.sample(s,{}))
  score+=r.reward
  assert.ok(Math.abs(g.latest.get('n1').data.total-score)<1e-8)
 }
 assert.equal(g.count,20)
})
test('invalid configurations and actions cannot advance time, zero weights preserve termination',()=>{
 const env=episode({weights:Object.fromEntries(terms.map(k=>[k,0]))})
 for(const a of [[NaN,0,0],[0,2,1],null,[-1,0]])assert.throws(()=>env.advance(a))
 assert.equal(env.sim.tick,0)
 const result=roll(env,[0,.45,1])
 assert.ok(result.info.success);assert.equal(result.info.total,0)
 for(const cfg of [{weights:{other:3}},{repeat:0},{seed:-1},{scenario:'road'},{weights:{contact:-10}},{task:15},{grip:.01},{sensors:1}]){
  assert.throws(()=>settings(cfg))
 }
})
