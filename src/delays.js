import {shadowStats} from './manual.js'
const $=id=>document.getElementById(id)
const num=(n,suffix='',digits=2)=>Number.isFinite(n)?n.toFixed(digits)+suffix:'—'
const pct=n=>Number.isFinite(n)?Math.round(n*100)+'%':'—'
export function atTick(rows,t){
 let lo=0,hi=rows.length
 while(lo<hi){
  const mid=(lo+hi)>>1
  if(rows[mid].tick<t)lo=mid+1
  else hi=mid
 }
 return lo
}
export function delayWindows(rows){
 const items=[]
 for(const [index,r] of rows.entries()){
  if(!Number.isSafeInteger(r.arrived)||r.arrived<r.tick||r.request!=='received'||!Number.isFinite(r.latency))continue
  const stop=atTick(rows,r.arrived),b=rows[stop],prior=rows[stop-1]
  // Show the first recorded state at or after delivery. Use the actual
  // 60 Hz driver request at delivery where it is present in that state.
  const source=r.actions?.at(-1)
  const arrived=b?.actions?.find(o=>o.tick===r.arrived)
  let distance=null
  if(b){
   const t=prior?(r.arrived-prior.tick)/(b.tick-prior.tick):1
   distance=b.meters-(1-t)*(b.meters-(prior?.meters??b.meters))-r.meters
  }
  items.push({index,stop:b?stop:null,distance,r,source,arrived})
 }
 return items
}
function draw(panel,run){
 const {items,active}=panel
 const rows=run.rows,first=rows[0].tick,end=rows.at(-1).tick
 const X=t=>9+289*(t-first)/Math.max(1,end-first)
 const g=$('delayPlot').getContext('2d')
 g.setTransform(2,0,0,2,0,0);g.fillStyle='#0c161d';g.fillRect(0,0,308,116)
 g.font='11px Segoe UI';g.textAlign='left';g.fillStyle='#becdd5';g.fillText('Captured → received',9,16)
 g.fillText('Driver speed',9,78)
 g.textAlign='right';g.fillText(num((end-first)/60,' s'),298,16)
 for(const [i,{r}] of items.entries()){
  const x=X(r.tick),q=X(Math.min(end,r.arrived))
  g.fillStyle=i===active?'#64f0d1':'#4a6672'
  g.fillRect(x,26,Math.max(1,q-x-1),12)
  g.fillStyle=i===active?'#eefefa':'#7a8d98'
  g.fillRect(x,24,1.3,16)
  if(r.arrived<=end){g.fillStyle='#efac72';g.fillRect(q-1,24,2,16)}
 }
 const scale=22/Math.max(run.summary.peak,1)
 g.textAlign='right';g.fillStyle='#becdd5'
 g.fillText(num(3.6*run.summary.peak,' km/h',1),298,78)
 g.beginPath();g.strokeStyle='#6bcefc';g.lineWidth=1.6
 for(const r of rows)g.lineTo(X(r.tick),107-Math.abs(r.v)*scale)
 g.stroke()
 g.fillStyle='#edf6ff';g.fillRect(X(rows[run.index].tick),21,1,87)
 g.font='10px Segoe UI';g.textAlign='left'
 const a=items[active]
 g.fillStyle='#62f1d0';g.fillText('Image '+num((a.r.tick-first)/60,' s'),9,54)
 g.textAlign='right';g.fillStyle='#efac72';g.fillText('Reply '+num((a.r.arrived-first)/60,' s'),298,54)
}
export function replayPrediction(run){
 const panel=$('delayUI'),f=run.current
 if(panel?.run===run&&!$('panel').hidden){
  const tick=panel.items[panel.active]?.r.tick
  if(tick!==f.tick||tick!==f.prediction?.tick)return null
 }
 return f.prediction
}
export function delayCursor(run){
 const panel=$('delayUI')
 if(!panel||panel.run!==run||$('panel').hidden)return
 const {items}=panel
 if(run.index!==panel.pin){
  panel.pin=null
  const k=items.findLastIndex(o=>o.index<=run.index)
  panel.active=Math.max(0,k)
 }
 const item=items[panel.active],r=item.r
 draw(panel,run)
 $('replyLabel').textContent='Reply '+(panel.active+1)+' / '+items.length
 $('replyPrev').disabled=panel.active===0;$('replyNext').disabled=panel.active===items.length-1
 $('showCapture').textContent='Image · '+r.tick
 $('showResponse').textContent=item.stop==null?'Outside clip':'Reply · '+r.arrived
 $('showResponse').disabled=item.stop==null
 $('replyLatency').textContent=num(r.latency,' ms',0)
 $('replyDist').textContent=num(item.distance,' m')
 const values=[item.source?[item.source.steer,item.source.throttle,item.source.brake]:[],
  [r.replySteer,r.replyThrottle,r.replyBrake],item.arrived?[item.arrived.steer,item.arrived.throttle,item.arrived.brake]:[]]
 for(const [j,row] of values.entries())for(let k=0;k<3;k++){
  const el=$('delay'+j+k)
  el.textContent=pct(row[k])
  const width=Number.isFinite(row[k])?Math.round(100*Math.min(1,Math.abs(row[k]))):0
  el.style.backgroundSize=width+'% 2px'
 }
 const stamp=run.rows[run.index].tick
 const suffix=item.stop===run.index&&run.rows[item.stop].tick!==r.arrived?' Reply state shown at tick '+run.rows[item.stop].tick+'.':''
 $('delayNow').textContent='Viewing tick '+stamp+'. '+(stamp<r.tick?'Image not yet captured.':stamp<r.arrived?'Retrospective proposal. Reply pending.':'Reply available.')+suffix
}
export function delayPanel(run,host,jump,back){
 const items=delayWindows(run.rows)
 if(!items.length)return back()
 const stats=shadowStats(run.rows)
 const grid=['Driver at image','REFe proposal','Driver at reply'].map((name,i)=>'<div>'+name+'</div>'+[0,1,2].map(j=>'<b id="delay'+i+j+'"></b>').join('')).join('')
 host.innerHTML='<section id="delayUI"><div class="summary"></div>'+
 '<canvas width="616" height="232" id="delayPlot" aria-label="Shadow inference intervals and driver speed"></canvas>'+
 '<div class="split"><button id="replyPrev">‹ Prev</button><strong id="replyLabel"></strong><button id="replyNext">Next ›</button></div>'+
 '<div class="metrics"><div class="metric">Wall latency<strong id="replyLatency"></strong></div><div class="metric">Travel during wait<strong id="replyDist"></strong></div></div>'+
 '<div id="driverPairs"><div>Source</div><div>Steer</div><div>Gas</div><div>Brake</div>'+grid+'</div>'+
 '<div class="split"><button id="showCapture"></button><button id="showResponse"></button></div>'+
 '<div id="delayNow"></div><button id="delayExit" class="secondary">‹ Run analysis</button>'+
 '<p>REFe observed the drive. Only the driver actuated the vehicle. Steering is normalized with positive values to the right. Distance uses interpolated odometer readings. Reply jumps use the first recorded state at or after receipt. The controls use the exact tick where available.</p></section>'
 const panel=$('delayUI')
 panel.run=run;panel.items=items;panel.pin=null
 panel.querySelector('.summary').textContent=stats.received+' of '+stats.opportunities+' sets answered · '+stats.busy+' skipped while busy'
 function select(i,reply=false){
  if(i<0||i>=items.length)return
  const pos=reply?items[i].stop:items[i].index
  if(pos===null)return
  panel.pin=pos;panel.active=i
  jump(pos)
 }
 $('showCapture').onclick=()=>select(panel.active)
 $('showResponse').onclick=()=>select(panel.active,true)
 $('replyPrev').onclick=()=>select(panel.active-1)
 $('replyNext').onclick=()=>select(panel.active+1)
 $('delayPlot').onclick=e=>{
  const box=e.currentTarget.getBoundingClientRect()
  const t=(308*(e.clientX-box.left)/box.width-9)/289
  const tick=run.rows[0].tick+t*(run.rows.at(-1).tick-run.rows[0].tick)
  select(Math.max(0,items.findLastIndex(a=>a.r.tick<=tick)))
 }
 $('delayExit').onclick=back
 delayCursor(run)
}
