// Start from the 256 isolated runs in which a steering key was recommended.
// Driver misses the first cue and tries reversing without a steering key.
import {createSim,step} from '../src/sim.js'
import {keyboardSteer,keyboardCurbHint} from '../src/keyboard.js'
import {build} from '../src/build.js'
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
const key=(s,gas,brake,axis,reverse=false,align=false)=>{
 const steer=keyboardSteer(s,axis,reverse,align)/Math.max(1,Math.abs(s.ego.v)*.123)
 step(s,{steer,throttle:+gas,brake:+brake,reverse})
}
const start=createSim(0,{density:0,walkers:0,shopWalkers:0,circleCars:0,promenade:0,sideTraffic:0,bike:0,overhead:0,transit:0,egoModel:'q4'})
for(let t=0;t<495;t++)key(start,t>=210&&t<398,false,0)
const rows=[],counts={}
for(const kind of ['brake','coast']){
 const source=JSON.parse(await readFile('evidence/sweep83-'+kind+'-after.json'))
 for(const {first,brake,begin,duration,hint} of source.results){
  if(!hint?.includes('Hold'))continue
  const s=structuredClone(start)
  for(let t=495;t<650;t++)key(s,false,t>=brake,+(t>=first&&t<first+31))
  const turn=()=>key(s,true,false,+(s.tick>=650+begin&&s.tick<650+begin+duration))
  while(s.tick<795&&!s.contacts)turn()
  assert.ok(s.contacts)
  for(let j=0;j<18;j++)turn()
  for(let j=0;j<60;j++)key(s,false,kind==='brake',0)
  for(let j=0;j<60&&s.ego.v!==0;j++)key(s,false,true,0)
  assert.equal(keyboardCurbHint(s),hint)
  const before=s.contacts,m=s.meters
  for(let j=0;j<20;j++)key(s,false,true,0,true)
  for(let j=0;j<60;j++)key(s,true,false,0,true)
  const travel=s.meters-m
  for(let j=0;j<230;j++)key(s,false,true,0,true)
  const next=keyboardCurbHint(s),startRetry=s.meters,contacts=s.contacts
  const row={kind,first,brake,begin,duration,hint,travel,next,before,contacts,part:s.impacts.at(-1)?.part}
  if(contacts===before)row.status='no repeat'
  else if(!next.includes('Hold'))row.status='no prompt'
  else{
   const dir=next.includes('Hold A')?-1:next.includes('Hold D')?1:0
   for(let j=0;j<40;j++)key(s,false,false,dir,true,next.includes('Hold Z'))
   assert.equal(s.meters,startRetry)
   row.ready=keyboardCurbHint(s)
   for(let j=0;j<60;j++)key(s,true,false,dir,true)
   row.retreat=s.meters-startRetry
   row.status=row.retreat>2&&s.contacts===contacts?'clear':'failed'
  }
  counts[row.status]=(counts[row.status]||0)+1
  rows.push(row)
 }
}
console.log(build,rows.length,counts)
assert.equal(rows.length,256)
await writeFile('evidence/second85.json',JSON.stringify({build,counts,rows}))
