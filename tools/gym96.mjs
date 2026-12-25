import {launch} from './browser.mjs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const trace=JSON.parse(await readFile(new URL('../evidence/rl96-ramp.json',import.meta.url)))
const errors=[],id=process.argv.includes('--installed')?'installed':'stage'
assert.equal(trace.schema,'tanitrl/1')
assert.ok(trace.actions.length<18001)
const {page,close}=await launch(1500,930,'?test&vehicle=q4',p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
})
try{
 await page.click('#runGraph')
 await page.selectOption('#gfPreset','TanitRL')
 await page.click('#gfApply')
 await page.evaluate(()=>lab.advance(60))
 assert.equal(await page.evaluate(()=>lab.graph.count),10)
 await page.screenshot({path:'evidence/rl96-'+id+'-graph.png'})
 await page.click('#gfExit')
 const checks=await page.evaluate(async()=>{
  const {episode}=await import('./src/tanitrl.js'),{skies,droneDefault}=await import('./src/view.js')
  const v=lab.view,w={...skies},photos={}
  for(const [task,name,side] of [[11,'P1-south',1],[12,'P2-north',-1],[12,'P2-south',1],[13,'P3-north',-1],[13,'P3-south',1],[11,'P1-north',-1]]){
   const s=episode({scenario:'parking',task}).sim
   // Place a survey camera in the aisle on the task's start deck.
   Object.assign(s.ego,{x:side===1?-13.5:0,z:4200+side*2,h:side>0?Math.PI:0})
   v.update(s,w);v.show(s,w,'front',droneDefault)
   photos[name]=v.renderer.domElement.toDataURL('image/jpeg',.955).split(',')[1]
  }
  return photos
 })
 for(const [name,value] of Object.entries(checks))await writeFile('evidence/deck97-'+id+'-'+name+'.jpg',Buffer.from(value,'base64'))
 const replay=await page.evaluate(async trace=>{
  const {episode}=await import('./src/tanitrl.js'),{skies,droneDefault}=await import('./src/view.js')
  const env=episode(trace.options),s=env.sim,w={...skies},v=lab.view
  const screen=document.createElement('canvas'),c=screen.getContext('2d')
  screen.width=1440;screen.height=810
  let i=0,frame=0,result=env.initial
  function picture(score=0,reason=''){
   const p=s.ego.parking
   v.update(s,w)
   v.show(s,w,s.tick<320||s.tick>796?'drone':'front',droneDefault)
   const image=v.renderer.domElement
   c.drawImage(image,0,0,1440,810)
   c.fillStyle='rgba(6,15,19,.88)'
   c.beginPath();c.roundRect(32,32,418,84,12);c.fill()
   function title(s,x,y,tone='#fff',size=22){
    c.font='600 '+size+'px Arial';c.fillStyle=tone;c.fillText(s,x,y)
   }
   title('TANITRL GYM     /     POLICY REPLAY',53,62,'#57efd5',16)
   title('Tanit Garage     P'+(s.garage.job.level+1)+' to P'+(s.garage.goal.level+1),53,95)
   c.fillStyle='rgba(6,15,19,.91)'
   c.beginPath();c.roundRect(32,680,1376,98,14);c.fill()
   const info={total:score,success:reason==='success'}
   for(const [j,[k,value]] of [
     ['POLICY',info.success?'Settled':'Ramp descent'],['VELOCITY',(s.ego.v*3.6).toFixed(1)+' km/h'],
     ['TO TARGET',p.distance.toFixed(2)+' m'],['CONTACTS',String(s.contacts)],
     ['RETURN',info.total.toFixed(2)],['TIME',(s.tick/60).toFixed(2)+' s']
   ].entries()){
    title(k,58+224*j,713,'#b8c6cc',15)
    title(value,58+224*j,752,j===0?'#64f7db':'white',26)
   }
   return screen.toDataURL('image/jpeg',.965).split(',')[1]
  }
  window.videoStep96=()=>{
   const batch=[]
   if(!frame++)batch.push(picture())
   const last=Math.min(i+3,trace.actions.length)
   while(i<last){
    const action=trace.actions[i++]
    result=env.advance(action,(s,score,reason)=>{
     if(s.tick%3===0||reason)batch.push(picture(score,reason))
    })
   }
   return {batch,more:i<trace.actions.length,out:result.info}
  }
  return {hz:20}
 },trace)
 const video=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate',String(replay.hz),'-i','-','-vf','tpad=stop_mode=clone:stop_duration=1.6','-c:v','libx264','-preset','fast','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart','evidence/TanitRL-Ramp.mp4'],{stdio:['pipe','inherit','inherit']})
 const done=once(video,'close')
 let seen
 try{
  do{
   seen=await page.evaluate(()=>window.videoStep96())
   for(const jpg of seen.batch){
    if(!video.stdin.write(Buffer.from(jpg,'base64')))await once(video.stdin,'drain')
   }
  }while(seen.more)
  await writeFile('evidence/rl96-'+id+'-finish.jpg',Buffer.from(seen.batch.at(-1),'base64'))
 }finally{video.stdin.end()}
 assert.equal((await done)[0],0)
 const r=seen.out,g=trace.result
 assert.equal(r.reason,'success');assert.equal(r.tick,g.tick)
 assert.equal(r.contacts,0);assert.ok(Math.abs(r.total-g.total)<1e-6)
 assert.ok(r.pose.every((x,j)=>Math.abs(x-g.pose[j])<1e-6))
 assert.deepEqual(errors,[])
 console.log('Replay matched',r.tick,r.total,r.remaining)
}finally{await close()}
