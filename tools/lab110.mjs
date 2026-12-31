// Shared harness for the 0.110 study. Serves an overlay (staging first, then
// the installed project) so one browser build can compare both source trees
// with identical public assets, poses, weather and camera settings.
//
//   node tools/lab110.mjs --tree=folder_with_old_source --set=survey --tag=before
//   node tools/lab110.mjs --tree=. --set=survey --tag=after
//
// TANI_MODULES may point to a node_modules folder that holds playwright-core.
import http from 'node:http'
import {once} from 'node:events'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {createRequire} from 'node:module'
import {createHash} from 'node:crypto'
import {fileURLToPath,pathToFileURL} from 'node:url'
import path from 'node:path'

const here=path.dirname(fileURLToPath(import.meta.url))
const parent=path.resolve(here,'..')
export const project=path.basename(parent)==='stage'?path.resolve(parent,'..'):parent
const types={html:'text/html',js:'text/javascript',css:'text/css',png:'image/png',jpg:'image/jpeg',hdr:'application/octet-stream',svg:'image/svg+xml',woff2:'font/woff2',glb:'model/gltf-binary',ktx2:'image/ktx2',wasm:'application/wasm',bin:'application/octet-stream',webm:'video/webm'}

export function overlay(tree){
 const roots=tree==='base'?[project]:tree==='stage'?[path.join(project,'stage'),project]:[path.resolve(tree),project]
 return http.createServer(async(req,res)=>{
  const raw=decodeURIComponent(req.url.split('?')[0]),name=raw==='/'?'/index.html':raw
  // The photo button works here as well (film112-ui.mjs).
  if(req.method==='POST'&&raw==='/photo-pass')return (await import('../photo-pass.mjs')).photoPass(req,res)
  // Filmed streets lie outside the project: TANI_REAL, as in server.mjs.
  if(process.env.TANI_REAL&&/^\/public\/real\/[a-z0-9-]+\/[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/.test(name)){const file=path.join(process.env.TANI_REAL,name.slice('/public/real/'.length));if(!existsSync(file)){res.writeHead(404).end();return}res.writeHead(200,{'Cache-Control':'no-cache','Content-Type':types[name.split('.').at(-1)]??'application/octet-stream'});res.end(await readFile(file));return}
  // The same file types as server.mjs, so a missing type fails here too.
  if(!/^\/(?:index\.html|gym\.html|rig\.html|(?:src|public|vendor)\/[A-Za-z0-9_.-]+\.(?:png|jpg|hdr|css|js|svg|woff2|glb|wasm|bin|webm))$/.test(name)){res.writeHead(404).end();return}
  for(const root of roots){
   const file=path.join(root,name)
   if(!existsSync(file))continue
   res.writeHead(200,{'Cache-Control':'no-cache','Content-Type':types[name.split('.').at(-1)]??'application/octet-stream'})
   res.end(await readFile(file));return
  }
  res.writeHead(404).end()
 }).listen(0,'127.0.0.1')
}
function modules(){
 const base=process.env.TANI_MODULES
 return createRequire(base?pathToFileURL(path.join(base,'x.js')):import.meta.url)
}
export async function open({tree='stage',width=1600,height=900,query='?test&vehicle=q4',errors=[]}={}){
 const server=overlay(tree);await once(server,'listening')
 const {chromium}=modules()('playwright-core')
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=d3d11','--disable-background-timer-throttling','--disable-renderer-backgrounding','--enable-precise-memory-info']})
 const page=await browser.newPage({viewport:{width,height}})
 page.on('pageerror',e=>{errors.push(String(e));console.error('PAGE',String(e).slice(0,1500))})
 page.on('console',m=>{if(['error','warning'].includes(m.type())){const t=m.text();if(m.type()==='error')errors.push(t.slice(0,1500));console.log(m.type(),t.slice(0,1500))}})
 const boot=Date.now()
 await page.goto('http://127.0.0.1:'+server.address().port+'/'+query)
 try{await page.waitForFunction(()=>window.ready,null,{timeout:180000})}
 catch(e){console.error(await page.locator('#loading').textContent().catch(()=>''));await browser.close();server.close();throw e}
 const bootMs=Date.now()-boot
 return {page,browser,errors,bootMs,close:async()=>{await browser.close();server.close()}}
}

// Poses are reached with the built-in pilot from fixed seeds. Every entry is
// evaluated in both trees at the same tick with the same weather object.
export const shots={
 survey:[
  ['boulevard-noon',0,420,'front',{hour:12.6}],
  ['boulevard-drone',0,420,'drone',{hour:14.2}],
  ['boulevard-golden',0,420,'front',{hour:17.35,clouds:.18}],
  ['boulevard-dusk',0,420,'front',{hour:18.35,clouds:.3}],
  ['boulevard-night',0,420,'front',{hour:22}],
  ['boulevard-wetnight',0,420,'front',{hour:22,rain:.7,clouds:.9,fog:.2}],
  ['boulevard-rain',0,420,'front',{hour:15,rain:.8,clouds:.9,fog:.25}],
  ['boulevard-snow',0,420,'front',{hour:12,snow:.85,clouds:.8,fog:.3,season:'winter'}],
  ['works-day',1,300,'front',{hour:10}],
  ['circle-day',2,240,'front',{hour:9}],
  ['a6-day',3,500,'front',{hour:14.2}],
  ['a6-golden',3,500,'drone',{hour:17.2,clouds:.35}],
  ['a6-storm',3,500,'front',{hour:14,rain:.95,clouds:1,fog:.3}],
  ['a6-night',3,500,'front',{hour:23}],
  ['meadow-day',4,300,'front',{hour:11}],
  ['meadow-dawn',4,300,'front',{hour:6.6,fog:.35,clouds:.2}],
  ['stone-day',5,300,'front',{hour:15}],
  ['market-day',6,300,'front',{hour:13}],
  ['promenade-day',8,300,'front',{hour:16}],
  ['promenade-night',8,300,'drone',{hour:21.5}],
  ['vignes-golden',14,400,'drone',{hour:16.9,clouds:.4}],
  ['city3dgs-day',20,200,'front',{hour:14.2}]
 ],
 // Conditions of the reference photographs.
 refs:[
  ['ref-overcast',0,420,'front',{hour:13,clouds:.92}],
  ['ref-winter',0,420,'front',{hour:13,clouds:.95,season:'winter'}],
  ['ref-autumn',0,420,'front',{hour:14.5,clouds:.62,season:'autumn'}],
  ['ref-sodium',0,420,'front',{hour:21,clouds:.8,season:'autumn',sodium:true}],
  ['ref-snowtown',0,420,'front',{hour:12,snow:.8,clouds:.9,fog:.3,season:'winter'}],
  ['ref-alpine',5,300,'front',{hour:12,snow:.7,clouds:.9,fog:.42,season:'winter'}],
  ['ref-lane',7,300,'front',{hour:11,snow:.6,clouds:.95,fog:.25,season:'winter'}],
  ['ref-setts',6,300,'front',{hour:13,clouds:.93,season:'winter'}],
  ['ref-street',8,300,'front',{hour:13,clouds:.9,season:'winter'}]
 ],
 // The sixth column waits for a street event: type, distance ahead, moment.
 events:[
  ['event-jaywalk',22,2600,'front',{hour:13,clouds:.5},{type:'jaywalk',gap:21,phase:'active',lateral:4.2}],
  ['event-occluded',22,2600,'front',{hour:16.2,clouds:.3,season:'autumn'},{type:'occluded',gap:22,phase:'active',lateral:3.4}],
  ['event-delivery',22,3600,'front',{hour:10.5,clouds:.8},{type:'delivery',gap:21}],
  ['event-cyclist',22,2600,'front',{hour:18.4,clouds:.2},{type:'cyclist',gap:13}],
  ['event-bluelight',22,2600,'front',{hour:21.6,rain:.6,clouds:.9,fog:.2,sodium:true},{type:'emergency',gap:24}],
  ['event-breakdown',23,3600,'front',{hour:9.5,clouds:.6},{type:'breakdown',gap:24}],
  ['event-triangle',23,3600,'front',{hour:17.2,clouds:.3},{type:'breakdown',gap:66}],
  ['event-debris',23,3600,'front',{hour:12,clouds:.9},{type:'debris',gap:13}],
  ['event-fox',24,3600,'front',{hour:7.1,clouds:.3,fog:.25},{type:'animal',gap:15,phase:'active'}]
 ],
 quick:[
  ['boulevard-noon',0,420,'front',{hour:12.6}],
  ['boulevard-golden',0,420,'front',{hour:17.35,clouds:.18}],
  ['boulevard-wetnight',0,420,'front',{hour:22,rain:.7,clouds:.9,fog:.2}],
  ['a6-day',3,500,'front',{hour:14.2}],
  ['meadow-day',4,300,'front',{hour:11}],
  ['promenade-day',8,300,'front',{hour:16}]
 ]
}
export const digest=b=>createHash('sha256').update(b).digest('hex')
const arg=(k,d)=>process.argv.find(a=>a.startsWith('--'+k+'='))?.slice(k.length+3)??d

export async function render(page,shot,{timing=0,extra={},cfg={}}={}){
 const [name,zone,ticks,view,weather,wait]=shot
 return page.evaluate(async({name,zone,ticks,view,weather,timing,extra,cfg,wait})=>{
  const S=await import('./src/sim.js'),V=await import('./src/view.js')
  const v=lab.view
  const key=JSON.stringify([zone,ticks,cfg,...(wait?[wait]:[])])
  window.__poses??=new Map()
  if(!window.__poses.has(key)){
   const start=more=>S.createSim(zone,{workCrew:true,smoothTraffic:true,orbitPreview:true,refeMode:'original',repeaters:false,cityScan:!!v.world.scan,egoModel:'q4',curbMode:'profile',...cfg,...more})
   let s
   if(wait){
    const ready=()=>s.incidents.active.some(e=>{
     const gap=S.delta(e.s,s.ego.s),a=[...s.people,...s.objects].find(p=>p.id===e.ids.at(-1))
     return e.type===wait.type&&gap>3&&gap<wait.gap&&(!wait.phase||e.phase===wait.phase)&&(wait.lateral==null||Math.abs(a.d)<wait.lateral)
    })
    search:for(let seed=1;seed<40;seed++){
     s=start({seed,incidents:2})
     for(let i=0;i<ticks;i++){S.step(s,{...S.pilot(s),reverse:false});if(ready())break search}
    }
    if(!ready())throw Error('No '+wait.type+' found')
   }else{
    s=start()
    for(let i=0;i<ticks;i++)S.step(s,{...S.pilot(s),reverse:false})
   }
   window.__poses.set(key,s)
  }
  const s=window.__poses.get(key)
  const w={...V.skies,...weather,...extra},gl=v.renderer.getContext()
  const draw=()=>{v.update(s,w);v.show(s,w,view,V.droneDefault)}
  draw();draw()
  const url=v.renderer.domElement.toDataURL('image/jpeg',.95)
  const info={calls:v.renderer.info.render.calls,triangles:v.renderer.info.render.triangles,programs:v.renderer.info.programs?.length,textures:v.renderer.info.memory.textures}
  const times=[],px=new Uint8Array(4)
  for(let i=0;i<timing+8;i++){
   const t=performance.now();draw();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px)
   if(i>=8)times.push(performance.now()-t)
  }
  times.sort((a,b)=>a-b)
  return {name,url,info,contacts:s.contacts,s:s.ego.s,p50:times[times.length>>1],p95:times[Math.floor(times.length*.95)],glError:gl.getError()}
 },{name,zone,ticks,view,weather,timing,extra,cfg,wait})
}
// What a recording stores: the calibrated four-camera set through the
// linear optical pass, as base64 JPEG per camera.
export async function renderRig(page,shot,{timing=0,extra={},cfg={}}={}){
 await render(page,shot,{extra,cfg})
 const [name,zone,ticks,,weather,wait]=shot
 return page.evaluate(async({name,zone,ticks,weather,timing,extra,cfg,wait})=>{
  const {calibratedRig}=await import('./src/calibrated.js'),V=await import('./src/view.js')
  const s=window.__poses.get(JSON.stringify([zone,ticks,cfg,...(wait?[wait]:[])])),w={...V.skies,...weather,...extra},v=lab.view,cams=calibratedRig()
  const text=async x=>{
   x=await x
   if(typeof x==='string')return x
   const b=x instanceof Blob?x:new Blob([x])
   return new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result);f.readAsDataURL(b)})
  }
  const shoot=async()=>{v.update(s,w);const out=await v.captureRig(s,w,cams);return Object.fromEntries(await Promise.all(Object.entries(out).map(async([k,x])=>[k,await text(x)])))}
  const first=await shoot(),again=await shoot()
  const t0=performance.now();for(let i=0;i<timing;i++)await shoot()
  return {name,images:first,repeatable:Object.keys(first).every(k=>first[k]===again[k]),ms:timing?(performance.now()-t0)/timing:0,glError:v.renderer.getContext().getError()}
 },{name,zone,ticks,weather,timing,extra,cfg,wait})
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const tree=arg('tree','stage'),tag=arg('tag',tree),out=path.resolve(arg('out',path.join(project,'stage','shots')))
 await mkdir(out,{recursive:true})
 const only=arg('only',''),list=shots[arg('set','survey')].filter(s=>!only||only.split(',').some(o=>s[0].includes(o)))
 const extra=JSON.parse(arg('extra','{}'))
 const session=await open({tree,width:+arg('w',1600),height:+arg('h',900)})
 console.log('boot',session.bootMs,'ms')
 const rows=[]
 try{
  if(arg('rig',''))for(const shot of list){
   const r=await renderRig(session.page,shot,{extra,timing:+arg('timing',4)})
   for(const [cam,url] of Object.entries(r.images))await writeFile(path.join(out,tag+'-'+r.name+'-'+cam+'.jpg'),Buffer.from(url.split(',')[1],'base64'))
   console.log(r.name.padEnd(20),'rig ms',r.ms.toFixed(1),'repeatable',r.repeatable,'gl',r.glError)
  }
  else for(const shot of list){
   const {url,...row}=await render(session.page,shot,{timing:+arg('timing',24),extra})
   const bytes=Buffer.from(url.split(',')[1],'base64')
   await writeFile(path.join(out,tag+'-'+row.name+'.jpg'),bytes)
   rows.push({...row,weather:shot[4],sha:digest(bytes)})
   console.log(row.name.padEnd(20),'p50',row.p50?.toFixed(1),'p95',row.p95?.toFixed(1),'calls',row.info.calls,'tris',row.info.triangles,'gl',row.glError)
  }
  await writeFile(path.join(out,tag+'.json'),JSON.stringify({tree,bootMs:session.bootMs,errors:session.errors,rows},null,1))
  if(session.errors.length)console.log('ERRORS',session.errors.length)
 }finally{await session.close()}
}
