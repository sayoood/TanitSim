// Capture the real replay interface for the moving shadow test. The first
// pass uses only recorded data. The second pass reads the offline sidecar.
import {launch} from './browser.mjs'
import {resolve} from 'node:path'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const base='evidence/REFe-shadow'
const report=JSON.parse(await readFile(base+'.json','utf8'))
const {page,close}=await launch(1700,994,'?test')
const events=[]
page.on('pageerror',err=>events.push(err.message))
page.on('console',m=>{if(m.type()==='error')events.push(m.text())})
const files=['.zip','.commands.json'].map(f=>resolve(base+f))
const rawOnly=process.argv.includes('--recorded')
let ff,done,count=0
try{
 const movie=process.argv.includes('--movie')
 if(movie){
  ff=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate','20','-vcodec','mjpeg','-i','pipe:0','-an','-vcodec','libx264','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',base+'.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
  done=once(ff,'exit')
 }
 await page.setInputFiles('#upload',files.slice(0,1))
 await page.waitForFunction(()=>lab.clip&&!lab.clip.loading)
 await page.mouse.move(8,80)
 await page.evaluate(()=>{
  document.getElementById('fps').textContent='REFe C1    /    REPLAY'
  document.getElementById('toast').hidden=true
  document.querySelectorAll('button').forEach(el=>el.style.transition='none')
 })
 await page.click('#inspect')
 await page.click('#delayJump')
 const max=report.results.reduce((best,n)=>n.latency>best.latency?n:best)
 await page.waitForFunction(t=>lab.clip.current.tick===t,max.tick)
 const downloading=page.waitForEvent('download')
 await page.click('#driverCSV')
 const output=await downloading
 const buffer=await readFile(await output.path())
 assert.deepEqual(buffer,await readFile(base+'-controls.csv'))
 await page.click('#delayInspect')
 await page.click('#showResponse')
 const near=await page.evaluate(()=>document.getElementById('delayNow').textContent)
 assert.ok(near.includes('Reply available.'))
 await page.waitForFunction(t=>lab.clip.current.tick===t,Math.ceil(max.arrived/3)*3)
 await page.click('#showCapture')
 await page.waitForFunction(t=>lab.clip.current.tick===t,max.tick)
 const pinned=await page.evaluate(async ()=>{
  const {replayPrediction}=await import('./src/delays.js')
  const panel=document.querySelector('#delayUI')
  let hidden=0
  for(const entry of panel.items){
   if(entry.stop==null)continue
   panel.pin=null
   await lab.seek(entry.index)
   if(replayPrediction(lab.clip)?.tick!==entry.r.tick)throw Error('Missing source trajectory')
   document.getElementById('showResponse').click()
   await lab.clip.loading
   if(lab.clip.current.tick!==lab.clip.rows[entry.stop].tick)throw Error('Incorrect reply jump')
   if(entry.stop!==entry.index&&replayPrediction(lab.clip))throw Error('Unrelated trajectory at arrival')
   if(lab.clip.current.prediction)hidden++
  }
  panel.pin=null
  await lab.seek(panel.items[1].index)
  return hidden
 })
 await page.selectOption('#channel','CAM_F0')
 await page.waitForFunction(()=>lab.clip.channel==='CAM_F0')
 const sizes=[]
 for(const width of [1280,1440,1700]){
  await page.setViewportSize({width,height:width===1700?994:830})
  await page.evaluate(async()=>{await lab.seek(lab.clip.index);lab.render()})
  const m=await page.evaluate(()=>{
   const rect=id=>document.getElementById(id).getBoundingClientRect()
   return {raw:rect('raw').width,edge:rect('raw').right,panel:rect('panel').left,timelineRight:rect('timeline').right,plot:rect('delayPlot').width}
  })
  sizes.push({width,...m})
  await page.screenshot({path:'delay'+width+'.jpg',quality:94})
  assert.ok(m.timelineRight<=m.panel+1&&m.edge<=m.panel+1&&m.plot>225)
 }
 await page.mouse.move(4,70)
 const check=async (i,second)=>page.evaluate(async([i,second])=>{
  const run=lab.clip
  await lab.seek(i);lab.render()
  const t=run.current.tick,s=run.rows[run.image].tick
  if(s!==t-t%6||run.index!==i||run.channel!=='CAM_F0')throw Error('Incorrect held sample')
  if(second){
   const row=run.comparison.get(s)
   if(!row||document.getElementById('paths').hidden||!document.getElementById('choiceOrigin').textContent.includes('Offline'))throw Error('Invisible or unverified comparison')
  }else if(!document.getElementById('delayNow').textContent.includes('Viewing tick '+t+'.'))throw Error('Incorrect tick in delay viewer')
  return t
 },[i,second])
 async function film(second){
  let frames=0
  for(let i=0;i<report.states;i++){
   const tick=await check(i,second)
   assert.equal(tick,i*3)
   const still=second?i===116:i===55
   if(movie||still){
    const data=await page.screenshot({type:'jpeg',quality:94})
    if(still)await writeFile(base+(second?'-commands':'-timing')+'.jpg',data)
    if(movie&&!ff.stdin.write(data))await once(ff.stdin,'drain')
   }
   frames++;count++
  }
  console.log(second?'Command review':'Shadow timing',frames)
 }
 await film(false)
 if(!rawOnly){
  await page.click('#exit')
  await page.setInputFiles('#upload',files)
  await page.waitForFunction(n=>lab.clip?.comparison?.size===n&&lab.clip?.channel==='CAM_F0'&&!lab.clip.loading,report.images/4)
  await page.mouse.move(4,70);await film(true)
 }
 if(ff){ff.stdin.end();const [code]=await done;assert.equal(code,0)}
 assert.deepEqual(events,[])
 const log={otherProposalsHidden:pinned,framesChecked:count,states:report.states,summary:report.coverage,driverCSVExact:true,jumpSource:max.tick,jumpTarget:max.arrived,sizes,events}
 console.log(JSON.stringify(log))
 if(!rawOnly)await writeFile(base+'-player.json',JSON.stringify(log,null,2))
}finally{if(ff&&!ff.stdin.writableEnded)ff.stdin.end();await close()}
