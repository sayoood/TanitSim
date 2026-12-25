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
for(const name of ['preview','curve','edge','edge841','rain','snow','ruts','snowfit']){
 const path='stone80-'+name, manifest=await read(path)
 const {frames,result:r,experiment,engine,build,seed,traceSHA256,rawSHA256,frontSHA256}=await read(path+'-review')
 const samples=await read(path+'-edge80')
 const trace=await readFile('evidence/'+path+'-trace.jsonl')
 assert.equal(digest(trace),traceSHA256)
 assert.equal(digest(await readFile('evidence/'+path+'-raw.bin')),rawSHA256)
 const rows=trace.toString().trim().split(/\r?\n/).map(x=>JSON.parse(x))
 inputs.set(name,rows)
 assert.equal(build,'TaniWorld 0.79.0')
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
 if(name==='rain')assert.equal(weather.rain,.84)
 if(['snow','ruts','snowfit'].includes(name))assert.equal(weather.snow,.85)
 out.push({name,path,build,engine,seed,...(weather?{weather}:{}),experiment,frontSHA256,rawSHA256,traceSHA256,
  ...(frames[0].gate?{gate:frames[0].gate}:{}),edgeReplayChecks:adjustments.length,corrections,braked,
  acceptedError:stats(accepted),rawError:stats(detections),oldGate:stats(v1),newGate:stats(v2),
  over25cm:{old:bad(v1),new:bad(v2),online:bad(accepted)},steerDelta:stats(adjustments),
  fromActuator:stats(step),readMs:stats(samples.map(s=>s.ms)),result:r})
 console.log(name,r.pass,r.meters.toFixed(2),r.assists,accepted.length,bad(accepted),r.request50.toFixed(1))
}
for(const key of ['curve','edge'])assert.deepEqual(inputs.get(key)[0],inputs.get('preview')[0])
for(const key of ['ruts','snowfit'])assert.deepEqual(inputs.get(key)[0],inputs.get('snow')[0])
const seedDifference=inputs.get('edge').findIndex((r,i)=>r.sha!==inputs.get('edge841')[i]?.sha)
assert.ok(seedDifference>=0)
const film=await read('stone80-video')
assert.equal(digest(await readFile('evidence/TaniWorld-stone80.mp4')),film.sha256)
assert.equal(film.input[1],out[2].frontSHA256)
const snowFilm=await read('snow80-video')
assert.equal(digest(await readFile('evidence/TaniWorld-snow80.mp4')),snowFilm.sha256)
if(out.at(-1).result.decisions===301)assert.equal(snowFilm.input[1],out.at(-1).frontSHA256)
const summary={seedDifference,film,snowFilm,runs:out}
if(process.argv.includes('--check')){
 assert.deepEqual(await read('summary80'),summary)
 for(const run of out){
  const manifest=await read(run.path)
  for(const [i,file] of manifest.files.entries()){
   assert.equal(file.path,'evidence/'+run.path+'-'+(i+1)+'.zip')
   assert.equal(digest(await readFile(file.path)),file.sha256)
  }
 }
 console.log('Verified all archived ZIPs, traces, raw outputs, video hashes and study results.')
}else await writeFile('evidence/summary80.json',JSON.stringify(summary,null,2))
