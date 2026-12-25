import {beginTrip} from '../src/navigator.js'
import {step,pilot,navigation,delta,signal,crosses,narrow,width,wrap,project} from '../src/sim.js'
import {dimensions,variant,egoSize} from '../src/catalog.js'
import {hub,zc} from '../src/round.js'
import {unpack} from '../src/data.js'
import {createHash} from 'node:crypto'
import {writeFile,readFile,mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
export const scenarios=[
 {
  "id": "follow",
  "from": 4,
  "to": 14,
  "horizon": 260,
  "aim": "Lead vehicle tracking",
  "version": 51
 },
 {
  "id": "turn",
  "from": 9,
  "to": 8,
  "horizon": 400,
  "aim": "Right turn at Market",
  "version": 51
 },
 {
  "id": "unmarked",
  "from": 5,
  "to": 6,
  "horizon": 300,
  "aim": "Unmarked Stone Lane",
  "version": 52
 },
 {
  "id": "signal",
  "from": 6,
  "to": 0,
  "horizon": 350,
  "aim": "Stop and restart at Market",
  "version": 51
 },
 {
  "id": "bends",
  "from": 2,
  "to": 12,
  "horizon": 390,
  "aim": "Tight curves to Mill Road",
  "version": 51
 },
 {
  "id": "circle",
  "from": 2,
  "to": 11,
  "horizon": 360,
  "aim": "Orchard first exit",
  "version": 51
 }
]
// Select the vehicle independently of the test. The original Q4 gate
// scenario still uses the Q4 by default.
const isQ4=c=>c.id==='q4'||c.egoModel==='q4'
export const basename=c=>(c.pace54?'evidence/Pace54-':'evidence/REFe-nav-')+(c.id==='unmarked'?'unmarked-':'')+(isQ4(c)?'q4':'sportback')+'-pane-side-boulevard-serial'+c.version+'-'+c.from+'-'+c.to+'-trt-graph-fast-ticks6'
export const digest=bytes=>createHash('sha256').update(bytes).digest('hex')
export function start(c,driver){
 return beginTrip(c.from,c.to,driver,{orbitPreview:true,...(c.marketTires?{marketTires:true}:{}),egoModel:isQ4(c)?'q4':'a6',...(c.version>=54?{refeMode:'feedback',repeaters:true}:{})})
}
export function measures(s,c){
 const e=s.ego,n=navigation(e.s,e),[w,,l]=egoSize(e)
 const cos=Math.cos(e.h),sin=Math.sin(e.h)
 const stop=crosses[2]
 const margin=e.z-92-12.69-(Math.abs(cos)*l+Math.abs(sin)*w)/2
 const lead=s.cars.find(a=>a.id===2&&!a.cross&&a.u==null&&a.dir===1)
 const gap=lead?delta(lead.s,e.s)-(dimensions[variant(lead.kind,lead.id)][2]+l)/2:null
 const leadValid=!!lead&&gap>0&&gap<80&&Math.abs(e.d-lead.d)<1.9&&Math.cos(lead.h-e.h)>.7
 const corners=[]
 if(c.id==='unmarked')for(const along of [-l/2,l/2])for(const across of [-w/2,w/2]){
  corners.push(project({x:e.x+sin*along+cos*across,z:e.z-cos*along+sin*across},e.s))
 }
 const arc=Math.hypot(e.x,e.z-zc)
 return {tick:s.tick,x:e.x,z:e.z,h:e.h,v:e.v,steer:e.steer,brake:e.braking,throttle:e.throttle,
  m:s.meters,error:e.route.error,remaining:e.route.remaining,nav:n.command,clamps:s.emergencyClamps,contacts:s.contacts,status:s.trip.status,
  ...(['signal','turn'].includes(c.id)?{margin,color:signal(stop,s.time),promenade:e.u??null}:{}),
  ...(c.id==='follow'?{leadID:lead?.id??null,leadValid,gap,leadSpeed:lead?.v??null}:{}),
  ...(c.id==='unmarked'?{narrow:narrow(e.s),edge:Math.min(...corners.map(p=>width(p.s)-p.d)),divider:Math.min(...corners.map(p=>p.d))}:{}),
  ...(['circle','bends'].includes(c.id)?{arc,arm:e.spur?.arm??null,degreesPerSecond:e.yaw*180/Math.PI}:{}),
 }
}
export function assess(c,rows,detail={}){
 const last=rows.at(-1),summary={status:last.status,tick:last.tick,meters:last.m,contacts:last.contacts,clamps:last.clamps,
  maxError:Math.max(...rows.map(r=>r.error)),speed:last.v,nav:[...new Set(rows.map(r=>r.nav))],...detail}
 const checks={noEgoContact:last.contacts===0,noTrafficClamps:last.clamps===0,staysOnRoute:summary.maxError<1.85&&!['impact','offRoute','blocked','offline'].includes(last.status)}
 if(c.id==='q4'){
  checks.directedGate=last.status==='reached'
  delete checks.staysOnRoute
 }
 let time=0
 if(c.id==='follow'){
  let best=0,from=0
  for(const r of rows){
   const ok=r.leadValid&&r.v>=3&&Math.abs(r.leadSpeed-r.v)<=1.5&&r.gap>=Math.max(3,r.v)&&r.gap<=r.v*3
   time=ok?time+1:0
   if(time>best){best=time;from=r.tick-best+1}
  }
  summary.trackedSeconds=Math.max(0,best-1)/60
  summary.trackStartTick=best?from:null
  summary.finalGap=last.gap;summary.finalLeadSpeed=last.leadSpeed
  checks.tenSecondsMatched=summary.trackedSeconds>=10
 }
 if(c.id==='turn'||c.id==='signal'){
  const crossing=rows.find((r,i)=>i&&r.margin<0&&rows[i-1].margin>=0)
  let longest=0
  for(const r of rows){
   time=r.color==='red'&&r.margin>=0&&r.margin<8&&Math.abs(r.v)<.1?time+1:0
   longest=Math.max(longest,time)
  }
  summary.redDwell=Math.max(0,longest-1)/60;summary.crossColor=crossing?.color??null
  summary.crossTick=crossing?.tick??null;summary.peakX=Math.max(...rows.map(r=>r.x))
  checks.greenCrossing=crossing?.color==='green'
  if(c.id==='signal'){
   checks.redStop=summary.redDwell>=1
   checks.cleared=rows.some(r=>r.z<80&&r.v>1&&Math.abs(r.h)<.4&&r.x>0&&r.x<7.6)
  }else{
   checks.turnCommand=rows.some(r=>r.nav==='right'&&r.margin>0)
   checks.exitedEast=rows.some(r=>r.x>37&&r.promenade!=null&&Math.abs(wrap(r.h-Math.PI/2))<.32&&r.nav==='straight')
  }
 }
 if(c.id==='unmarked'){
  checks.unmarked=detail.unmarked===true
  checks.hundredMetres=last.m>=100
  checks.keptRight=rows.every(r=>r.narrow&&r.edge>=0&&r.divider>=0)
  summary.minSideMargin=Math.min(...rows.map(r=>Math.min(r.edge,r.divider)))
 }
 if(c.id==='circle'||c.id==='bends'){
  const sign=c.id==='circle'?1:-1
  checks.command=rows.some(r=>r.nav===(sign===1?'right':'left'))
  checks.entered=rows.some(r=>r.arc<hub.outer&&r.arc>hub.inner)
  checks.exited=!!rows.find(r=>r.x*sign>40&&r.arm===(sign===1?1:3)&&Math.abs(wrap(r.h-sign*Math.PI/2))<.34&&r.nav==='straight')
  if(c.id==='bends'){
   const k=rows.filter(r=>r.v>=2)
   checks.reverseCurvature=k.some(r=>r.degreesPerSecond>10)&&k.some(r=>r.degreesPerSecond< -10)
  }
  summary.peakYaw=Math.max(...rows.map(r=>Math.abs(r.degreesPerSecond)))
 }
 return {...summary,checks,pass:Object.values(checks).every(Boolean)}
}
export function simulate(c){
 const s=start(c,'pilot'),rows=[measures(s,c)]
 while(s.tick<6*c.horizon&&s.trip.status==='driving'){
  step(s,pilot(s));rows.push(measures(s,c))
 }
 return {driver:'pilot',result:assess(c,rows,{unmarked:c.id==='unmarked'}),frames:rows.filter(r=>!(r.tick%6))}
}
export async function inspect(c,base=basename(c)){
 const r=JSON.parse(await readFile(base+'.json'))
 const s=start(c,'refe'),rows=[measures(s,c)],front=[],files=[],frames=[]
 let u,count=0,states=0,cameras=0
 assert.equal(r.syncTicks,6);assert.equal(r.egoModel,isQ4(c)?'q4':'a6');assert.equal(r.syncJPEG,'serial')
 assert.ok(r.orbitPreview)
 function forward(t){
  while(s.tick<t){
   assert.ok(u&&s.tick-u.tick<6)
   step(s,u);rows.push(measures(s,c))
  }
 }
 for(let part=1;part<=r.parts;part++){
  const path=base+'-'+part+'.zip',data=await readFile(path)
  files.push({path,sha256:digest(data),bytes:data.length})
  const {meta,files:images}=await unpack(new Blob([data]))
  assert.equal(meta.part,part);assert.equal(meta.build,'TaniWorld 0.'+c.version+'.0')
  assert.equal(meta.config.seed,s.cfg.seed);assert.equal(meta.route.from,c.from);assert.equal(meta.route.to,c.to)
  assert.equal(meta.unmarked===true,c.id==='unmarked');assert.equal(meta.engine,'trt-graph')
  for(const f of meta.frames){
   assert.equal(f.tick,states++*3);forward(f.tick)
   assert.ok(Math.hypot(s.ego.x-f.ego.x,s.ego.z-f.ego.z)<1e-7)
   assert.equal(navigation(s.ego.s,s.ego).command,f.nav.command)
   if(f.result){
    u=f.result
    assert.equal(u.tick,f.tick);assert.equal(u.tick,count++*6)
    assert.equal(u.plan.profile,'trt-graph');assert.equal(u.plan.wheelbase_m,isQ4(c)?2.764:2.95)
   }
   if(f.tick%6===0){
    for(const name of ['CAM_F0','CAM_B0','CAM_L0','CAM_R0']){
     const im=images[f.paths[name]]
     assert.equal(im[0],255);assert.equal(im[1],216);cameras++
     if(name==='CAM_F0')front.push(im)
    }
    frames.push({...rows.at(-1),ms:f.result?.latencyMs??null,proposal:f.result?.plan?.index??null})
   }
  }
 }
 forward(r.tick)
 assert.equal(r.predictions,count);assert.equal(r.states,states);assert.equal(r.samples,cameras)
 assert.equal(r.contacts,s.contacts);assert.equal(r.status,s.trip.status)
 const result=assess(c,rows,{event:s.event,unmarked:r.unmarked===true,medianMs:r.medianMs,p95Ms:r.p95Ms,rtf:r.rtf,under100:r.under100,states,count,cameras})
 const stream=Buffer.concat(front)
 const directory=c.pace54?'comparison54pace':'comparison'+Math.max(52,c.version)
 await mkdir(directory,{recursive:true})
 await writeFile(directory+'/'+c.id+'-refe.mjpg',stream)
 return {driver:'refe',result,files,frontSHA256:digest(stream),frames}
}
if(process.argv[1]?.endsWith('cases.mjs')){
 for(const c of scenarios.filter(c=>process.argv.includes(c.id)||process.argv.includes('--all'))){
  const pair={scenario:c,refe:await inspect(c),pilot:simulate(c)}
  console.log(c.id,pair.refe.result,pair.pilot.result)
  await writeFile('evidence/case-'+c.id+'.json',JSON.stringify(pair,null,1))
 }
}
