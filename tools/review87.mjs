// Offline acceptance test, independent of the motion capture harness.
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {buildIndex} from '../src/timeline.js'
import {decodePair} from '../src/raster.js'
import {labelRows} from '../src/labels.js'
import {build} from '../src/build.js'
import {createSim,step,pilot,wrap} from '../src/sim.js'
const read=name=>readFile('evidence/'+name)
const hash=b=>createHash('sha256').update(b).digest('hex')
const durations={works:21,passage:28,yield:22,play:28,march:32,load:10,bridge:10}
const expected={works:[8700,8701,8702],passage:[8830,8840,8850],yield:[8830,8840,8850],play:[8800,8820],
 march:Array.from({length:12},(_,i)=>8801+i),load:[8870,8871],bridge:[8872]}
const base=JSON.parse(await read('road87-baseline.json')),changed=JSON.parse(await read('road87-stability.json'))
assert.equal(base.build,'TaniWorld 0.86.1')
assert.equal(changed.build,'TaniWorld 0.87.0')
const stability=changed.result.map((a,i)=>{
 const b=base.result[i]
 assert.equal(a.name,b.name);assert.equal(a.station,b.station);assert.equal(a.count,b.count)
 assert.ok(a.count>60000&&a.mean<=b.mean+.01)
 if(['edge','verge','grass'].includes(a.name))assert.ok(a.large<b.large*.6)
 return {region:a.name,count:a.count,largeBefore:b.large,largeAfter:a.large,meanBefore:b.mean,meanAfter:a.mean}
})
const clips={}
for(const [name,seconds] of Object.entries(durations)){
 const film=JSON.parse(await read('road87-'+name+'.json')),path='TaniWorld-road87-'+name+'.mp4'
 assert.equal(hash(await read(path)),film.sha256)
 const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,nb_read_frames,duration,width,height','-of','json','evidence/'+path],{windowsHide:true})).streams[0]
 assert.equal(+probe.nb_read_frames,film.rows.length)
 assert.equal(probe.width,1280);assert.equal(probe.height,720)
 assert.ok(new Set(film.rows.map(row=>row.sha256)).size>film.rows.length*.6)
 const zip=await read('road87-replay-'+name+'.zip')
 const index=await buildIndex([new Blob([zip])])
 const {meta,files,rows}=index
 assert.equal(meta.build,film.build);assert.ok(['TaniWorld 0.87.0','TaniWorld 0.87.1'].includes(meta.build))
 assert.equal(meta.zone,film.zone);assert.equal(meta.samples,seconds*5)
 assert.equal(rows.length,seconds*20)
 const state=createSim(meta.zone,meta.config),visible={},phases=new Set()
 let labels=0,maxTravel=0,stopped=0,opposingStopped=0,views=0,peakDrop=0
 const archives=meta.frames,origin=state.ego.s
 const movie=new Map(film.rows.map(r=>[r.tick,r]))
 for(let tick=0;tick<seconds*60;tick++){
  if(tick>0)step(state,pilot(state))
  const e=state.ego
  assert.ok(!state.contacts&&Number.isFinite(e.v))
  const raw=movie.get(tick)
  if(raw){
   views++
   assert.equal(raw.contacts,0)
   assert.ok(Math.abs(raw.station-e.s)<.00001&&Math.abs(raw.d-e.d)<.00001)
   assert.equal(raw.phase,state.encounter?.phase)
   for(const [id,x,z,y,h] of raw.actors){
    const a=state.people.find(p=>p.id===id)??state.cars.find(c=>c.id===id)??state.objects?.find(o=>o.id===id)
    assert.ok(a&&Math.hypot(x-a.x,z-a.z,y-(a.ground??0),wrap(h-a.h))<.0001)
   }
  }
  if(tick%3)continue
  const f=archives[tick/3]
  assert.equal(f.tick,tick)
  assert.ok(Math.abs(f.ego.s-e.s)<.00001)
  assert.equal(f.contacts,0)
  if(tick>120&&f.ego.v<.1)stopped++
  if(f.cars.some(a=>a.id===8830&&a.v<.1))opposingStopped++
  if(f.encounter)phases.add(f.encounter.phase)
  for(const a of f.objects??[])peakDrop=Math.max(peakDrop,-a.vy)
  maxTravel=Math.max(maxTravel,e.s-origin)
  if(!f.paths.front)continue
  const keys=f.rasters.front
  const {stats}=await decodePair(files[keys.depth],files[keys.instance],640,360)
  for(const [k,item] of stats)if(k>8700&&k<8900)visible[k-1]=Math.max(visible[k-1]??0,item.count)
 }
 for await(const row of labelRows({...index,get:i=>archives[i]})){
  if(name!=='works')assert.ok(row.tactical.encounter)
  labels++
 }
 assert.equal(views,film.rows.length)
 assert.equal(labels,seconds*10)
 assert.ok(expected[name].every(id=>visible[id]>0))
 if(name==='passage')assert.ok(phases.has('ego yields')&&stopped>20)
 if(name==='yield')assert.ok(phases.has('oncoming yields')&&opposingStopped>20)
 if(name==='play'||name==='march')assert.ok(stopped>20&&state.ego.s>state.encounter.station+10)
 if(name==='load'||name==='bridge')assert.ok(peakDrop>5)
 if(name!=='works')assert.equal(state.encounter.phase,'released')
 assert.ok(state.ego.v>1)
 if(name==='works')for(const id of expected.works){
  const paths=archives.map(f=>f.people.find(p=>p.id===id))
  assert.ok(Math.max(...paths.map(p=>p.s))-Math.min(...paths.map(p=>p.s))>5)
  assert.ok(paths.some(p=>p.inspect>.7))
 }
 clips[name]={zone:film.zone,seconds,videoFrames:views,images:meta.samples,stateRows:rows.length,labels,contacts:state.contacts,
  travelM:maxTravel,stopSeconds:stopped/20,oncomingStopSeconds:opposingStopped/20,peakDownMs:peakDrop,phases:[...phases],visible,
  replayHash:hash(zip),videoHash:film.sha256}
 console.log(name,views,labels,state.contacts)
}
const result={build:changed.build,driver:'Built-in simulator pilot',clips,stability}
if(process.argv.includes('--save'))await writeFile('evidence/summary87.json',JSON.stringify(result,null,2))
else assert.deepEqual(result,JSON.parse(await read('summary87.json')))
console.log('Verified',Object.keys(clips).length,'drives')
