// Verify both drives against their own predictions and 60 Hz dynamics.
import {scenarios,inspect,digest} from './cases.mjs'
import {unpack} from '../src/data.js'
import {verifyArc,verifyTracker} from '../src/commands.js'
import {readFile,writeFile,copyFile,mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const scenario=scenarios.find(c=>c.id==='unmarked')
const old=JSON.parse(await readFile('evidence/quick54-unmarked.json')).updated
const run={scenario}
await mkdir('comparison56',{recursive:true})
for(const [version,label] of [[54,'original'],[56,'updated']]){
 const record=await inspect({...scenario,version})
 if(version===54)assert.deepEqual(record.files,old.files)
 await copyFile('comparison'+version+'/unmarked-refe.mjpg','comparison56/unmarked-'+label+'.mjpg')
 const same=[],changed=[]
 let fullBrake=0,first
 for(const file of record.files){
  const payload=await readFile(file.path)
  assert.equal(digest(payload),file.sha256)
  const {meta}=await unpack(new Blob([payload]))
  for(const f of meta.frames){
   const u=f.result
   if(!u)continue
   const p=u.plan,t=p.trajectory,b=p.wheelbase_m
   assert.equal(p.tracker,version===56?'arc-ddc-v2':'arc-ddc-v1')
   verifyTracker(f,{tick:f.tick,plans:[u]})
   if(u.brake>=.9999)fullBrake++
   const prev=verifyArc(t,f.ego.v,b),next=verifyArc(t,f.ego.v,b,'arc-ddc-v2')
   ;(JSON.stringify(prev)===JSON.stringify(next)?same:changed).push(f.tick)
   first??={tick:f.tick,dx:t[2][0]-t[0][0],dy:t[2][1]-t[0][1],prev,next}
  }
 }
 assert.equal(record.result.count,same.length+changed.length)
 run[label]={...record,version,stats:{first,fullBrake,same:same.length,changed}}
 console.log(version,record.result,run[label].stats)
}
await writeFile('evidence/road56.json',JSON.stringify(run))
