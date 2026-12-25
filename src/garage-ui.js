import {tasks,planGarage,pathFor,rampOrigin,H,Z} from './garage.js'
import {egoSize} from './catalog.js'

const $=id=>document.getElementById(id)
let cached
export function paintGarage(c,w,h,s,center,zoom,labels=true){
 const p=s.ego.parking
 if(cached?.index!==p.index||cached.lanes!==(p.lanes??0))cached=planGarage(p.index,p.lanes??0)
 c.save()
 c.fillStyle='#101c23';c.fillRect(0,0,w,h)
 c.translate(w*.5,h*.5);c.scale(zoom,zoom)
 c.translate(-center.x,-center.z)
 const rect=(a,color,border)=>{
  c.save();c.translate(a.x,a.z);c.rotate(a.h)
  c.fillStyle=color;c.fillRect(-a.w/2,-a.l/2,a.w,a.l)
  if(border){c.strokeStyle=border;c.lineWidth=1.6/zoom;c.strokeRect(-a.w/2,-a.l/2,a.w,a.l)}
  c.restore()
 }
 rect({x:-1,z:Z,h:0,w:44,l:50},'#20323b')
 const level=p.level-1
 for(const a of cached.barriers)if(a.level===level)rect(a,'#607483')
 for(const a of cached.bays)if(a.level===level)rect(a,a.target?'#68502c':'#233c44',a.target?'#fac077':'#3e5a62')
 const g=cached.goal
 if(tasks[p.index].ramp)rect(g,'#68502c','#fac077')
 for(const a of [...s.cars,...s.people])if(a.level===level)rect(a,a.kind==='person'?'#ff8574':'#758c9c')
 const [W,,L]=egoSize(s.ego)
 rect({...s.ego,w:W,l:L},'#34c5ab','#96ffe6')
 c.save();c.translate(s.ego.x,s.ego.z);c.rotate(s.ego.h)
 c.beginPath();c.moveTo(0,-1.7);c.lineTo(.64,-.21);c.lineTo(0,-.55);c.lineTo(-.64,-.21);c.fillStyle='#f0ffff';c.fill()
 c.restore()
 if(labels){
  c.font='600 '+Math.max(.5,12/zoom)+'px Segoe UI';c.textAlign='center'
  c.fillStyle='#9dc4d3'
  for(const a of cached.bays)if(a.level===level&&!a.target)c.fillText(a.id,a.x,a.z)
  c.fillStyle='#ffcb84';c.fillText(g.id,g.x,g.z)
  c.fillStyle='#b9ccdb';c.fillText('RAMP',15.4,Z);c.fillText('LIFTS',-20.6,Z)
 }
 c.restore()
}
// The ramp fits across the wide centre display, with travel to the right.
// In the aisles, use a north-up detail view centred between car and bay.
export function paintParkingDisplay(c,s){
 const e=s.ego,p=e.parking,ramp=tasks[p.index].ramp
 if(cached?.index!==p.index||cached.lanes!==(p.lanes??0))cached=planGarage(p.index,p.lanes??0)
 const goal=cached.goal
 c.save()
 c.beginPath();c.rect(0,0,529,304);c.clip()
 if(ramp){
  c.translate(264.5,152);c.rotate(Math.sign(ramp)*Math.PI/2);c.translate(-152,-264.5)
  paintGarage(c,304,529,s,{x:9.5,z:Z},9.9,false)
 }else{
  const x=(e.x+goal.x)/2,z=(e.z+goal.z)/2
  paintGarage(c,529,304,s,{x,z},Math.min(22,430/(10+Math.abs(e.x-goal.x)),250/(7+Math.abs(e.z-goal.z))),false)
 }
 c.restore()
}
export function parkingHud(s,rampPhysics){
 const p=s.ego.parking,card=$('parkReadout')
 card.hidden=!p
 if(!p)return
 const compact=v=>v==null?'—':Math.abs(v)<1?Math.round(v*100)+' cm':v.toFixed(2)+' m'
 const el=$('mini')
 paintGarage(el.getContext('2d'),el.width,el.height,s,s.ego,11,false)
 card.firstElementChild.textContent='P'+p.level+'   /   '+(p.parked?'Target reached':p.bay)
 const percent=Math.tan(p.grade)*100
 const rollback=s.ego.v*s.ego.gear<-.01
 card.children[1].textContent=tasks[p.index].ramp?
  (rampPhysics?'Grade  ':'Reference  ')+(percent>.05?'+':'')+(Math.abs(percent)<.05?'0.0':percent.toFixed(1))+'%    ·    '+(rollback?'Rolling back':compact(p.distance)+' left'):
  'Offset  '+compact(p.offset)+'    ·    '+p.angle.toFixed(1)+'°'
 card.children[2].textContent='Clearance  '+compact(p.clearance)+'    ·    '+s.contacts+' contacts'
 card.classList.toggle('alert',p.clearance<.16||s.contacts>0||rollback)
}
export function garagePanel({sim,go}){
 const dlg=document.createElement('dialog')
 dlg.id='parkDialog'
 dlg.innerHTML=`<div class="parkTitle"><strong>Tanit Garage</strong><button aria-label="Close garage" id="parkClose">×</button></div>
 <div class="parkInner"><div class="parkTasks"></div>
 <div class="parkDetail"><canvas width="820" height="660"></canvas><div id="parkSummary"></div>
 <label>Driver<select id="parkDriver"><option value="1">Parking pilot</option><option value="0">Manual</option><option value="2">Manual + shadow</option><option value="4">External · sync</option><option value="3">External · live</option></select></label>
 <label class="parkGrade">Ramp physics<select id="parkGrade"><option value="1">Gravity &amp; rollback</option><option value="0">Reference · level forces</option></select></label>
 <label class="parkGrade" id="parkLaunch">Starting point<select id="parkOrigin"><option value="0">Approach</option><option value="13">On the slope</option><option value="32">Exit transition</option></select></label>
 <label class="parkGrade" id="parkSpeed">Pilot pace<select id="rampPace"><option value="0">Standard</option><option value="7">Smooth · 7 km/h</option><option value="8">Smooth · 8 km/h</option><option value="9">Smooth · 9 km/h</option><option value="10">Smooth · 10 km/h</option></select></label>
 <div id="parkNote"></div>
 <div class="parkActions"><button id="parkStart">Start scenario</button><button id="parkRec">Start & record</button></div></div></div>`
 document.body.append(dlg)
 const cv=dlg.querySelector('canvas'),shelf=dlg.querySelector('.parkTasks'),driver=$('parkDriver')
 const grade=$('parkGrade'),origin=$('parkOrigin'),pace=$('rampPace')
 pace.value=String(sim.cfg?.rampPaceKmh??0)
 if([13,32].includes(sim.cfg?.rampStart))origin.value=String(sim.cfg.rampStart)
 grade.value=sim.cfg?.rampPhysics===false?'0':'1'
 const end=()=>dlg.close()
 $('parkClose').onclick=end
 dlg.onclose=()=>dlg.remove()
 let idx=sim.ego.parking?.index??0
 function choose(i){
  idx=i
  note()
  const layout=planGarage(i),goal=layout.goal,t=tasks[i]
  for(const b of shelf.querySelectorAll('button'))b.classList.toggle('active',+b.dataset.index===idx)
  $('parkLaunch').hidden=!t.ramp
  const start=rampOrigin(layout,pathFor(layout,sim.ego).start,t.ramp?+origin.value:0)
  paintGarage(cv.getContext('2d'),820,660,{...layout,ego:{...sim.ego,...start,parking:{level:Math.round(start.parking.y/H)+1,index:i}}}, {x:-1,z:Z},12.3)
  $('parkSummary').textContent='P'+(t.level+1)+'   /   '+goal.id+'   ·   '+(t.ramp?'28 m ramp   ·   '+H+' m rise':goal.w.toFixed(2)+' × '+goal.l.toFixed(2)+' m')
 }
 function note(){
  const auto=tasks[idx].ramp&&grade.value==='1'&&driver.value==='1'
  $('parkSpeed').hidden=!auto
  if(auto){
   $('parkNote').textContent=pace.value==='0'?'The parking pilot uses the ramp geometry and compensates for the slope.':'The scripted pilot eases into acceleration and braking at 60 Hz. The selected speed is a ceiling.'
   return
  }
  $('parkNote').textContent=['Use X to change gear at rest. Press G to inspect the floor plan.','The built-in pilot follows a planned manoeuvre. It has access to the bay geometry.','You drive. The external model receives observations.','Live bridge on port 8787. Use a stack that understands the parking goal and reverse gear.','Wait for the external stack each cycle. Parking requires a goal-aware stack with gear control.'][+driver.value]+(tasks[idx].ramp&&grade.value==='1'?' On the slope, hold the brake to prevent rolling.':'')
 }
 for(let floor=0;floor<4;floor++){
  const h=document.createElement('p');h.textContent=['P1   /   Arrival','P2   /   Precision','P3   /   Parallel','Connecting ramps'][floor];shelf.append(h)
  tasks.forEach((job,i)=>{
   if((job.ramp?3:job.level)!==floor)return
   const b=document.createElement('button');b.textContent=job.name;b.dataset.index=i;b.onclick=()=>choose(i)
   shelf.append(b)
  })
 }
 origin.onchange=()=>choose(idx)
 pace.onchange=grade.onchange=driver.onchange=note
 for(const id of ['parkStart','parkRec'])$(id).onclick=()=>{end();go(idx,+driver.value,id==='parkRec',grade.value==='1',tasks[idx].ramp?+origin.value:0,$('parkSpeed').hidden?0:+pace.value)}
 choose(idx);note();dlg.showModal()
}
