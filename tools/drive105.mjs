// Pilot staging followed by synchronous model control. The separate diagnostic
// runs log every change of navigation, candidate selection or steering.
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {once} from 'node:events'
import {writeFile,readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {restartController} from './restart106.mjs'
import {previewController} from './preview106.mjs'
import {curveOptions,paintSteer,curvatureSteer} from './curvature108.mjs'
import {headingSteer} from './heading105.mjs'
import {launch} from './browser.mjs'
import {zipSync,strToU8,unzipSync} from '../vendor/fflate.js'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
const {experiment,paint=false,extend=false,fuse=false,useYaw=false,cue=0}=curveOptions(process.argv)
const orchard=!!experiment||process.argv.includes('--orchard-107')
const errors=[],id=process.argv.includes('--installed')?'installed':'stage'
const {page,close}=await launch(1500,930,'?test&vehicle=q4',p=>{
 p.setDefaultNavigationTimeout(150000)
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
},150000)
const worker=spawn(process.env.TANI_PYTHON||'python',['-B',fileURLToPath(new URL('drive105.py',import.meta.url)),...(paint?['--paint108']:[])],
 {env:{...process.env,TANI_REFE_MODE:'reference'},windowsHide:true,stdio:['pipe','pipe','inherit']})
const lines=createInterface({input:worker.stdout})[Symbol.asyncIterator]()
const done=once(worker,'exit')
async function ask(packet){
 worker.stdin.write(JSON.stringify(packet)+'\n')
 let timer
 const deadline=new Promise((_,fail)=>{timer=setTimeout(()=>fail(Error('Worker deadline')),55000)})
 try{
  for(;;){
   const {done,value}=await Promise.race([lines.next(),deadline])
   if(done)throw Error('Local REFe worker closed')
   if(value.startsWith('TANI105 '))return JSON.parse(value.slice(8))
  }
 }finally{clearTimeout(timer)}
}
try{
 const exit=process.argv.includes('--exit'),assisted=process.argv.includes('--polyline')
 const resume=process.argv.includes('--resume-106')
 const restart=process.argv.includes('--restart-106')
 const continuous=restart||process.argv.includes('--continuous-106')
 if(continuous&&resume)throw Error('Choose a continuous run or restore a checkpoint')
 const temporal=resume||continuous||process.argv.includes('--temporal')
 const branch=temporal||process.argv.includes('--branch')
 const heading=process.argv.includes('--heading'),lateral=branch||process.argv.includes('--lateral')
 if(Number(heading)+Number(lateral)+Number(assisted)+Number(exit)>1)throw Error('Choose a single intervention')
 if(experiment&&(resume||restart||assisted||heading||exit||temporal||lateral))throw Error('Choose one experiment')
 if(orchard&&!experiment&&(!process.argv.includes('--installed')||resume||restart||assisted||heading||exit||(lateral&&!continuous)))throw Error('Use --orchard-107 --installed with optional --continuous-106')
 const cases=(orchard||resume||continuous)?[[1110,14.2,true,650],[1110,21.5,true,650]]:temporal?[[1110,14.2,true,350],[1110,21.5,true,350]]:lateral?[[1110,14.2,true,320],[1110,21.5,true,320]]:exit||assisted||heading?[[1110,14.2,true,235],[1110,21.5,true,235]]:process.argv.includes('--quick')?[[1110,14.2,true,4]]:[[1110,14.2,true,235],[1110,14.2,false,235],[1110,21.5,true,235]]
 for(const [start,hour,current,count] of cases){
  const preview=restart?restartController():previewController()
  const base=(experiment?'evidence/drive108-'+experiment+'-':orchard?'evidence/drive107-':temporal?'evidence/drive106-':'evidence/drive105-')+id+'-'+(hour<18?'day':'night')+'-'+(current?'new':'old')+(count<10?'-test':'')+(exit?'-cue':assisted?'-route':heading?'-heading':branch?'-branch':lateral?'-lateral':'')
  const prefix=restart?base+'-restart':resume?base+'-full':continuous?base+'-continuous':base
  const meta=await page.evaluate(async({start,hour,current,exit,assisted,branch,cue})=>{
   const {routePolyline,routeSteer}=await import('./src/route-polyline.js')
   const {build}=await import('./src/build.js'),{beginTrip}=await import('./src/navigator.js')
   const {pilot,step}=await import('./src/sim.js'),{observation,validateControl,calibrate}=await import('./src/data.js')
   const {tripEnd}=await import('./src/route-track.js')
   const {calibratedRig}=await import('./src/calibrated.js'),{rigCost}=await import('./src/rig.js')
   const {skies}=await import('./src/view.js'),v=lab.view,cams=calibratedRig(),w={...skies,hour}
   const cfg={egoModel:'q4',curbMode:'profile',refeMode:'feedback'}
   const s=beginTrip(2,12,'pilot',cfg)
   if(!current)delete s.orchardFronts
   while(s.tick<start)step(s,pilot(s))
   if(s.contacts||s.trip.status!=='driving')throw Error('Staging failed')
   s.trip.driver='refe'
   s.trip.spec={...s.trip.spec,driver:'refe'}
   v.prepareRig(rigCost(cams));v.warm(s,w,cams);v.resetOptics()
   const pose=()=>({tick:s.tick,x:s.ego.x,z:s.ego.z,h:s.ego.h,v:s.ego.v,steer:s.ego.steer,
    error:s.ego.route.error,remaining:s.ego.route.remaining,contacts:s.contacts,meters:s.meters,status:s.trip.status})
   window.lateral105=()=>routeSteer(routePolyline(s),s.ego.v,2.764)
   window.capture105=()=>{
    v.update(s,w)
    const images=v.captureRig(s,w,cams,{},true)
    v.show(s,w,'front')
    const packet=observation(s,images,cams)
    if(assisted)packet.navigation.polyline=routePolyline(s)
    const {exitArm,toExit}=s.ego.route
    if((exit||branch||cue)&&exitArm===3&&toExit>3&&toExit<=(cue||(branch?12:20)))
     packet.navigation={command:'right',instruction:'Leave the roundabout to the right',one_hot:[0,0,1,0]}
    return packet
   }
   window.step105=answer=>{
    const ctrl=validateControl(answer,s.tick),states=[]
    for(let i=0;i<6&&s.trip.status==='driving';i++){step(s,ctrl);states.push(pose())}
    return {states,end:tripEnd(s)}
   }
   return {build,cfg,from:2,to:12,start,hour,current,exit,assisted,branch,initial:pose(),rig:cams.map(calibrate)}
  },{start,hour,current,exit,assisted,branch,cue})
  if(experiment)meta.experiment={variant:experiment,useYaw,cue}
  assert.equal(meta.build,experiment==='mill'?'TaniWorld 0.108.0':orchard?'TaniWorld 0.107.0':'TaniWorld 0.103.0')
  const rows=[],files={}
  if(resume){
   const initial=JSON.parse(await readFile(base+'.json','utf8'))
   assert.equal(initial.build,meta.build)
   assert.ok(initial.temporal&&initial.lateral&&initial.branch)
   assert.equal(initial.hour,hour)
   assert.deepEqual(initial.initial,meta.initial)
   assert.deepEqual(initial.rig,meta.rig)
   assert.equal(initial.end.status,'driving')
   assert.equal(initial.rows.length,350)
   const buf=await readFile(base+'.zip'),old=unzipSync(buf)
   assert.deepEqual(initial,JSON.parse(new TextDecoder().decode(old['manifest.json'])))
   delete old['manifest.json']
   Object.assign(files,old)
   for(const r of initial.rows){
    const a=r.answer
    assert.deepEqual(preview({...a,throttle:a.originalThrottle},r.ego,r.tick),a.temporal)
    rows.push(r)
   }
   const end=await page.evaluate(history=>{
    let last
    for(const entry of history){
     const result=step105(entry.answer)
     if(JSON.stringify(entry.states)!==JSON.stringify(result.states))throw Error('Restored physics mismatch '+entry.tick)
     last=result.end
    }
    return last
   },rows)
   assert.deepEqual(end,initial.end)
   meta.restored={tick:end.tick,decisions:rows.length,sourceSHA256:createHash('sha256').update(buf).digest('hex')}
   console.log('Restored exact physics at',end.tick)
  }
  for(let n=rows.length;n<count;n++){
   const startCapture=performance.now()
   const packet=await page.evaluate(()=>capture105())
   const startWorker=performance.now()
   assert.equal(packet.tick,start+n*6)
   const {sha,...answer}=await ask(packet)
   const startControl=performance.now()
   if(temporal||extend){
    const test=preview(answer,packet.ego,packet.tick)
    answer.originalThrottle=answer.throttle
    answer.throttle=test.throttle
    answer.temporal=test
   }
   if(lateral){
    answer.arcSteer=answer.steer
    answer.steer=await page.evaluate(()=>lateral105())
   }
   if(useYaw){
    answer.arcSteer=answer.steer
    answer.steer=curvatureSteer(answer.plan.trajectory,packet.ego,answer.steer,fuse)
   }
   if(paint){
    answer.prePaintSteer=answer.steer
    answer.steer=paintSteer(answer.lane,packet.ego,answer.steer)
   }
   if(heading){
    answer.arcSteer=answer.steer
    answer.steer=headingSteer(answer.plan.trajectory,packet.ego.vx,packet.ego.wheelbase_m,answer.steer)
   }
   const {states,end}=await page.evaluate(answer=>step105(answer),answer)
   const finished=performance.now()
   const timing=orchard?{captureMs:startWorker-startCapture,workerMs:startControl-startWorker,controlMs:finished-startControl,totalMs:finished-startCapture}:undefined
   for(const c of packet.cameras){
    const jpeg=Buffer.from(c.jpeg.split(',')[1],'base64')
    assert.equal(createHash('sha256').update(jpeg).digest('hex'),sha[c.name])
    files[packet.tick+'-'+c.name+'.jpg']=jpeg
   }
   rows.push({tick:packet.tick,navigation:packet.navigation,ego:packet.ego,sha,answer,states,timing})
   if(n%40===0)console.log(n,packet.tick,packet.navigation.command,end.error,end.remaining)
   if(end.status!=='driving'||n===count-1){
    const result={...meta,heading,lateral,temporal:temporal||extend,...(restart?{restart}:{}),rows,end,errors}
    files['manifest.json']=strToU8(JSON.stringify(result))
    await writeFile(prefix+'.json',files['manifest.json'])
    await writeFile(prefix+'.zip',zipSync(files,{level:0}))
    console.log(prefix,rows.length,end.status,end.contacts,end.remaining,Math.max(...rows.flatMap(r=>r.states.map(s=>s.error))))
    break
   }
  }
  assert.deepEqual(errors,[])
 }
 worker.stdin.end()
 assert.equal((await done)[0],0)
}finally{if(worker.exitCode==null)worker.kill();await close()}
