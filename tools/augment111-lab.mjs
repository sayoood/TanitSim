// Browser check of the 0.111 data augmentation: records a short clip, augments it, renders the variants through the real
// view, reopens the result with the app's own unpack/validateManifest and writes evidence pictures.
//   set TANI_MODULES=<folder with playwright-core and three>
//   node tools/augment111-lab.mjs [--out=docs/notes-111/augment-evidence] [--seconds=4] [--variants=8] [--zone=0]
// Chrome boots in 30-60 s; one Chrome at a time.
import {mkdir,writeFile,cp,rm,symlink,readFile,rmdir,mkdtemp} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import path from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import os from 'node:os'
const here=path.dirname(fileURLToPath(import.meta.url)),stage=path.resolve(here,'..')
const {open}=await import(pathToFileURL(path.join(here,'lab111.mjs')).href)

const arg=(k,d)=>process.argv.find(a=>a.startsWith('--'+k+'='))?.slice(k.length+3)??d

// ---------- page side
const PAGE=`
window.A={}
A.record=async function({zone=0,seconds=4,warm=300,seed=3,fps=5,cams=['CAM_F0','CAM_R0'],cfg={}}){
 const S=await import('./src/sim.js'),D=await import('./src/data.js'),V=await import('./src/view.js')
 const v=lab.view,sim=S.createSim(zone,{smoothTraffic:true,refeMode:'original',repeaters:false,egoModel:'q4',seed,density:32,...cfg})
 for(let i=0;i<warm;i++)S.step(sim,S.pilot(sim))
 const all=D.refeRig(),rig=cams.map((n,i)=>({...all.find(c=>c.name===n),fps,maps:i===0}))
 const w={...V.skies},rec=new D.Recording(sim,rig,'Route pilot',v.world.parked)
 const {photo,landLight,sodium,rollingWheels,rearOptics,frontOptics,fittedTrim,roadFilm,coachwork,amberSignals,unmarked,windscreen,crossLight,sideLighting,lensGlare,streetReflections,orchardWear,roadWeather,tyreSpray}=w
 Object.assign(rec.meta,{part:1,scheduleOrigin:sim.tick,session:1111,build:'TaniWorld 0.111.0',origin:sim.tick,photo,landLight,sodium,rollingWheels,rearOptics,frontOptics,fittedTrim,roadFilm,coachwork,amberSignals,unmarked,windscreen,crossLight,sideLighting,lensGlare,streetReflections,orchardWear,roadWeather,tyreSpray})
 v.resetOptics();v.warm(sim,w,rig)
 for(let i=0;i<seconds*60;i++){
  if(i%3===0){
   const due=rig.filter(c=>D.due(i,c.fps)),images={},maps={}
   if(due.length){v.update(sim,w);await v.actors.ready()}
   for(const c of due){images[c.name]=v.sensor(sim,w,c,false,null,.92);if(c.maps)maps[c.name]=v.raster(sim,c)}
   rec.push(sim,w,null,images,maps)
  }
  S.step(sim,S.pilot(sim))
 }
 const blob=await rec.zip('manual')
 window.srcBlob=blob
 return {bytes:blob.size,frames:rec.meta.frames.length}
}
A.load=async function(){
 const D=await import('./src/data.js')
 const u=await D.unpack(window.srcBlob)
 window.src=u
 return {frames:u.meta.frames.length,files:Object.keys(u.files).length,cars:u.meta.frames[0].cars.length,people:u.meta.frames[0].people.length,rig:u.meta.rig.map(c=>c.name+':'+c.width+'x'+c.height+(c.maps?':maps':''))}
}
A.make=async function(spec){
 const G=await import('./src/augment.js')
 window.variants??=[]
 const start=window.variants.length,vs=G.makeVariants(window.src.meta,spec)
 window.variants.push(...vs)
 return {start,list:vs.map(v=>({ops:v.applied.map(a=>a.op),skipped:v.skipped.map(x=>x.op+': '+x.reason.slice(0,90))}))}
}
A.makeOps=async function(ops,seed=1){
 const G=await import('./src/augment.js')
 window.variants??=[]
 const v=G.augment(window.src.meta,ops,seed)
 window.variants.push(v)
 return {index:window.variants.length-1,ops:v.applied.map(a=>a.op),skipped:v.skipped.map(x=>x.op+': '+x.reason.slice(0,90))}
}
A.compare=async function(indices){
 const G=await import('./src/augment.js')
 return G.compare(window.src.meta,indices.map(i=>window.variants[i]))
}
A.render=async function(index,opts={}){
 const R=await import('./src/augment-run.js'),D=await import('./src/data.js')
 const t=performance.now(),v=window.variants[index]
 const out=await R.renderVariant(v,{view:lab.view,...opts})
 window.rendered??={};window.rendered[index]=out
 // the file must pass the app's own checks
 const u=await D.unpack(out.blob)
 return {index,bytes:out.bytes,images:out.images,seconds:out.seconds,frames:u.meta.frames.length,valid:true}
}
A.reopen=async function(index){
 const out=window.rendered[index]
 await lab.openRun(new File([out.blob],'variant-'+index+'.zip',{type:'application/zip'}))
 const clip=lab.clip
 return {rows:clip.rows.length,zone:clip.meta.zone,augment:!!clip.meta.augment,ops:clip.meta.augment?.ops?.map(o=>o.op)}
}
// ground truth of one rendered frame: instance pixels against the projected 3D boxes of the manifest
A.gt=async function(which,i,name){
 const R=await import('./src/raster.js'),P=await import('./src/projection.js')
 const u=which==='src'?window.src:{meta:window.rendered[which].meta,files:window.rendered[which].files}
 const f=u.meta.frames[i],cam=u.meta.rig.find(c=>c.name===name),pair=f.rasters?.[name]
 if(!pair)return null
 const inst=R.decodeMap(u.files[pair.instance],cam.width,cam.height),depth=R.decodeMap(u.files[pair.depth],cam.width,cam.height)
 const seen=new Map()
 for(let y=0,k=0;y<cam.height;y++)for(let x=0;x<cam.width;x++,k++){
  const v=inst[k];if(!v)continue
  let e=seen.get(v);if(!e)seen.set(v,e={n:0,x0:1e9,y0:1e9,x1:-1,y1:-1,zmin:1e9});e.n++
  if(x<e.x0)e.x0=x;if(y<e.y0)e.y0=y;if(x>e.x1)e.x1=x;if(y>e.y1)e.y1=y;if(depth[k]<e.zmin)e.zmin=depth[k]
 }
 const boxes=P.projectBoxes(u.meta,f,cam),rows=[]
 for(const b of boxes){
  const e=seen.get(b.id+1)
  let x0=1e9,y0=1e9,x1=-1,y1=-1
  for(const [p,q] of b.lines)for(const [x,y] of [p,q]){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y)}
  if(!e||e.n<150||x1<0)continue
  // mask pixels inside the (slightly grown) projected box, and box/mask bounding box overlap
  const ix0=Math.max(e.x0,x0-3),iy0=Math.max(e.y0,y0-3),ix1=Math.min(e.x1,x1+3),iy1=Math.min(e.y1,y1+3)
  const inter=Math.max(0,ix1-ix0)*Math.max(0,iy1-iy0),a=(e.x1-e.x0)*(e.y1-e.y0)
  rows.push({id:b.id,kind:b.kind,pixels:e.n,coverage:inter/Math.max(1,a),dist:b.dist})
 }
 const ids=[...seen.keys()].map(v=>v-1),known=new Set([...f.cars,...f.people,...(f.objects||[]),...(f.elevated||[]),...(u.meta.parked||[])].map(a=>a.id))
 const orphans=ids.filter(id=>!known.has(id))
 return {actors:rows.length,coverage:rows.length?rows.map(r=>r.coverage).sort((a,b)=>a-b)[rows.length>>1]:null,orphans,instances:ids.length}
}
// contact sheet: tiles [{bytes|which,label}] in a grid
A.sheet=async function(tiles,cols,tw,th,title){
 const rows=Math.ceil(tiles.length/cols),c=document.createElement('canvas');c.width=cols*tw;c.height=rows*th+34
 const g=c.getContext('2d');g.fillStyle='#111';g.fillRect(0,0,c.width,c.height)
 g.fillStyle='#ddd';g.font='bold 18px sans-serif';g.fillText(title,10,23)
 for(const [k,t] of tiles.entries()){
  const x=(k%cols)*tw,y=34+Math.floor(k/cols)*th
  const bmp=await createImageBitmap(new Blob([t.bytes],{type:'image/jpeg'}))
  g.drawImage(bmp,x,y,tw,th);bmp.close()
  g.font='13px sans-serif';const m=g.measureText(t.label).width
  g.fillStyle='rgba(0,0,0,.62)';g.fillRect(x,y+th-22,Math.min(tw,m+12),22);g.fillStyle='#fff';g.fillText(t.label,x+6,y+th-6)
 }
 return c.toDataURL('image/jpeg',.9)
}
A.tilesFor=function(frameIdx,name,which){
 const out=[]
 const bytesOf=(u,i)=>u.files[u.meta.frames[i].paths[name]]
 for(const w of which){
  const u=w==='src'?window.src:{meta:window.rendered[w].meta,files:window.rendered[w].files}
  const label=w==='src'?'source':'#'+w+' '+(window.variants[w].applied.map(a=>a.op).join(' + ')||'(nothing applied)')
  out.push({bytes:bytesOf(u,frameIdx),label:label.slice(0,70)})
 }
 return out
}
A.sheetOf=async function(frameIdx,name,which,cols,tw,th,title){return A.sheet(A.tilesFor(frameIdx,name,which),cols,tw,th,title)}
// top view of tracks: source in grey, variant in colour; actors that differ are drawn thick
A.tracks=function(index,span){
 const a=window.src.meta,b=window.rendered[index].meta,c=document.createElement('canvas');c.width=900;c.height=520
 const g=c.getContext('2d');g.fillStyle='#14171c';g.fillRect(0,0,900,520)
 const e0=a.frames[0].ego,e1=a.frames.at(-1).ego,cx=(e0.x+e1.x)/2,cz=(e0.z+e1.z)/2,k=900/(span*1.75)
 const P=(x,z)=>[450+(x-cx)*k,260+(z-cz)*k]
 const path=(meta,id,list)=>meta.frames.map(f=>f[list].find(q=>q.id===id)).filter(Boolean)
 const draw=(meta,col,w,only)=>{
  const ids=new Set();for(const f of meta.frames)for(const q of [...f.cars,...f.people])ids.add(q.id)
  for(const id of ids){
   if(only&&!only.has(id))continue
   for(const list of ['cars','people']){
    const p=path(meta,id,list);if(p.length<2)continue
    g.strokeStyle=col;g.lineWidth=w;g.beginPath();p.forEach((q,i)=>{const [x,y]=P(q.x,q.z);i?g.lineTo(x,y):g.moveTo(x,y)});g.stroke()
    const [x,y]=P(p.at(-1).x,p.at(-1).z);g.fillStyle=col;g.fillRect(x-2,y-2,4,4)
   }
  }
 }
 const same=id=>{const A=path(a,id,'cars').concat(path(a,id,'people')),B=path(b,id,'cars').concat(path(b,id,'people'));return A.length===B.length&&A.every((q,i)=>Math.hypot(q.x-B[i].x,q.z-B[i].z)<.02)}
 const ids=new Set();for(const m of [a,b])for(const f of m.frames)for(const q of [...f.cars,...f.people])ids.add(q.id)
 const changed=new Set([...ids].filter(id=>!same(id)))
 draw(a,'#5a6068',1.5,null)
 g.setLineDash([6,4]);draw(a,'#8f9aa8',2.5,changed);g.setLineDash([])
 draw(b,'#ffb020',3,changed)
 g.strokeStyle='#33d1b0';g.lineWidth=4;g.beginPath();a.frames.forEach((f,i)=>{const [x,y]=P(f.ego.x,f.ego.z);i?g.lineTo(x,y):g.moveTo(x,y)});g.stroke()
 g.fillStyle='#ddd';g.font='15px sans-serif';g.fillText('grey dashed: source of changed actors · orange: augmented · green: ego (unchanged) · '+changed.size+' actors changed',10,22)
 return c.toDataURL('image/jpeg',.9)
}

// the panel of augment-ui.js with the same helpers main.js has (panel, add, fields, select, on, toast)
A.ui=async function(){
 await lab.openRun(new File([window.srcBlob],'source.zip',{type:'application/zip'}))
 const U=await import('./src/augment-ui.js')
 const $=id=>document.getElementById(id),content=$('panelContent'),clamp=(v,l,h)=>Math.max(l,Math.min(h,v))
 const panel=(title,html='')=>{$('panel').hidden=false;$('panel').querySelector('h2').textContent=title;content.innerHTML=html}
 const add=html=>content.insertAdjacentHTML('beforeend',html)
 const fields=(target,list,cb=()=>{})=>{
  for(const [key,label,min,max,step=1,unit='',type='range'] of list){
   const row=document.createElement('label');row.className='field'
   row.innerHTML='<span>'+label+'</span><input type="'+type+'" min="'+min+'" max="'+max+'" step="'+step+'"><output></output>'
   const input=row.querySelector('input');input.value=target[key]
   const update=()=>{target[key]=clamp(step===1?Math.round(Number(input.value)):Number(input.value),min,max);row.querySelector('output').textContent=target[key]+unit;cb(key)}
   input.oninput=update;row.querySelector('output').textContent=target[key]+unit;content.append(row)
  }
 }
 const select=(label,values,i,cb)=>{const row=document.createElement('label');row.className='field';row.innerHTML='<span>'+label+'</span><select></select>';const s=row.lastChild;values.forEach(t=>s.add(new Option(t,t)));s.selectedIndex=i;s.onchange=()=>cb(s.selectedIndex);content.append(row);return s}
 const on=(id,fn)=>{$(id).onclick=fn}
 const toast=t=>{window.lastToast=t;$('toast').hidden=false;$('toast').textContent=t}
 const close=()=>{$('panel').hidden=true}
 window.augCtx={panel,add,fields,select,on,toast,close,get replay(){return lab.clip},view:lab.view,openRun:lab.openRun,download:o=>{window.downloaded=o.id+':'+o.blob.size}}
 U.augmentPanel(window.augCtx)
 return {rows:lab.clip.rows.length,title:$('panel').querySelector('h2').textContent}
}
// frame with the most pixels of moving actors (ids below 2000) in the source maps
A.busyFrame=async function(name){
 const R=await import('./src/raster.js'),u=window.src;let best=-1,score=-1
 for(const [i,f] of u.meta.frames.entries()){
  const pair=f.rasters?.[name];if(!pair)continue
  const cam=u.meta.rig.find(c=>c.name===name),inst=R.decodeMap(u.files[pair.instance],cam.width,cam.height)
  let n=0;for(let k=0;k<inst.length;k+=3){const v=inst[k];if(v&&v<2000)n++}
  if(n>score){score=n;best=i}
 }
 return best
}
// frame in which the actors an operation changed are far apart from their source positions and in front of the camera
A.changeFrame=function(index){
 const a=window.src.meta,b=window.rendered[index].meta;let best=-1,score=-1
 for(let i=0;i<a.frames.length;i++){
  if(!Object.keys(a.frames[i].paths).length)continue
  const e=a.frames[i].ego;let sc=0
  for(const l of ['cars','people']){
   const mb=new Map(b.frames[i][l].map(q=>[q.id,q]))
   for(const q of a.frames[i][l]){
    const p=mb.get(q.id);if(!p){sc+=3;continue}
    const d=Math.hypot(p.x-q.x,p.z-q.z);if(d<.05)continue
    const dx=q.x-e.x,dz=q.z-e.z,along=dx*Math.sin(e.h)-dz*Math.cos(e.h),side=dx*Math.cos(e.h)+dz*Math.sin(e.h)
    if(along>3&&along<60&&Math.abs(side)<along*1.1)sc+=Math.min(d,6)*(1+10/along)
   }
   for(const p of b.frames[i][l])if(!a.frames[i][l].some(q=>q.id===p.id)){const dx=p.x-e.x,dz=p.z-e.z,along=dx*Math.sin(e.h)-dz*Math.cos(e.h);if(along>3&&along<60)sc+=4}
  }
  if(sc>score){score=sc;best=i}
 }
 return best
}
// rows of source/variant pairs, each at its own frame
A.pairs=async function(items,tw,th,title){
 const tiles=[]
 for(const [w,i] of items){
  tiles.push(...A.tilesFor(i,'CAM_F0',['src',w]))
  tiles[tiles.length-2].label='source · t='+(window.src.meta.frames[i].time-window.src.meta.frames[0].time).toFixed(1)+' s'
 }
 return A.sheet(tiles,2,tw,th,title)
}
// distance to the ego over time of the actors an operation changed, and their top view
A.gaps=function(index){
 const a=window.src.meta,b=window.rendered[index].meta,c=document.createElement('canvas');c.width=1100;c.height=420
 const g=c.getContext('2d');g.fillStyle='#14171c';g.fillRect(0,0,1100,420)
 const dist=(m,l,id)=>m.frames.map(f=>{const q=f[l].find(x=>x.id===id),e=f.ego;if(!q)return null;const dx=q.x-e.x,dz=q.z-e.z;return Math.hypot(dx,dz)})
 const ids=[];for(const l of ['cars','people'])for(const q of b.frames[0][l])ids.push([l,q.id])
 for(const l of ['cars','people'])for(const f of b.frames)for(const q of f[l])if(!ids.some(x=>x[1]===q.id))ids.push([l,q.id])
 const rows=[]
 for(const [l,id] of ids){
  const A1=dist(a,l,id),B1=dist(b,l,id);let dmax=0
  for(let i=0;i<A1.length;i++)if(A1[i]!=null&&B1[i]!=null)dmax=Math.max(dmax,Math.abs(A1[i]-B1[i]))
  if(dmax>.5||A1.every(x=>x==null)&&B1.some(x=>x!=null))rows.push({id,l,A1,B1,dmax})
 }
 rows.sort((p,q)=>q.dmax-p.dmax);const top=rows.slice(0,6)
 const T=a.frames.map(f=>f.time-a.frames[0].time),tmax=T.at(-1),X=t=>60+t/tmax*1000
 let ymax=20;for(const r of top)for(const v of [...r.A1,...r.B1])if(v!=null)ymax=Math.max(ymax,v)
 const Y=d=>380-d/ymax*340
 g.strokeStyle='#333c46';g.fillStyle='#8a97a5';g.font='12px sans-serif'
 for(let d=0;d<=ymax;d+=10){g.beginPath();g.moveTo(60,Y(d));g.lineTo(1060,Y(d));g.stroke();g.fillText(d+' m',14,Y(d)+4)}
 for(let t=0;t<=tmax;t+=2){g.fillText(t+' s',X(t)-8,402)}
 const cols=['#ffb020','#33d1b0','#ff6b6b','#8ab4ff','#d38aff','#9be564']
 top.forEach((r,k)=>{
  for(const [arr,dash,w] of [[r.A1,[6,4],1.5],[r.B1,[],3]]){
   g.strokeStyle=cols[k];g.lineWidth=w;g.setLineDash(dash);g.beginPath();let on=false
   arr.forEach((v,i)=>{if(v==null){on=false;return}on?g.lineTo(X(T[i]),Y(v)):g.moveTo(X(T[i]),Y(v));on=true});g.stroke()
  }
  g.setLineDash([]);g.fillStyle=cols[k];g.fillText('#'+r.id+' ('+r.l.slice(0,-1)+')',70+k*130,20)
 })
 g.fillStyle='#ddd';g.font='14px sans-serif';g.fillText('Distance to the ego over time. Dashed: source. Solid: augmented. '+rows.length+' actors differ.',330,40)
 return {url:c.toDataURL('image/jpeg',.9),changed:rows.length}
}
A.hash=async function(index){
 const out=window.rendered[index],h={}
 for(const k of Object.keys(out.files).sort()){const d=await crypto.subtle.digest('SHA-256',out.files[k]);h[k]=[...new Uint8Array(d)].map(x=>x.toString(16).padStart(2,'0')).join('').slice(0,16)}
 return h
}
window.b64=a=>{const u=new Uint8Array(a.buffer,a.byteOffset,a.byteLength);let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode.apply(null,u.subarray(i,i+32768));return btoa(s)}
`

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const out=path.resolve(stage,arg('out','docs/notes-111/augment-evidence')),seconds=+arg('seconds',4),count=+arg('variants',8),zone=+arg('zone',0)
 await mkdir(out,{recursive:true})
 const session=await open({tree:stage,width:1280,height:720,query:'?bench&vehicle=q4'})
 console.log('boot',session.bootMs,'ms')
 const {page}=session
 const log=(...a)=>console.log(...a)
 try{
  await page.evaluate(PAGE)
  const save=async(name,url)=>{await writeFile(path.join(out,name),Buffer.from(url.split(',')[1],'base64'));log('wrote',name)}
  const summary={}
  log('record',await page.evaluate(o=>A.record(o),{zone,seconds}))
  log('load',await page.evaluate(()=>A.load()))
  const sets=[]
  // 1. domain randomisation: eight variants of one clip
  const dr=await page.evaluate(o=>A.make(o),{count:count,seed:11,ops:'domain randomisation'});sets.push(dr);log('make',JSON.stringify(dr.list).slice(0,700))
  // 2. appearance only, with a named colour and every class
  const named=await page.evaluate(()=>A.makeOps([{op:'repaint',params:{share:1,colour:'red'}},{op:'modelSwap',params:{share:.5,mode:'any class'}}],5));log('named',JSON.stringify(named))
  const mix=await page.evaluate(o=>A.make(o),{count:2,seed:3,ops:'colour mix'});log('mix',JSON.stringify(mix.list).slice(0,300))
  const risky=await page.evaluate(o=>A.make(o),{count:2,seed:4,ops:'risky behaviour'});log('risky',JSON.stringify(risky.list).slice(0,500))
  const busy=await page.evaluate(o=>A.make(o),{count:2,seed:6,ops:'busy street'});log('busy',JSON.stringify(busy.list).slice(0,500))
  const total=await page.evaluate(()=>window.variants.length)
  const renders=[]
  for(let i=0;i<total;i++){const r=await page.evaluate(i=>A.render(i),i);renders.push(r);log('render',JSON.stringify(r))}
  summary.renders=renders
  const frame=await page.evaluate(()=>A.busyFrame('CAM_F0'))
  summary.frame=frame
  // determinism: the same variant rendered twice gives the same bytes
  const h1=await page.evaluate(()=>A.hash(1));log('render again',JSON.stringify(await page.evaluate(()=>A.render(1))))
  const h2=await page.evaluate(()=>A.hash(1))
  summary.deterministic={files:Object.keys(h1).length,identical:Object.keys(h1).every(k=>h1[k]===h2[k])}
  log('deterministic',JSON.stringify(summary.deterministic))
  // sensor effects one by one on the same ground truth
  const sensors=[['exposure',{stops:-1.4}],['exposure',{stops:1}],['colourTemperature',{kelvin:3000}],['colourTemperature',{kelvin:9000}],['noise',{sigma:.06}],['jpegQuality',{quality:.25}],['motionBlur',{shutter:.05,samples:5}],['lensDirt',{amount:.8}],['poseJitter',{degrees:1.2,metres:.05}]]
  const sidx=[]
  for(const [op,params] of sensors){const r=await page.evaluate(([o,p])=>A.makeOps([{op:o,params:p}],9),[op,params]);sidx.push(r.index)}
  for(const i of sidx){const r=await page.evaluate(i=>A.render(i),i);log('render',JSON.stringify(r))}
  summary.gt={src:await page.evaluate(i=>A.gt('src',i,'CAM_F0'),frame)}
  for(let i=0;i<await page.evaluate(()=>window.variants.length);i++)summary.gt[i]=await page.evaluate(([i,f])=>A.gt(i,f,'CAM_F0'),[i,frame])
  log('gt',JSON.stringify(summary.gt).slice(0,500))
  summary.compare=await page.evaluate(n=>A.compare([...Array(n).keys()]),total)
  await save('augment-domain-randomisation.jpg',await page.evaluate(([f,n])=>A.sheetOf(f,'CAM_F0',['src',...Array(n).keys()],3,640,341,'Source and domain randomisation variants of one frame (CAM_F0)'),[frame,count]))
  await save('augment-appearance.jpg',await page.evaluate(([f,n,m])=>A.sheetOf(f,'CAM_F0',['src',n,m,m+1],2,800,427,'Appearance: source, red repaint with model swap, colour mix x2'),[frame,count,count+1]))
  await save('augment-sensor.jpg',await page.evaluate(([f,l])=>A.sheetOf(f,'CAM_F0',['src',...l],5,384,205,'Sensor effects on one frame: exposure -1.4 and +1 stops, 3000 K, 9000 K, noise, JPEG 25 %, motion blur, lens dirt and drops, pose jitter'),[frame,sidx]))
  const r0=count+3
  const best={}
  for(const w of [r0,r0+1,r0+2,r0+3])best[w]=await page.evaluate(i=>A.changeFrame(i),w)
  log('change frames',JSON.stringify(best))
  await save('augment-behaviour.jpg',await page.evaluate(([items])=>A.pairs(items,640,341,'Behaviour: source (left) and variant (right) at the moment the change is largest. Risky behaviour x2, busy street x2'),[[[r0,best[r0]],[r0+1,best[r0+1]],[r0+2,best[r0+2]],[r0+3,best[r0+3]]]]))
  for(const w of [r0,r0+1,r0+2,r0+3]){const g=await page.evaluate(i=>A.gaps(i),w);await save('augment-gaps-'+w+'.jpg',g.url);summary['gaps'+w]=g.changed}
  log('reopen',await page.evaluate(()=>A.reopen(0)))
  // the panel itself
  log('ui',await page.evaluate(()=>A.ui()))
  await page.screenshot({path:path.join(out,'augment-ui-1-panel.png')})
  await page.locator('#augPreview').check()
  await page.waitForFunction(()=>document.getElementById('augStatus')?.textContent.length>0,null,{timeout:120000})
  await page.waitForTimeout(2500)
  // move the divider to the left third of the picture
  const box=await page.locator('#augSplit').boundingBox()
  await page.mouse.move(box.x+box.width*.5,box.y+box.height*.5);await page.mouse.down();await page.mouse.move(box.x+box.width*.38,box.y+box.height*.5,{steps:6});await page.mouse.up()
  await page.waitForTimeout(400)
  await page.screenshot({path:path.join(out,'augment-ui-2-split.png')})
  summary.uiPreviewStatus=await page.evaluate(()=>document.getElementById('augStatus').textContent)
  await page.locator('#augPreview').uncheck()
  await page.locator('#augActors button').first().click()
  summary.uiPicked=await page.evaluate(()=>document.getElementById('augPick').textContent)
  await page.click('#augStart')
  await page.waitForFunction(()=>/Done|Failed|Cancelled/.test(document.getElementById('augStatus')?.textContent),null,{timeout:300000})
  summary.uiStatus=await page.evaluate(()=>document.getElementById('augStatus').textContent)
  await page.screenshot({path:path.join(out,'augment-ui-3-results.png')})
  await page.locator('#augTable button').first().click()
  await page.waitForFunction(()=>lab.clip?.meta?.augment,null,{timeout:120000})
  summary.uiOpened=await page.evaluate(()=>({ops:lab.clip.meta.augment.ops.map(o=>o.op),rows:lab.clip.rows.length,toast:window.lastToast??null}))
  log('ui result',JSON.stringify(summary))
  summary.errors=session.errors.length
  await writeFile(path.join(out,'augment-summary.json'),JSON.stringify(summary,null,1))
  log('errors',session.errors.length)
 }catch(e){console.error('LAB FAILED',e);process.exitCode=1
 }finally{
  await session.close()
 }
}
