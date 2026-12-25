import {modules,templates,template,makeNode,rates,compileFrame,createFlow,accepts,fieldList} from './flow.js'
const key='tani.graph.v1'
const $=id=>document.getElementById('gf'+id)
const fmt=v=>typeof v==='number'?String(+v.toFixed(2)):v??'—'
function file(data,name){
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
 link.download='TaniWorld-'+name+'.json'
 link.click();setTimeout(()=>URL.revokeObjectURL(link.href),8000)
}
const choose=(arr,value)=>arr.map(k=>'<option '+(value===k?'selected':'')+'>'+k+'</option>').join('')
function drawPanel(panel,n,run){
 const msg=run.latest.get(n.id)
 if(!msg)return
 const d=msg.data
 const out=panel.querySelector('output'),cv=panel.querySelector('canvas'),ctx=cv.getContext('2d')
 const W=cv.width,H=cv.height
 if(n.type==='info'){
  out.textContent=Object.entries(d).filter(([,v])=>!Array.isArray(v)).slice(0,7).map(([k,v])=>k+'   '+fmt(v)).join('\n')
  return
 }
 ctx.clearRect(0,0,W,H)
 ctx.strokeStyle='#466174';ctx.fillStyle='#72f8d3';ctx.lineWidth=2
 if(n.type==='plot'){
  const list=run.series.get(n.id),values=list.map(e=>e.value).filter(Number.isFinite)
  const lo=Math.min(0,...values),hi=Math.max(1,...values)
  out.textContent=n.field+'   '+fmt(d[n.field])
  ctx.beginPath();ctx.strokeStyle='#5eedd1';ctx.lineWidth=3
  let active=false
  for(let i=0;i<list.length;i++){
   const v=list[i].value
   if(Number.isFinite(v)){
    ctx[active?'lineTo':'moveTo'](W-4-(list.length-1-i)*((W-8)/Math.max(24,list.length-1)),H-4-(v-lo)/(hi-lo)*(H-8));active=true
   }else active=false
  }
  ctx.stroke()
 }else{
  out.textContent=d.count+' within 45 m'
  for(const r of [30,60,90]){ctx.beginPath();ctx.arc(W/2,H*.5,r,0,Math.PI*2);ctx.stroke()}
  ctx.fillRect(W/2-3,H/2-6,6,12)
  for(const a of d.items){
   ctx.fillStyle=a.kind==='person'?'#ffbf6a':'#93adff'
   ctx.beginPath();ctx.arc(W/2+a.right*2,H/2-a.ahead*2,4,0,Math.PI*2);ctx.fill()
  }
 }
}
export function graphUI(api){
 const dlg=document.createElement('dialog'),dock=document.createElement('div')
 dlg.id='flowEditor';dock.id='flowDock'
 document.body.append(dlg,dock)
 dlg.innerHTML=`
 <div class="gfTop"><img src="public/mark.svg" width="30" alt=""><strong>Run graph</strong><span id="gfLive"></span><span class="gfSpacer"></span>
 <button id="gfStop">Disable</button><button id="gfApply">Apply</button><button id="gfRun" class="gfMint">Run</button><button id="gfExit" title="Return to Drive (Esc)">Drive ↗</button></div>
 <div class="gfMain"><section class="gfShelf"><label>Template<select id="gfPreset">${choose(templates,'Road')}<option disabled>Custom</option></select></label>
 <div id="gfShelf"></div></section>
 <div id="gfStage"><div id="gfLayer"><svg id="gfLines"></svg><div id="gfNodes"></div></div>
 <div class="gfFloating"><button id="gfMinus" aria-label="Zoom out">−</button><button id="gfFit">Fit</button><button id="gfPlus" aria-label="Zoom in">+</button></div>
 <div id="gfHint"></div></div>
 <section class="gfRight"><p>Simulation clock</p>
 <div class="gfRead"><b id="gfClock">0</b> ticks <span id="gfTime"></span></div>
 <div class="gfRow"><button id="gfOne">+1 tick</button><input id="gfSpan" type="number" aria-label="Number of ticks" min="1" max="216000" step="1" value="60"><button id="gfSteps">Advance</button></div>
 <div id="gfSchedule"></div><div id="gfInspect"></div>
 <div class="gfData"><p>Workspace</p><div class="gfRow"><button id="gfIn">Import</button><button id="gfOut">Save graph</button></div><input hidden id="gfUpload" type="file" accept=".json">
 <button id="gfTrace">Download trace</button></div></section></div>
 <div class="gfFoot"><span id="gfStatus" role="status"></span><span>60 Hz physics &nbsp; / &nbsp; latest sample</span></div>`
 let graph=template(),selected='n1',pending=null,drag=null,dirty=true,run=null,bound=null,target=null,captured=null
 let zoom=1,tx=0,ty=0,reason=''
 const pick=id=>graph.nodes.find(n=>n.id===id)
 const preset=()=>{$('Preset').value='Custom'}
 try{
  const saved=localStorage.getItem(key)
  if(saved){graph=compileFrame(JSON.parse(saved)).config;selected=graph.nodes[0].id;preset()}
 }catch{}
 const say=(text,bad=false)=>{$('Status').textContent=text;$('Status').className=bad?'bad':''}
 const layout=()=>{
  $('Layer').style.transform='translate('+tx+'px,'+ty+'px) scale('+zoom+')'
  $('Stage').style.backgroundPosition=tx+'px '+ty+'px'
  $('Stage').style.backgroundSize=(zoom*24)+'px '+(zoom*24)+'px'
 }
 function fit(){
  const xx=graph.nodes.map(n=>n.x),yy=graph.nodes.map(n=>n.y),x=Math.min(...xx),y=Math.min(...yy)
  const w=Math.max(...xx)-x+183,h=Math.max(...yy)-y+104
  const p=$('Stage')
  zoom=Math.max(.15,Math.min(1.28,(p.clientWidth-70)/w,(p.clientHeight-135)/h))
  tx=(p.clientWidth-w*zoom)/2-x*zoom;ty=(p.clientHeight-h*zoom)/2-y*zoom-8
  layout()
 }
 function scale(z,x=$('Stage').clientWidth/2,y=$('Stage').clientHeight/2){
  z=Math.max(.15,Math.min(2.4,z))
  tx=x+(tx-x)*z/zoom;ty=y+(ty-y)*z/zoom;zoom=z;layout()
 }
 const portY=(n,i)=>n.y+54+i*23
 function lines(){
  const wires=[]
  for(const n of graph.nodes)for(const [i,id] of n.inputs.entries()){
   const p=pick(id)
   if(!p)continue
   const x=p.x+180,y=portY(p,0),b=portY(n,i),a=n.x,dx=Math.max(27,(a-x)*.48)
   wires.push('<path class="'+(id===selected||n.id===selected?'gfLinked':'')+'" d="M'+x+' '+y+' C'+(x+dx)+' '+y+' '+(a-dx)+' '+b+' '+a+' '+b+'"/>')
  }
  $('Lines').innerHTML=wires.join('')
 }
 function check(){
  try{
   const {order}=compileFrame(graph)
   say(order.length+' modules ready'+(dirty?'   ·   Apply to start a new trace':'   ·   Graph applied'))
   $('Schedule').textContent=order.map(n=>modules[n.type][0]).join('  →  ')
   return true
  }catch(e){say(e.message,true);$('Schedule').textContent='Incomplete graph';return false}
 }
 function edit(){
  dirty=true;preset();pending=null;paint()
 }
 function connect(n,i,id){
  const before=n.inputs[i]
  n.inputs[i]=id
  if(id&&!accepts(n.type,i,pick(id).type)){n.inputs[i]=before;say('Choose a matching port.',true);return}
  n.field='';selected=n.id;edit()
 }
 function inspect(){
  const n=pick(selected),[label,role,inputs]=modules[n.type],list=fieldList(n,graph.nodes)
  let html='<p>Selected module</p><strong>'+label+'</strong><div class="gfHelp">'+modules[n.type][4]+'</div>'
  if(role!=='clock')html+='<label>Sample rate · Hz<select id="gfRate">'+choose(rates,n.hz)+'</select></label>'
  inputs.forEach((type,i)=>{
   html+='<label>Input · '+type+'<select id="gfInput'+i+'"><option value="">Disconnected</option>'
   for(const p of graph.nodes)if(p!==n&&accepts(n.type,i,p.type))html+='<option value="'+p.id+'" '+(n.inputs[i]===p.id?'selected':'')+'>'+modules[p.type][0]+' · '+p.id+'</option>'
   html+='</select></label>'
  })
  if(['plot','stop'].includes(n.type)&&list.length)html+='<label>Field<select id="gfField">'+choose(list,n.field)+'</select></label>'
  if(n.type==='stop')html+='<label>Comparison<select id="gfOp">'+choose(['≥','≤'],n.op)+'</select></label>'
  if(['smooth','stop'].includes(n.type))html+='<label>'+(n.type==='stop'?'Threshold':'Weight (0–1)')+'<input type="number" step="any" id="gfNumber" value="'+n.value+'"></label>'
  html+='<pre id="gfSample"></pre>'
  if(role!=='clock')html+='<button id="gfRemove">Remove module</button>'
  $('Inspect').innerHTML=html
  inputs.forEach((type,i)=>$('Input'+i).onchange=e=>connect(n,i,e.target.value||null))
  for(const [id,k,num] of [['Rate','hz',1],['Field','field'],['Op','op'],['Number','value',1]])if($(id))$(id).onchange=e=>{n[k]=num?Number(e.target.value):e.target.value;edit()}
  if($('Remove'))$('Remove').onclick=()=>{
   graph.nodes=graph.nodes.filter(p=>p!==n)
   for(const p of graph.nodes)p.inputs=p.inputs.map(id=>id===n.id?null:id)
   selected=graph.nodes[0].id;edit()
  }
 }
 function paint(){
  $('Nodes').replaceChildren()
  for(const n of graph.nodes){
   const [label,role,inputs,out]=modules[n.type],el=document.createElement('div')
   el.id='gf-'+n.id;el.className='gfNode '+role+(n.id===selected?' chosen':'')
   el.style.left=n.x+'px';el.style.top=n.y+'px'
   el.innerHTML='<div class="gfTitle"><span>'+label+'</span><small>'+n.id+'</small></div><small class="gfRate">'+n.hz+' Hz</small>'+
    inputs.map((type,i)=>'<button data-port="'+i+'" style="top:'+(44+i*23)+'px" class="gfInput '+(n.inputs[i]?'wired':'')+'" title="Receive '+type+'">'+type+'</button>').join('')+
    (out?'<button class="gfOutput '+(pending===n.id?'armed':'')+'" title="Connect '+out+'">'+out+'</button>':'')
   el.querySelectorAll('.gfInput').forEach(b=>b.onclick=()=>{
    if(pending){connect(n,+b.dataset.port,pending);return}
    selected=n.id;paint();$('Input'+b.dataset.port).focus()
   })
   if(out)el.querySelector('.gfOutput').onclick=()=>{pending=pending===n.id?null:n.id;selected=n.id;paint()}
   el.onpointerdown=e=>{
    if(e.target.closest('button'))return
    selected=n.id;pending=null
    drag={n,x:e.clientX,y:e.clientY,a:n.x,b:n.y}
    $('Stage').setPointerCapture(e.pointerId)
   }
   $('Nodes').append(el)
  }
  $('Hint').textContent=pending?'Choose an input for '+modules[pick(pending).type][0]:'Click an output, then an input. Drag to move. Scroll to zoom.'
  lines();inspect();check();refresh()
 }
 $('Stage').onwheel=e=>{
  e.preventDefault();const p=$('Stage').getBoundingClientRect()
  scale(zoom*Math.exp(-e.deltaY*.001),e.clientX-p.left,e.clientY-p.top)
 }
 $('Stage').onpointerdown=e=>{
  if(drag||e.target.closest('button,.gfNode'))return
  drag={x:e.clientX,y:e.clientY,a:tx,b:ty};$('Stage').setPointerCapture(e.pointerId)
 }
 $('Stage').onpointermove=e=>{
  if(!drag)return
  const {a,b,x,y,n}=drag
  if(n){
   n.x=Math.round(a+(e.clientX-x)/zoom);n.y=Math.round(b+(e.clientY-y)/zoom)
   const el=document.getElementById('gf-'+n.id)
   el.style.left=n.x+'px';el.style.top=n.y+'px';lines()
  }else{tx=a+e.clientX-x;ty=b+e.clientY-y;layout()}
 }
 $('Stage').onpointerup=$('Stage').onpointercancel=()=>{if(drag?.n)paint();drag=null}
 $('Fit').onclick=fit;$('Minus').onclick=()=>scale(zoom/1.2);$('Plus').onclick=()=>scale(zoom*1.2)
 for(const [group,name] of [['source','Data'],['compute','Processing'],['view','Visuals'],['sink','Run control']]){
  const title=document.createElement('p');title.textContent=name;$('Shelf').append(title)
  for(const [type,[text,role,ports]] of Object.entries(modules)){
   if(group!==role)continue
   const b=document.createElement('button');b.textContent=text;b.title=modules[type][4];b.className=role
   b.onclick=()=>{
    if(graph.nodes.length>=28)return say('Module limit reached.',true)
    let i=0
    while(pick('n'+i))i++
    const n=makeNode(type,'n'+i,0,0)
    n.inputs=ports.map((p,j)=>[pick(selected),...graph.nodes].find(x=>x&&accepts(type,j,x.type))?.id??null)
    const parents=n.inputs.map(pick).filter(Boolean)
    n.x=parents.length?Math.max(...parents.map(p=>p.x))+224:256
    n.y=parents[0]?.y??54
    while(graph.nodes.some(p=>Math.abs(p.x-n.x)<193&&Math.abs(p.y-n.y)<116))n.y+=143
    graph.nodes.push(n);selected=n.id;edit();fit()
   }
   $('Shelf').append(b)
  }
 }
 function refresh(){
  if(!dlg.open&&!run)return
  const {sim,paused,replay}=api.read()
  dock.hidden=!!replay||dlg.open||!run
  if(dlg.open){
   $('Clock').textContent=sim.tick
   $('Time').textContent=(sim.tick/60).toFixed(3)+' s'
   $('Run').textContent=paused?'Run':'Hold'
   $('Live').textContent=(!run?'Inactive':paused?'Held':'Running')+(reason?' · '+reason:'')
   $('Trace').disabled=!run
   $('Trace').textContent='Download trace'+(run?' · '+run.count:'')+(run?.dropped?' (full)':'')
   const msg=run?.latest.get(selected)
   if($('Sample'))$('Sample').textContent=dirty?'':msg?'Tick '+msg.tick+'\n'+JSON.stringify(msg.data,null,1).slice(0,250):'Awaiting first sample'
   if(run&&!dirty)for(const n of run.order){
    const sample=run.latest.get(n.id)
    if(sample)document.querySelector('#gf-'+n.id+' .gfRate').textContent=n.hz+' Hz · '+sample.tick
   }
  }else if(!dock.hidden)for(const [i,n] of run.views.entries())drawPanel(dock.children[i],n,run)
 }
 function arm(plan=graph){
  const {sim,mode}=api.read()
  run=createFlow(plan,sim.tick,{zone:sim.zone,seed:sim.cfg.seed,mode,build:api.build},sim)
  bound=sim;target=null;if(plan===graph)dirty=false;reason='';captured=null
  dock.replaceChildren()
  for(const n of run.views){
   const card=document.createElement('section')
   card.innerHTML='<small>'+modules[plan.nodes.find(p=>p.id===n.inputs[0]).type][0]+'</small><output></output><canvas width="380" height="'+(n.type==='radar'?192:78)+'" '+(n.type==='info'?'hidden':'')+'></canvas>'
   dock.append(card)
  }
  try{localStorage.setItem(key,JSON.stringify(plan))}catch{}
  check();refresh()
 }
 function start(span=0){
  if(!check())return
  if(!run||dirty||bound!==api.read().sim)arm()
  target=span?api.read().sim.tick+span:null
  reason='';api.pause(false);refresh()
 }
 $('Apply').onclick=()=>{if(check()){api.pause(true);arm()}}
 $('Run').onclick=()=>{if(api.read().paused)start();else{api.pause(true);target=null;refresh()}}
 $('One').onclick=()=>start(1)
 $('Steps').onclick=()=>{
  const delta=+$('Span').value
  if(!Number.isInteger(delta)||delta<1||delta>216000)return say('Advance by 1 to 216,000 ticks.',true)
  start(delta)
 }
 $('Stop').onclick=()=>{run=bound=target=null;reason='';dirty=true;dock.replaceChildren();paint()}
 $('Preset').onchange=e=>{graph=template(e.target.value);dirty=true;selected='n1';pending=null;paint();fit()}
 $('Out').onclick=()=>{if(check())file(compileFrame(graph).config,'graph')}
 $('Trace').onclick=()=>{if(run)file(run.export(),'trace-'+run.origin+'-'+run.tick)}
 $('In').onclick=()=>$('Upload').click()
 $('Upload').onchange=async e=>{
  const f=e.target.files[0];e.target.value=''
  if(!f)return
  try{
   if(f.size>65536)throw Error('Use a graph file under 64 KB.')
   graph=compileFrame(JSON.parse(await f.text())).config;selected=graph.nodes[0].id;edit();fit()
  }catch(err){say(err.message,true)}
 }
 $('Exit').onclick=()=>dlg.close()
 dlg.onclose=()=>{drag=null;api.clear();refresh()}
 window.addEventListener('resize',()=>{if(dlg.open)fit()})
 dock.hidden=true
 return {get open(){return dlg.open},get active(){return run},refresh,
  show(){api.clear();api.pause(true);dlg.showModal();paint();fit()},
  capture(tick,cameras){if(run)captured={tick,cameras:cameras.map(c=>c.name)}},
  reset(){if(run)arm(dirty?run.config:graph)},
  sample(sim,w){
   if(!run)return
   if(bound!==sim||sim.tick!==run.tick+1){
    run=null;target=null;dock.replaceChildren();api.toast('Run graph disabled after a clock change');return
   }
   reason=run.sample(sim,w,captured?.tick===sim.tick?captured.cameras:[])
   if(!reason&&sim.tick===target)reason='Tick limit'
   if(reason){target=null;api.pause(true);api.toast('Graph held · '+reason);refresh();return true}
  }
 }
}
