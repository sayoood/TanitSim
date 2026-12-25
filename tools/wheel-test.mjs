// End-to-end test through the same browser API a USB driver would expose.
// No physical wheel, device identity, FFB or real device polling is claimed.
import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import {resolve} from 'node:path'
import {strict as assert} from 'node:assert'
const {page,close}=await launch(1640,984,'?test')
const report={devices:'Simulated Gamepad API, no physical hardware',checks:[],frames:0},errors=[]
const movie=process.argv.includes('--movie')
page.on('pageerror',e=>errors.push(e.message))
page.setDefaultTimeout(7500)
let ff,done
try{
 if(movie){
  ff=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate','20','-vcodec','mjpeg','-i','pipe:0','-an','-vcodec','libx264','-preset','veryfast','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart','evidence/TaniWorld-wheel.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
  done=once(ff,'exit')
 }
 await page.evaluate(()=>{
  const wheel={id:'Test steering unit',connected:true,index:0,axes:[.042,0,.08],buttons:[]}
  const pedals={id:'Test pedal unit',connected:true,index:2,axes:[.97],buttons:[{value:.01}]}
  window.controls={wheel,pedals,connected:true}
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[wheel,null,controls.connected?pedals:null,null]})
  Object.defineProperty(document,'hasFocus',{configurable:true,value:()=>!window.simulatedBlur})
  const fps=document.querySelector('#fps');fps.textContent='SIMULATED INPUTS'
  fps.style.color='#ffd08a'
  lab.reset(0,{density:0,sideTraffic:0,promenade:0,walkers:0,transit:0})
  lab.chooseView('cabin');lab.render()
  window.movement=(x=0,t=0,b=0)=>{
   wheel.axes[2]=.08-x*(x<0?.85:.91)
   pedals.axes[0]=.97-1.91*t
   pedals.buttons[0].value=.01+b*.98
  }
  window.stepTest=n=>{
   lab.advance(n);lab.render()
   const {ego:e,tick,contacts}=lab.state
   return {tick,speed:e.v,throttle:e.throttle,steer:e.steer,braking:e.braking,wheel:e.wheel,contacts}
  }
 })
 async function snapshot(id,repeat=1){
  if(!id&&!movie)return
  const b=await page.screenshot({type:'jpeg',quality:94})
  if(id)await writeFile('evidence/wheel-'+id+'.jpg',b)
  if(movie)for(let k=0;k<repeat;k++){
   if(!ff.stdin.write(b))await once(ff.stdin,'drain')
   report.frames++
  }
 }
 async function move(x=0,t=0,b=0){
  await page.evaluate(a=>movement(...a),[x,t,b])
  await page.waitForTimeout(82)
 }
 const check=async n=>{
  const q=await page.evaluate(n=>stepTest(n),n)
  report.checks.push(q)
  return q
 }
 const drive=async(n,id)=>{
  let recent
  for(let i=1;i<=n;i++){
   recent=await page.evaluate(n=>stepTest(n),3)
   await snapshot(i===n?id:null)
  }
  report.checks.push(recent);return recent
 }
 await page.click('#settings');await page.click('#wheelSetupButton')
 await page.mouse.move(10,80);await check(3)
 assert.equal(report.checks.at(-1).tick,0)
 const next=async()=>{await page.click('#wheelAccept');await page.mouse.move(10,80)}
 const sequence=[['center',0,0,0],['left',-1,0,0],['right',1,0,0],['accelerator',0,1,0],['brake',0,0,1]]
 for(const [id,x,t,b] of sequence){
  await move(x,t,b)
  await snapshot(['center','left'].includes(id)?id:null,21)
  await next()
 }
 await move(.5,.7,.35)
 assert.equal(await page.locator('#wheelAccept').isDisabled(),true)
 await snapshot('inputs',43)
 await move();await next()
 const locked=await check(1)
 assert.equal(locked.wheel.state,'neutral')
 await page.waitForTimeout(340)
 assert.equal((await check(5)).wheel.state,'ready')
 await move(.07,.86,0)
 const entering=await check(6)
 assert.equal(entering.wheel.state,'ready')
 assert.ok(entering.throttle>.8)
 await page.evaluate(()=>{
  lab.startRecording()
  document.getElementById('toast').hidden=true
 })
 const uninterrupted=await check(3)
 assert.equal(uninterrupted.wheel.state,'ready')
 assert.equal(uninterrupted.throttle,entering.throttle)
 assert.ok(uninterrupted.speed>entering.speed)
 await page.click('#drive')
 const tab=await check(3)
 assert.equal(tab.wheel.state,'ready')
 await page.mouse.move(10,80)
 const fast=await drive(51,'drive')
 assert.ok(fast.speed>8&&fast.wheel.steer>0&&fast.contacts===0)
 await move(-.066,.13,.22)
 const slowing=await drive(17)
 assert.ok(slowing.speed<fast.speed&&slowing.wheel.steer<0)
 await move(0,.84)
 await page.keyboard.down('Space')
 const stopping=await check(3)
 assert.equal(stopping.throttle,0)
 assert.equal(stopping.braking,1)
 await page.keyboard.up('Space')
 await drive(25)
 await page.evaluate(()=>{controls.connected=false})
 const lost=await check(3)
 assert.equal(lost.wheel.state,'missing')
 assert.equal(lost.throttle,0)
 assert.equal(lost.braking,1)
 const stopped=await drive(31,'disconnected')
 assert.equal(stopped.speed,0)
 await page.evaluate(()=>{controls.connected=true})
 assert.equal((await check(3)).wheel.state,'neutral')
 await drive(12)
 assert.equal(report.checks.at(-1).speed,0)
 await move()
 await check(3);await page.waitForTimeout(340)
 assert.equal((await check(3)).wheel.state,'ready')
 await move(0,.6)
 await drive(32)
 await page.evaluate(()=>{window.simulatedBlur=true})
 assert.equal((await check(3)).wheel.state,'focus')
 await page.evaluate(()=>{window.simulatedBlur=false})
 assert.equal((await check(3)).wheel.state,'neutral')
 await move()
 await drive(18)
 const clock=await page.evaluate(async()=>{
  const {download,unpack}=await import('./src/data.js')
  const {openTimeline}=await import('./src/timeline.js')
  const {metricsCSV,wheelCSV}=await import('./src/analysis.js')
  const frozen=await lab.stopRecording()
  const run=await openTimeline([frozen.blob])
  const {meta}=await unpack(frozen.blob)
  const inputs=run.rows.flatMap(r=>r.wheelInputs??[])
  if(inputs.some((v,i)=>v.tick!==run.rows[0].tick+i))throw Error('Timing gap')
  window.wheelDownload=()=>download(frozen)
  window.replayDemo=()=>lab.openRun(frozen.blob)
  const serialized=JSON.stringify(meta)
  return {inputs:inputs.length,csvInputs:wheelCSV(run.rows).trim().split('\n').length-1,start:run.rows[0].tick,end:run.rows.at(-1).tick,rows:run.rows.length,images:meta.samples,
   saved:run.rows.filter(r=>r.wheelStatus).length,states:[...new Set(run.rows.map(r=>r.wheelStatus))],
   leakedName:['Test steering unit','Test pedal unit'].some(t=>serialized.includes(t)),csv:metricsCSV(run.rows).includes(',missing,'),
   contacts:lab.state.contacts}
 })
 report.recording=clock
 assert.equal(clock.inputs,clock.end-clock.start+1)
 assert.equal(clock.csvInputs,clock.inputs)
 assert.ok(clock.csv&&!clock.leakedName&&clock.rows===clock.saved&&clock.contacts===0)
 assert.deepEqual(clock.states.sort(),['focus','missing','neutral','ready'])
 const save=page.waitForEvent('download')
 await page.evaluate(()=>wheelDownload())
 await (await save).saveAs(resolve('evidence/TaniWorld-wheel.zip'))
 await move()
 await check(3);await page.waitForTimeout(330);await check(3)
 await move(0,.82)
 assert.equal((await check(3)).wheel.state,'ready')
 await page.evaluate(()=>replayDemo())
 await page.click('#inspect')
 const downloadCSV=page.waitForEvent('download')
 await page.click('#wheelCSV')
 await (await downloadCSV).saveAs(resolve('evidence/wheel-inputs.csv'))
 await page.evaluate(()=>lab.exitReplay())
 assert.equal((await check(3)).wheel.state,'neutral')
 await page.keyboard.press('k')
 await page.keyboard.down('w')
 const keyboard=await check(21)
 await page.keyboard.up('w')
 assert.ok(!keyboard.wheel&&keyboard.speed>1)
 await page.click('#settings');await page.click('#wheelSetupButton')
 assert.equal(await page.locator('#wheelTitle').textContent(),'Check response')
 assert.deepEqual(errors,[])
 if(ff){ff.stdin.end();assert.equal((await done)[0],0)}
 console.log(report.recording,report.frames)
 await writeFile('evidence/wheel-test.json',JSON.stringify(report,null,2))
}catch(e){
 await page.screenshot({path:'wheel-error.jpg'})
 console.error(await page.evaluate(()=>[document.getElementById('wheelWarning')?.textContent,document.getElementById('wheelTitle')?.textContent,lab.state.tick,lab.state.ego]))
 throw e
}finally{if(ff&&!ff.stdin.writableEnded)ff.stdin.end();await close()}

