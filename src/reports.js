import {driverCSV,shadowStats} from './manual.js'
import {metricsCSV,wheelCSV,passingCSV} from './analysis.js'
import {$} from './hud.js'
const num=(v,n=2,unit='')=>Number.isFinite(v)?v.toFixed(n).replace(/^-0(?=\.0+$|$)/,'0')+unit:'—'
const palette={review:'#51d8ff',slow:'#ecc27a',guard:'#ffbc68',pass:'#84bdff',yield:'#5fe1db',contact:'#ff7278',red:'#ff7278',ttc:'#ffb16a',gap:'#ffaa67',margin:'#ab9bff',braking:'#ff8792',speed:'#ffc863'}
export function positionAt(rows,time){
 let lo=0,hi=rows.length
 while(lo<hi){
  const mid=(lo+hi)>>1
  if(rows[mid].time<=time)lo=mid+1
  else hi=mid
 }
 return Math.max(0,lo-1)
}
export function chart(run){
 const graph=$('graph'),g=graph.getContext('2d')
 const {rows,summary}=run
 const {width:W,height:H}=graph,duration=summary.duration||1
 const x=r=>1+(W-3)*(r.time-rows[0].time)/duration
 if(!run.chart){
  const base=document.createElement('canvas')
  base.width=W;base.height=H
  const c=base.getContext('2d')
  c.fillStyle='#18252e';c.fillRect(0,0,W,H)
  c.fillStyle='#a0e9fc23'
  for(let i=1;i<10;i++)c.fillRect(W*i/10,0,1.3,H)
  for(const p of run.pages)if(p.first&&rows[p.first-1].part!==rows[p.first].part){
   c.fillStyle='#a9bdca7a';c.fillRect(x(rows[p.first]),0,2,H)
  }
  for(const [field,color,max] of [['v','#62f1d0',Math.max(5,summary.peak)],['brake','#ff737a',1]]){
   c.strokeStyle=color;c.lineWidth=3.2;c.beginPath()
   for(const r of rows)c.lineTo(x(r),H-4-(H-18)*Math.abs(r[field]||0)/max)
   c.stroke()
  }
  for(const e of summary.events){
   c.fillStyle=palette[e.code]
   c.fillRect(x(rows[e.start]),0,Math.max(4,x(rows[e.end])-x(rows[e.start])),8)
  }
  run.chart=base
 }
 g.drawImage(run.chart,0,0)
 g.fillStyle='white';g.fillRect(x(rows[run.index])-1,0,3,H)
}
function exportCSV(run,wheel=false,passing=false,driver=false){
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([driver?driverCSV(run.rows):passing?passingCSV(run.rows):wheel?wheelCSV(run.rows):metricsCSV(run.rows)],{type:'text/csv;charset=utf-8'}))
 a.download=(driver?'TaniWorld-driver-':passing?'TaniWorld-passing-':wheel?'TaniWorld-wheel-':'TaniWorld-')+(run.meta.session||'metrics')+(run.parts===1&&run.meta.part?'-part-'+run.meta.part:'')+'.csv'
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function metric(target,label,value){
 const row=document.createElement('div')
 row.className='metric'
 const t=document.createElement('span'),v=document.createElement('strong')
 t.textContent=label;v.textContent=value
 row.append(t,v);target.append(row)
 return v
}
export function sampleDetails(run){
 if(!run.fields||!run.fields[0].isConnected)return
 const r=run.rows[run.index]
 const actor=(d,id,unit)=>num(d,2,unit)+(Number.isFinite(id)?'  ·  #'+id:'')
 const values=[actor(r.clearance,r.nearest,' m'),actor(r.ttc,r.threat,' s'),num(r.deck!=null?r.bayGap:r.middle,2,' m'),num(r.a,2,' m/s²')]
 if(r.deck!=null)values.push('P'+r.deck,num(r.bayOffset,3,' m'),num(r.bayYaw,2,'°'),r.bayReady?'Yes':'No')
 if(run.policyVerified)values.push(String(r.decision),num(r.policyReturn,3,''))
 if(run.summary.responses){
  const p=r.activePlan!=null?run.rows[positionAt(run.rows,run.rows[0].time+r.activePlan+1e-8)]:{}
  values.push(num(r.activePlan,2,' s'),num(p.latency,0,' ms'),num(p.score,3),num(p.error1,2,' m'),num(p.error4,2,' m'))
  if(run.meta.mode==='Manual + shadow')values.push(p.arrived==null?'—':num((p.arrived-run.rows[0].tick)/60,3,' s'))
 }
 if(r.syncRoute){
  const pedals=(gas,brake,low)=>num(gas*100,2,'%')+' / '+num(brake*100,2,'%')+(low?' · Low':'')
  values.push(num(r.routeRemaining,1,' m'),num(r.routeError,2,' m'),pedals(r.throttle,r.brake,r.belowResistance),
   r.requestedThrottle==null?'—':pedals(r.requestedThrottle,r.requestedBrake,r.requestedBelowResistance))
 }
 values.forEach((value,i)=>run.fields[i].textContent=value)
 $('frameTime').textContent='Tick '+r.tick+'   /   '+num(r.time-run.rows[0].time,3,' s')
}
function value(e){
 switch(e.code){
  case 'review':return num(e.value,0,' ms')
  case 'slow':return num(e.value,2,' s')
  case 'guard':return '−'+num(e.value,2,' m/s')
  case 'pass':return Number.isFinite(e.value)?num(e.value,1,' m rear'):''
  case 'contact':return e.tick!=null&&Number.isFinite(e.value)?num(e.value,2,' m/s'):''
  case 'ttc':return num(-e.value,2,' s')
  case 'margin':return num(-e.value,2,' m')
  case 'gap':return num(-e.value,2,' m')
  case 'speed':return '+'+num(e.value,1,' km/h')
  case 'yield':return num(e.value*100,0,'% brake')
  case 'braking':return num(-e.value,1,' m/s²')
  default:return ''
 }
}
export function details(run,host,jump){
 const {summary:s,rows,parts,meta}=run
 host.innerHTML='<div class="summary"></div><div class="metrics"></div><div class="split"><button id="csv">Export CSV</button><button id="stepBack" title="Previous sample">‹ Step</button><button id="stepFwd" title="Next sample">Step ›</button></div><h3 id="frameTime"></h3><div id="sampleDetails"></div><h3 id="eventTitle"></h3><div id="events"></div>'
 host.querySelector('.summary').textContent=num(s.duration,2,' s')+'  ·  '+num(s.distance,1,' m')+'  ·  '+parts+(parts>1?' clips':' clip')+'  ·  '+meta.samples.toLocaleString()+' images'
 const box=host.querySelector('.metrics')
 metric(box,'Peak speed',num(3.6*s.peak,1,' km/h'))
 metric(box,'Contact count',s.contacts)
 metric(box,rows[0].deck!=null?'Nearest actor':'Closest pass',num(s.gap,2,' m'))
 if(rows[0].deck!=null){
  metric(box,'Min. garage clearance',num(rows.reduce((m,r)=>Math.min(m,r.bayGap),Infinity),2,' m'))
  metric(box,'Final lateral offset',num(rows.at(-1).bayOffset,3,' m'))
 }
 metric(box,'Min. projected TTC',num(s.ttc,2,' s'))
 if(s.responses){
  metric(box,'Plans received',s.responses)
  if(meta.engine==='trt-review')metric(box,'FP32 rechecks',s.events.filter(e=>e.code==='review').length)
  if(rows[0].syncRoute)metric(box,'Longest slow interval ≥ 5 s',num(s.events.reduce((v,e)=>e.code==='slow'?Math.max(v??0,e.value):v,null),2,' s'))
  metric(box,'Mean 1 s difference',num(s.error1,2,' m'))
  metric(box,'Mean 4 s difference',num(s.error4,2,' m'))
 }
 if(meta.mode==='Manual + shadow'){
  const q=shadowStats(rows)
  metric(box,'Live replies',q.received+' / '+q.opportunities)
  metric(box,'Skipped while busy',q.busy)
  metric(box,'Median latency',num(q.medianMs,0,' ms'))
  metric(box,'Within 400 ms',q.within400)
  const note=document.createElement('p')
  note.textContent='Driver in control. Plans appear at the image time in replay. During the drive they arrived later. '+q.pending+' pending at stop · '+q.failed+' failed or canceled.'
  box.after(note)
  const p=rows.reduce((best,r,i)=>Number.isFinite(r.arrived)&&(best<0||r.latency>rows[best].latency)?i:best,-1)
  if(p>=0){
   const b=document.createElement('button')
   b.id='delayJump';b.className='secondary';b.style.width='100%'
   b.textContent='Inspect longest delay · '+num(rows[p].latency,0,' ms')
   b.onclick=()=>jump(p);note.after(b)
  }
 }
 $('csv').onclick=()=>exportCSV(run)
 if(rows.some(r=>r.actions?.length)){
  const b=document.createElement('button')
  const live=run.meta.mode==='External · live'
  b.id='driverCSV';b.textContent=live?'Export applied controls · 60 Hz':'Export driver requests · 60 Hz'
  b.className='secondary';b.style.width='100%'
  b.onclick=()=>exportCSV(run,false,false,true)
  host.querySelector('.split').after(b)
  if(live){
   const actions=rows.flatMap(r=>r.actions??[])
   const used=actions.filter(a=>a.device==='refe')
   const p=document.createElement('p')
   const ages=used.map(a=>a.sensorAgeMs).sort((a,b)=>a-b)
   p.id='liveCoverage'
   p.textContent='REFe controlled '+used.length+' of '+actions.length+' ticks · '+(actions.length-used.length)+' fallback braking'+
    (used.length?' · Median age from capture '+Math.round((ages[Math.floor(ages.length/2)]+ages[Math.floor((ages.length-1)/2)])/2)+' ms':'')
   b.before(p)
  }
 }
 if(rows.some(r=>r.changes?.length)){
  const b=document.createElement('button')
  b.id='passingCSV';b.textContent='Export lane decisions'
  b.className='secondary';b.style.width='100%'
  b.onclick=()=>exportCSV(run,false,true)
  host.querySelector('.split').after(b)
 }
 if(rows.some(r=>r.wheelInputs?.length)){
  const b=document.createElement('button')
  b.id='wheelCSV';b.textContent='Export wheel inputs · 60 Hz'
  b.className='secondary';b.style.width='100%'
  b.onclick=()=>exportCSV(run,true)
  host.querySelector('.split').after(b)
 }
 $('stepBack').onclick=()=>jump(Math.max(0,run.index-1))
 $('stepFwd').onclick=()=>jump(Math.min(rows.length-1,run.index+1))
 const fields=rows[0].deck!=null?['Actor gap','Projected TTC','Garage clearance','Acceleration','Deck','Target offset','Yaw error','In target']:['Clearance','Projected TTC','Center margin','Acceleration']
 if(run.policyVerified)fields.push('Decision','Return')
 if(s.responses)fields.push('Plan source','Response','Planner score','1 s difference','4 s difference')
 if(s.responses&&meta.mode==='Manual + shadow')fields.push('Result arrived')
 if(rows[0].syncRoute)fields.push('Remaining','Route error','Applied · gas / brake','New plan · gas / brake')
 run.fields=fields.map(name=>metric($('sampleDetails'),name,'—'))
 sampleDetails(run)
 const list=$('events')
 $('eventTitle').textContent=s.events.length+' event'+(s.events.length===1?'':'s')
 if(!s.events.length)list.textContent='No thresholds crossed at the recorded samples.'
 for(const e of s.events){
  const b=document.createElement('button'),time=document.createElement('span'),title=document.createElement('span'),v=document.createElement('span')
  time.textContent=num((e.tick!=null?e.tick/60:rows[e.code==='slow'?e.start:e.index].time)-rows[0].time,2,' s')
  time.style.color=palette[e.code]
  title.textContent=e.title;v.textContent=value(e)
  if(e.code==='slow')title.textContent+=' · ends '+num(rows[e.end].time-rows[0].time,2,' s')
  if(e.code==='slow')b.title='From '+num(rows[e.start].time-rows[0].time,2,' s')+' to '+num(rows[e.end].time-rows[0].time,2,' s')+' · '+e.held+' samples stationary below rolling resistance'
  b.append(time,title,v);b.onclick=()=>jump(e.index);list.append(b)
 }
 const note=document.createElement('p')
 note.textContent=(rows[0].syncRoute?'Slow intervals last at least five seconds. Applied pedals produced this state. New plan shows the request for the next step only at decision ticks. Low marks positive throttle too weak to move from rest in the reference physics. A slow event jumps to the first stationary sample below rolling resistance, or to the start when there is none. Stops can be intentional. ':'')+'Select an event to inspect it. A contact time with a speed marks the onset and jumps to the first recorded state at or after it. A contact labelled “after sample” occurred after the last stored state and jumps back to that state. Its tick, speed and actor have separate CSV columns when available. Traffic guard events show how much speed another actor lost in a forced correction. They are separate from ego contacts. The instantaneous speed reset can produce a large acceleration reading. Those states are excluded from braking events. Actor gaps use sampled actor footprints. Garage clearance also includes static obstacles on this deck. Projected time to contact (TTC) assumes fixed headings and speeds for up to 4 s. Center margin uses the route direction. Negative values indicate a footprint beyond the center or median edge. These are review aids.'+(s.responses?' Plan source identifies the prediction stored with this state. Differences compare predicted and driven rear-axle positions. The CSV lists responses at their request ticks.':'')
 host.append(note)
}
