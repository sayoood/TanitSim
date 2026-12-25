// IMU + GPS in the Sensors panel: switch, live display, log, CSV, recording rows. Off by default. No three.
// studio.js creates it once and calls tick() after every simulation step.
import {createIns,imuGradeNames,gnssGradeNames,gnssGrades,insRecord,insCsv,insConvention,originFor,insReplayRow,insReplayText} from './ins.js'
const LOG=36000 // ten minutes at 60 Hz
export function insTools(ctx){
 const state={enabled:false,noise:true,imuGrade:'automotive',gnssGrade:'automotive',hz:10,seed:null}
 let ins=null,owner=null,sig='',log=[],pending=[],last=null,fix=null,costMs=0,costN=0
 const make=sim=>{
  sig=[state.noise,state.imuGrade,state.gnssGrade,state.hz,state.seed].join()
  owner=sim;log=[];pending=[];fix=null
  ins=createIns(sim,{noise:state.noise,seed:state.seed??sim.cfg?.seed??1,imu:{grade:state.imuGrade},gnss:{grade:state.gnssGrade,hz:state.hz}})
 }
 function tick(sim,recording){
  if(!state.enabled||ctx.replay)return
  const t0=performance.now()
  if(!ins||owner!==sim||sig!==[state.noise,state.imuGrade,state.gnssGrade,state.hz,state.seed].join())make(sim)
  const s=ins.sample(sim)
  last=s;if(s.gnss)fix={g:s.gnss,at:sim.tick};else if(s.truth.gnss?.outage)fix=null;log.push(s);if(log.length>LOG)log.splice(0,log.length-LOG)
  costMs+=performance.now()-t0;costN++
  if(recording?.meta.ins){
   pending.push(insRecord(s))
   const f=recording.meta.frames.at(-1)
   if(f&&f.tick===sim.tick){f.ins=pending;recording.overhead+=JSON.stringify(pending).length;pending=[]}
  }else pending.length=0
 }
 // goes into the recording manifest
 const manifest=()=>state.enabled&&ctx.sim?{ins:{convention:insConvention,rate_hz:60,gnss_hz:state.hz,noise:state.noise,seed:state.seed??ctx.sim.cfg?.seed??1,imuGrade:state.imuGrade,gnssGrade:state.gnssGrade,
  origin:originFor(ctx.sim),imuMount:ins?.mount,antenna:ins?.antenna}}:null
 const fmt=(a,n=2)=>a.map(x=>x.toFixed(n).padStart(7)).join(' ')
 function live(el){
  const s=last,g=s?.gnss??fix?.g
  if(!s){el.textContent=state.enabled?'Waiting for the first step':'Off';return}
  const gg=g?'fix '+g.lat.toFixed(7)+', '+g.lon.toFixed(7)+' · '+g.alt.toFixed(1)+' m · ±'+Math.sqrt(g.cov[0]).toFixed(2)+' m · '+g.sats+' satellites · '+g.mode:(s.truth.gnss?.outage?'No fix · '+s.truth.gnss.reason:'Waiting for the first fix')
  el.textContent='accel  '+fmt(s.imu.accel)+' m/s²\nturn   '+fmt(s.imu.gyro.map(x=>x*180/Math.PI),1)+' °/s\n'+gg+'\nsky view '+(s.truth.sky*100).toFixed(0)+' % · '+s.truth.env+(s.truth.contact?' · contact':'')+'\nsensor cost '+(costN?(costMs/costN*1000).toFixed(0):'0')+' µs per step'
 }
 function panel({add,select,on,toast}){
  add('<h3>IMU + GPS</h3><p>Inertial sensor at 60 Hz and a satellite receiver at a chosen rate, from the vehicle state. Off by default.</p>')
  select('IMU + GPS',['Off','On'],state.enabled?1:0,i=>{state.enabled=!!i;if(!i){ins=null;last=null}})
  select('Errors',['Perfect values','Real error models'],state.noise?1:0,i=>{state.noise=!!i})
  select('IMU grade',imuGradeNames.map(n=>({consumer:'Consumer (phone class)',automotive:'Automotive MEMS',tactical:'Tactical MEMS'}[n])),imuGradeNames.indexOf(state.imuGrade),i=>{state.imuGrade=imuGradeNames[i]})
  select('GNSS grade',gnssGradeNames.map(n=>gnssGrades[n].name),gnssGradeNames.indexOf(state.gnssGrade),i=>{state.gnssGrade=gnssGradeNames[i]})
  select('GNSS rate',[1,5,10,20].map(x=>x+' Hz'),[1,5,10,20].indexOf(state.hz),i=>{state.hz=[1,5,10,20][i]})
  add('<pre id="insLive" style="font:12px/1.5 ui-monospace,Consolas,monospace;white-space:pre;overflow:auto;margin:8px 0"></pre><div class="split"><button id="insCsv">Save log as CSV</button></div><p>The last ten minutes are kept. Recordings made while this is on carry the rows in each frame (meta.ins).</p>')
  const el=document.getElementById('insLive');live(el)
  const timer=setInterval(()=>{if(!document.getElementById('insLive')){clearInterval(timer);return}live(document.getElementById('insLive'))},250)
  on('insCsv',()=>{
   if(!log.length)return toast('Nothing logged yet. Switch it on and drive.')
   const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([insCsv(log)],{type:'text/csv'}));a.download='imu-gps-'+(ctx.sim?.tick??0)+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
  })
 }
 // Recorded rows shown while a recording is replayed (called by studio.hud on every redraw).
 let box=null
 function replayHud(st,run=ctx.replay){
  const row=run?insReplayRow(run.meta,st?.tick):null
  if(!run?.meta?.ins){if(box)box.hidden=true;return}
  if(!box){box=document.createElement('pre');box.id='insReplay';box.className='glass';box.style.cssText='position:absolute;left:var(--pad,24px);bottom:158px;margin:0;padding:6px 10px;font:12px/1.45 ui-monospace,Consolas,monospace;white-space:pre;pointer-events:none;z-index:5';ctx.$('hud').append(box)}
  box.hidden=false;const t=insReplayText(row);if(box.textContent!==t)box.textContent=t
 }
 return {state,tick,manifest,panel,replayHud,get ins(){return ins},get log(){return log},get last(){return last}}
}
