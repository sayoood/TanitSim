// Run the archived controls on the live simulator. This is a fixed-input
// rendering experiment. It does not evaluate a policy or modify the ZIPs.
import {display58} from './avenue-reference.mjs'
import {launch} from './browser.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import {digest} from './cases.mjs'
import {unpack} from '../src/data.js'
import assert from 'node:assert/strict'
const tag=process.argv.find(s=>s.startsWith('--tag='))?.slice(6)||'control'
assert.match(tag,/^[a-z0-9-]+$/)
const delay=+(process.argv.find(s=>s.startsWith('--delay='))?.slice(8)??180)
const repeat=process.argv.includes('--repeat')
const sample=process.argv.includes('--raw')
const stable=process.argv.includes('--stable')
const suspend=process.argv.includes('--suspend')
const cpu=process.argv.includes('--cpu-map')
const quiet=process.argv.includes('--quiet')
const omit=process.argv.includes('--no-hud')
const manual=process.argv.includes('--manual')
const preset=process.argv.includes('--prime')
const through=process.argv.includes('--through-end')
assert.ok(!(manual&&through))
const historic=process.argv.includes('--legacy')||stable||suspend||cpu||quiet||omit
assert.ok([stable,suspend,cpu,quiet,omit].filter(Boolean).length<=1)
assert.ok(Number.isFinite(delay)&&delay>=0)
const ref=JSON.parse(await readFile('evidence/assist57-turn.json')).original
const steps=[],archive=[],camNames=[]
for(const part of ref.files){
 const raw=await readFile(part.path)
 assert.equal(digest(raw),part.sha256)
 const {meta,files}=await unpack(new Blob([raw]))
 if(!camNames.length)camNames.push(...meta.rig.map(c=>c.name))
 for(const f of meta.frames.filter(f=>f.result)){
  steps.push({tick:f.tick,ego:f.ego,cmd:f.result,nav:f.nav,weather:f.weather})
  archive.push(camNames.map(c=>digest(files[f.paths[c]])))
 }
}
const probe=JSON.parse(await readFile('evidence/motion58-a.json'))
const errors=[]
const {page,close}=await launch(1280,790,manual?'?test&vehicle=concept':'?bench&vehicle=concept',async p=>{
 await display58(p,historic?57:58)
 p.on('pageerror',e=>errors.push(String(e)))
 if(stable){
  const source=JSON.parse(await readFile('tools/display-57.json')).main.body
  const s=source.replace("$('fps').textContent='SYNC'", "if($('fps').textContent!=='SYNC')$('fps').textContent='SYNC'").replace("if(++num&&now-fpsTime>=800){","if(!controller.abort&&++num&&now-fpsTime>=800){")
  assert.notEqual(source,s)
  await p.route('**/src/main.js',r=>r.fulfill({contentType:'text/javascript',body:s}))
 }
 if(suspend){
  const source=JSON.parse(await readFile('tools/display-57.json')).main.body
  assert.ok(source.includes('if(mode===4&&controller.abort){'))
  await p.route('**/src/main.js',r=>r.fulfill({contentType:'text/javascript',body:source.replace('if(mode===4&&controller.abort){',`if(mode===4&&controller.abort){
   if(!sensorPaint&&presented===controller.abort){requestAnimationFrame(animate);return}`)}))
 }
 if(cpu){
  const source=await readFile('src/hud.js','utf8')
  await p.route('**/src/hud.js',r=>r.fulfill({contentType:'text/javascript',body:source.replace("getContext('2d')","getContext('2d',{willReadFrequently:true})")}))
 }
 if(quiet){
  const source=JSON.parse(await readFile('tools/display-57.json')).main.body
  assert.ok(source.includes('renderHud(sim,w);waitingDraw=now'))
  await p.route('**/src/main.js',r=>r.fulfill({contentType:'text/javascript',body:source.replace('renderHud(sim,w);waitingDraw=now','waitingDraw=now')}))
 }
 if(omit){
  const source=JSON.parse(await readFile('tools/display-57.json')).main.body
  assert.ok(source.includes(' instruments(state,env)'))
  await p.route('**/src/main.js',r=>r.fulfill({contentType:'text/javascript',body:source.replace(' instruments(state,env)','')}))
 }
 await p.route('http://127.0.0.1:8787/runtime',r=>r.fulfill({status:200,json:{default:'reference',available:['trt-graph']},headers:{'access-control-allow-origin':'*'}}))
})
try{
 await page.click('#rig')
 await page.selectOption('#egoModel','Audi A6 e-tron')
 await page.click('#loadEgo')
 await page.click('[data-view="front"]')
 await page.click('#settings')
 await page.selectOption('#refeControl','Short horizon + DDC')
 await page.click('#weather')
 await page.selectOption('#mainSignals','Near + far side')
 await page.selectOption('#streetReflections','Streets + windshields')
 await page.click('#rig');await page.click('#brown')
 await page.evaluate(async({steps,delay,repeat,sample,preset,through})=>{
  const {decodeURL}=await import('./src/data.js')
  const sha=async data=>new Uint8Array(await crypto.subtle.digest('SHA-256',data)).toHex()
  const wait=ms=>new Promise(r=>setTimeout(r,ms))
  const v=lab.view
  const serial=HTMLCanvasElement.prototype.toDataURL
  let pixels=[]
  if(sample)HTMLCanvasElement.prototype.toDataURL=function(...args){
   const url=serial.apply(this,args)
   if(this.width===960&&this.height===512&&args[0]==='image/jpeg'){
    pixels.push(this.getContext('2d').getImageData(0,0,this.width,this.height).data)
   }
   return url
  }
  window.rows=[]
  window.finished=false
  window.error58=''
  const real=window.fetch
  window.fetch=async (url,args)=>{
   if(!String(url).endsWith('/step/trt-graph'))return real(url,args)
   const start=performance.now()
   try{
    const p=JSON.parse(args.body),s=steps[rows.length],e=lab.state.ego
    if(!s||s.tick!==p.tick||s.nav.command!==p.navigation.command||Math.hypot(s.ego.x-e.x,s.ego.z-e.z)>1e-8)throw Error('Incorrect input at '+p.tick)
    const rgb=sample?pixels.splice(0).map(sha):[]
    const a=p.cameras.map(c=>sha(decodeURL(c.jpeg)))
    let b=[]
    if(repeat){
     v.update(lab.state,weather)
     b=lab.rig.map(c=>sha(decodeURL(v.sensor(lab.state,weather,c,false,null,.92))))
    }
    pixels.length=0
    rows.push({tick:p.tick,delay,ms:start,a:await Promise.all(a),b:await Promise.all(b),rgb:await Promise.all(rgb)})
    if(!through&&rows.length===steps.length){document.querySelector('#pause').click();window.finished=true}
    await wait(Math.max(0,delay-performance.now()+start))
    return new Response(JSON.stringify(s.cmd),{headers:{'content-type':'application/json'}})
   }catch(e){window.error58=String(e);throw e}
  }
  const weather=steps[0].weather
  if(preset){
   const {beginTrip}=await import('./src/navigator.js')
   const sim=beginTrip(9,8,'refe',lab.state.cfg)
   for(let i=0;i<10;i++){
    v.update(sim,weather)
    for(const c of lab.rig)v.sensor(sim,weather,c,false,null,.92)
    v.show(sim,weather,'front')
   }
   pixels.length=0
  }
  lab.startTrip(9,8,'refe',1024,'trt-graph',true,6,'serial')
 },{steps,delay,repeat,sample,preset,through})
 if(manual)await page.evaluate(async()=>{
  for(let i=0;i<110&&!window.finished&&!window.error58;i++){
   lab.render()
   while(lab.controller.abort)await new Promise(r=>setTimeout(r,5))
   if(!lab.controller.last)break
   await new Promise(requestAnimationFrame)
   lab.advance(6)
  }
 })
 await page.waitForFunction(()=>window.finished||window.error58||(lab.state.trip&&lab.state.trip.status!=='driving'),null,{timeout:120000})
 const out=await page.evaluate(async()=>({rows,error58,finished,build:(await import('./src/build.js')).build,failure:lab.controller.failure,
  end:{tick:lab.state.tick,status:lab.state.trip.status,event:lab.state.event,contacts:lab.state.contacts,meters:lab.state.meters}}))
 if(through){
  assert.equal(out.end.tick,ref.result.tick)
  for(const key of ['status','event','contacts'])assert.equal(out.end[key],ref.result[key])
  assert.ok(Math.abs(out.end.meters-ref.result.meters)<1e-8)
  out.finished=true
  console.log('Reconstructed terminal state',out.end)
 }
 assert.ok(!out.error58&&out.finished,JSON.stringify([out.error58,out.failure]))
 assert.deepEqual(errors,[])
 const list=out.rows.flatMap((r,i)=>camNames.map((name,j)=>{
  const prior=probe.rows[i*4+j]
  assert.equal(prior.pass,0);assert.equal(prior.tick,r.tick);assert.equal(prior.cam,name)
  if(sample)assert.equal(r.rgb.length,4)
  return {cam:name,tick:r.tick,archive:r.a[j]===archive[i][j],fast:r.a[j]===prior.jpeg,
   redraw:repeat?r.a[j]===r.b[j]:null,redrawFast:repeat?r.b[j]===prior.jpeg:null,
   rgb:sample?r.rgb[j]===prior.rgb:null}
 }))
 assert.equal(list.length,archive.length*4)
 assert.equal(list.length,probe.rows.filter(item=>item.pass===0).length)
 const counts=Object.fromEntries(['archive','fast','redraw','redrawFast','rgb'].map(k=>[k,list[0][k]==null?null:list.filter(a=>a[k]===false).length]))
 console.log('Differences,',list.length,'images',counts)
 console.log('First mismatches',list.filter(r=>!r.fast).slice(0,4))
 await writeFile('evidence/drive58-'+tag+'.json',JSON.stringify({tag,historic,through,delay,stable,suspend,cpu,quiet,omit,manual,repeat,sample,preset,counts,...out,list}))
}finally{await close()}
