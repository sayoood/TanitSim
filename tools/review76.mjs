import {unzipSync,strFromU8} from '../vendor/fflate.js'
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const sha=b=>createHash('sha256').update(b).digest('hex')
const file=name=>readFile('evidence/'+name)
const json=async name=>JSON.parse(await file(name+'.json'))
const archive=async name=>{
 const bytes=await file(name+'.zip'),data=unzipSync(bytes)
 return {data,...JSON.parse(strFromU8(data['manifest.json'])),digest:sha(bytes)}
}
const count=a=>a.filter(Boolean).length
const pct=(a,r)=>a.slice().sort((x,y)=>x-y)[Math.ceil(a.length*r)-1]
const timing=a=>({n:a.length,median:pct(a,.5),p95:pct(a,.95),max:Math.max(...a)})
function benchmark(rows){
 const serial=rows.map(r=>r.serial),batch=rows.map(r=>r.batch),savings=serial.map((t,i)=>t-batch[i])
 assert.ok([...serial,...batch].every(a=>Number.isFinite(a)&&a>0))
 return {serial:timing(serial),batch:timing(batch),faster:count(savings.map(x=>x>0)),pairedMs:pct(savings,.5)}
}
// Read the actual quantization tables. Two different requests on the
// identical view are not by themselves a test of effective JPEG quality.
function tables(buf){
 assert.equal(buf[0],255);assert.equal(buf[1],216)
 const q=[]
 for(let i=2;i<buf.length;){
  assert.equal(buf[i],255)
  const marker=buf[i+1],len=buf[i+2]*256+buf[i+3]
  if(marker===218)break
  assert.ok(len>=2&&i+len+2<=buf.length)
  if(marker===219)q.push(...buf.slice(i+4,i+2+len))
  i+=2+len
 }
 assert.equal(q.length,130)
 return sha(Uint8Array.from(q))
}
const stage=process.argv.includes('--trial')
const tag=stage?'trial':'installed'
const a=await archive('crossing75-new'),old=await archive('sensors76-original'),cur=await archive('sensors76-'+tag)
assert.equal(a.info.quality,.96)
assert.equal(old.info.build,'TaniWorld 0.74.0')
assert.equal(cur.info.build,'TaniWorld 0.76.0')
for(const d of [old,cur]){
 assert.equal(d.poses.length,41)
 assert.deepEqual(d.errors,[])
 assert.deepEqual(d.keys,a.keys)
 for(const k of ['w','cfg','rig'])assert.deepEqual(d.info[k],a.info[k])
}
const standard=new Set(),high=new Set()
let cameras=0,probes=0
const changes=[]
for(const [i,p] of cur.poses.entries()){
 const o=a.poses[i],b=old.poses[i]
 for(const row of [p,b]){
  assert.deepEqual(row.row,o.row);assert.deepEqual(row.packet,o.packet)
  assert.equal(row.packet.tick,8340+6*i)
  assert.equal(row.packet.navigation.command,'straight')
  assert.equal(row.test.paired.length,4)
  if(row===b)assert.equal(count(row.test.paired),4)
 }
 assert.equal(p.stress.paired.length,4)
 if(!stage)assert.equal(count(p.stress.paired),4)
 for(const name of ['CAM_F0','CAM_L0','CAM_R0','CAM_B0']){
  const path=p.packet.tick+'/'+name+'.jpg',orig=a.data[path]
  assert.equal(sha(orig),o.views[name].sha)
  assert.deepEqual(orig,old.data[path])
  for(const d of [old,cur])assert.equal(d.poses[i].views[name].sha,sha(d.data[path]))
  const same=sha(orig)===sha(cur.data[path])
  if(!same)changes.push({tick:p.packet.tick,name})
  assert.equal(p.views[name].original,same)
  assert.equal(tables(cur.data[path]),tables(orig))
  standard.add(tables(orig));cameras++
  if(i%10===0){
   const key='high/'+path
   assert.deepEqual(old.data[key],orig)
   high.add(tables(cur.data[key]))
   assert.notEqual(sha(cur.data[key]),sha(orig))
   probes++
  }
 }
}
assert.equal(standard.size,1);assert.equal(high.size,1)
assert.notEqual(...[...standard,...high])
const byPose=cur.poses.flatMap(p=>[p.test,p.stress])
const report={changes,exactCapture:!changes.length&&byPose.every(p=>p.paired.every(Boolean)),build:cur.info.build,original:a.digest,reproduction:old.digest,updated:cur.digest,cameras,probes,
 tables:{standard:[...standard][0],high:[...high][0]},sameJPEG:count(byPose.flatMap(p=>p.paired)),all:benchmark(byPose.map(r=>r.timing)),
 day:benchmark(cur.poses.map(r=>r.test.timing)),weather:benchmark(cur.poses.map(r=>r.stress.timing))}
for(const k of ['serial','batch'])report[k+'First']=benchmark(byPose.filter(r=>r.seq[0]===k).map(r=>r.timing))
const batch=await json('batch-76')
assert.equal(batch.glError,0)
assert.equal(batch.log.length,60)
for(const entry of batch.log)for(const mode of ['deferred','workers'])assert.equal(count(entry[mode].identical),4)
report.orchard=benchmark(batch.log.map(r=>({serial:r.standard.total,batch:r.deferred.total})))
report.orchard.workers=timing(batch.log.map(r=>r.workers.total))
const transport=await json('readout76-'+tag)
assert.deepEqual(transport.errors,[])
assert.equal(transport.checks.length,5)
assert.equal(transport.matched,20)
assert.equal(transport.recovery.length,2)
assert.ok(transport.recovery.every(c=>c.result.packets===1&&!c.result.recording&&c.after.speed>1))
report.transport={recorded:transport.checks.reduce((sum,c)=>sum+c.samples,0),bridge:transport.bridge,recoveries:transport.recovery.length}

const retest=await json('retest76'),repeat=await json('repeat76')
const changed=retest.poses.flatMap(p=>[p.test,p.stress].flatMap(c=>c.paired.flatMap((ok,i)=>ok?[]:[{tick:p.packet.tick,camera:retest.info.rig[i].name,weather:c.weather}])))
assert.equal(changed.length,1)
assert.equal(changed[0].tick,8352)
assert.equal(changed[0].camera,'CAM_R0')
assert.equal(repeat.rows.length,41)
assert.deepEqual(repeat.errors,[])
for(const [i,row] of repeat.rows.entries()){
 assert.equal(row.tick,8340+i*6)
 assert.equal(row.seq.length,row.tick===8352?16:4)
 assert.equal(row.differs.length,row.seq.length)
 assert.deepEqual(row.differs.flat(),[])
}
const right=repeat.rows[2].variants.CAM_R0
assert.equal(right.length,16)
assert.equal(new Set(right).size,1)
assert.equal(sha(await file('repeat76-'+right[0]+'.jpg')),right[0])
report.variant={changed,freshCaptures:repeat.rows.reduce((s,r)=>s+r.seq.length,0),rightImage:right[0]}
if(!stage){
 const prev=await json('crossing75-results'),fresh=await json('infer76')
 assert.equal(prev.comparison,a.digest)
 assert.equal(fresh.comparison,cur.digest)
 assert.equal(fresh.previous_results,sha(await file('crossing75-results.json')))
 for(const k of ['tracker','checkpoint','engine','gpu'])assert.equal(prev[k],fresh[k])
 assert.equal(fresh.rows.length,41)
 const rows=fresh.rows
 for(const [i,row] of rows.entries()){
  assert.equal(row.tick,8340+i*6)
  assert.deepEqual(row.changed,changes.filter(c=>c.tick===row.tick).map(c=>c.name))
  for(const mode of ['native','graph']){
   const original=prev.rows[i][mode].new
   const evaluated=row.changed.length?row[mode+'_recheck']:row[mode]
   for(const k of ['index','value','path','sha256','controls'])assert.deepEqual(evaluated[k],original[k])
   assert.equal(row[mode].path.length,20)
   assert.equal(row[mode+'_equal'],row[mode].sha256===original.sha256&&JSON.stringify(row[mode].controls)===JSON.stringify(original.controls))
  }
 }
 const offsets=rows.map(({native,graph})=>Math.max(...native.path.map(([x,y],j)=>Math.hypot(x-graph.path[j][0],y-graph.path[j][1]))))
 report.model={native:timing(rows.map(r=>r.native.ms)),graph:timing(rows.map(r=>r.graph.ms)),
  identicalInputRechecks:rows.length,nativeSame:count(rows.map(r=>r.native_equal)),graphSame:count(rows.map(r=>r.graph_equal)),
  changedFrames:rows.filter(r=>r.changed.length).map(r=>({tick:r.tick,native:r.native_camera_effect,graph:r.graph_camera_effect})),
  crossPrecisionSame:count(rows.map(r=>r.native.sha256===r.graph.sha256)),
  sameIndex:count(rows.map(r=>r.native.index===r.graph.index)),maxGapM:Math.max(...offsets)}
 const keyboard=await json('key76-installed'),saved=await json('key74-installed')
 assert.equal(keyboard.build,cur.info.build);assert.deepEqual(keyboard.errors,[])
 report.keys={}
 for(const [name,res] of Object.entries(keyboard.checks)){
  assert.deepEqual(res.rows,saved.checks[name].rows)
  report.keys[name]={samples:res.rows.length,afterMetres:res.delta}
 }
 const diff=await json('diff76')
 assert.deepEqual(diff.map(d=>d.name),changes.map(c=>c.tick+'/'+c.name+'.jpg'))
 const clip=await json('keys76-video')
 assert.equal(clip.sha256,sha(await file('TaniWorld-keys76.mp4')))
 assert.equal(clip.label,'installed')
 assert.equal(+clip.info.nb_read_frames,keyboard.checks.standing72.digests.length+keyboard.checks.recover73.digests.length)
 const prepared=await archive('sensors76-warm-installed')
 assert.equal(prepared.info.build,cur.info.build)
 assert.equal(prepared.info.preflight.length,4)
 assert.ok(prepared.info.preparationMs>0)
 assert.ok(prepared.info.preflight.every(p=>p.tick===0&&p.chars.length===4&&p.chars.every(n=>n>8000)))
 assert.deepEqual(prepared.errors,[])
 assert.equal(prepared.poses.length,41)
 const coldImages=[],warmRows=[]
 for(const [i,p] of prepared.poses.entries()){
  assert.deepEqual(p.row,cur.poses[i].row)
  assert.deepEqual(p.packet,cur.poses[i].packet)
  assert.deepEqual(p.stress.weather,cur.poses[i].stress.weather)
  for(const [name,v] of Object.entries(p.views)){
   assert.equal(v.path,p.packet.tick+'/'+name+'.jpg')
   assert.equal(sha(prepared.data[v.path]),v.sha)
   if(sha(a.data[v.path])!==v.sha)coldImages.push(v.path)
  }
  warmRows.push(p.test,p.stress)
 }
 report.prepared={digest:prepared.digest,ms:prepared.info.preparationMs,summary:benchmark(warmRows.map(p=>p.timing)),
  matches:count(warmRows.flatMap(p=>p.paired)),vsArchive:coldImages,
  firstSnow:prepared.poses[1].stress.timing,originalSnow:cur.poses[1].stress.timing}
 const warmModel=await json('infer76-prepared')
 assert.equal(warmModel.comparison,prepared.digest)
 for(const k of ['tracker','checkpoint','engine','gpu','previous_results','reference'])assert.equal(warmModel[k],fresh[k])
 assert.equal(warmModel.rows.length,41)
 for(const mode of ['native','graph']){
  let same=0
  for(const [i,row] of warmModel.rows.entries()){
   assert.equal(row.tick,8340+6*i)
   assert.deepEqual(row.changed,coldImages.filter(f=>f.startsWith(row.tick+'/')).map(f=>f.split('/')[1].split('.')[0]))
   const data=prev.rows[i][mode].new
   if(!row.changed.length)for(const k of ['sha256','path','index','controls','value'])assert.deepEqual(row[mode][k],data[k])
   if(data.sha256===row[mode].sha256)same++
  }
  report.prepared[mode]={...timing(warmModel.rows.map(r=>r[mode].ms)),same}
 }
 report.diff=diff
 report.video=clip
 report.gates={exactCameraBytes:report.exactCapture&&!changed.length,exactModelAcrossPrecisions:report.model.crossPrecisionSame===41,
   allUnder100:report.model.graph.max<100,consistentKeyboard:true,unchangedSameInput:true}
 await writeFile('evidence/review76.json',JSON.stringify(report,null,2))
}
console.log(report)
