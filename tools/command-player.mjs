import {launch} from './browser.mjs'
import {resolve} from 'node:path'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const {page,close}=await launch(1700,994,'?test')
const events=[]
page.on('pageerror',err=>events.push(err.message))
const calibrated=process.argv.includes('--calibrated')
const output='evidence/REFe-commands'+(calibrated?'-calibrated':'')
const base=calibrated?'REFe-circle-calibrated-next':'REFe-circle'
const first=calibrated?1020:0,last=calibrated?2070:1020,focus=calibrated?1800:768
const offline=process.argv.includes('--offline'),movie=process.argv.includes('--movie')
const files=[base+'.zip',base+'.commands.json'].map(f=>resolve('evidence/'+f))
let bridge,ff
try{
 await page.setInputFiles('#upload',files)
 await page.waitForFunction(n=>lab.clip?.comparison?.size===n&&lab.clip?.channel==='CAM_F0'&&!lab.clip.loading,1+(last-first)/6)
 await page.evaluate(()=>{
  document.getElementById('fps').textContent='REFe C1    /    REPLAY'
  document.getElementById('toast').hidden=true
  document.querySelectorAll('button').forEach(el=>el.style.transition='none')
  window.showFrame=async tick=>{
   const clip=lab.clip,j=clip.rows.findIndex(r=>r.tick===tick)
   await lab.seek(j)
   lab.render()
   const stamp=clip.rows[clip.image].tick
   const frame=clip.comparison.get(stamp)
   if(!frame||clip.current.tick!==tick||stamp!==tick-tick%6||document.getElementById('paths').hidden)throw Error('Incorrect comparison source')
   return {tick,stamp,alert:document.getElementById('choiceAlert').textContent,
     risk:!document.getElementById('choiceAlert').hidden,
     spread:document.getElementById('choiceDiff4').textContent,score:frame.plans[1].plan.predicted_score}
  }
 })
 await page.mouse.move(8,80)
 const show=async t=>page.evaluate(tick=>window.showFrame(tick),t)
 const report=[]
 for(const tick of calibrated?[1020,1224,1368,1512,1614,1704,1800,1866,1890,2070]:[0,48,453,480,588,663,768,852,882,1020]){
  const frame=await show(tick);report.push(frame)
  if([480,588,768,852,1368,1704,1800,1866].includes(tick))await page.screenshot({path:output+'-'+tick+'.jpg',quality:94})
 }
 console.log(report)
 if(!calibrated)assert.equal(report.find(f=>f.tick===480).risk,false)
 if(!calibrated)assert.equal(report.find(f=>f.tick===588).risk,true)
 else assert.ok(report.some(f=>f.risk&&f.alert.includes('center')))
 await show(focus)
 await page.click('#choice0')
 assert.equal(await page.getAttribute('#choice0','aria-pressed'),'false')
 await page.click('#choice0')
 await page.click('#choiceNext')
 await page.waitForFunction(t=>lab.clip.current.tick===t,focus+6)
 await page.click('#choicePrev')
 await page.waitForFunction(t=>lab.clip.current.tick===t,focus)
 await page.click('#choiceBack')
 assert.equal(await page.isVisible('#paths'),false)
 await page.click('#alternates')
 await page.waitForFunction(()=>!document.getElementById('paths').hidden)
 await page.selectOption('#channel','CAM_R0')
 await page.waitForFunction(()=>lab.clip.channel==='CAM_R0')
 await show(focus+9)
 await page.selectOption('#channel','CAM_F0')
 await page.waitForFunction(()=>lab.clip.channel==='CAM_F0')
 const sizes=[]
 for(const width of [1280,1440,1700]){
  await page.setViewportSize({width,height:width===1700?994:830})
  await show(focus+12)
  const metrics=await page.evaluate(()=>{
   const rect=id=>document.getElementById(id).getBoundingClientRect()
   return {raw:rect('raw').width,paths:rect('paths').width,timelineRight:rect('timeline').right,panelLeft:rect('panel').left,
    panelHeight:rect('panel').height,overflow:document.getElementById('panel').scrollWidth-document.getElementById('panel').clientWidth}
  })
  console.log(width,metrics)
  assert.equal(metrics.raw,metrics.paths)
  assert.ok(metrics.timelineRight<metrics.panelLeft)
  sizes.push({width,...metrics})
  if(width<1700)await page.screenshot({path:'compare'+width+'.jpg',quality:94})
 }
 let live=null
 if(!offline){
  bridge=spawn(process.env.TANI_PYTHON||'python',['-B','tools/bridge.py','--policy','refe','--ui-port',new URL(page.url()).port],{env:{...process.env,TANI_REFE_MODE:'reference'},windowsHide:true,stdio:['ignore','pipe','inherit']})
  await Promise.race([once(bridge.stdout,'data'),once(bridge,'exit').then(()=>{throw Error('Bridge exited')})])
  await show(focus+9)
  const before=await page.evaluate(t=>lab.clip.comparison.get(t),focus+6)
  await page.evaluate(t=>lab.clip.comparison.delete(t),focus+6)
  const reply=page.waitForResponse(r=>r.url().endsWith('/commands')&&r.request().method()==='POST')
  await page.click('#compare')
  const response=await reply
  assert.equal(response.status(),200)
  await page.waitForFunction(t=>lab.clip.pendingChoice==null&&lab.clip.comparison.has(t),focus+6)
  const now=await page.evaluate(t=>lab.clip.comparison.get(t),focus+6)
  assert.deepEqual(now.plans,before.plans)
  live={source:focus+6,state:focus+9,ms:now.elapsed_ms,matching:3}
  console.log(live)
  bridge.kill();bridge=null
 }
 if(movie){
  ff=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate','20','-vcodec','mjpeg','-i','pipe:0','-an','-vcodec','libx264','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',output+'.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
  const done=once(ff,'exit')
  await page.mouse.move(8,80)
  for(let tick=first;tick<=last;tick+=3){
   await show(tick)
   if(tick%300===0)console.log('Encode',tick)
   const image=await page.screenshot({type:'jpeg',quality:94})
   if(!ff.stdin.write(image))await once(ff.stdin,'drain')
  }
  ff.stdin.end()
  const [code]=await done
  assert.equal(code,0)
 }
 await page.click('#exit')
 await page.setInputFiles('#upload',[resolve('evidence/REFe-canal.zip'),files[1]])
 await page.waitForFunction(()=>document.getElementById('toast').textContent.includes('do not match'))
 assert.equal(await page.evaluate(()=>!!lab.clip),false)
 assert.deepEqual(events,[])
 if(!offline)await writeFile(output+'.json',JSON.stringify({live,report,sizes,events,rejectedMismatchedArchive:true},null,2))
}finally{bridge?.kill();if(ff&&!ff.stdin.writableEnded)ff.stdin.end();await close()}
