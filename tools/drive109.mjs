// Synchronous controls in headless Chrome. Checkpoint, rig, model worker and
// raw arc tracker are unchanged. Only sensor data reaches either controller.
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {once} from 'node:events'
import {writeFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {launch} from './browser.mjs'
import {zipSync,strToU8} from '../vendor/fflate.js'
import {guardedPreview} from './guard109.mjs'
import {paintSteer,curvatureSteer} from './curvature108.mjs'
import assert from 'node:assert/strict'
import {egoSize} from '../src/catalog.js'
const args=process.argv.slice(2)
const id=args.includes('--installed')?'installed':'stage'
const jobs=args.filter(a=>!a.startsWith('--'))
assert.ok(jobs.length&&new Set(jobs).size===jobs.length)
const prefix=(job,light)=>'evidence/drive109-'+job+'-'+id+'-'+light
for(const job of jobs){
 assert.ok(['exit','baseline','market','avenue','approach','entry'].includes(job))
 for(const light of ['day','night'])for(const ext of ['.zip','.json'])
  if(existsSync(prefix(job,light)+ext))throw Error('Preserve existing capture '+prefix(job,light))
}
const errors=[]
const {page,close}=await launch(1500,930,'?test&vehicle=q4',p=>{
 p.setDefaultNavigationTimeout(150000)
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
},150000)
const worker=spawn(process.env.TANI_PYTHON||'python',['-B',fileURLToPath(new URL('drive105.py',import.meta.url))],
 {env:{...process.env,TANI_REFE_MODE:'reference'},windowsHide:true,stdio:['pipe','pipe','inherit']})
const lines=createInterface({input:worker.stdout})[Symbol.asyncIterator]()
const done=once(worker,'exit')
async function ask(packet){
 worker.stdin.write(JSON.stringify(packet)+'\n')
 let timer
 const deadline=new Promise((_,fail)=>{timer=setTimeout(()=>fail(Error('Worker deadline')),65000)})
 try{
  for(;;){
   const {done,value}=await Promise.race([lines.next(),deadline])
   if(done)throw Error('Local REFe worker closed')
   if(value.startsWith('TANI105 '))return JSON.parse(value.slice(8))
  }
 }finally{clearTimeout(timer)}
}
try{
 for(const job of jobs)for(const light of ['day','night']){
  const meta=await page.evaluate(async({job,hour})=>{
   const {beginTrip}=await import('./src/navigator.js'),{pilot,step}=await import('./src/sim.js')
   const {build}=await import('./src/build.js'),{observation,validateControl,calibrate}=await import('./src/data.js')
   const {tripEnd}=await import('./src/route-track.js')
   const {calibratedRig}=await import('./src/calibrated.js'),{rigCost}=await import('./src/rig.js')
   const {probeJPEG}=await import('./src/road-probe.js')
   const {skies}=await import('./src/view.js'),v=lab.view,cams=calibratedRig(),w={...skies,hour}
   const market=['market','approach','avenue'].includes(job),from=market?6:2,to=market?0:12
   const start=job==='approach'?330:market||job==='entry'?0:1110
   const cfg={egoModel:'q4',curbMode:'profile',refeMode:'feedback',...(market?{repeaters:true}:{})}
   const s=beginTrip(from,to,start?'pilot':'refe',cfg)
   while(s.tick<start)step(s,pilot(s))
   if(s.contacts||s.trip.status!=='driving')throw Error('Staging failed')
   s.trip.driver='refe'
   s.trip.spec={...s.trip.spec,driver:'refe'}
   v.prepareRig(rigCost(cams));v.warm(s,w,cams);v.resetOptics()
   const read=probeJPEG(calibrate(cams[0]),1.324,job==='avenue')
   const pose=()=>({tick:s.tick,x:s.ego.x,z:s.ego.z,h:s.ego.h,v:s.ego.v,steer:s.ego.steer,
    error:s.ego.route.error,remaining:s.ego.route.remaining,contacts:s.contacts,meters:s.meters,status:s.trip.status})
   window.capture109=()=>{
    v.update(s,w)
    const images=v.captureRig(s,w,cams,{},true)
    v.show(s,w,'front')
    const packet=observation(s,images,cams)
    const t=performance.now()
    window.pending109=read(Uint8Array.fromBase64(images.CAM_F0.split(',')[1])).then(probe=>({probe,ms:performance.now()-t}))
    const {exitArm,toExit}=s.ego.route
    if(exitArm===3&&toExit>3&&toExit<=15)
     packet.navigation={command:'right',instruction:'Leave the roundabout to the right',one_hot:[0,0,1,0]}
    return packet
   }
   window.step109=answer=>{
    const ctrl=validateControl(answer,s.tick),states=[]
    for(let i=0;i<6&&s.trip.status==='driving';i++){step(s,ctrl);states.push(pose())}
    return {states,end:tripEnd(s)}
   }
   return {build,cfg,from,to,start,hour,job,initial:pose(),rig:cams.map(calibrate)}
  },{job,hour:light==='day'?14.2:21.5})
  assert.equal(meta.build,'TaniWorld 0.108.0')
  const rows=[],files={},guard=guardedPreview(egoSize({model:'q4'})[2]/2,job!=='baseline')
  const limit=job==='approach'?310:job==='entry'||(id==='installed'&&job!=='market'&&job!=='avenue')?900:650
  for(let i=0;i<limit;i++){
   const t0=performance.now()
   const packet=await page.evaluate(()=>capture109())
   const t1=performance.now()
   const [{sha,...raw},{probe,ms}]=await Promise.all([ask(packet),page.evaluate(()=>pending109)])
   const t2=performance.now()
   assert.equal(packet.tick,meta.start+i*6)
   const {ego,tick,navigation}=packet
   const pedals=guard(raw,ego,tick,probe,navigation.command)
   const yaw=curvatureSteer(raw.plan.trajectory,ego,raw.steer,true)
   const steer=paintSteer(probe.divider??probe.lane,ego,yaw)
   const answer={tick,steer,throttle:pedals.throttle,brake:pedals.brake}
   const {states,end}=await page.evaluate(a=>step109(a),answer)
   const timing={probeMs:ms,captureMs:t1-t0,jointMs:t2-t1,totalMs:performance.now()-t0}
   for(const c of packet.cameras){
    const jpeg=Buffer.from(c.jpeg.split(',')[1],'base64')
    assert.equal(createHash('sha256').update(jpeg).digest('hex'),sha[c.name])
    files[tick+'-'+c.name+'.jpg']=jpeg
   }
   rows.push({tick,navigation,ego,sha,raw,probe,pedals,yaw,answer,states,timing})
   if(i%100===0)console.log(job,light,tick,end.status,end.remaining,probe.signal.color,pedals.reason)
   if(end.status!=='driving'||i===limit-1){
    const name=prefix(job,light)
    assert.deepEqual(errors,[])
    files['manifest.json']=strToU8(JSON.stringify({...meta,rows,end,errors}))
    await writeFile(name+'.json',files['manifest.json'],{flag:'wx'})
    await writeFile(name+'.zip',zipSync(files,{level:0}),{flag:'wx'})
    console.log(name,end.status,end.remaining,'contacts',end.contacts,'added',rows.filter(r=>r.pedals.applied).length,'brakes',rows.filter(r=>r.pedals.trace.state.active).length)
    break
   }
  }
 }
 worker.stdin.end()
 assert.equal((await done)[0],0)
}finally{if(worker.exitCode==null)worker.kill();await close()}
