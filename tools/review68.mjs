// Independent assertions on the exported files. Does not call the renderer.
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {unzipSync} from '../vendor/fflate.js'
import assert from 'node:assert/strict'
const data=k=>readFile('evidence/'+k)
const load=async k=>JSON.parse(await data(k+'.json'))
const sha=x=>createHash('sha256').update(x).digest('hex')
const a=await load('lights68'),b=await load('headlamps68-installed'),ref=await load('headlamps68-reference')
const checks=await load('checks68')
const result={build:b.info.build,samples:0,depth:0,instance:0,rgb:0,revisedChanges:[],legacyChanges:[],saturated:{},engines:{}}
assert.deepEqual(a.info,b.info)
assert.equal(b.info.build,'TaniWorld 0.68.0')
assert.equal(b.info.clip.frontOptics,true)
assert.equal(b.rows.length,60)
assert.equal(ref.rows.length,60)
assert.deepEqual(b.errors,[])
for(const [i,r] of b.rows.entries()){
 const before=a.rows[i]
 assert.equal(r.mode,before.mode)
 assert.equal(r.i,before.i)
 for(const variant of ['old','new']){
  result.samples++
  for(const key of ['depth','instance','rgb'])if(r[variant][key]===before[variant][key])result[key]++
  assert.equal(r[variant].unlabelled,0);assert.equal(r[variant].changedOwner,0)
 }
 if(r.new.rgb!==before.new.rgb)result.revisedChanges.push([r.i,r.mode])
 if(r.old.rgb!==ref.rows[i].ref.rgb)result.legacyChanges.push([r.i,r.mode])
 assert.equal(r.old.instance,r.new.instance)
 if(r.mode==='stock')assert.equal(r.old.rgb,r.new.rgb)
}
assert.equal(result.depth,120);assert.equal(result.instance,120)
for(const key of ['night','nightglare']){
 const [before,after]=[0,1].map(i=>checks.lights.reduce((s,v)=>s+v[key+'_clipped_pixels'][i],0))
 result.saturated[key]={before,after}
 assert.ok(after<before)
}
const file=await data('surface-packets68.zip'),net=await data('surface-inference68.json')
const z=unzipSync(file),manifest=JSON.parse(Buffer.from(z['manifest.json'])),neural=JSON.parse(net),pilot=await load('pilot68')
assert.equal(manifest.info.treatment,'frontOptics');assert.equal(manifest.info.w.hour,22)
assert.equal(sha(file),neural.fixture);assert.equal(sha(file),pilot.fixture);assert.equal(sha(net),pilot.network)
assert.equal(neural.rows.length,24)
for(const key of ['native','mixed']){
 let top=0,action=0,maximum=0,tick=-1,repeats=0
 const pedal=a=>a.controls[1]>0?1:a.controls[2]>0?-1:0
 for(const [i,row] of neural.rows.entries()){
  const pose=manifest.poses[i]
  assert.equal(row.tick,pose.tick)
  assert.equal(row.tick,pilot.rows[i].tick)
  assert.equal(pose.contacts,0);assert.equal(pose.clamps,0)
  assert.equal(pose.packet.navigation.command,'straight')
  const {scan,revised,repeat}=row[key]
  if(repeat){
   repeats++
   for(const name of ['CAM_F0','CAM_L0','CAM_R0','CAM_B0'])assert.deepEqual(z[pose.views.repeat[name]],z[pose.views.scan[name]])
   assert.equal(scan.sha256,repeat.sha256)
  }
  top+=Number(scan.index===revised.index)
  action+=Number(pedal(scan)===pedal(revised))
  for(let j=0;j<20;j++){
   const [x,y]=scan.path[j],[u,v]=revised.path[j],diff=Math.hypot(x-u,y-v)
   if(diff>maximum){maximum=diff;tick=row.tick}
  }
 }
 assert.equal(repeats,6)
 const m=neural.summary[key].finish
 assert.equal(top,m.index_same);assert.equal(action,m.action_same)
 assert.ok(Math.abs(maximum-m.max_xy_m.maximum)<1e-8)
 result.engines[key]={top,action,maximum,tick,repeats}
}
console.log(result)
await writeFile('evidence/review68.json',JSON.stringify(result,null,2))
