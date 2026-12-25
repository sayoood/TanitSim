// Augment panel: choose a preset or single operations, pick actors, see source and variant side by side,
// render the variants and open or save them. English UI, short sentences.
//   augmentPanel(ctx)  ctx: {panel,add,fields,select,on,toast,close,replay,view,openRun,download}
import {augmentations,presets,makeVariants,augment,compare,renderSupport,hashSeed,sourceHash} from './augment.js'
import {renderBatch,renderStill} from './augment-run.js'

const GROUPS=['appearance','behaviour','infrastructure','environment','sensor']
const MiB=1048576
let kept=[]                                  // rendered variants stay in memory until the page closes
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c])
const sentence=ops=>ops.length?ops.map(o=>augmentations[o.op]?.label??o.op).join(' · '):'Nothing applied'

export function augmentPanel(ctx){
 const {panel,add,fields,select,on,toast,close,view,openRun,download}=ctx
 const run=()=>ctx.replay
 const clip=run()
 if(!clip)return toast('Open a recording first')
 if(!clip.meta?.frames?.length||!clip.files)return toast('Augmentation needs a single clip ZIP of up to 3600 frames')
 const meta=clip.meta,seconds=(meta.frames.at(-1).time-meta.frames[0].time)
 const st={mode:'preset',preset:'domain randomisation',group:'environment',op:'timeOfDay',params:{},ids:[],form:{count:4,seed:1,strength:1},variants:[],busy:false,abort:null,preview:false,pick:false,split:.5}
 const opSpec=()=>augmentations[st.op]
 const defaults=name=>Object.fromEntries(Object.entries(augmentations[name].params).map(([k,v])=>[k,v.default]))
 st.params=defaults(st.op)
 const supported=name=>{const o=augmentations[name];return !['markings','speedSigns','streetLamps','signalProgram'].includes(name)||renderSupport.includes({markings:'markings',speedSigns:'signs',streetLamps:'lamps',signalProgram:'signalOffset'}[name])}

 function build(){
  panel('Augment','<p class="summary" id="augRun"></p>')
  const cars=meta.frames[0].cars.length,people=meta.frames[0].people.length
  document.getElementById('augRun').textContent=meta.frames.length+' frames · '+seconds.toFixed(1)+' s · '+cars+' cars · '+people+' people · '+meta.rig.length+(meta.rig.length===1?' camera':' cameras')
  if(meta.augment)add('<p>This clip is already augmented. Operations stack on it.</p>')
  select('Mode',['Preset','Single operation'],st.mode==='preset'?0:1,i=>{st.mode=i?'op':'preset';build()})
  if(st.mode==='preset'){
   const names=Object.keys(presets)
   select('Preset',names.map(n=>presets[n].label),names.indexOf(st.preset),i=>{st.preset=names[i];build()})
   add('<p id="augHelp"></p>');document.getElementById('augHelp').textContent=presets[st.preset].help
  }else{
   select('Group',GROUPS.map(g=>g[0].toUpperCase()+g.slice(1)),GROUPS.indexOf(st.group),i=>{st.group=GROUPS[i];st.op=Object.keys(augmentations).find(n=>augmentations[n].group===st.group);st.params=defaults(st.op);build()})
   const names=Object.keys(augmentations).filter(n=>augmentations[n].group===st.group)
   select('Operation',names.map(n=>augmentations[n].label),names.indexOf(st.op),i=>{st.op=names[i];st.params=defaults(st.op);build()})
   add('<p id="augHelp"></p>');document.getElementById('augHelp').textContent=opSpec().help+(supported(st.op)?'':' The renderer cannot draw this yet.')
   const ranges=[],others=[]
   for(const [k,spec] of Object.entries(opSpec().params)){
    if(spec.type==='range')ranges.push([k,spec.label,spec.min,spec.max,spec.step??(spec.max-spec.min>20?1:.05)])
    else if(spec.type==='select')others.push(()=>{const s=select(spec.label,spec.options,Math.max(0,spec.options.indexOf(st.params[k])),i=>{st.params[k]=spec.options[i];refresh()});s.dataset.param=k})
    else if(spec.type==='bool')others.push(()=>{const row=document.createElement('label');row.className='field';row.innerHTML='<span></span><input type="checkbox">';row.firstChild.textContent=spec.label;row.lastChild.checked=!!st.params[k];row.lastChild.onchange=e=>{st.params[k]=e.target.checked;refresh()};document.getElementById('panelContent').append(row)})
   }
   if(ranges.length)fields(st.params,ranges,refresh)
   for(const o of others)o()
  }
  // actors: the ones of the frame on show, click to change only these
  add('<h3>Actors</h3><p id="augPick"></p><div id="augActors"></div><label class="field"><span>Pick in the picture</span><input type="checkbox" id="augPickBox"></label>')
  document.getElementById('augPickBox').checked=st.pick;document.getElementById('augPickBox').onchange=e=>{st.pick=e.target.checked;overlay()}
  actorList()
  const form=[['count','Variants',1,16,1,''],['seed','Seed',0,9999,1,''],['strength','Strength',0,1,.05,'']]
  fields(st.form,form,refresh)
  add('<label class="field"><span>Preview</span><input type="checkbox" id="augPreview"></label>')
  document.getElementById('augPreview').checked=st.preview;document.getElementById('augPreview').onchange=e=>{st.preview=e.target.checked;overlay();refresh()}
  add('<div class="split"><button class="primary" id="augStart">Start</button><button id="augCancel" disabled>Cancel</button></div><p id="augStatus"></p><div id="augTable"></div><div id="augStats"></div>')
  on('augStart',start);on('augCancel',()=>st.abort?.abort())
  table();overlay();ticker()
 }

 // ---------- what to run
 function plan(i0=0){
  const only=st.ids.length?st.ids:null
  if(st.mode==='preset')return {preset:true}
  const params={...st.params,...(only&&st.op!=='addActor'?{ids:only}:{}),...(only&&st.op==='addActor'?{follow:only}:{})}
  return {ops:[{op:st.op,params}]}
 }
 function makeAll(count,seed){
  const p=plan()
  if(p.preset)return makeVariants(meta,{count,seed,ops:st.preset,strength:st.form.strength,only:st.ids.length?st.ids:null})
  return Array.from({length:count},(_,i)=>augment(meta,p.ops,hashSeed(seed+'/'+i),st.form.strength))
 }

 // ---------- actor list and picking
 const frameNow=()=>meta.frames[Math.min(run()?.index??0,meta.frames.length-1)]
 function actorList(){
  const host=document.getElementById('augActors');if(!host)return
  const f=frameNow(),e=f.ego,rows=[...f.cars,...f.people].filter(a=>!a.object).map(a=>({a,d:Math.hypot(a.x-e.x,a.z-e.z)})).sort((p,q)=>p.d-q.d).slice(0,30)
  host.replaceChildren()
  for(const {a,d} of rows){
   const b=document.createElement('button');b.className='secondary';b.style.cssText='width:100%;text-align:left;margin:2px 0'
   const on=st.ids.includes(a.id);if(on)b.style.outline='1px solid var(--a)'
   b.textContent='#'+a.id+' · '+a.kind+' · '+d.toFixed(0)+' m · '+Math.round((a.v??0)*3.6)+' km/h'
   b.onclick=()=>toggle(a.id);host.append(b)
  }
  document.getElementById('augPick').textContent=st.ids.length?'Only these actors change: '+st.ids.map(i=>'#'+i).join(', ')+'.':'No actor picked. The settings decide who changes. Click an actor to change only this one.'
 }
 function toggle(id){
  st.ids=st.ids.includes(id)?st.ids.filter(x=>x!==id):[...st.ids,id]
  actorList();refresh()
 }
 // ---------- split preview on a canvas over the scene
 let canvas=null,timer=null,previewKey='',pair=null,drag=false,renderTicket=0
 const marker=()=>document.getElementById('augRun')?.isConnected
 function overlay(){
  const need=st.preview||st.pick
  if(need&&!canvas){
   canvas=document.createElement('canvas');canvas.id='augSplit'
   canvas.style.cssText='position:absolute;left:0;top:0;width:100%;height:100%;z-index:3;touch-action:none'
   document.querySelector('main').append(canvas)
   canvas.onpointerdown=e=>{
    const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)/r.width
    if(st.pick&&!(st.preview&&Math.abs(x-st.split)<.02)){pickAt(e.clientX-r.left,e.clientY-r.top,r);return}
    if(st.preview){drag=true;canvas.setPointerCapture(e.pointerId);st.split=Math.max(.02,Math.min(.98,x));draw()}
   }
   canvas.onpointermove=e=>{if(drag){const r=canvas.getBoundingClientRect();st.split=Math.max(.02,Math.min(.98,(e.clientX-r.left)/r.width));draw()}}
   canvas.onpointerup=()=>{drag=false}
  }
  if(!need&&canvas){canvas.remove();canvas=null}
  canvas&&(canvas.style.pointerEvents=need?'auto':'none')
  if(canvas)fit()
  if(st.preview)refresh();else draw()
 }
 function fit(){const w=document.getElementById('world');if(!w||!canvas)return;const r=w.getBoundingClientRect(),m=canvas.parentElement.getBoundingClientRect();Object.assign(canvas.style,{left:(r.left-m.left)+'px',top:(r.top-m.top)+'px',width:r.width+'px',height:r.height+'px'});canvas.width=Math.round(r.width);canvas.height=Math.round(r.height)}
 // nearest actor to a click: project the actors with the camera of the scene
 function pickAt(px,py,r){
  const cam=view.cam,f=frameNow();if(!cam)return
  let best=null
  for(const a of [...f.cars,...f.people]){
   if(a.object)continue
   const v=new cam.position.constructor(a.x,(a.kind==='person'?.9:.8),a.z).project(cam)
   if(v.z>1)continue
   const x=(v.x*.5+.5)*r.width,y=(1-(v.y*.5+.5))*r.height,d=Math.hypot(x-px,y-py)
   if(d<60&&(!best||d<best.d))best={id:a.id,d}
  }
  if(best)toggle(best.id);else toast('No actor there')
 }
 async function refreshPreview(){
  if(!st.preview||!marker())return
  const clipNow=run();if(!clipNow)return
  const i=Math.min(clipNow.index??0,meta.frames.length-1),cam=meta.rig[0].name
  const key=JSON.stringify([st.mode,st.preset,st.op,st.params,st.ids,st.form.seed,st.form.strength])
  const ticket=++renderTicket
  try{
   if(key!==previewKey){previewKey=key;pair=null;st.previewVariant=makeAll(1,st.form.seed)[0]}
   const v=st.previewVariant
   const before=await renderStill(meta,i,cam,{view,quality:.88}),after=await renderStill(v.meta,Math.min(i,v.meta.frames.length-1),cam,{view,quality:.88,effects:true})
   if(ticket!==renderTicket)return
   const load=async b=>createImageBitmap(new Blob([b.bytes],{type:'image/jpeg'}))
   pair={before:await load(before),after:await load(after),skipped:v.skipped,ops:v.applied}
   draw()
   const s=document.getElementById('augStatus');if(s&&!st.busy)s.textContent=pair.skipped.length?'Skipped: '+pair.skipped.map(x=>(augmentations[x.op]?.label??x.op)+' ('+x.reason+')').join('; '):'Preview: '+sentence(pair.ops)
  }catch(err){toast('Preview failed · '+err.message,4500)}
 }
 let refreshTimer=0
 function refresh(){if(!st.preview)return;clearTimeout(refreshTimer);refreshTimer=setTimeout(refreshPreview,250)}
 function draw(){
  if(!canvas)return
  const g=canvas.getContext('2d');g.clearRect(0,0,canvas.width,canvas.height)
  if(st.pick&&!st.preview){g.fillStyle='rgba(0,0,0,.35)';g.fillRect(0,0,canvas.width,28);g.fillStyle='#fff';g.font='13px sans-serif';g.fillText('Click an actor to pick it.',10,19)}
  if(!st.preview||!pair)return
  const {before,after}=pair,k=Math.min(canvas.width/before.width,canvas.height/before.height),w=before.width*k,h=before.height*k,x0=(canvas.width-w)/2,y0=(canvas.height-h)/2,sx=x0+w*st.split
  g.save();g.beginPath();g.rect(x0,y0,sx-x0,h);g.clip();g.drawImage(before,x0,y0,w,h);g.restore()
  g.save();g.beginPath();g.rect(sx,y0,x0+w-sx,h);g.clip();g.drawImage(after,x0,y0,w,h);g.restore()
  g.fillStyle='#fff';g.fillRect(sx-1,y0,2,h)
  g.beginPath();g.arc(sx,y0+h/2,14,0,Math.PI*2);g.fillStyle='#11171b';g.fill();g.strokeStyle='#fff';g.stroke()
  g.fillStyle='#fff';g.font='bold 15px sans-serif';g.fillText('‹ ›',sx-10,y0+h/2+5)
  g.font='13px sans-serif';g.fillStyle='rgba(0,0,0,.55)';g.fillRect(x0,y0,70,22);g.fillRect(x0+w-96,y0,96,22);g.fillStyle='#fff';g.fillText('Source',x0+8,y0+15);g.fillText('Augmented',x0+w-88,y0+15)
 }
 // follow the replay position and tidy up when another panel replaces this one
 let lastIndex=-1
 function ticker(){
  clearInterval(timer)
  timer=setInterval(()=>{
   if(!marker()){clearInterval(timer);clearTimeout(refreshTimer);st.abort?.abort();canvas?.remove();canvas=null;return}
   const i=run()?.index
   if(i!==lastIndex){lastIndex=i;actorList();if(st.preview)refresh()}
   if(canvas){const w=document.getElementById('world');if(w&&(canvas.width!==Math.round(w.getBoundingClientRect().width)))fit()}
  },300)
 }

 // ---------- start, cancel, results
 async function start(){
  if(st.busy)return
  const count=Math.round(st.form.count),seed=st.form.seed
  const status=document.getElementById('augStatus'),startB=document.getElementById('augStart'),cancelB=document.getElementById('augCancel')
  let variants
  try{variants=makeAll(count,seed)}catch(err){return toast(err.message,5000)}
  if(!variants.some(v=>v.applied.length)){status.textContent='Nothing could be applied: '+[...new Set(variants.flatMap(v=>v.skipped.map(s=>s.reason)))].slice(0,3).join('; ');return}
  st.busy=true;startB.disabled=true;cancelB.disabled=false
  const abort=st.abort=new AbortController(),t0=performance.now(),made=[]
  if(run()?.play&&ctx.pause)ctx.pause()
  try{
   const out=await renderBatch(variants,{view,signal:abort.signal,
    onProgress:p=>{status.textContent='Variant '+p.variant+' / '+p.variants+' · picture '+p.images+' / '+p.total+' · '+((performance.now()-t0)/1000).toFixed(0)+' s'},
    onDone:(r,k)=>{const item={blob:r.blob,meta:r.meta,variant:variants[k],label:'Variant '+(kept.length+made.length+1),seconds:r.seconds,bytes:r.bytes};made.push(item);kept.push(item);table()}})
   status.textContent='Done · '+out.length+' variants in '+((performance.now()-t0)/1000).toFixed(0)+' s'
   statistics(made)
  }catch(err){
   status.textContent=err.message==='Cancelled'?'Cancelled · '+made.length+' variants finished':'Failed · '+err.message
   if(err.message!=='Cancelled')toast('Augmentation failed · '+err.message,6000)
  }finally{st.busy=false;st.abort=null;if(startB.isConnected){startB.disabled=false;cancelB.disabled=true}}
 }
 function statistics(items){
  const host=document.getElementById('augStats');if(!host||!items.length)return
  const c=compare(meta,items.map(i=>i.meta))
  const wd=c.variants.map(v=>v.weatherDistance),cd=c.variants.map(v=>v.colourDistance),mean=a=>a.reduce((x,y)=>x+y,0)/a.length
  host.innerHTML='<h3>Diversity</h3><div class="metrics"></div>'
  const box=host.querySelector('.metrics')
  for(const [k,v] of [['Colour entropy',c.sourceColourEntropy+' → '+c.pooledColourEntropy+' bit'],['Colour change',mean(cd).toFixed(2)],['Weather change',mean(wd).toFixed(2)],['Least TTC',c.minTTCRange?c.minTTCRange.map(x=>x.toFixed(1)).join(' to ')+' s':'—'],['Actors',c.source.actors+' → '+Math.round(mean(c.variants.map(v=>v.actors)))]]){
   const row=document.createElement('div');row.className='metric';row.innerHTML='<span></span><strong></strong>';row.firstChild.textContent=k;row.lastChild.textContent=v;box.append(row)
  }
 }
 function table(){
  const host=document.getElementById('augTable');if(!host)return
  host.replaceChildren()
  const mine=kept.filter(k=>k.meta.augment?.source?.sha256===sourceId())
  for(const [i,item] of mine.entries()){
   const row=document.createElement('div');row.className='run'
   row.innerHTML='<strong></strong><small></small><small></small><div class="split"><button>Open</button><button>Save ZIP</button></div>'
   row.children[0].textContent=item.label
   row.children[1].textContent=sentence(item.meta.augment.ops)
   row.children[2].textContent=(item.bytes/MiB).toFixed(1)+' MiB · '+item.seconds.toFixed(0)+' s'+(item.meta.augment.skipped.length?' · '+item.meta.augment.skipped.length+' skipped':'')
   row.children[2].title=item.meta.augment.skipped.map(s=>s.op+': '+s.reason).join('\n')
   const [open,save]=row.querySelectorAll('button')
   open.onclick=()=>openRun(new File([item.blob],'augmented-'+(i+1)+'.zip',{type:'application/zip'}))
   save.onclick=()=>download({blob:item.blob,id:'augmented-'+(i+1)})
   host.append(row)
  }
 }
 let id=null
 function sourceId(){return id??=sourceHash(meta)}
 build()
}
