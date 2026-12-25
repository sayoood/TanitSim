// Real synchronized browser drive using a selected local C1 adapter.
import {launch} from './browser.mjs'
import {display65} from './avenue-reference.mjs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {writeFile,readFile,statfs} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {resolve,parse} from 'node:path'
import {unpack} from '../src/data.js'
import {beginTrip} from '../src/navigator.js'
import {navigation,step} from '../src/sim.js'
import assert from 'node:assert/strict'
const from=Number(process.argv[2]||2),to=Number(process.argv[3]||11)
const cap=Number(process.argv[4]||360)*6
// Temporary Chromium storage, browser download files and the saved ZIPs
// coexist. Budget from observed four-camera size with room for variability.
const storage=new Map()
for(const dir of [tmpdir(),tmpdir(),'evidence']){
 const volume=parse(resolve(dir)).root
 storage.set(volume,(storage.get(volume)??0)+(1+Math.ceil(cap/6))*1024**2)
}
for(const [root,estimate] of storage){
 const {bavail,bsize}=await statfs(root)
 const free=bavail*bsize
 if(free<estimate)throw Error('Insufficient test storage on '+root+' for this horizon. Estimate '+Math.ceil(estimate/1024**2)+' MiB, available '+Math.floor(free/1024**2)+' MiB.')
}
const rate=process.argv.find(s=>s.startsWith('--ticks='))?.slice(8)
const ticks=Number(rate??6)
assert.ok([6,12,18,24].includes(ticks))
const engine=process.argv.find(v=>v.startsWith('--engine='))?.slice(9)||'auto'
assert.ok(['auto','reference','trt-fp16','trt-graph','trt-review'].includes(engine))
const nativeBytes=process.argv.includes('--native-bytes'),legacyBytes=process.argv.includes('--legacy-bytes')
if(nativeBytes||legacyBytes)assert.ok(!(nativeBytes&&legacyBytes||process.argv.includes('--smooth')||process.argv.includes('--oncoming')||process.argv.includes('--frozen')))
const immediate=process.argv.includes('--fast')
const anticipatory=process.argv.includes('--oncoming')
const frozen=process.argv.includes('--frozen')
const smooth=anticipatory||process.argv.includes('--smooth')
const classic=process.argv.includes('--original')
const pool=process.argv.includes('--workers')
const lens=process.argv.includes('--lens')
const crossLight=process.argv.includes('--cross-lights')
const audi=process.argv.includes('--audi'),q4=process.argv.includes('--q4')
assert.ok(!(audi&&q4))
const windscreen=process.argv.includes('--windshields')
const sideLighting=windscreen||process.argv.includes('--side-streets')
const gloss=sideLighting||process.argv.includes('--boulevard')
const winterNight=process.argv.includes('--snow-night')
const release=process.argv.find(v=>v.startsWith('--revision='))?.slice(11)??'66'
assert.ok(['44','45','46','47','48','49','50','51','52','53','54','55','56','57','58','59','60','61','62','63','64','65','66'].includes(release))
if(q4)assert.ok(+release>=53)
const tires=process.argv.includes('--market-tires')
if(tires)assert.ok(+release>=59&&q4)
if(+release<52)assert.ok(!frozen&&!smooth&&!legacyBytes&&!nativeBytes)
const expectedBuild='TaniWorld 0.'+release+'.0'
if(gloss)assert.ok(+release>=46)
if(lens)assert.ok(+release>=47)
if(sideLighting)assert.ok(+release>=48)
if(crossLight)assert.ok(+release>=49)
if(windscreen||audi)assert.ok(+release>=50)
const unmarked=process.argv.includes('--unmarked')
if(unmarked)assert.ok(+release>=52)
const pace54=process.argv.includes('--pace54')
if(pace54)assert.ok(+release===54&&engine==='trt-graph'&&immediate)
const check=process.argv.includes('--check'),trial55=process.argv.find(v=>v.startsWith('--trial='))?.slice(8)
if(check)assert.ok(!pool&&!pace54&&+release>=55)
if(trial55)assert.ok(/^[abci]$/.test(trial55)&&check&&release==='55')
import {signalVersion} from '../src/signal-assist.js'
const assist=process.argv.includes('--camera-brake')
if(assist)assert.ok(+release>=57&&ticks===6&&(!check||+release>=58))
const prefix=(assist?'evidence/Assist'+release+(check?'Check':'')+'-':trial55?'evidence/Repeat55-'+trial55+'-':check?'evidence/Check'+release+'-':pace54?'evidence/Pace54-':'evidence/REFe-nav-')+(unmarked?'unmarked-':'')+(tires?'tires-':'')+(q4?'q4-':audi?'sportback-':'')+(windscreen?'pane-':'')+(crossLight?'cross-':'')+(sideLighting?'side-':'')+(lens?'lens-':'')+(gloss?'boulevard-':'')+(winterNight?'winter-':'')+(pool?'pool':'serial')+release+'-'+(classic?'original-':'')+from+'-'+to+(anticipatory?'-oncoming-b':smooth?'-smooth':process.argv.includes('--repeat')?'-repeat':'')+(engine==='auto'?'':'-'+engine)+(immediate?'-fast':'')+(frozen?'-26':'')+(nativeBytes?'-32':legacyBytes?'-legacy':'')+(rate?'-ticks'+ticks:'')+(process.argv.includes('--island35')?'-island35':process.argv.includes('--route36')?'-route36':'')
// Hold the renderer constant during the rolling resistance A/B.
const {page,close}=await launch(1280,790,q4?'?bench&vehicle=q4':'?bench&vehicle=concept',release!=='66'?p=>display65(p,Number(release)):frozen?async p=>{
 for(const mod of ['world','pavement','plaza','lighting','view','sky','orchard','slush','expressway','daylight','furniture','verge']){
  const body=await readFile('checkpoint26/src/'+mod+'.js','utf8')
  await p.route('**/src/'+mod+'.js',r=>r.fulfill({contentType:'text/javascript',body}))
 }
}:smooth?async p=>{
 for(const path of ['world.js','pavement.js','plaza.js']){
  const body=await readFile('checkpoint22/src/'+path,'utf8')
  await p.route('**/src/'+path,r=>r.fulfill({contentType:'text/javascript',body}))
 }
}:legacyBytes?async p=>p.addInitScript(()=>Object.defineProperty(Uint8Array,'fromBase64',{value:undefined})):null)
const bridge=spawn(process.env.TANI_PYTHON||'python',['-B',pace54?'tools/pace54.py':(+release===54||+release===55)?'tools/arc54.py':'tools/bridge.py','--policy','refe','--ui-port',new URL(page.url()).port],{env:{...process.env,TANI_REFE_MODE:'reference'},windowsHide:true,stdio:['ignore','pipe','inherit']})
try{
 await Promise.race([once(bridge.stdout,'data'),once(bridge,'exit').then(()=>{throw Error('Bridge exited')})])
 assert.equal(await page.evaluate(async()=> (await import('./src/build.js')).build),expectedBuild)
 if(nativeBytes||legacyBytes)assert.equal(await page.evaluate(()=>typeof Uint8Array.fromBase64==='function'),nativeBytes)
 if(smooth)await page.evaluate(predict=>lab.reset(2,{...lab.state.cfg,rolling:'smooth',oncoming:predict?'anticipate':'legacy'}),anticipatory)
 if(q4){
  assert.equal(await page.evaluate(()=>lab.state.ego.model),'q4')
  await page.click('[data-view="front"]')
 }
 if(audi){
  await page.click('#rig')
  await page.selectOption('#egoModel','Audi A6 e-tron')
  await page.click('#loadEgo')
  await page.click('[data-view="front"]')
 }
 if(+release>=54){
  await page.click('#settings')
  await page.selectOption('#refeControl','Short horizon + DDC')
  if(tires)await page.selectOption('#marketTires','Tire profile · experimental')
 }
 await page.click('#weather')
 if(+release>=54)await page.selectOption('#mainSignals','Near + far side')
 if(unmarked)await page.selectOption('#stonePaint','Unmarked')
 if(crossLight)await page.selectOption('#crossLight','Crossings')
 if(lens)await page.selectOption('#lensGlare','Lens')
 if(gloss)await page.selectOption('#streetReflections',windscreen?'Streets + windshields':sideLighting?'Boulevard + side streets':'Boulevard')
 if(classic)await page.selectOption('#orchardSurfaces','Original')
 assert.equal(await page.inputValue('#orchardSurfaces'),classic?'Original':'Curve wear')
 await page.click('#rig');await page.click('#brown')
 assert.equal(await page.evaluate(()=>lab.rig[0].profile),'c1-caltech')
 await page.click('#navigator')
 await page.selectOption('#tripFrom',String(from))
 await page.selectOption('#tripTo',String(to))
 await page.selectOption('#tripDriver','refe')
 if(rate)await page.selectOption('#tripPlanner',String(ticks))
 if(assist)await page.selectOption('#tripAssist','signal')
 if(pool)await page.selectOption('#tripJPEG','workers')
 if(engine!=='auto'){
  await page.selectOption('#engineChoice',engine)
  await page.waitForFunction(()=>document.querySelector('.engineNote').textContent.startsWith('Ready'),null,{timeout:6000})
  if(immediate)await page.selectOption('#tripPace','immediate')
  if(assist)await page.locator('#tripGo').scrollIntoViewIfNeeded()
  await page.screenshot({path:prefix+'-options.jpg',quality:94})
 }
 if(immediate)await page.selectOption('#tripPace','immediate')
 await page.selectOption('#tripCapture','1024')
 await page.evaluate(({winterNight,gloss,lens,sideLighting,crossLight,windscreen})=>{
  if(winterNight)lab.configure({hour:22.3,fog:.29,season:'winter',clouds:.92,snow:.73,windscreen,...(crossLight?{crossLight:true}:{}),...(sideLighting?{sideLighting:true}:{}),...(lens?{lensGlare:true}:{}),...(gloss?{streetReflections:true}:{})})
  const v=lab.view,draw=v.show
  window.waits={first:0,duplicate:0,heldTicks:[]}
  const seen=new WeakSet()
  v.show=(...args)=>{
   draw(...args)
   const req=lab.controller.abort
   if(req&&!lab.paused&&lab.rec){
    if(seen.has(req))waits.duplicate++
    else{seen.add(req);waits.first++;waits.heldTicks.push(args[0].tick)}
   }
  }
 },{winterNight,gloss,lens,sideLighting,crossLight,windscreen})
 if(check){
  assert.equal(await page.inputValue('#tripCheck'),'direct')
  await page.selectOption('#tripCheck','compare')
 }
 const start=Date.now()
 await page.click('#tripGo')
 if(check){
  await page.waitForSelector('#indexing',{state:'visible'})
  await page.screenshot({path:prefix+'-check.jpg',quality:94})
  await page.waitForSelector('#indexing',{state:'hidden',timeout:45000})
  assert.equal(await page.evaluate(()=>lab.state.tick),0)
 }
 await page.waitForTimeout(250)
 assert.equal(await page.evaluate(()=>lab.state.tick),0)
 for(let tick=60;tick<=cap;tick+=60){
  await page.waitForFunction(t=>lab.state.tick>=t||lab.paused||!lab.rec,tick,{timeout:100000})
  const info=await page.evaluate(()=>[lab.state.tick,lab.state.trip.status,lab.state.meters,lab.controller.state,lab.state.ego.route.remaining,!!lab.rec])
  console.log(engine,...info)
  if(info[1]!=='driving'||!info[5])break
 }
 const info=await page.evaluate(async()=>{
  const {db}=await import('./src/data.js')
  const s=lab.state
  if(lab.rec){document.querySelector('#pause').click();await lab.stopRecording('Test horizon')}
  for(let n=0;n<200;n++){
   if(lab.lastStop?.error)throw Error('Recording stopped at tick '+lab.lastStop.tick+' · '+lab.lastStop.error)
   const keys=await db('getAllKeys')
   if(keys.length===lab.lastStop?.parts){
    window.saved=await db('getAll')
    return {tick:s.tick,seconds:s.time,meters:s.meters,status:s.trip.status,event:s.event,contacts:s.contacts,clamps:s.emergencyClamps,
     remaining:s.ego.route.remaining,parts:keys.length,stop:lab.lastStop,orbitPreview:s.cfg.orbitPreview===true}
   }
   await new Promise(r=>setTimeout(r,150))
  }
  throw Error('Recording incomplete at tick '+lab.state.tick+' · '+(await db('getAllKeys')).length+' of '+lab.lastStop?.parts+' parts available · '+lab.lastStop?.reason)
 })
 info.wallThroughSave_s=(Date.now()-start)/1000
 info.waits=await page.evaluate(()=>window.waits)
 info.rtf=info.seconds/info.wallThroughSave_s
 await page.screenshot({path:prefix+'.jpg',quality:94})
 const frames=[]
 for(let i=0;i<info.parts;i++){
  const name=prefix+'-'+(i+1)+'.zip'
  const dl=page.waitForEvent('download')
  await page.evaluate(async i=>(await import('./src/data.js')).download(saved[i]),i)
  await (await dl).saveAs(name)
  const {meta}=await unpack(new Blob([await readFile(name)]))
  assert.equal(meta.build,expectedBuild)
  if(engine!=='auto')assert.equal(meta.engine,engine)
  assert.equal(meta.orchardWear,!classic)
  assert.equal(meta.syncJPEG,pool?'workers':'serial')
  info.syncJPEG=meta.syncJPEG
  if(check&&i===0){
   assert.ok(meta.cameraCheck)
   info.cameraCheck=meta.cameraCheck
  }else assert.equal(meta.cameraCheck,undefined)
  if(+release>=54){
   assert.equal(meta.config.marketTires===true,tires);assert.equal(meta.config.refeMode,'feedback');assert.equal(meta.config.repeaters,true)
  }
  if(+release>=52){
   assert.equal(meta.unmarked,unmarked)
   info.unmarked=meta.unmarked
  }
  if(+release>=50){
   assert.equal(meta.variants.ego,q4?'q4':audi?'a6':'concept')
   assert.equal(meta.windscreen,windscreen)
   info.egoModel=meta.variants.ego;info.windscreen=meta.windscreen
  }
  if(+release>=49){
   assert.equal(meta.crossLight,crossLight)
   info.crossLight=meta.crossLight
  }
  if(+release>=48){
   assert.equal(meta.sideLighting,sideLighting)
   info.sideLighting=meta.sideLighting
  }
  if(+release>=47){
   assert.equal(meta.lensGlare,lens)
   info.lensGlare=meta.lensGlare
  }
  if(+release>=46){
   assert.equal(meta.streetReflections,gloss)
   info.streetReflections=meta.streetReflections
  }
  info.orchardWear=meta.orchardWear
  assert.equal(meta.config.orbitPreview===true,info.orbitPreview)
  assert.equal(meta.syncTicks??6,ticks)
  assert.equal(meta.syncPace,immediate?'immediate':'paced')
  assert.equal(meta.route.to,to);assert.equal(meta.route.from,from)
  assert.ok(meta.rig.length===4&&meta.rig.every(c=>c.profile==='c1-caltech'))
  frames.push(...meta.frames)
  info.samples=(info.samples||0)+meta.samples
 }
 const sim=beginTrip(from,to,'refe',{orbitPreview:info.orbitPreview,...(tires?{marketTires:true}:{}),...(+release>=54?{refeMode:'feedback',repeaters:true}:{}),...(q4?{egoModel:'q4'}:audi?{egoModel:'a6'}:{}),...(smooth?{rolling:'smooth',oncoming:anticipatory?'anticipate':'legacy'}:{})})
 info.rolling=smooth?'smooth':'reference'
 info.visualRevision=frozen?'26':smooth?'22 street modules':await page.evaluate(async()=> (await import('./src/build.js')).build)
 if(winterNight){
  assert.ok(frames.every(f=>f.weather.snow===.73&&f.weather.hour===22.3&&f.weather.fog===.29&&f.weather.clouds===.92))
  info.winterNight=true
 }
 info.engine=engine
 info.syncTicks=ticks
 info.pace=immediate?'immediate':'paced'
 info.oncoming=sim.cfg.oncoming
 info.actualTrafficMode=await page.evaluate(()=>lab.state.cfg.oncoming)
 assert.equal(info.actualTrafficMode,info.oncoming)
 let cmd,applied=0,commands={},errors=0,maxDelta=0
 const ms=[],wait=[]
 for(const f of frames){
  while(sim.tick<f.tick){
   assert.ok(cmd&&sim.tick-cmd.tick<ticks)
   step(sim,cmd);applied++
  }
  const nav=navigation(sim.ego.s,sim.ego)
  assert.equal(nav.command,f.nav.command)
  maxDelta=Math.max(maxDelta,Math.hypot(sim.ego.x-f.ego.x,sim.ego.z-f.ego.z))
  if(f.result){
   assert.equal(f.tick%ticks,0)
   cmd=f.result
   assert.equal(cmd.tick,f.tick)
   assert.equal(cmd.plan.scale,1)
   assert.equal(cmd.plan.cameraBrake?.version,assist?signalVersion:undefined)
   if(+release>=54)assert.equal(cmd.plan.tracker,+release>=56?'arc-ddc-v2':'arc-ddc-v1')
   assert.equal(cmd.plan.accelerator,pace54?'forward-fit-2s-v1':undefined)
   if(q4)assert.equal(cmd.plan.wheelbase_m,2.764)
   else if(audi)assert.equal(cmd.plan.wheelbase_m,2.95)
   assert.equal(cmd.plan.profile,engine==='auto'?'reference':engine)
   const reviewed=engine==='trt-review'&&cmd.plan.review.triggered
   assert.equal(cmd.plan.dtype,engine.startsWith('trt')&&!reviewed?'mixed-fp16-fp32':'torch.float32')
   if(engine.startsWith('trt'))assert.equal(cmd.plan.graph,engine==='trt-graph'||engine==='trt-review'&&!reviewed)
   if(engine==='trt-review'){
    const r=cmd.plan.review
    assert.equal(r.margin<=.0001,reviewed)
    if(reviewed)(info.reviews??=[]).push({tick:f.tick,before:r.mixed_index,after:cmd.plan.index,margin:r.margin})
   }
   if(pool)wait.push(cmd.jpegWaitMs)
   ms.push(cmd.latencyMs);commands[nav.command]=(commands[nav.command]||0)+1
  }
  if(f.request==='failedOrCancelled')errors++
 }
 while(sim.tick<info.tick){
  assert.ok(cmd&&sim.tick-cmd.tick<ticks)
  step(sim,cmd);applied++
 }
 ms.sort((a,b)=>a-b)
 if(pool){
  assert.ok(wait.length===ms.length&&wait.every(x=>Number.isFinite(x)&&x>=0))
  wait.sort((a,b)=>a-b)
  info.jpegWaitMedianMs=wait[Math.floor(wait.length/2)]
 }
 Object.assign(info,{predictions:ms.length,medianMs:ms[Math.floor(ms.length*.5)],p95Ms:ms[Math.floor(ms.length*.95)],under100:ms.filter(v=>v<=100).length,
  under400:ms.filter(v=>v<=400).length,applied,states:frames.length,maxDelta,commands,errors,reconstructed:sim.trip.status})
 assert.equal(info.samples,(Math.floor(info.tick/6)+1)*4)
 console.log(info)
 await writeFile(prefix+'.json',JSON.stringify(info,null,2))
 assert.ok(ms.length>0&&maxDelta<1e-7&&errors===0)
 assert.equal(sim.trip.status,info.status)
 await page.evaluate(async()=>{await lab.openRun(saved.map(r=>r.blob));lab.seek(0);lab.render()})
 assert.equal(await page.evaluate(()=>lab.clip.rows.length),frames.length)
 console.log('Reopened',info.parts,'parts with',frames.length,'rows')
 if(assist){
  // Exercise an assisted trip with the recorder off. Returning from a
  // paused replay must preserve the camera evidence count and planner tick.
  await page.evaluate(({from,to,engine})=>{
   lab.exitReplay()
   lab.startTrip(from,to,'refe',0,engine,true,6,'serial',null,true)
   document.querySelector('#pause').click()
   lab.advance(1)
  },{from,to,engine})
  await page.waitForFunction(()=>lab.controller.completed===0,null,{timeout:16000})
  const restored=await page.evaluate(async()=>{
   const r=lab.controller.last
   lab.setMode(4)
   lab.startRecording()
   if(lab.rec||!r||lab.controller.last!==r)return false
   await lab.openRun(saved.map(r=>r.blob))
   if(!lab.clip)return false
   lab.exitReplay()
   if(!lab.paused||lab.controller.last!==r||lab.controller.completed!==0||lab.controller.replies!==1)return false
   lab.advance(6)
   return lab.state.tick===6
  })
  assert.equal(restored,true)
  await page.waitForFunction(()=>lab.controller.completed===6,null,{timeout:16000})
  assert.equal(await page.evaluate(()=>lab.controller.replies===2&&lab.state.trip.status==='driving'),true)
  console.log('Assisted drive resumed across Replay at tick 6 without reprocessing tick 0')
 }
 if(engine==='trt-review'&&info.reviews?.length){
  await page.click('#inspect')
  const mixed=frames.findIndex(f=>f.result&&!f.result.plan.review.triggered)
  const review=frames.findIndex(f=>f.result?.plan.review?.triggered)
  assert.ok(mixed>=0&&review>=0)
  const labels=[]
  for(const i of [mixed,review,mixed,review]){
   await page.evaluate(async i=>{await lab.seek(i);lab.render()},i)
   const label=await page.locator('#recordedEngine').innerText()
   const p=frames[i].result.plan
   assert.ok(label.includes(p.review.triggered?'Native FP32':'FP16 graph'))
   assert.ok(label.includes(p.review.margin.toPrecision(10)))
   labels.push({i,tick:frames[i].tick,label})
  }
  await writeFile(prefix+'-labels.json',JSON.stringify(labels,null,2))
  await page.screenshot({path:prefix+'-review.jpg',quality:94})
  console.log('Precision review and return seek verified')
 }
}finally{bridge.kill();await close()}
