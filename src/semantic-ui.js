// Semantic and instance pictures on demand: the buttons of the Sensors panel. Nothing here runs until a button is pressed.
// ctx: {v (view), $, toast, sim, w, replay, seek(i), redraw(), recording}
import {classes} from './semantic-classes.js'
export function semanticTools(ctx){
 let sem=null,busy=false
 async function engine(){
  if(!sem){const m=await import('./semantic.js');sem=m.makeSemantic(ctx.v)}
  return sem
 }
 const bytes=async url=>new Uint8Array(await (await fetch(url)).arrayBuffer())
 // One picture of the main view, or of a rig camera. Returns the files for the archive.
 async function one(name,tick,camera,files,{sim=ctx.sim,w=ctx.w}={}){
  const [{semanticFiles,histogram},engineNow]=await Promise.all([import('./semantic-files.js'),engine()])
  let rgb=null
  if(camera==='view'){ctx.redraw();rgb=await bytes(ctx.$('world').toDataURL('image/jpeg',.94))}
  else{const r=ctx.v.captureRig(sim,w,[camera],{},false)[camera.name];rgb=typeof r==='string'?await bytes(r):await r}
  const res=await engineNow.render(sim,{camera})
  Object.assign(files,semanticFiles(res,name,tick))
  files['semantic/'+name+'/'+String(tick).padStart(9,'0')+'_rgb.jpg']=rgb instanceof Uint8Array?rgb:new Uint8Array(rgb)
  return {res,hist:histogram(res.label)}
 }
 async function download(files,name){
  const {zipSync}=await import('../vendor/fflate.js')
  const legend=JSON.stringify({classes:classes.map(c=>({id:c.id,name:c.name,color:c.color})),instance:'16 bit, actor id + 1 (as in the instance maps of the rig), 65535 = ego car, 0 = no actor',label:'8 bit class id',
   colorConvention:'Cityscapes ids and colours; lane marking (34) and static (4) are additions'},null,1)
  const zip=zipSync({...Object.fromEntries(Object.entries(files).map(([k,b])=>[k,[b,{level:0}]])),'semantic/classes.json':new TextEncoder().encode(legend)})
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([zip],{type:'application/zip'}));a.download=name+'.zip';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 }
 async function run(label,job){
  if(busy)return ctx.toast('Busy')
  busy=true
  try{const t=performance.now();const out=await job();ctx.toast(label+' · '+((performance.now()-t)/1000).toFixed(1)+' s'+(out?' · '+out:''),4000)}
  catch(e){ctx.toast('Semantic pictures failed · '+e.message,6000);console.error(e)}
  finally{busy=false;sem?.release();} // free the target and the helper attributes at once
 }
 const stamp=()=>ctx.replay?ctx.replay.current.tick:ctx.sim.tick
 async function current(camera){
  await run('Semantic pictures',async()=>{
   const files={},c=camera==='view'?'view':camera
   const {hist}=await one(c==='view'?'view':c.name,stamp(),c,files,ctx.replay?{sim:ctx.replay.current,w:ctx.replay.current.weather}:{})
   await download(files,'semantic-'+stamp())
   return Object.entries(hist).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([k,v])=>k+' '+(v*100).toFixed(0)+' %').join(', ')
  })
 }
 // A recorded drive: every n-th recorded row of the open replay.
 async function batch(camera,every){
  const run0=ctx.replay;if(!run0)return ctx.toast('Open a recording first')
  await run('Semantic batch',async()=>{
   const files={};let n=0
   for(let i=0;i<run0.rows.length&&ctx.replay===run0;i+=every){
    await ctx.seek(i)
    const st=run0.current
    await one(camera==='view'?'view':camera.name,st.tick,camera,files,{sim:st,w:st.weather});n++
    if(n%20===0)ctx.toast('Semantic batch · '+n+' pictures',1500)
   }
   await download(files,'semantic-batch-'+n)
   return n+' pictures'
  })
 }
 function panel({add,select,on,toast}){
  add('<h3>Semantic and instance pictures</h3><p>Only made when you press a button. Nothing is computed or kept in between. A zip holds the class ids (8 bit PNG), the colour picture, the instance ids (16 bit PNG, actor id + 1) and the RGB picture.</p>')
  add('<div class="split"><button id="semView">Current view</button><button id="semRig">Rig camera</button></div><div class="split"><button id="semBatch">Whole recording</button></div>')
  let every=5
  select('Recording step',['every row','every 5th row','every 20th row'],1,i=>{every=[1,5,20][i]})
  add('<div style="display:flex;flex-wrap:wrap;gap:4px 10px;font-size:11px;margin:6px 0">'+classes.filter(c=>c.id).map(c=>'<span><i style="display:inline-block;width:10px;height:10px;background:rgb('+c.color+');margin-right:3px;border:1px solid #888"></i>'+c.name+'</span>').join('')+'</div>')
  on('semView',()=>current('view'))
  on('semRig',()=>{const cam=ctx.rigCamera?.();if(!cam)return toast('No rig camera');current(cam)})
  on('semBatch',()=>{const cam=ctx.rigCamera?.();batch(cam??'view',every)})
 }
 return {panel,current,batch,engine,get engineLoaded(){return !!sem},get allocated(){return !!sem?.allocated}}
}
