// Independent state and evidence checks. Read only unless exporting the report.
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {digest} from './cases.mjs'
import {armHit} from '../src/side-streets.js'
const read=async n=>JSON.parse(await readFile('evidence/'+n+'.json'))
const byTick=(trial,t)=>trial.frames.find(x=>x.tick===t)
const key=r=>[r.first,r.brake,r.begin,r.duration].join('/')
const before=await read('roll83-before'),after=await read('roll83-after')
const movie=await read('roll83-video')
assert.equal(before.build,'TaniWorld 0.82.0')
assert.equal(after.build,'TaniWorld 0.83.0')
assert.equal(digest(await readFile('evidence/TaniWorld-roll83.mp4')),movie.sha256)
assert.deepEqual(movie.input,[before.sha256,after.sha256])
assert.equal(+movie.info.nb_read_frames,161)
assert.deepEqual(before.actions,after.actions)
assert.equal(before.url,after.url)
for(const trial of [before,after]){
 assert.deepEqual(trial.errors,[])
 assert.equal(trial.frames.length,161)
 assert.equal(byTick(trial,8486).gear,1)
 assert.equal(byTick(trial,8496).gear,-1)
 assert.equal(byTick(trial,8536).metres,byTick(trial,8486).metres)
 assert.equal(byTick(trial,8596).metres-byTick(trial,8536).metres,trial.delta)
 assert.equal(trial.frames.at(-1).gear,1)
 assert.equal(trial.frames.at(-1).v,0)
 const held=new Set()
 for(let tick=0;tick<=8660;tick++){
  if(tick>=8340&&tick%2===0){
   const f=byTick(trial,tick)
   assert.deepEqual(f.held,[...held])
   assert.equal(f.guard,0)
   assert.equal(armHit(f,-60,f.steer),null)
   if(tick<=8496)for(const k of ['x','z','v','gear','h','steer','metres','contacts'])assert.equal(f[k],byTick(before,tick)[k])
   if(tick>=8486&&tick<=8536){
    for(const k of ['x','z','h','metres'])assert.equal(f[k],byTick(trial,8486)[k])
    assert.equal(f.throttle,0)
    if(tick>8486)assert.ok(Math.abs(f.steer-byTick(trial,tick-2).steer)<=1.55/30+1e-10)
   }
  }
  for(const a of trial.actions[tick]||[])a[0]==='+'?held.add(a.slice(1)):held.delete(a.slice(1))
 }
 assert.equal(held.size,0)
}
assert.equal(before.frames.at(-1).contacts,2)
assert.equal(after.frames.at(-1).contacts,1)
assert.ok(before.delta<.02&&after.delta>2)
assert.match(byTick(after,8496).status,/Hold Z/)
assert.match(byTick(after,8536).status,/W to back up/)
const roll=byTick(after,8486).metres-byTick(after,8408).metres
assert.ok(roll>.12)
const summary={build:after.build,roll,before:before.delta,after:after.delta,steer_deg:byTick(after,8536).steer*180/Math.PI}
for(const mode of ['brake','coast']){
 const a=await read('sweep83-'+mode+'-before'),b=await read('sweep83-'+mode+'-after')
 assert.equal(a.build,before.build)
 assert.equal(b.build,after.build)
 assert.deepEqual(a.poses,b.poses)
 assert.equal(b.results.length,1620)
 const fail=[],retry=[]
 let contacts=0,repeat=0,z=0,d=0
 for(const [i,t] of b.results.entries()){
  const original=a.results[i]
  assert.equal(key(original),key(t))
  for(const k of ['x','z','h','v','steer','atShift','part','hit','movementBeforeThrottle'])assert.equal(t[k],original[k])
  if(t.status==='noContact'){assert.equal(original.status,t.status);continue}
  contacts++
  assert.ok(t.moved>2&&t.v===0&&t.gear===-1)
  assert.equal(t.atShift,t.contacts)
  if(t.atShift>1)repeat++
  if(original.contacts>original.atShift){
   fail.push(key(t))
   if(t.hint.includes('Hold Z'))z++
   if(t.hint.includes('Hold D'))d++
  }
 }
 assert.equal(z+d,fail.length)
 const live=await read('sweep83-traffic-'+mode)
 assert.ok(live.busy&&live.build===after.build)
 for(const t of live.results){
  assert.ok(t.actors.cars>0&&t.actors.people>0)
  retry.push(key(t))
 }
 assert.deepEqual(retry,fail)
 const passed=live.results.filter(t=>t.moved>2&&t.atShift===t.contacts&&!t.guard)
 summary[mode]={trials:b.results.length,contacts,repeatBeforeReverse:repeat,newContactsBefore:fail.length,
  newContactsAfter:0,z,d,traffic:live.counts,trafficPassed:passed.length,trafficRetested:retry.length}
}
const oldKeys=await read('arrows82'),newKeys=await read('arrows83')
assert.equal(newKeys.build,after.build)
assert.deepEqual(newKeys.errors,[])
let states=0
for(const [i,t] of newKeys.results.entries()){
 const ref=oldKeys.results[i]
 assert.deepEqual(t.actions,ref.actions)
 assert.equal(t.delta,ref.delta)
 for(const [j,{status,...r}] of t.rows.entries()){
  const {status:prev,...u}=ref.rows[j]
  assert.deepEqual(r,u)
  states++
 }
}
assert.equal(states,527)
summary.unchangedStates=states
console.log(summary)
if(process.argv.includes('--write'))await writeFile('evidence/summary83.json',JSON.stringify(summary,null,2))
else assert.deepEqual(await read('summary83'),summary)
