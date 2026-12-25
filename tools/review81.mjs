// Audit the control data and the independently remeasured image edges.
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {digest} from './cases.mjs'
const read=async n=>JSON.parse(await readFile('evidence/'+n+'.json'))
const absolute=Math.abs
const valid=(e,version=2)=>!!e&&e.votes>=.4&&e.votes<=1.00001&&e.support>=17&&e.support<=25&&
  e.offset>(version===2?1:.8)&&e.offset<2.85&&absolute(e.slope)<=.22
const stats=values=>{
 if(!values.length)return {n:0}
 assert.ok(values.every(Number.isFinite))
 const sorted=[...values].sort((a,b)=>a-b),q=f=>sorted[Math.ceil(f*values.length)-1]
 return {n:sorted.length,p50:q(.50),p95:q(.95),max:sorted.at(-1)}
}
const out=[],inputs=new Map()
for(const name of process.argv.slice(2).filter(s=>!s.startsWith('--'))){
 const path='stone81-'+name, manifest=await read(path)
 const {frames,result:r,experiment,engine,build,seed,traceSHA256,rawSHA256,frontSHA256}=await read(path+'-review')
 const samples=await read(path+'-edge80')
 const trace=await readFile('evidence/'+path+'-trace.jsonl')
 assert.equal(digest(trace),traceSHA256)
 assert.equal(digest(await readFile('evidence/'+path+'-raw.bin')),rawSHA256)
 const rows=trace.toString().trim().split(/\r?\n/).map(x=>JSON.parse(x))
 inputs.set(name,rows)
 assert.equal(build,'TaniWorld 0.81.0')
 assert.equal(seed,name==='edge841'?841:42)
 assert.equal(r.changed,0)
 assert.equal(r.decisions,frames.length)
 assert.equal(rows.length,r.decisions)
 assert.equal(samples.length,r.decisions+Number(!!r.terminal))
 const detections=[],v1=[],v2=[],adjustments=[],step=[],accepted=[]
 let corrections=0,braked=0
 for(const [i,f] of frames.entries()){
  const {tick,estimated:e,edge}=samples[i]
  assert.equal(tick,f.tick)
  assert.equal(f.index,rows[i].winner)
  assert.deepEqual(Object.keys(rows[i].navigation).sort(),['command','instruction','one_hot'])
  assert.ok(f.brake+1e-7>=f.priorBrake)
  if(f.priorBrake>0){assert.equal(f.throttle,0);braked++}
  if(e){
   const err=absolute(e.offset-edge)
   detections.push(err)
   if(valid(e,1))v1.push(err)
   if(valid(e))v2.push(err)
  }
  if(experiment!=='edge'&&!experiment.startsWith('tracks'))continue
  assert.deepEqual(f.measurement,e,'mismatched online edge at '+tick)
  const adjustment=absolute(f.steer-f.requested)
  if(valid(e,f.gate)){
   accepted.push(absolute(e.offset-edge))
   const delta=absolute(f.steer+rows[i].ego.tire_steering_angle/.57)
   assert.ok(delta<=Math.min(.085,.16*2.764/(.57*Math.max(1,f.v*f.v)))+1e-7)
   step.push(delta)
  }else assert.ok(adjustment<1e-7)
  if(adjustment>1e-7)corrections++
  adjustments.push(adjustment)
 }
 assert.equal(braked,r.priorBrakes)
 assert.equal(corrections,r.assists)
 const bad=values=>values.filter(e=>e>.25).length
 const weather=manifest.info.weather
 assert.equal(weather.roadWeather,true)
 if(name.startsWith('rain'))assert.equal(weather.rain,.84)
 if(name.startsWith('snow'))assert.equal(weather.snow,.85)
 out.push({name,path,build,engine,seed,...(weather?{weather}:{}),experiment,frontSHA256,rawSHA256,traceSHA256,
  ...(frames[0].gate?{gate:frames[0].gate}:{}),edgeReplayChecks:adjustments.length,corrections,braked,
  acceptedError:stats(accepted),rawError:stats(detections),oldGate:stats(v1),newGate:stats(v2),
  over25cm:{old:bad(v1),new:bad(v2),online:bad(accepted)},steerDelta:stats(adjustments),
  fromActuator:stats(step),readMs:stats(samples.map(s=>s.ms)),result:r})
 console.log(name,r.pass,r.meters.toFixed(2),r.assists,accepted.length,bad(accepted),r.request50.toFixed(1))
}

const sample=await read('weather81-match')
assert.equal(sample.settings.build,'TaniWorld 0.81.0')
assert.deepEqual(sample.errors,[])
assert.equal(sample.snapshots.length,1216)
for(const {sky,changed,control,over5cm,farther} of sample.settings.depth){
 assert.equal(control.old+control.new,0)
 if(sky==='snow')assert.ok(over5cm>1000&&farther===0)
 else assert.equal(changed,0)
}
const timing=[]
for(const sky of ['dry','rain','snow']){
 const selected=on=>sample.snapshots.filter(x=>x.sky===sky&&x.roadWeather===on)
 const old=selected(false),current=selected(true)
 assert.equal(old.length,sky==='dry'?6:301)
 assert.equal(old.length,current.length)
 let changed=0,images=0
 for(const [i,s] of old.entries()){
  const t=current[i]
  for(const name of ['x','z','h','i','tick','sky','full'])assert.equal(s[name],t[name])
  assert.deepEqual(Object.keys(s.hash),Object.keys(t.hash))
  for(const [key,d] of Object.entries(s.hash)){
   if(d!==t.hash[key])changed++
   images++
  }
 }
 if(sky==='dry')assert.equal(changed,0)
 const readings=rows=>({
  allFourMs:stats(rows.filter(r=>r.full).map(r=>r.ms)),
  frontMs:stats(rows.filter(r=>!r.full).map(r=>r.ms)),
  calls:stats(rows.filter(r=>r.full).map(r=>r.calls)),
  triangles:stats(rows.filter(r=>r.full).map(r=>r.triangles))})
 timing.push({sky,images,changed,original:readings(old),detail:readings(current)})
}
const films={}
for(const n of ['snow81','rain81','drives81','midpoint81']){
 const meta=await read(n+'-video')
 assert.equal(digest(await readFile('evidence/TaniWorld-'+n+'.mp4')),meta.sha256)
 assert.equal(+meta.info.nb_read_frames,301)
 films[n]=meta
}
for(const [i,tag] of ['rainretry','snow'].entries()){
 const drive=out.find(q=>q.name===tag)
 assert.ok(drive)
 if(drive.result.decisions===301)assert.equal(films.drives81.input[i],drive.frontSHA256)
}
assert.deepEqual(inputs.get('snow')[0],inputs.get('snowmid')[0])
for(const [i,name] of ['snow','snowmid'].entries()){
 const drive=out.find(q=>q.name===name)
 if(drive.result.decisions===301)assert.equal(films.midpoint81.input[i],drive.frontSHA256)
}
for(const run of out){
 const manifest=await read(run.path)
 assert.equal(manifest.info.replay,run.result.states)
 for(const [i,file] of manifest.files.entries()){
  assert.equal(file.path,'evidence/'+run.path+'-'+(i+1)+'.zip')
  assert.equal(digest(await readFile(file.path)),file.sha256)
 }
}
// A failed run has raw, hashed network outputs but no closed recorder ZIP.
const partialRaw=await readFile('evidence/stone81-rain-raw.bin')
const partialLog=await readFile('evidence/stone81-rain-trace.jsonl')
const interrupted=partialLog.toString().trim().split(/\r?\n/).map(x=>JSON.parse(x))
assert.equal(interrupted.length,242)
const nbytes=64*66*4
assert.equal(partialRaw.length,nbytes*interrupted.length)
const retry=inputs.get('rainretry')
const sessions=new Set()
for(const x of retry){assert.ok(Number.isInteger(x.connection)&&x.connection>0);sessions.add(x.connection)}
let common=0
for(const [i,x] of interrupted.entries()){
 assert.equal(x.t_us,i*100000)
 assert.equal(digest(partialRaw.subarray(i*nbytes,(i+1)*nbytes)),x.sha)
 if(common===i&&retry[i]?.sha===x.sha&&x.jpeg.every((h,j)=>h===retry[i].jpeg[j]))common++
}
const transport={incomplete:interrupted.length,trace:digest(partialLog),outputs:digest(partialRaw),
 retryConnections:sessions.size,retryDecisions:retry.length,sameLeadingDecisions:common}
console.log(transport)
const summary={settings:sample.settings,timing,films,transport,runs:out}
if(process.argv.includes('--check'))assert.deepEqual(await read('summary81'),summary)
else await writeFile('evidence/summary81.json',JSON.stringify(summary,null,2))
console.log('Verified archives, camera pairs, controller logs, model outputs and video hashes.')
