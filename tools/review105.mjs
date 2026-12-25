import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {unzipSync} from '../vendor/fflate.js'
import {beginTrip} from '../src/navigator.js'
import {step,pilot} from '../src/sim.js'
import {observation,validateControl} from '../src/data.js'
import {calibratedRig} from '../src/calibrated.js'
import {restartController} from './restart106.mjs'
import {previewController} from './preview106.mjs'
import {curveOptions,paintSteer,curvatureSteer} from './curvature108.mjs'
import {headingSteer} from './heading105.mjs'
import {routePolyline,routeSteer} from '../src/route-polyline.js'
import {verifyArc} from '../src/track-check.js'
import {tripEnd} from '../src/route-track.js'
import assert from 'node:assert/strict'
const digest=b=>createHash('sha256').update(b).digest('hex')
const resume=process.argv.includes('--resume-106')
const restart=process.argv.includes('--restart-106')
const continuous=restart||process.argv.includes('--continuous-106')
if(continuous&&resume)throw Error('Choose a continuous run or restore a checkpoint')
const temporal=resume||continuous||process.argv.includes('--temporal')
const {experiment,paint=false,extend=false,fuse=false,useYaw=false,cue:cueLength=0}=curveOptions(process.argv)
const orchard=!!experiment||process.argv.includes('--orchard-107')
const id=process.argv.includes('--installed')?'installed':'stage'
if(orchard&&(resume||restart||temporal!==continuous))throw Error('Use --orchard-107 with optional --continuous-106')
const prefix=experiment?'evidence/drive108-'+experiment+'-'+id+'-':orchard?'evidence/drive107-installed-':temporal?'evidence/drive106-stage-':'evidence/drive105-stage-'
const out=[]
const close=(v,n)=>assert.ok(Number.isFinite(v)&&Number.isFinite(n)&&Math.abs(v-n)<1e-7,v+' != '+n)
const baseline=JSON.parse(readFileSync(orchard?'evidence/orchard107-installed.json':'evidence/orchard103-installed.json'))
const reference=JSON.parse(readFileSync('evidence/turns103.json'))
for(const name of temporal?['day-new-branch','night-new-branch']:orchard?['day-new','night-new']:['day-old','day-new','night-new','day-new-cue','night-new-cue','day-new-route','night-new-route','day-new-heading','night-new-heading','day-new-lateral','night-new-lateral','day-new-branch','night-new-branch']){
 const path=prefix+name+(restart?'-restart':resume?'-full':continuous?'-continuous':'')
 const data=readFileSync(path+'.zip'),zip=unzipSync(data)
 const camera=paint?JSON.parse(execFileSync(process.env.TANI_PYTHON||'python',['-B',fileURLToPath(new URL('./paint108.py',import.meta.url)),path+'.zip'],{encoding:'utf8',windowsHide:true})):null
 const run=JSON.parse(readFileSync(path+'.json'))
 assert.deepEqual(run,JSON.parse(new TextDecoder().decode(zip['manifest.json'])))
 assert.deepEqual(run.errors,[])
 assert.equal(run.build,experiment==='mill'?'TaniWorld 0.108.0':orchard?'TaniWorld 0.107.0':'TaniWorld 0.103.0')
 if(orchard){
  assert.deepEqual([run.from,run.to,run.current,run.hour],[2,12,true,name.startsWith('day')?14.2:21.5])
  assert.deepEqual([run.lateral,run.branch,run.temporal,run.heading,run.exit,run.assisted],[continuous,continuous,continuous||extend,false,false,false])
  if(experiment)assert.deepEqual(run.experiment,{variant:experiment,useYaw,cue:cueLength})
  else assert.equal(run.experiment,undefined)
  assert.deepEqual(run.rig,baseline.rig)
  assert.ok(run.rows.length>0&&run.rows.length<=650)
  assert.ok(run.rows.length===650||run.end.status!=='driving')
 }
 assert.equal(run.start,1110)
 assert.equal(run.rows.length*4+1,Object.keys(zip).length)
 if(continuous)assert.equal(run.restored,undefined)
 assert.equal(!!run.restart,restart)
 if(resume){
  const archive=readFileSync(prefix+name+'.zip')
  assert.equal(digest(archive),run.restored.sourceSHA256)
  assert.deepEqual(run.rows.slice(0,run.restored.decisions),JSON.parse(readFileSync(prefix+name+'.json')).rows)
 }
 const s=beginTrip(2,12,'pilot',run.cfg),cams=calibratedRig()
 while(s.tick<run.start)step(s,pilot(s))
 s.trip.driver='refe'
 s.trip.spec={...s.trip.spec,driver:'refe'}
 assert.equal(s.contacts,0)
 if(experiment){
  assert.equal(run.restored,undefined)
  assert.deepEqual(run.cfg,{egoModel:'q4',curbMode:'profile',refeMode:'feedback'})
  for(const k of ['x','z','v','h','steer'])close(run.initial[k],s.ego[k])
  close(run.initial.meters,s.meters)
  close(run.initial.remaining,s.ego.route.remaining)
 }
 const base=baseline.rows.find(r=>r.tick===s.tick&&r.hour===run.hour&&run.current===r.current)
 const matching=cams.filter(c=>base.files[c.name].sha===run.rows[0].sha[c.name]).length
 const calls={},times=[],preview=restart?restartController():previewController()
 let adjustments=0
 let peak=0
 for(const row of run.rows){
  assert.equal(row.tick,s.tick)
  assert.equal(s.trip.status,'driving')
  const obs=observation(s,{},cams),p=row.answer.plan
  for(const k in obs.ego)close(obs.ego[k],row.ego[k])
  const {exitArm,toExit}=s.ego.route
  if(run.assisted){
   const path=routePolyline(s)
   assert.equal(path.length,row.navigation.polyline.length)
   path.forEach((v,i)=>v.forEach((x,j)=>close(x,row.navigation.polyline[i][j])))
   obs.navigation.polyline=row.navigation.polyline
  }
  const cue=(run.exit||run.branch||cueLength)&&exitArm===3&&toExit>3&&toExit<=(cueLength||(run.branch?12:20))
  assert.deepEqual(row.navigation,cue?{command:'right',instruction:'Leave the roundabout to the right',one_hot:[0,0,1,0]}:obs.navigation)
  const cmd=row.navigation.command
  calls[cmd]=(calls[cmd]||0)+1
  assert.equal(p.profile,'trt-graph')
  assert.equal(p.engine_sha256,reference.engine)
  assert.equal(p.checkpoint,reference.model)
  assert.equal(p.t_us,obs.t_us)
  if(experiment){
   assert.equal(p.wheelbase_m,obs.ego.wheelbase_m)
   assert.ok(p.trajectory.every(point=>point.length===3&&point.every(Number.isFinite)))
   assert.equal(row.answer.original,undefined)
   assert.equal(row.answer.assisted_ms,undefined)
   assert.equal(row.answer.reverse,undefined)
  }
  assert.equal(p.tracker,'arc-ddc-v2')
  assert.equal(p.trajectory.length,20)
  const route=row.answer.route_selection
  assert.equal(!!route,!!run.assisted)
  if(route){
   assert.equal(route.original,p.index)
   assert.ok(route.selected>=0&&route.selected<64)
   assert.equal(route.trajectory.length,20)
  }
  const predicted=verifyArc(route?.trajectory??p.trajectory,obs.ego.vx,p.wheelbase_m,p.tracker)
  if(temporal||extend){
   if(temporal)assert.ok(run.temporal&&run.branch&&run.lateral)
   close(predicted.throttle,row.answer.originalThrottle)
   const diagnostic=preview({plan:p,throttle:row.answer.originalThrottle,brake:row.answer.brake},obs.ego,s.tick)
   assert.deepEqual(diagnostic,row.answer.temporal)
   if(diagnostic.applied)adjustments++
   predicted.throttle=diagnostic.throttle
  }
  if(run.lateral){
   close(predicted.steer,row.answer.arcSteer)
   predicted.steer=routeSteer(routePolyline(s),obs.ego.vx,p.wheelbase_m)
  }
  if(useYaw){
   close(predicted.steer,row.answer.arcSteer)
   predicted.steer=curvatureSteer(p.trajectory,obs.ego,predicted.steer,fuse)
  }
  if(paint){
   assert.equal(camera.length,run.rows.length)
   const geometry=camera[(row.tick-run.start)/6]
   // The Chrome archive uses JSON.stringify, which serializes negative zero as 0.
   const exact=geometry&&Object.fromEntries(Object.entries(geometry).map(([k,v])=>[k,Object.is(v,-0)?0:v]))
   assert.deepEqual(row.answer.lane,exact)
   close(predicted.steer,row.answer.prePaintSteer)
   predicted.steer=paintSteer(geometry,obs.ego,predicted.steer)
  }else{
   assert.equal(row.answer.lane,undefined)
   assert.equal(row.answer.prePaintSteer,undefined)
  }
  if(run.heading){
   close(predicted.steer,row.answer.arcSteer)
   predicted.steer=headingSteer(p.trajectory,obs.ego.vx,p.wheelbase_m,predicted.steer)
  }
  for(const key of ['steer','brake','throttle'])close(predicted[key],row.answer[key])
  if(orchard){
   const {captureMs,workerMs,controlMs,totalMs}=row.timing
   assert.ok(Math.min(captureMs,workerMs,controlMs)>0)
   close(totalMs,captureMs+workerMs+controlMs)
   assert.ok(workerMs>=p.inference_ms-.01)
   if(!continuous&&!extend)for(const key of ['originalThrottle','arcSteer','temporal']){
    if(key!=='arcSteer'||!useYaw)assert.equal(row.answer[key],undefined)
   }
  }
  times.push(row.answer.assisted_ms??p.inference_ms)
  for(const c of cams){
   const jpeg=zip[s.tick+'-'+c.name+'.jpg']
   assert.equal(digest(jpeg),row.sha[c.name])
  }
  const u=validateControl(row.answer,s.tick)
  assert.ok(row.states.length>0&&row.states.length<=6)
  for(const f of row.states){
   assert.equal(s.trip.status,'driving')
   step(s,u)
   assert.equal(f.tick,s.tick)
   for(const k of ['x','z','v','h','steer'])close(f[k],s.ego[k])
   for(const k of ['error','remaining'])close(f[k],s.ego.route[k])
   if(experiment)close(f.meters,s.meters)
   peak=Math.max(peak,f.error)
   assert.equal(f.status,s.trip.status)
   assert.equal(f.contacts,s.contacts)
  }
  if(s.trip.status==='driving')assert.equal(row.states.length,6)
 }
 const end=tripEnd(s)
 assert.equal(run.end.status,end.status)
 assert.equal(run.end.tick,end.tick)
 assert.equal(run.end.impact?.actor,end.impact?.actor)
 close(run.end.error,end.error)
 times.sort((a,b)=>a-b)
 const reranked=run.rows.filter(({answer:a})=>a.route_selection&&a.route_selection.selected!==a.plan.index).length
 const entry={name,...(temporal||extend?{adjustments}:{}),reranked,digest:digest(data),count:run.rows.length,matching,commands:calls,seconds:(s.tick-run.start)/60,
  distance:end.meters-run.initial.meters,peak,median_ms:(times[Math.floor((times.length-1)/2)]+times[Math.floor(times.length/2)])/2,
  p95_ms:times[Math.ceil(times.length*.95)-1],under100:times.filter(t=>t<100).length,end}
 if(paint)entry.camera={detected:camera.filter(Boolean).length,used:run.rows.filter(({answer:a})=>Math.abs(a.steer-a.prePaintSteer)>1e-7).length}
 if(experiment)entry.experiment={...run.experiment,changedSteer:run.rows.filter(({answer:a})=>useYaw&&Math.abs(a.steer-a.arcSteer)>1e-7).length}
 if(orchard){
  // Chrome and Node differ slightly in trigonometric rounding.
  function comparePose(saved,replayed){
   if(typeof replayed==='number'&&!Number.isInteger(replayed))return close(saved,replayed)
   if(!replayed||typeof replayed!=='object')return assert.equal(saved,replayed)
   assert.deepEqual(Object.keys(saved).sort(),Object.keys(replayed).sort())
   for(const k in replayed)comparePose(saved[k],replayed[k])
  }
  comparePose(run.end,end)
  const timing=entry.timing={}
  for(const key of ['captureMs','workerMs','controlMs','totalMs']){
   const ordered=run.rows.map(row=>row.timing[key]).sort((a,b)=>a-b),n=ordered.length
   timing[key]={first:run.rows[0].timing[key],median:(ordered[(n-1)>>1]+ordered[n>>1])/2,p95:ordered[Math.ceil(n*.95)-1],under100:ordered.filter(ms=>ms<100).length}
  }
 }
 out.push(entry)
 console.log(name,matching,entry.count,entry.seconds,entry.commands,end.status,end.impact?.actor,entry.peak,entry.median_ms)
}
writeFileSync(experiment?'evidence/review108-'+experiment+'-'+id+'.json':orchard?(continuous?'evidence/review107-assisted.json':'evidence/review107-raw.json'):restart?'evidence/review106-restart.json':continuous?'evidence/review106-continuous.json':resume?'evidence/review106-full.json':temporal?'evidence/review106.json':'evidence/review105.json',JSON.stringify(out,null,2))
