// Reintegrate at 60 Hz with recorded REFe controls. Compare two independent
// drives, never substituted commands or pilot trajectories.
import {scenarios,inspect,basename,digest} from './cases.mjs'
import {unpack} from '../src/data.js'
import {verifyArc,verifyTracker} from '../src/commands.js'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const pace54=process.argv.includes('--pace54')
const folder=pace54?'comparison54pace/':'comparison54/'
await mkdir(folder,{recursive:true})
const q4={id:'q4',version:53,from:0,to:7,horizon:315,aim:'Q4 to Canal Passage'}
async function audit(c,prefix){
 const run=await inspect(c)
 const active=c.version>=54
 const front=[]
 const commands=[]
 let stopped=false,launched=false,cycles=0,stops=0
 for(const file of run.files){
  const packed=await readFile(file.path)
  assert.equal(digest(packed),file.sha256)
  const {meta,files}=await unpack(new Blob([packed]))
  assert.equal(meta.config.refeMode==='feedback',active)
  assert.equal(!!meta.config.repeaters,active)
  for(const f of meta.frames){
   if(f.paths.CAM_F0){
    const im=files[f.paths.CAM_F0]
    if(!pace54&&c.id==='turn'&&[540,576,600].includes(f.tick))await writeFile('evidence/Market-'+prefix+'-'+f.tick+'.jpg',im)
    front.push(im)
   }
   if(!f.result)continue
   const r=f.result,p=r.plan
   assert.equal(p.tracker==='arc-ddc-v1',active)
   assert.equal(p.accelerator,c.pace54?'forward-fit-2s-v1':undefined)
   if(c.pace54){
    // Independent check for a separately tagged, acceleration-only experiment.
    const v=f.ego.v,t=p.trajectory,u=verifyArc(t,v,p.wheelbase_m)
    const dx=t[2][0]-t[0][0],chord=Math.hypot(dx,t[2][1]-t[0][1])/.4
    let throttle=u.throttle
    const a=Math.min(2.1,.9*(t[9][0]/2-v))
    if(u.brake===0&&dx>0&&chord>Math.max(v,.05)&&t[14][0]>t[9][0]+v&&v<32&&a>0)
     throttle=Math.max(throttle,Math.min(1,(a+.13+.00115*v*v)/4.3))
    assert.ok(Math.abs(throttle-r.throttle)<1e-7)
    verifyTracker(f,{tick:f.tick,plans:[{...r,throttle:u.throttle}]})
   }else verifyTracker(f,{tick:f.tick,plans:[r]})
   if(active){
    assert.ok(p.ddc>=0&&p.ddc<=1)
    if(c.id==='follow'||c.id==='unmarked')assert.equal(f.nav.command,'straight')
   }
   if(f.ego.v>=3){if(stopped)cycles++;stopped=false;launched=true}
   if(launched&&f.ego.v<.5){if(!stopped)stops++;stopped=true}
   commands.push({tick:f.tick,v:f.ego.v,ax:f.ego.acc,angle:f.ego.steer,
    steer:r.steer,brake:r.brake,throttle:r.throttle,cmd:f.nav.command,ddc:p.ddc,ms:r.latencyMs})
  }
 }
 const stream=Buffer.concat(front)
 assert.equal(digest(stream),run.frontSHA256)
 await writeFile(folder+c.id+'-'+prefix+'.mjpg',stream)
 const accel=commands.map(r=>r.ax),braking=commands.filter(r=>r.brake>.1)
 const stats={cycles,stops,fullBrake:commands.filter(r=>r.brake>=.9999).length,
  peakBrake:Math.max(...commands.map(r=>r.brake)),minAx:Math.min(...accel),
  peakSteer:Math.max(...commands.map(r=>Math.abs(r.steer))),
  peakLeftBraking:braking.length?Math.min(...braking.map(r=>r.steer)):null,
  right:commands.filter(r=>r.cmd==='right').length,left:commands.filter(r=>r.cmd==='left').length,
  peakApproachError:Math.max(0,...run.frames.filter(f=>f.margin>=0).map(f=>f.error))}
 return {...run,version:c.version,stats,commands}
}
for(const c of [...scenarios,q4]){
 if(!process.argv.includes(c.id)&&!process.argv.includes('--all'))continue
 const prior=await audit(pace54?{...c,version:54}:c,'original')
 if(pace54){
  const before=JSON.parse(await readFile('evidence/quick54-'+c.id+'.json'))
  assert.deepEqual(prior.files,before.updated.files)
  assert.deepEqual(prior.result,before.updated.result)
 }else if(c.id!=='q4'){
  const logged=JSON.parse(await readFile('evidence/case-'+c.id+'.json'))
  assert.deepEqual(prior.files,logged.refe.files)
  assert.deepEqual(prior.result,logged.refe.result)
 }
 const revised=await audit({...c,version:54,pace54},'updated')
 const body={scenario:c,original:prior,updated:revised,...(pace54?{experiment:'forward-fit-2s-v1'}:{})}
 await writeFile((pace54?'evidence/fit54-':'evidence/quick54-')+c.id+'.json',JSON.stringify(body,null,1))
 console.log(c.id,prior.stats,revised.stats,revised.result)
}

