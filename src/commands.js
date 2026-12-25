import {verifyTracker} from './track-check.js'
export {verifyTracker,verifyArc} from './track-check.js'
import {isAudi,rearOffset,wheelbase} from './catalog.js'
import {checkEngine} from './engines.js'
import {isC1Calibration} from './calibrated.js'
import {since} from './build.js'
import {curbHit} from './contact.js'
import {bounds,zc} from './round.js'
import {c1Rig,validateControl} from './data.js'
import {cameraTransform,pixel,sourceBounds} from './projection.js'

const names=['left','straight','right']
const labels=['Left','Straight','Right']
const palette=['#ffbb6c','#5ff1cf','#c69bff']
const fingerprint='f09949e2a5f2f9661ad47457e77ddfd10f49117d64e095487809c1d04f7a34a4'
const $=id=>document.getElementById(id)
export function eligible(meta){
 const preset=c1Rig()
 return isC1Calibration(meta.rig)||meta.rig.length===4&&meta.rig.every((c,i)=>!c.optics&&Object.keys(preset[i]).every(k=>c[k]===preset[i][k]))
}
export function checkTriple(row,tick,engine='reference'){
 const invalid=()=>{throw Error('Invalid REFe comparison at tick '+tick)}
 const stamp=Math.round(tick*1e6/60)
 if(!row||row.tick!==tick||row.t_us!==stamp||!Array.isArray(row.plans)||row.plans.length!==3||
    row.backbone_passes!==1||!Number.isFinite(row.elapsed_ms)||row.elapsed_ms<0)invalid()
 for(const [i,p] of row.plans.entries()){
  const m=p?.plan
  if(engine==='trt-fp16')checkEngine(engine,m,stamp)
  else {
   if(engine!=='reference'||m?.dtype!=='torch.float32'||m.review!=null||m.engine_sha256!=null)invalid()
   const tagged=['graph','checkpoint','backend'].some(k=>Object.hasOwn(m,k))
   if(tagged&&(m.graph!==false||m.backend!=='PyTorch'||m.checkpoint!==fingerprint))invalid()
  }
  if(p?.command!==names[i]||!m||m.name!=='REFe P5C C1'||m.profile!==engine||
    m.scale!==1||m.t_us!==stamp||!Number.isInteger(m.index)||m.index<0||m.index>=64||
    !Number.isFinite(m.predicted_score)||m.predicted_score<0||m.predicted_score>1||
    !Array.isArray(m.trajectory)||m.trajectory.length!==20||m.trajectory.some(t=>!Array.isArray(t)||t.length!==3||
    !t.every(x=>Number.isFinite(x)&&Math.abs(x)<1000))||typeof p.sha256!=='string'||!/^[a-f0-9]{64}$/.test(p.sha256))invalid()
  validateControl({...p,tick},tick)
 }
 return row
}
function verifyAgainstDrive(frame,row){
 verifyTracker(frame,row)
 const fail=()=>{throw Error('Inconsistent comparison at tick '+row.tick)}
 const logged=frame.result,m=logged?.plan
 if(m?.profile!=='reference'||logged.tick!==row.tick)return 0
 const p=row.plans.find(p=>p.command===frame.nav?.command)
 if(!p)return 0
 for(const key of ['name','profile','dtype','scale','t_us','index','predicted_score'])if(p.plan[key]!==m[key])fail()
 const raw=m.cameraBrake?.raw??logged
 if(JSON.stringify(p.plan.trajectory)!==JSON.stringify(m.trajectory)||p.brake!==raw.brake||p.throttle!==raw.throttle)fail()
 let steer=p.steer
 if(m.tracker==='support-2m'){
  const weight=Math.min(1,Math.max(0,m.trajectory[5][0]/2))**2
  if(m.base_steer!==steer||Math.abs(m.steering_weight-weight)>1e-15)fail()
  steer*=m.steering_weight
 }
 if(steer!==logged.steer)fail()
 return 1
}
function verifyProofs(record,result,logged){
 const fail=()=>{throw Error('Inconsistent FP32 comparison proof')}
 const {summary:s,proofs}=record
 if(!Array.isArray(proofs)||!proofs.length||proofs.length>result.size||
  s.dtype!=='torch.float32'||s.inputs!==result.size||s.logged_exact!==logged||
  s.same_raw_tensors!==3*proofs.length||s.same_plans_and_controls!==3*proofs.length)fail()
 const byStamp=new Map(Array.from(result.values(),r=>[r.t_us,r]))
 for(const proof of proofs){
  const row=byStamp.get(proof?.t_us)
  if(!row||!Array.isArray(proof.digests)||proof.digests.length!==3||
   proof.shared_ms!==row.elapsed_ms||!Number.isFinite(proof.independent_ms)||proof.independent_ms<0||
   row.plans.some((p,i)=>p.sha256!==proof.digests[i]))fail()
  byStamp.delete(proof.t_us)
 }
}
export function parseComparison(meta,record,digest){
 if(!eligible(meta)||!Array.isArray(meta.frames)||record?.schema!=='tani.commands/1'||record.summary?.model!==fingerprint||
    !record.archive||record.archive!==digest)throw Error('Command results do not match this C1 ZIP')
 if(!Array.isArray(record.rows)||!record.rows.length||record.rows.length>meta.frames.length)throw Error('Invalid result count')
 const valid=new Map(meta.frames.filter(f=>meta.rig.every(c=>f.paths[c.name])).map(f=>[f.tick,f]))
 let logged=0
 const result=new Map()
 for(const r of record.rows){
  if(!valid.has(r?.tick)||result.has(r.tick))throw Error('Duplicate or unmatched result')
  result.set(r.tick,checkTriple(r,r.tick))
  const tracker=meta.config?.refeMode==='feedback'?(since(meta,56)?'arc-ddc-v2':'arc-ddc-v1'):undefined
  if(r.plans.some(p=>p.plan.tracker!==tracker))throw Error('Comparison tracker does not match the drive')
  logged+=verifyAgainstDrive(valid.get(r.tick),r)
 }
 verifyProofs(record,result,logged)
 return result
}
export async function readComparison(run,file){
 if(!run.files||!eligible(run.meta))throw Error('Open one C1 ZIP with its comparison file')
 if(file.size>36*1024*1024)throw Error('Comparison file too large')
 const sum=await crypto.subtle.digest('SHA-256',run.files['manifest.json'].buffer)
 const digest=Array.from(new Uint8Array(sum),n=>n.toString(16).padStart(2,'0')).join('')
 const result=parseComparison(run.meta,JSON.parse(await file.text()),digest)
 run.comparison=result
 run.choiceEngine='reference'
}
function asImage(blob){
 if(!blob||blob.size>2**21)throw Error('Unexpected image')
 return new Promise((resolve,reject)=>{
  const reader=new FileReader()
  reader.onload=()=>resolve(reader.result)
  reader.onerror=()=>reject(Error('Failed to read camera'))
  reader.readAsDataURL(blob)
 })
}
function commandRow(run,index){
 const source=run.sample(index,'CAM_F0')
 if(source<0||run.meta.rig.some(c=>run.sample(index,c.name)!==source))return -1
 return source
}
async function request(run,index,engine){
 const f=run.get(index),e=f.ego
 const cameras=await Promise.all(run.meta.rig.map(async c=>({...c,jpeg:await asImage(run.imageBlob(index,c.name))})))
 if(![e.v,e.acc,e.yaw].every(Number.isFinite))throw Error('Missing ego motion')
 const data={protocol:'tani.observation/1',tick:f.tick,t_us:f.t_us,ego:{vx:e.v,vy:0,ax:e.acc,ay:-e.yaw*e.v,yaw_rate:-e.yaw,...(e.junctionsOnly?{tire_steering_angle:-e.steer}:{}),...(isAudi(e.model)?{wheelbase_m:wheelbase(e)}:{})},
  navigation:{command:f.nav?.command??'unknown'},cameras}
 if(e.junctionsOnly)data.comparisonTracker=since(run.meta,56)?'arc-ddc-v2':'arc-ddc-v1'
 const res=await fetch('http://127.0.0.1:8787/commands'+(engine==='trt-fp16'?'/trt-fp16':''),{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify(data),signal:AbortSignal.timeout(20000),credentials:'omit',redirect:'error'})
 if(!res.ok)throw Error(res.status===409?(engine==='trt-fp16'?'TensorRT unavailable on the active bridge':'Start the reference C1 bridge'):'Command request rejected')
 const row=verifyTracker(f,checkTriple(await res.json(),f.tick,engine))
 if(row.plans.some(p=>p.plan.tracker!==data.comparisonTracker))throw Error('Restart REFe to compare this recording')
 return row
}

// The dataset uses the axle as origin. The camera profile is measured
// from the body centre, half a wheelbase ahead of the rear axle.
export function roadProjection(c,points,rear=1.4){
 const project=cameraTransform({x:0,z:0,h:0},c),[H,V]=sourceBounds(c)
 return points.map(([forward,left])=>{
  const p=project(-left,.045,rear-forward)
  if(p[2]<=.5)return null
  if(c.distortion?.k1&&(Math.abs(p[0])>p[2]*H||Math.abs(p[1])>p[2]*V))return null
  return pixel(c,p)
 })
}
export function driven(run,i){
 const rear=rearOffset({model:run.meta?.variants?.ego})
 const a=run.rows[i],c=Math.cos(a.h),s=Math.sin(a.h),points=[]
 for(let j=i+1;j<run.rows.length&&run.rows[j].tick<=a.tick+240;j++){
  const b=run.rows[j]
  if((b.tick-a.tick)%12)continue
  const dx=b.x-rear*Math.sin(b.h)-a.x+rear*s,dz=b.z+rear*Math.cos(b.h)-a.z-rear*c
  points.push([dx*s-dz*c,-dx*c-dz*s])
 }
 return points
}
// This test is performed after inference. World labels never enter REFe.
export function forecast(e,points,vehicle,mode='rectangle'){
 const rear=rearOffset(e)
 const c=Math.cos(e.h),s=Math.sin(e.h)
 for(let j=0;j<points.length;j++){
  const [forward,left,yaw]=points[j],h=e.h-yaw
  const x=e.x+(forward-rear)*s-left*c+rear*Math.sin(h)
  const z=e.z-(forward-rear)*c-left*s-rear*Math.cos(h)
  if(Math.max(Math.abs(x),Math.abs(z-zc))>38)continue
  // Use waypoint curvature as a steering estimate. The future physical
  // wheel angle is unknown, and the 5 Hz samples can skip contacts.
  const prior=points[j-1]??[0,0,0]
  const distance=Math.hypot(forward-prior[0],left-prior[1])
  const diff=prior[2]-yaw
  const steer=distance<.04?e.steer??0:Math.min(.57,Math.max(-.57,Math.atan(2*rear*Math.atan2(Math.sin(diff),Math.cos(diff))/distance)))
  const event=mode==='profile'?curbHit({x,z,h,model:e.model},steer)?.event:bounds({x,z,h},vehicle)
  if(event==='Splitter island'||event==='Island')return {index:j,seconds:(j+1)*.2,event,x,z,h}
 }
 return null
}
export function separation(plans,idx=19){
 const ends=plans.map(p=>p.plan.trajectory[idx])
 return Math.max(...ends.flatMap(([x,y])=>ends.map(([u,v])=>Math.hypot(u-x,v-y))))
}
function lines(g,points,color,w,pattern=[],offset=0){
 if(points.length<1)return
 g.beginPath()
 let pen=false
 for(const p of points){
  if(!p){pen=false;continue}
  if(!pen)g.moveTo(p[0],p[1])
  else g.lineTo(p[0],p[1])
  pen=true
 }
 g.lineCap='round';g.lineJoin='round'
 g.strokeStyle='#061421b8';g.lineWidth=w+2.8;g.setLineDash(pattern);g.stroke()
 g.strokeStyle=color;g.lineWidth=w;g.stroke();g.setLineDash([])
 for(let j=4+offset;j<points.length;j+=5){
  const pt=points[j]
  if(!pt)continue
  g.fillStyle=color;g.beginPath();g.arc(pt[0],pt[1],j===19+offset?w*1.7:w,0,Math.PI*2);g.fill()
  g.strokeStyle='#091824';g.lineWidth=1;g.stroke()
 }
}
function planChart(canvas,plans,actual,active){
 const g=canvas.getContext('2d')
 g.setTransform(2,0,0,2,0,0)
 const w=308,h=202,cx=154,base=174
 g.fillStyle='#0b1319';g.fillRect(0,0,w,h)
 const paths=plans.map(p=>p.plan.trajectory)
 const all=[actual,...paths].flat()
 const span=Math.max(6,Math.ceil(Math.max(0,...all.map(([x,y])=>Math.max(x,Math.abs(y)*1.39)))/5)*5)
 const scale=155/span,unit=span<=10?2:span<=25?5:span<=60?10:20
 g.lineWidth=.85;g.font='10px Segoe UI';g.fillStyle='#a5b6c2'
 for(let i=0;i*unit*scale<=base-6;i++){
  const y=base-i*unit*scale
  g.strokeStyle='#233440';g.beginPath();g.moveTo(0,y);g.lineTo(w,y);g.stroke()
  if(i)g.fillText(i*unit+' m',8,y-4)
 }
 for(let i=-Math.floor(cx/(unit*scale));i<=cx/(unit*scale);i++){
  const x=cx+i*unit*scale
  g.strokeStyle=i===0?'#546b75':'#233440';g.beginPath();g.moveTo(x,0);g.lineTo(x,h);g.stroke()
 }
 const flat=path=>[[cx,base],...path.map(([x,y])=>[cx-y*scale,base-x*scale])]
 lines(g,flat(actual),'#f2f5ff',1.6,[3,4],1)
 for(const i of [0,2,1])if(active[i])lines(g,flat(paths[i]),palette[i],2.2,i===0?[5,3]:i===2?[2,3]:[],1)
 g.fillStyle='#fff';g.beginPath();g.moveTo(cx,base-6);g.lineTo(cx+5,base+5);g.lineTo(cx,base+3);g.lineTo(cx-5,base+5);g.fill()
 g.fillStyle='#a5b6c2';g.fillText('EGO',cx+9,base+14)
}
function overlay(run,c,paths,actual){
 const canvas=$('paths')
 if(!c||!paths){canvas.hidden=true;return}
 canvas.width=c.width;canvas.height=c.height;canvas.hidden=false
 const g=canvas.getContext('2d')
 lines(g,roadProjection(c,actual,rearOffset({model:run.meta?.variants?.ego})),'#fff',1.8,[4,6])
 for(const i of [0,2,1])if(run.enabled[i])lines(g,roadProjection(c,paths[i].plan.trajectory,rearOffset({model:run.meta?.variants?.ego})),palette[i],3,i===0?[7,4]:i===2?[3,5]:[])
}
export function comparePrecision(native,mixed){
 if(!native||!mixed||native.tick!==mixed.tick||native.t_us!==mixed.t_us)return null
 let sameIndex=0,exactControls=0,maximum=0
 const changes=[]
 for(const [i,n] of native.plans.entries()){
  const m=mixed.plans[i]
  if(n.command!==m.command||n.plan.profile!=='reference'||m.plan.profile!=='trt-fp16')return null
  if(n.plan.index===m.plan.index)sameIndex++
  else changes.push(labels[i]+' '+n.plan.index+' → '+m.plan.index)
  if(['steer','brake','throttle'].every(k=>n[k]===m[k]))exactControls++
  for(const [j,[x,y]] of n.plan.trajectory.entries()){
   const q=m.plan.trajectory[j]
   maximum=Math.max(maximum,Math.hypot(x-q[0],y-q[1]))
  }
 }
 return {sameIndex,exactControls,maximum,changes}
}
const comparisons=(run,engine)=>engine==='trt-fp16'?run.trtComparison:run.comparison
export function showChoices(run){
 const section=$('choices'),canvas=$('paths')
 canvas.hidden=true
 if(!section||$('panel').hidden||section.owner!==run)return
 const mixed=run.choiceEngine==='trt-fp16',active=comparisons(run,run.choiceEngine)
 const i=commandRow(run,run.index),tick=run.rows[i]?.tick,r=active?.get(tick),stamp=i>=0&&run.get(i)
 const select=$('choiceEngine'),diff=$('precisionDelta')
 select.value=run.choiceEngine
 select.disabled=run.pendingChoice!=null
 $('loadChoice').disabled=!run.files||run.pendingChoice!=null||mixed
 const d=comparePrecision(run.comparison?.get(tick),run.trtComparison?.get(tick))
 diff.hidden=!d
 diff.textContent=d?'FP32 → FP16   ·   '+d.sameIndex+'/3 proposals match   ·   '+d.exactControls+'/3 exact controls   ·   Max path difference '+(d.maximum*1000).toFixed(1)+' mm'+(d.changes.length?'   ·   '+d.changes.join('   ·   '):''):''
 const time=i<0?'—':(run.rows[i].time-run.rows[0].time).toFixed(3)+' s'
 $('choiceTick').textContent=time+(stamp?'  ·  Recorded command '+(stamp.nav?.command??'unknown'):'')
 if($('choiceOrigin')){
  const states={received:'Answered',busy:'Skipped while busy',pendingAtStop:'Pending at stop',failedOrCancelled:'Failed or canceled'}
  $('choiceOrigin').textContent='Offline comparison   /   Live shadow · '+(states[stamp?.request]||'—')
 }
 $('choiceBody').hidden=!r
 $('compare').textContent=run.pendingChoice!=null?'Evaluating…':r?'Run again':'Run this frame'
 $('compare').disabled=i<0||run.pendingChoice!=null
 const error=run.errorChoice?.tick===tick&&run.errorChoice.engine===run.choiceEngine?run.errorChoice.message:''
 $('choiceStatus').textContent=error?error+(r?' · Earlier result shown.':''):(r?
  (mixed?'TensorRT FP16':'Native FP32')+'   ·   3 commands   ·   '+Math.round(r.elapsed_ms)+' ms   ·   '+active.size+(active.size===1?' frame':' frames'):
  i<0?'Select a synchronized image.':mixed?'Start REFe on this PC. FP16 can change the selected plan.':'Start REFe or import native FP32 results.')
 if(!r)return
 const actual=driven(run,i)
 const danger=since(run.meta,8)&&stamp?
    r.plans.map(p=>forecast(stamp.ego,p.plan.trajectory,run.meta.boxes?.[run.meta.variants?.ego??'concept'],run.meta.config?.curbMode)):[]
 const message=danger.map((risk,i)=>risk?labels[i]+' '+(risk.event==='Island'?'center':'splitter')+' '+risk.seconds.toFixed(1)+' s':null).filter(Boolean)
 $('choiceAlert').hidden=!message.length
 $('choiceAlert').textContent='Possible island contact  ·  '+message.join('  /  ')
 planChart($('choiceChart'),r.plans,actual,run.enabled)
 for(const [k,p] of r.plans.entries()){
  const button=$('choice'+k)
  button.setAttribute('aria-pressed',run.enabled[k])
  const cells=button.querySelectorAll('span')
  cells[1].textContent=p.plan.predicted_score.toFixed(3)
  cells[2].textContent=(p.steer*100).toFixed(1)+'%'
  const [x,y]=p.plan.trajectory[19]
  cells[3].textContent=y.toFixed(1)+' m'
  button.title='Proposal '+p.plan.index+' · Forward '+x.toFixed(2)+' m · Brake '+(p.brake*100).toFixed(0)+'% · Throttle '+(p.throttle*100).toFixed(0)+'%'
 }
 for(const s of [1,4])$('choiceDiff'+s).textContent=separation(r.plans,s*5-1).toFixed(2)+' m'
 if(run.channel&&run.image===i)overlay(run,run.meta.rig.find(c=>c.name===run.channel),r.plans,actual)
}


export function choices(run,host,{jump,again,live,notify}){
 run.enabled??=[true,true,true]
 run.comparison??=new Map()
 run.trtComparison??=new Map()
 run.choiceEngine??='reference'
 run.errorChoice=''
 const buttons=labels.map((t,i)=>'<button class="proposal" id="choice'+i+'" style="--key:'+palette[i]+'"><span>'+t+'</span><span></span><span></span><span></span></button>').join('')
 host.innerHTML='<section id="choices"><div id="sampleDetails"><div class="summary" id="choiceTick"></div><div class="split"><button id="choiceBack">‹ Analysis</button><button id="choicePrev">‹ Frame</button><button id="choiceNext">Frame ›</button></div></div>'+
 '<label class="field"><span>Replay engine</span><select id="choiceEngine"><option value="reference">Native FP32</option><option value="trt-fp16">TensorRT FP16</option></select></label><p id="precisionDelta" hidden style="color:#f7ce8c"></p>'+
 '<div id="choiceBody" hidden><div id="choiceAlert" hidden></div><canvas width="616" height="404" id="choiceChart"></canvas><div class="proposal"><span>Command</span><span>Score</span><span>Steer</span><span>Left at 4 s</span></div>'+buttons+
 '<div class="metrics"><div class="metric">1 s spread<strong id="choiceDiff1"></strong></div><div class="metric">4 s spread<strong id="choiceDiff4"></strong></div></div></div>'+
 '<div class="split"><button id="compare">Run this frame</button><button id="loadChoice">Import results</button></div><input hidden type="file" id="choiceFile" accept=".json"><div id="choiceStatus"></div>'+
 '<p>Run both engines on this frame to compare proposals, controls and paths. FP16 can change driving decisions. This selection only affects Replay. REFe uses the same four images and motion for each command. Dots mark seconds. White shows the recorded rear-axle path where available. Spread is the largest distance between predicted positions at that time. Steering uses the original tracker. Positive values turn right. Select a row to hide its line.</p></section>'
 const section=$('choices')
 if(run.meta.mode==='Manual + shadow'){
  const note=document.createElement('div')
  note.id='choiceOrigin';note.style.cssText='font-size:12px;color:#75e5c9;margin:-8px 0 9px'
  $('choiceTick').after(note)
 }
 section.owner=run
 $('choiceEngine').onchange=e=>{
  run.choiceEngine=e.target.value
  run.errorChoice=''
  showChoices(run)
 }
 $('choiceBack').onclick=again
 for(const [id,d] of [['choicePrev',-1],['choiceNext',1]]){
  $(id).onclick=()=>{
   const i=commandRow(run,run.index)
   for(let j=(i<0?run.index:i)+d;j>=0&&j<run.rows.length;j+=d){
    if(commandRow(run,j)===j)return jump(j)
   }
  }
 }
 for(let i=0;i<3;i++)$('choice'+i).onclick=()=>{run.enabled[i]=!run.enabled[i];showChoices(run)}
 $('compare').onclick=async()=>{
  const i=commandRow(run,run.index)
  if(i<0||run.pendingChoice!=null)return
  run.pendingChoice=run.rows[i].tick;run.errorChoice='';showChoices(run)
  try{
   const engine=run.choiceEngine
   const result=await request(run,i,engine)
   if(live())comparisons(run,engine).set(result.tick,result)
  }catch(err){
   run.errorChoice={tick:run.pendingChoice,engine:run.choiceEngine,message:err.name==='TypeError'?'Start the local REFe bridge, then retry.':err.message}
  }finally{
   run.pendingChoice=null
   if(live())showChoices(run)
  }
 }
 $('loadChoice').disabled=!run.files
 $('loadChoice').onclick=()=>$('choiceFile').click()
 $('choiceFile').onchange=async e=>{
  const file=e.target.files[0];e.target.value=''
  if(!file||run.choiceEngine!=='reference'||run.pendingChoice!=null)return
  run.pendingChoice=-1
  showChoices(run)
  try{
   await readComparison(run,file)
   if(live()){run.errorChoice='';showChoices(run);notify('Loaded '+run.comparison.size+' command comparisons')}
  }catch(err){if(live())notify(err.message)}
  finally{run.pendingChoice=null;if(live())showChoices(run)}
 }
 showChoices(run)
}
