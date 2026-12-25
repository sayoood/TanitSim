import {jpegOptions} from './sync-jpeg.js'
import {enginePicker} from './engines.js'
import {rateOptions,rateWarning} from './cadence.js'
import {zones} from './sim.js'
import {origins,destinations,contextRoads,planRoute,gymOrigins,gymZone} from './navigator.js'
import {gymContext} from './route-gym.js'
import {$,icon} from './hud.js'

export const distanceLabel=m=>m>=1000?(m/1000).toFixed(2)+' km':Math.round(m)+' m'
function preview(canvas,plan,roads){
 const c=canvas.getContext('2d')
 const pts=plan.path
 let x=Infinity,z=Infinity,x2=-Infinity,z2=-Infinity
 for(const p of pts){x=Math.min(x,p.x);z=Math.min(z,p.z);x2=Math.max(x2,p.x);z2=Math.max(z2,p.z)}
 const w=canvas.width,h=canvas.height,scale=Math.min((w-136)/Math.max(x2-x,145),(h-104)/Math.max(z2-z,105))
 const px=p=>w*.5+(p.x-(x+x2)/2)*scale,py=p=>h*.5+(p.z-(z+z2)/2)*scale
 c.fillStyle='#18232b';c.fillRect(0,0,w,h)
 c.lineJoin=c.lineCap='round'
 const draw=(pts,color,size)=>{
  c.strokeStyle=color;c.lineWidth=size;c.beginPath()
  for(const p of pts)c.lineTo(px(p),py(p))
  c.stroke()
 }
 for(let i=12;i<w;i+=37)for(let j=12;j<h;j+=37){c.fillStyle='#304049';c.fillRect(i,j,2,2)}
 for(const r of roads)draw(r,'#43525e',13)
 draw(pts,'#102b2c',19);draw(pts,'#5be7c7',9)
 const mark=(p,label,fill,dx)=>{
  const X=px(p)+dx,Y=py(p)
  c.beginPath();c.arc(X,Y,23,0,Math.PI*2);c.fillStyle=fill;c.fill()
  c.strokeStyle='#152229';c.lineWidth=5;c.stroke()
  c.font='bold 24px Segoe UI';c.textAlign='center';c.fillStyle='#142127';c.fillText(label,X,Y+8)
 }
 const a=pts[0],b=pts.at(-1),near=Math.hypot(px(a)-px(b),py(a)-py(b))<54
 mark(a,'A','#f3fbff',near?-24:0);mark(b,'B','#5be7c7',near?24:0)
 c.font='bold 20px Segoe UI';c.fillStyle='#a7bfce';c.fillText('N',w-34,40)
 const step=[5,10,20,50,100,200,500,1000].find(v=>v*scale>=65)||1000
 c.fillRect(28,h-26,step*scale,3);c.textAlign='left';c.fillText(step+' m',28,h-37)
}
export function tripPanel({panel,zone,active,mode,limit,engine,fastSync,syncTicks=6,syncJPEG='serial',go}){
 panel('Navigator',`
 <section id="routeForm">
  <div class="tripStops">
   <label><b>A</b><span>Start</span><select id="tripFrom"></select></label>
   <label><b>B</b><span>Finish</span><select id="tripTo"></select></label>
  </div>
  <canvas width="644" height="306" id="tripMap" aria-label="Planned route from A to B"></canvas>
  <div class="tripInfo"><strong id="tripLength"></strong><span id="tripVia"></span></div>
  <label class="field"><span>Driver</span><select id="tripDriver"><option value="pilot">Simulator pilot</option><option value="refe">REFe · synchronized</option></select></label>
  <div id="tripEngine" hidden><div id="tripEnginePicker"></div>
  <label class="field"><span>Sync pace</span><select id="tripPace"><option value="paced">Display steps</option><option value="immediate">Fast capture</option></select></label>
  <label class="field"><span>Sync JPEGs</span><select id="tripJPEG"></select></label>
  <label class="field"><span>Sync planner</span><select id="tripPlanner"></select></label>
  <label class="field"><span>Camera brake</span><select id="tripAssist"><option value="off">Off · REFe alone</option><option value="signal">Red lights · experimental</option></select></label>
  <label class="field" id="tripCheckField"><span>Camera startup</span><select id="tripCheck"><option value="direct">Standard</option><option value="compare">Check repeatability</option></select></label></div>
  <label class="field"><span>Record</span><select id="tripCapture"><option value="0">Off</option><option value="1024">Up to 1 GiB</option><option value="4096">Up to 4 GiB</option></select></label>
  <p id="tripExplanation"></p>
  <button class="primary" id="tripGo"></button>
 </section>`)
 const roads=contextRoads(),from=$('tripFrom'),to=$('tripTo'),driver=$('tripDriver'),cap=$('tripCapture')
 const ring=i=>gymOrigins.includes(+i)||+i===gymZone
 for(const i of origins)from.add(new Option(zones[i].name,i))
 for(const i of [...gymOrigins,gymZone])from.add(new Option(zones[i].name+' · TaniWorld Ring',i))
 from.value=active?.from??(origins.includes(zone)||ring(zone)?zone:2)
 driver.value=active?.driver??(mode===4?'refe':'pilot')
 cap.value=limit||1024
 $('tripPace').selectedIndex=+fastSync
 jpegOptions($('tripJPEG'),syncJPEG)
 rateOptions($('tripPlanner'),syncTicks)
 let choice=engine,picker
 const update=()=>{
  $('tripEngine').hidden=driver.value!=='refe'
  if(driver.value==='refe'&&!picker)picker=enginePicker($('tripEnginePicker'),engine,v=>choice=v)
  const checking=driver.value==='refe'&&$('tripJPEG').value==='serial'
  $('tripCheckField').hidden=!checking
  const plan=planRoute(+from.value,+to.value)
  $('tripLength').textContent=distanceLabel(plan.distance)
  $('tripVia').textContent=plan.spec.via.join(' · ')||'Main circuit'
  preview($('tripMap'),plan,plan.kind==='site'?gymContext(plan):roads)
  $('tripExplanation').textContent=(driver.value==='refe'?rateWarning(+$('tripPlanner').value):'The pilot follows the marked route and stops at B.')+(+cap.value?' Saves to Replay.':'')
  if(driver.value==='refe'&&$('tripAssist').value==='signal')$('tripExplanation').textContent+=' Paired red lights with a visible stop line only. May hold if green is obscured. Start recording here. Requires calibrated C1, 10 Hz, Short horizon + DDC and Near + far side.'
  if(checking&&$('tripCheck').value==='compare')$('tripExplanation').textContent+=' Checks four stationary cameras for about 2–4 seconds. If images vary, a warning appears and the drive continues.'
  $('tripGo').innerHTML=icon('play')+(+cap.value?'Drive & record':'Start drive')
 }
 const fill=(preferred=+to.value)=>{
  to.replaceChildren()
  // The hall stands in the second world. A start in the first world moves to Little Germany when it is chosen.
  if(ring(from.value))to.add(new Option('TanitRLGym · robot hall',gymZone))
  else{to.add(new Option('TanitRLGym · robot hall',gymZone));for(const i of destinations)if(i!==+from.value)to.add(new Option(zones[i].name,i))}
  const def=({0:1,1:11,2:11,6:8,9:8,8:10,10:0,3:13,4:14,5:6,7:2,13:4,14:5})[from.value]
  to.value=(destinations.includes(preferred)&&!ring(from.value)||preferred===gymZone)&&preferred!==+from.value?preferred:ring(from.value)?gymZone:def
  update()
 }
 from.onchange=()=>fill()
 to.onchange=()=>{if(+to.value===gymZone&&!ring(from.value)){from.value=gymOrigins[0];fill(gymZone);return}update()}
 driver.onchange=cap.onchange=$('tripAssist').onchange=$('tripCheck').onchange=$('tripJPEG').onchange=$('tripPlanner').onchange=update
 $('tripGo').onclick=()=>go(+from.value,+to.value,driver.value,+cap.value,choice,$('tripPace').value==='immediate',+$('tripPlanner').value,$('tripJPEG').value,!$('tripCheckField').hidden&&$('tripCheck').value==='compare',driver.value==='refe'&&$('tripAssist').value==='signal')
 fill(active?.to??(zone===12?12:undefined)??-1)
}
