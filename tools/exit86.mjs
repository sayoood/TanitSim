// Capture the installed, unmodified HUD at 15 samples per simulated second.
import {chromium} from 'playwright-core'
import {readFile,writeFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {digest} from './cases.mjs'
import assert from 'node:assert/strict'
const baseline=JSON.parse(await readFile('evidence/arrows86.json')).results[0]
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=d3d11']})
const page=await browser.newPage({viewport:{width:1440,height:810}})
const frames=[],bytes=[],errors=[],held=new Set(),url='http://127.0.0.1:4173/?test&vehicle=q4'
page.on('pageerror',e=>errors.push(String(e)))
try{
 await page.goto(url)
 await page.waitForFunction(()=>window.ready,null,{timeout:85000})
 const build=await page.evaluate(async()=>(await import('./src/build.js')).build)
 assert.equal(build,'TaniWorld 0.86.1')
 // Keep the earlier input regression unchanged. For the film, lift off
 // before the 50 km/h limit and finish the street with a controlled stop.
 const actions={...baseline.actions,8520:['-ArrowUp'],8580:['+ArrowDown'],8670:['-ArrowDown']}
 const ticks=new Set(Object.keys(actions).map(Number))
 for(let i=8220;i<=8680;i+=4)ticks.add(i)
 let last=0
 for(const t of [...ticks].sort((a,b)=>a-b)){
  const save=t>=8220&&t%4===0
  const row=await page.evaluate(([n,save])=>{
   lab.advance(n)
   if(save)lab.render()
   const s=lab.state,{model,x,z,v,h,throttle,steer,gear}=s.ego
   return {tick:s.tick,model,x,z,v,h,throttle,steer,gear,metres:s.meters,
      contacts:s.contacts,guard:s.emergencyClamps,status:document.querySelector('#status').textContent}
  },[t-last,save])
  assert.equal(row.tick,t)
  const ref=baseline.rows.find(r=>r.tick===t)
  if(t<=8520&&ref)for(const k of Object.keys(row))if(k!=='status')assert.equal(row[k]||0,ref[k]||0,k+' at '+t)
  if(save){
   const image=await page.screenshot({type:'jpeg',quality:94})
   frames.push({...row,held:[...held],sha256:digest(image)})
   bytes.push(image)
   if(t===8340)assert.match(row.status,/Stopped in Drive.*↑/)
   if(t>8340)assert.doesNotMatch(row.status,/Stopped in Drive/)
   assert.ok(!row.contacts&&!row.guard)
  }
  for(const entry of actions[t]||[]){
   const key=entry.slice(1)
   if(entry[0]==='+'){await page.keyboard.down(key);held.add(key)}
   else{await page.keyboard.up(key);held.delete(key)}
  }
  last=t
 }
 assert.equal(held.size,0)
 assert.deepEqual(errors,[])
 assert.equal(frames.length,116)
 assert.ok(frames.every(r=>r.v*3.6<50))
 assert.ok(frames.at(-1).x>37&&Math.abs(frames.at(-1).h-Math.PI/2)<.05)
 assert.equal(frames.at(-1).v,0)
 const src=Buffer.concat(bytes),file='evidence/TaniWorld-exit86.mp4'
 await writeFile('exit86.mjpg',src)
 const enc=spawnSync('ffmpeg',['-v','error','-y','-f','mjpeg','-framerate','15','-i','exit86.mjpg','-c:v','libx264','-preset','veryfast','-threads','4','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',file],{windowsHide:true})
 assert.equal(enc.status,0,enc.stderr.toString())
 const info=JSON.parse(spawnSync('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,nb_read_frames,duration,width,height','-of','json',file],{windowsHide:true}).stdout).streams[0]
 assert.equal(Number(info.nb_read_frames),frames.length)
 await writeFile('evidence/exit86.json',JSON.stringify({build,url,actions,errors,frames,info,mjpeg:digest(src),mp4:digest(await readFile(file))}))
 console.log(info,frames[30].status,frames.at(-1).metres)
}finally{await browser.close()}