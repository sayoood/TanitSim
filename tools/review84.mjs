// Offline review, no renderer, engine or socket.
import {readFile,writeFile} from 'node:fs/promises'
import {unzipSync} from '../vendor/fflate.js'
import {digest} from './cases.mjs'
import assert from 'node:assert/strict'
import {openTimeline} from '../src/timeline.js'
import {trackHistory} from '../src/imprints.js'
import {sprayPackets} from '../src/spray-path.js'
const read=f=>readFile('evidence/'+f)
const get=async f=>JSON.parse(await read(f+'.json'))
const version='TaniWorld 0.84.0',summary={version}
const q=(xs,f=.5)=>[...xs].sort((a,b)=>a-b)[Math.ceil(xs.length*f)-1]
const films={}
for(const [film,n] of [['turn',336],['drive',301],['spray',301]]){
 const doc=await get(film+'84-video')
 assert.equal(digest(await read('TaniWorld-'+film+'84.mp4')),doc.sha256)
 assert.equal(+doc.info.nb_read_frames,n)
 films[film]=doc
}
const keys=await get('arrows84'),prev=await get('arrows83')
assert.equal(keys.build,version)
assert.deepEqual(keys.errors,[])
let states=0
for(const [j,test] of keys.results.entries()){
 const old=prev.results[j]
 assert.deepEqual(test.actions,old.actions)
 assert.equal(test.rows.length,old.rows.length)
 for(const [i,{status,...row}] of test.rows.entries()){
  const {status:before,...ref}=old.rows[i]
  assert.deepEqual(row,ref)
  states++
 }
}
assert.equal(states,527)
assert.equal(keys.prompts.braking.metres,0)
assert.ok(keys.prompts.released.metres>.08)
const drive=await get('turn84-installed'),earlier=await get('roll83-after')
const F=drive.frames,at=t=>F[(t-8340)/2]
assert.equal(drive.build,version)
assert.equal(F.length,336)
assert.equal(films.turn.input,drive.sha256)
assert.deepEqual(drive.errors,[])
for(const [tick,a] of Object.entries(earlier.actions))assert.deepEqual(drive.actions[tick],a)
for(const [i,f] of F.entries()){
 assert.equal(f.tick,8340+2*i)
 assert.equal(f.contacts,f.tick<8408?0:1)
 assert.equal(f.guard,0)
 if(i<earlier.frames.length)for(const k of ['x','z','v','gear','h','steer','metres','contacts'])assert.equal(f[k],earlier.frames[i][k])
}
assert.match(at(8496).status,/Hold Z/)
assert.match(at(8536).status,/↑ to back up/)
assert.equal(at(8496).metres,at(8536).metres)
assert.equal(at(8536).gear,-1)
assert.equal(at(8660).gear,1)
assert.ok(at(9010).x>40&&at(9010).v===0&&Math.abs(at(9010).h-Math.PI/2)<.02)
assert.ok(F.filter(f=>f.x>14&&f.tick>8660).every(f=>f.z<-53.5&&f.z>-58.9))
summary.keyboard={states,reverseFirstSecond:at(8596).metres-at(8536).metres,
 afterShift:at(9010).metres-at(8660).metres,heading:at(9010).h*180/Math.PI,
 peakKmh:Math.max(...F.map(f=>Math.abs(f.v)*3.6)),contacts:at(9010).contacts,trafficClamps:at(9010).guard}
const wet=await get('spray84-rain'),installed=await get('spray84-installed')
for(const [label,d,n] of [['rain',wet,301],['installed',installed,9],['snow',await get('spray84-snow'),9]]){
 assert.equal(d.build,version)
 assert.deepEqual(d.errors,[])
 const files=unzipSync(await read('spray84-'+label+'.zip'))
 const a=d.samples
 assert.equal(a.length,n)
 let masks=0
 for(const f of a){
  assert.equal(f.tick,f.i*6)
  assert.deepEqual(f.off.counts,[0,0])
  assert.deepEqual(f.off.maps,f.on.maps)
  if(f.i===0)assert.deepEqual(f.off.sha,f.on.sha)
  else assert.ok(f.on.counts[0]>0)
  if(!f.on.maps.length)continue
  assert.equal(f.on.maps.length,4)
  for(const [j,c] of d.rig.entries()){
   assert.ok(f.on.maps[j].length===2&&f.on.maps[j].every(h=>/^[0-9a-f]{64}$/.test(h)))
   for(const k of ['off','on'])assert.equal(digest(files[f.i+'-'+k+'-'+c.name+'.jpg']),f[k].sha[j])
   masks++
  }
 }
 assert.equal(masks,n===301?104:36)
 summary[label]={poses:n,matchedDepthAndIdPairs:masks,changedJpegs:d.rig.map((c,j)=>a.filter(f=>f.off.sha[j]!==f.on.sha[j]).length),
  captureMs:['off','on'].map(k=>[.5,.95].map(f=>q(a.map(x=>x[k].ms),f)))}
}
const differences=[]
for(const f of installed.samples)for(const k of ['on','off']){
 const ref=wet.samples[f.i][k]
 assert.deepEqual(f[k].counts,ref.counts)
 for(const [j,h] of f[k].sha.entries())if(ref.sha[j]!==h)differences.push([f.i,k,j])
}
assert.deepEqual(differences,[[150,'on',3]])
const retest=await get('recheck84')
assert.equal(retest.source,digest(await read('spray84-installed.zip')))
assert.equal(retest.rows.length,1)
assert.deepEqual(retest.rows[0].sha,installed.samples.find(f=>f.i===150).on.sha)
for(const m of ['native','graph'])assert.ok(retest.rows[0][m].comparison.index_same)
summary.installed.changedOnRepeat=differences

const model=await get('infer84'),isolate=await get('isolate84')
assert.equal(isolate.source,digest(await read('infer84.json')))
for(const [f,h] of Object.entries(model.sources))assert.equal(digest(await read(f)),h)
assert.equal(model.rows.length,26)
const result=(a,b)=>Math.hypot(...a.path.at(-1).slice(0,2).map((v,j)=>v-b.path.at(-1)[j]))
for(const r of model.rows){
 assert.equal(r.tick,r.i*6)
 assert.equal(wet.samples[r.i].on.maps.length,4)
 for(const m of ['native','graph']){
  const {off,on}=r[m]
  assert.equal(r[m+'_effect'].index_same,on.index===off.index)
  assert.ok(Math.abs(result(on,off)-r[m+'_effect'].last_xy_m)<1e-8)
 }
 for(const k of ['on','off']){
  const a=r.native[k],b=r.graph[k]
  assert.equal(r.precision[k].index_same,a.index===b.index)
  assert.ok(Math.abs(r.precision[k].last_xy_m-result(a,b))<1e-8)
 }
}
const switches=isolate.rows.filter(r=>r.tests[0].indices[0]!==r.tests.at(-1).indices[0])
assert.equal(switches.length,9)
for(const trial of isolate.rows){
 const row=model.rows.find(r=>r.i===trial.i),t=trial.tests
 assert.equal(t.length,2**row.changed.length)
 assert.equal(new Set(t.map(v=>v.on.join(','))).size,t.length)
 assert.equal(t[0].sha256,row.native.off.sha256)
 assert.equal(t.at(-1).sha256,row.native.on.sha256)
 assert.equal(t.find(v=>v.on.length===1&&v.on[0]==='CAM_F0').indices[0],row.native.on.index)
}
const m=model.rows
summary.offline={observations:m.length,changedBySpray:switches.map(v=>v.i),
 changedByTensorRT:['off','on'].map(k=>m.filter(r=>!r.precision[k].index_same).map(v=>v.i)),
 byteSame:m.flatMap(r=>Object.values(r.precision)).filter(q=>q.raw_same).length,
 maxEndShiftNative:Math.max(...m.map(v=>v.native_effect.last_xy_m)),
 maxEndShiftTensorRT:['off','on'].map(k=>Math.max(...m.map(v=>v.precision[k].last_xy_m))),
 swaps:isolate.rows.reduce((a,b)=>a+b.tests.length,0)}
const n='stone84-rain',log=await get(n),audit=await get(n+'-review'),edge=await get(n+'-edge80')
assert.equal(audit.engine.checkpoint,model.checkpoint)
assert.equal(audit.engine.engine_sha256,model.engine)
assert.equal(audit.frontSHA256,films.drive.input[0])
assert.equal(audit.rawSHA256,digest(await read(n+'-raw.bin')))
assert.equal(audit.traceSHA256,digest(await read(n+'-trace.jsonl')))
assert.equal(log.build,version)
assert.deepEqual(log.errors,[])
const clips=[]
for(const src of log.files){
 assert.match(src.path,/^evidence\/stone84-rain-[1-4]\.zip$/)
 const bytes=await readFile(src.path)
 assert.equal(digest(bytes),src.sha256)
 clips.push(new Blob([bytes]))
}
const run=await openTimeline(clips.reverse())
const a=audit.frames,r=audit.result
assert.equal(a.length,301)
assert.equal(run.rows.length,601)
let historyRows=0
for(let i=run.rows.length-1;i>=0;i--){
 await run.ensure(i)
 const row=run.get(i)
 assert.equal(row.tick,i*3)
 assert.ok(row.weather.tyreSpray&&row.weather.roadWeather)
 const pose={...row,snowTracks:trackHistory(run.rows,i)}
 const count=sprayPackets(pose,row.weather,()=>{})
 if(count)historyRows++
 if(i%2===0){
  const f=a[i/2]
  assert.equal(f.tick,row.tick)
  assert.ok(Math.abs(f.v-row.ego.v)<1e-8)
  assert.deepEqual(f.measurement,edge[i/2].estimated)
 }
}
assert.equal(r.assists,a.filter(f=>Math.abs(f.requested-f.steer)>1e-7).length)
assert.ok(r.pass&&r.assists>0&&r.under100===0&&r.contacts===0&&r.clamps===0)
assert.equal(r.inference50,q(a.map(f=>f.inference)))
summary.assisted={...r,historyRows,edgeP95:q(edge.map(f=>Math.abs(f.edge-f.estimated.offset)),.95)}
console.log(summary)
if(process.argv.includes('--write'))await writeFile('evidence/summary84.json',JSON.stringify(summary,null,2))
else assert.deepEqual(await get('summary84'),summary)
