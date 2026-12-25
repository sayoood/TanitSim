// Reintegration uses applied actions. Independently validate the unmodified
// C1 output and derive the brake state from image observations and speed.
import {inspect,basename,scenarios,digest} from './cases.mjs'
import {unpack} from '../src/data.js'
import {verifyTracker} from '../src/commands.js'
import {brakeStep,signalVersion} from '../src/signal-assist.js'
import {egoSize} from '../src/catalog.js'
import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const tires=process.argv.includes('--tires59')
const q4=tires||process.argv.includes('--q4')
const versionId=q4?58:57
const dir=tires?'comparison59/q4/':q4?'comparison58/q4/':'comparison57/'
await mkdir(dir,{recursive:true})
const ids=process.argv.slice(2).filter(s=>s!=='--q4'&&s!=='--tires59')
assert.ok(ids.length&&ids.every(id=>['turn','signal'].includes(id)))
for(const id of ids){
 const scenario={...scenarios.find(c=>c.id===id),version:versionId,...(q4?{egoModel:'q4'}:{})}
 const pair={scenario}
 let configuration
 const jpeg=[],plans=[]
 for(const [name,version] of [['original',versionId],['updated',tires?59:versionId]]){
  const c={...scenario,version,marketTires:tires&&name==='updated'}
  const prefix=tires?name==='original'?'Assist58Check-':'Assist59Check-tires-':q4?name==='original'?'Check58-':'Assist58Check-':name==='original'?'REFe-nav-':'Assist57-'
  const nameBase=basename(c).replace('REFe-nav-',prefix)
  const base=c.marketTires?nameBase.replace('-trt-graph','-repeat-trt-graph'):nameBase
  const run=await inspect(c,base)
  const assisted=tires||name==='updated'
  await copyFile('comparison'+version+'/'+id+'-refe.mjpg',dir+id+'-'+name+'.mjpg')
  let previous=null,count=0,modifications=0,fullBrake=0,peak=0
  const changes=[],inference=[]
  for(const record of run.files){
   const raw=await readFile(record.path)
   assert.equal(digest(raw),record.sha256)
   const {meta,files}=await unpack(new Blob([raw]))
   const setup={rig:meta.rig,config:{...meta.config},weather:meta.frames[0].weather,engine:meta.engine,build:meta.build}
   if(meta.part===1){
    if(q4)assert.ok(meta.cameraCheck)
    if(tires){
     assert.equal(meta.config.marketTires===true,c.marketTires)
     delete setup.config.marketTires
     delete setup.build
    }
    if(name==='updated')assert.deepEqual(setup,configuration)
    else configuration=setup
   }
   assert.equal(meta.signalAssist,assisted?signalVersion:undefined)
   for(const f of meta.frames){
    if(!f.result)continue
    count++
    const u=f.result
    const row=run.frames[f.tick/6]
    assert.equal(row.tick,f.tick)
    assert.equal(u.plan.tracker,'arc-ddc-v2')
    assert.ok(Number.isFinite(u.plan.inference_ms))
    inference.push(u.plan.inference_ms)
    const pictures=meta.rig.map(c=>digest(files[f.paths[c.name]])).join('')
    const path=JSON.stringify(u.plan.trajectory)
    if(name==='original'){jpeg.push(pictures);plans.push(path)}
    else if(count<=jpeg.length){
     if(pictures!==jpeg[count-1])pair.imageTick??=f.tick
     if(path!==plans[count-1])pair.trajectoryTick??=f.tick
    }
    const trace=u.plan.cameraBrake
    const planner=trace?.raw??u
    verifyTracker(f,{tick:f.tick,plans:[{...u,...planner}]})
    fullBrake+=+(u.brake>=.9999)
    peak=Math.max(peak,u.brake)
    if(!trace)continue
    const calc=brakeStep(previous,trace,f.ego.v,egoSize(f.ego)[2]/2,trace.raw)
    assert.deepEqual(calc.trace,trace)
    previous=trace.state
    for(const k of ['steer','brake','throttle'])assert.equal(calc.applied[k],u[k])
    assert.equal(u.steer,planner.steer)
    assert.ok(u.throttle<=planner.throttle&&u.brake>=planner.brake)
    modifications+=+(u.throttle!==planner.throttle||u.brake!==planner.brake)
    if(!changes.length||changes.at(-1).action!==trace.action){
     changes.push({tick:f.tick,action:trace.action,color:trace.color,truth:row.color,margin:row.margin,v:row.v})
    }

    row.camera={action:trace.action,color:trace.color,heads:trace.heads,line:trace.line,raw:planner,brake:u.brake,throttle:u.throttle}
   }
  }
  assert.equal(count,run.result.count)
  const log=JSON.parse(await readFile(base+'.json'))
  assert.equal(log.errors,0)
  assert.equal(log.reconstructed,log.status)
  assert.equal(log.rtf,log.seconds/log.wallThroughSave_s)
  assert.ok(log.maxDelta<1e-7)
  const ms=run.frames.filter(f=>f.ms!==null).map(f=>f.ms).sort((a,b)=>a-b)
  assert.equal(ms.length,count)
  assert.equal(ms[Math.floor(.5*count)],log.medianMs)
  assert.equal(ms[Math.floor(.95*count)],log.p95Ms)
  assert.equal(ms.filter(a=>a<=100).length,log.under100)
  run.version=version
  inference.sort((a,b)=>a-b)
  run.stats={fullBrake,modifications,peak,changes,inferenceMedian:inference[Math.floor(.5*count)],inferenceP95:inference[Math.floor(.95*count)]}
  pair[name]=run
 }
 const [a,b]=[pair.original,pair.updated]
 const firstIntervention=b.frames.find(f=>f.camera?.action==='brake')
 pair.firstChange={
  braking:firstIntervention?.tick??null,
  anyCamera:pair.imageTick??null,trajectory:pair.trajectoryTick??null,
  proposal:b.frames.find((f,i)=>a.frames[i]&&f.proposal!==null&&a.frames[i].proposal!==null&&f.proposal!==a.frames[i].proposal)?.tick??null,
  position:b.frames.find((f,i)=>a.frames[i]&&Math.hypot(f.x-a.frames[i].x,f.z-a.frames[i].z)>1e-6)?.tick??null
 }
 delete pair.imageTick;delete pair.trajectoryTick
 console.log(id,pair.firstChange,b.result,b.stats)
 await writeFile((tires?'evidence/tires59-':q4?'evidence/q4-58-':'evidence/assist57-')+id+'.json',JSON.stringify(pair))
}
