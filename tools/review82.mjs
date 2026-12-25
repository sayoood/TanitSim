// Audit compiled evidence independently of the browser and the model.
import assert from 'node:assert/strict'
import {readFile,writeFile} from 'node:fs/promises'
import {digest} from './cases.mjs'
import {unzipSync} from '../vendor/fflate.js'
import {decodePair,rasterPath} from '../src/raster.js'
const read=path=>readFile('evidence/'+path)
const load=async path=>JSON.parse(await read(path+'.json'))
const trace=async name=>(await read(name+'-trace.jsonl')).toString().trim().split(/\r?\n/).map(x=>JSON.parse(x))
const summary={}
const b=await load('pose82-before')
const sampleKey=s=>[s.prior,s.i,s.camera,s.weather]
assert.equal(b.build,'TaniWorld 0.81.0')
assert.ok(b.measured.stale>0&&b.measured.instance>0&&b.measured.depth>0)
summary.before=b.measured
for(const tag of ['after','installed']){
 const a=await load('pose82-'+tag)
 assert.equal(a.build,'TaniWorld 0.82.0')
 assert.equal(a.samples.length,36)
 assert.deepEqual(a.errors,[])
 assert.deepEqual(a.samples.map(sampleKey),b.samples.map(sampleKey))
 for(const [i,s] of a.samples.entries()){
  assert.deepEqual(s.first,b.samples[i].repeat)
  assert.deepEqual(s.first,s.repeat)
  assert.equal(s.depth+s.instance,0)
  assert.ok(s.firstWheels.every(w=>w.values===0))
  assert.deepEqual(s.firstWheels,b.samples[i].repeatWheels)
 }
 summary[tag]=a.measured
}
const base=await trace('stone81-rainretry')
const count=(a,b)=>a.filter((x,i)=>x===b[i]).length
const rigs={}
summary.fixedPose={}
for(const tag of ['base','base2','live','checka','checkb']){
 const r=await load('rig82-'+tag)
 assert.deepEqual(r.errors,[])
 assert.equal(digest(await read('rig82-'+tag+'.zip')),r.sha256)
 const first=r.samples.filter(s=>s.pass===0)
 rigs[tag]=first
 let matched=0
 for(const [i,s] of first.entries()){
  assert.equal(s.i,i)
  assert.equal(s.tick,i*6)
  assert.equal(s.hash.length,4)
  matched+=count(s.hash,base[i].jpeg)
 }
 const total=first.length*4
 const delta=await load('diff82-'+tag)
 assert.equal(matched+delta.length,total)
 const row={matched,total}
 if(r.setup.report)row.check=r.setup.report
 else{
  const repeat=r.samples.filter(s=>s.pass===1)
  row.repeatChanges=first.map((s,i)=>4-count(s.hash,repeat[i].hash)).reduce((x,y)=>x+y)
  const layers=t=>[...t.layers,t.hash]
  row.layerChangesFromBase=['hdr','gl','canvas','jpeg'].map((_,k)=>first.reduce((n,s,i)=>n+4-count(layers(s)[k],layers(rigs.base[i])[k]),0))
 }
 summary.fixedPose[tag]=row
}
assert.deepEqual(summary.fixedPose.live.layerChangesFromBase,[0,0,0,0])
const live=[],drives={}
const percentile=(a,p)=>[...a].sort((a,b)=>a-b)[Math.ceil(a.length*p)-1]
for(const key of ['rainc','raind']){
 const name='stone82-'+key
 const d=await load(name),rows=await trace(name),review=await load(name+'-review')
 const truth=await load(name+'-edge80'),raw=await read(name+'-raw.bin')
 assert.equal(d.experiment,'edge')
 assert.equal(d.build,'TaniWorld 0.82.0')
 assert.deepEqual(d.errors,[])
 assert.equal(rows.length,301)
 assert.equal(review.frames.length,301)
 assert.equal(digest(raw),review.rawSHA256)
 assert.equal(digest(await read(name+'-trace.jsonl')),review.traceSHA256)
 for(const f of d.files){
  assert.ok(f.path.startsWith('evidence/'+name+'-')&&!f.path.includes('..'))
  assert.equal(digest(await readFile(f.path)),f.sha256)
 }
 for(const [i,s] of rows.entries()){
  const f=review.frames[i]
  assert.equal(i*100000,s.t_us)
  assert.equal(i*6,f.tick)
  assert.equal(digest(raw.subarray(i*16896,(i+1)*16896)),s.sha)
  assert.equal(s.winner,f.index)
  assert.ok(!('routeAhead' in s.navigation))
  assert.equal(truth[i].tick,f.tick)
  assert.deepEqual(truth[i].estimated,f.measurement)
 }
 const r=review.result
 assert.ok(r.pass&&r.contacts===0&&r.clamps===0&&r.assists>0&&r.changed===0)
 assert.equal(d.info.replay,601)
 drives[key]={...r,startup:d.info.cameraCheck,edgeErrorP95:percentile(truth.map(t=>Math.abs(t.estimated.offset-t.edge)),.95)}
 live.push({rows,frames:review.frames})
}
summary.drives=drives
const [left,right]=live
const firstChange=(a,b,k)=>a.findIndex((s,i)=>JSON.stringify(s[k])!==JSON.stringify(b[i][k]))
summary.firstChangeSeconds={}
for(const key of ['jpeg','sha','ego','winner','steer','throttle','brake']){
 const group=key in left.rows[0]?'rows':'frames'
 const i=firstChange(left[group],right[group],key)
 summary.firstChangeSeconds[key]=i<0?null:i/10
}
summary.winnerMatches=count(left.rows.map(s=>s.winner),right.rows.map(s=>s.winner))

const s=await load('sensitivity82')
for(const [k,rows] of Object.entries(s.outputs))for(const [tag,value] of Object.entries(rows)){
 assert.ok(value.repeat_exact)
 if(k==='graph'){
  assert.equal(value.sha256,s.traces[tag].sha)
  assert.ok(value.matches_live)
 }
}
assert.deepEqual(s.traces.rainc,left.rows[17])
assert.deepEqual(s.traces.raind,right.rows[17])
summary.sensitivity={pixels:s.differences,planEffect:s.camera_effect,
 maxPrecisionDifference_m:Math.max(...Object.values(s.precision).map(v=>v.max_xy_m)),
 matchingWinners:Object.values(s.precision).filter(v=>v.winners[0]===v.winners[1]).length}
const maps=await load('maps82-rainc'),zip=await read('maps82-rainc.zip')
assert.equal(digest(zip),maps.sha256)
const data=unzipSync(zip)
assert.equal(Object.keys(data).length,602)
assert.equal(maps.samples.length,301)
assert.equal(maps.setup.camera.name,'CAM_F0')
assert.deepEqual(maps.errors,[])
let front=0,all=0,valid=0,actorPixels=0
for(const [i,s] of maps.samples.entries()){
 const {tick}=s
 assert.equal(tick,i*6)
 const get=name=>{
  const x=data[rasterPath(name,'CAM_F0',tick)]
  assert.equal(digest(x),s[name])
  return x
 }
 const {stats,depth}=decodePair(get('depth'),get('instance'),960,512)
 assert.deepEqual([...stats],s.stats)
 for(const x of depth)if(x)valid++
 for(const t of stats.values())actorPixels+=t.count
 const matches=s.hash.map((h,n)=>h===left.rows[i].jpeg[n])
 assert.deepEqual(matches,s.matched)
 front+=+matches[0]
 all+=matches.filter(Boolean).length
}
assert.equal(front,maps.count)
assert.equal(all,maps.all)
summary.regenerated={front,all,valid,actorPixels}
const video=await load('repeat82-video')
assert.equal(video.sha256,digest(await read('TaniWorld-repeat82.mp4')))
assert.equal(video.input[0],(await load('stone82-rainc-review')).frontSHA256)
assert.equal(+video.info.nb_read_frames,301)
const arrows=await load('arrows82')
assert.deepEqual(arrows.errors,[])
assert.equal(arrows.build,'TaniWorld 0.82.0')
summary.keyboard=arrows.results.map(({name,rows,delta})=>({name,count:rows.length,delta,contacts:rows.at(-1).contacts}))
assert.equal(summary.keyboard.reduce((n,r)=>n+r.count,0),527)
console.log(summary.fixedPose,summary.firstChangeSeconds,summary.regenerated,summary.keyboard)
{
const keys=arrows,film=await load('crossing82'),movie=await load('crossing82-video')
assert.equal(keys.build,film.build)
assert.equal(keys.url,film.url)
assert.equal(keys.errors.length+film.errors.length,0)
assert.equal(keys.results.reduce((n,x)=>n+x.rows.length,0),527)
let p=0
for(const r of keys.results){
 let held=new Set()
 for(const s of r.rows){
  if(s.tick>=8340){
   const f=film.frames[p++]
   assert.equal(f.name,r.name)
   assert.deepEqual([...held],f.held)
   for(const [k,v] of Object.entries(s))if(k!=='status')assert.equal(f[k],v)
  }
  for(const key of r.actions[s.tick]||[])if(key.startsWith('+'))held.add(key.slice(1));else held.delete(key.slice(1))
 }
}
assert.equal(p,428)
assert.equal(+movie.info.nb_read_frames,p)
assert.equal(film.sha256,movie.input)
assert.equal(digest(await readFile('evidence/TaniWorld-crossing82.mp4')),movie.sha256)
}
if(process.argv.includes('--write'))await writeFile('evidence/summary82.json',JSON.stringify(summary,null,2))
else assert.deepEqual(summary,await load('summary82'))
console.log('Verified both 0.82 videos and sensor evidence')
