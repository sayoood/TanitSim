// Render two independently stepped simulations with the same scripted driver.
// The only legacy input required is the v0.20 src/sim.js file.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {readFile,writeFile} from 'node:fs/promises'
import {launch} from './browser.mjs'
import assert from 'node:assert/strict'
const legacy=await readFile(process.argv[2]||'checkpoint20/src/sim.js','utf8')
assert.ok(!legacy.includes('junctionRoom')&&legacy.includes('25.5&&p.d'))
const {page,close}=await launch(960,784,'?test')
const prefix='evidence/TaniWorld-junction'
const out=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate','20','-vcodec','mjpeg','-i','pipe:0','-an','-vcodec','libx264','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',prefix+'.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
const done=once(out,'exit')
try{
 await page.route('**/src/archived-sim.js',route=>route.fulfill({body:legacy,contentType:'text/javascript'}))
 await page.evaluate(async()=>{
  const models=await Promise.all([import('./src/archived-sim.js'),import('./src/sim.js')])
  const states=models.map(m=>m.createSim(0))
  lab.configure({hour:14.2,clouds:.25},{side:.2,height:11.3,back:28.2,tilt:32,fov:43})
  lab.chooseView('drone')
  const canvas=document.createElement('canvas')
  canvas.width=1920;canvas.height=875+1
  const g=canvas.getContext('2d')
  const text=(s,x,y,px,color='#f4fafb',weight=500)=>{
   g.fillStyle=color;g.font=weight+' '+px+'px Segoe UI';g.fillText(s,x,y)
  }
  window.frame=tick=>{
   g.fillStyle='#0c161b';g.fillRect(0,0,1920,876)
   text('TaniWorld    /    Central Boulevard',25,44,28,'#edf4f8',600)
   text('Same driver inputs     ·     60 Hz simulation',664,44,23,'#b1bcc5')
   text('Time    '+(tick/60).toFixed(2)+' s',1682,44,24,'#7ae8c7')
   const summary=[]
   for(const [i,s] of states.entries()){
    while(s.tick<tick){
     const v=s.ego.v,go=s.meters+v*v/19.4<(s.tick<1170?177:190)-.05
     models[i].step(s,{steer:0,brake:go?(v>14.1?.23:0):1,throttle:go&&v<13.7?1:0,reverse:false,indicator:0})
    }
    const p=s.people.find(a=>a.id===1001),c=s.cars.find(a=>a.id===4)
    if(s.contacts)throw Error('Driver hit an actor')
    Object.assign(lab.state,s);lab.render()
    const offset=i*960,x=offset+25,accent=i?'#7ae8c7':'#ffc299'
    g.drawImage(document.getElementById('world'),offset,72,960,720)
    g.fillStyle='#0c161b';g.fillRect(958,72,4,720)
    text(i?'0.21    /    Enter when the exit is clear':'0.20    /    Original crossing logic',x,828,24,accent,600)
    text('Pedestrian 1001    '+p.v.toFixed(1)+' m/s      ·      Car 4    '+c.s.toFixed(2)+' m      ·      Driver    '+s.meters.toFixed(2)+' m',x,860,21,'#c7d7e0')
    summary.push({pedestrianSpeed:p.v,lateral:p.d,carStation:c.s,egoDistance:s.meters,contacts:s.contacts})
   }
   return {summary,jpeg:canvas.toDataURL('image/jpeg',.94)}
  }
 })
 const log=[]
 for(const [start,end] of [[19,33],[71,82]])for(let tick=start*60;tick<end*60;tick+=3){
  const {summary,jpeg}=await page.evaluate(t=>frame(t),tick)
  assert.ok(Math.abs(summary[0].egoDistance-summary[1].egoDistance)<1e-8)
  const buffer=Buffer.from(jpeg.split(',')[1],'base64')
  if(!out.stdin.write(buffer))await once(out.stdin,'drain')
  log.push({tick,...{before:summary[0],after:summary[1]}})
  if(tick===4500||tick===1620)await writeFile(prefix+'-'+tick+'.jpg',buffer)
 }
 out.stdin.end()
 const [code]=await done
 assert.equal(code,0)
 const key=log.find(f=>f.tick===4500)
 assert.equal(key.before.pedestrianSpeed,0);assert.ok(key.after.pedestrianSpeed>1)
 console.log(key)
 await writeFile('evidence/junction-film.json',JSON.stringify(log))
}finally{if(!out.stdin.writableEnded)out.stdin.end();await close()}
