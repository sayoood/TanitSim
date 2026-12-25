// 30 fps presentation at simulated speed. Draw the actual view and log every audio control.
import {launch} from './browser.mjs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {writeFile,mkdtemp} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {audioRenderer,wavHeader} from '../src/audio-export.js'
import assert from 'node:assert/strict'
const name='evidence/Tanit-Garage-100',errors=[]
const temp=await mkdtemp(join(tmpdir(),'tanit-film-'))
const rawMovie=join(temp,'capture.mp4'),wav=join(temp,'stereo.wav')
const scenes=[[2,10],[11,18],[6,12],[9,12]]
const {page,close}=await launch(1600,964,'?test&vehicle=q4',p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
})
const sound=[],trials=[]
try{
 const proc=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate','30','-i','-','-pix_fmt','yuv420p','-preset','veryfast','-crf','15','-movflags','+faststart',rawMovie],{stdio:['pipe','ignore','inherit'],windowsHide:true})
 const end=once(proc,'exit')
 try{
  await page.evaluate(async()=>{
   const {soundFrame,initialMix}=await import('./src/audio.js')
   const c=document.createElement('canvas'),d=c.getContext('2d',{alpha:false})
   c.width=1920;c.height=1080
   lab.setQuality('Ultra')
   window.take100=(task,idx,k,frames)=>{
    if(!k){
     lab.reset(21,{...lab.state.cfg,parkingTask:task,cityScan:false})
     lab.setMode(1)
    }else lab.advance(2)
    const s=lab.state,e=s.ego,p=e.parking,trip=s.garage.job
    const view=task===11?(k<170?'cabin':k<427?'front':'drone'):task===2?(k<193?'front':'drone'):task===6&&k<73?'cabin':'drone'
    if(!k||window.lastView100!==view)lab.chooseView(view)
    window.lastView100=view
    lab.render()
    d.drawImage(document.getElementById('world'),0,0,1920,1080)
    const fill=(x,y,w,h,r,color)=>{d.fillStyle=color;d.beginPath();d.roundRect(x,y,w,h,r);d.fill()}
    const label=(t,x,y,size,color='#f2f8fe',weight=500)=>{
     d.font=weight+' '+size+'px Segoe UI';d.fillStyle=color;d.fillText(t,x,y)
    }
    const a='#62f3d2',tint='#c2d2d7',ink='rgba(8,19,25,.89)'
    fill(52,47,497,123,15,ink)
    label('TANIT GARAGE      /      0'+(idx+1)+'    –    04',80,88,21,a,650)
    label(trip.name,79,141,37,'#fff',640)
    fill(1422,47,446,68,15,ink)
    label('TaniWorld   /   Parking pilot   •   '+(view==='drone'?'Overhead':view==='cabin'?'Cabin':'Front'),1446,90,22,'#fff',600)
    fill(52,904,1816,124,15,ink)
    const row=(x,t,v,col)=>{label(t,x,949,19,tint,600);label(v,x,998,32,col,630)}
    row(86,'LEVEL     /     GEAR','P'+p.level+'   /   '+(e.gear<0?'R':'D'),a)
    row(310,'SPEED',(Math.abs(e.v)*3.6).toFixed(1)+' km/h')
    row(573,'TARGET',p.bay)
    row(844,'DISTANCE',p.distance.toFixed(2)+' m')
    row(1077,'CLEARANCE',p.clearance.toFixed(2)+' m')
    row(1340,'CONTACTS',s.contacts)
    row(1555,'STATUS',p.parked?'Reached':trip.ramp?'On route':'Positioning',a)
    fill(67,1025,1786*(k+1)/frames,3,1,a)
    if(s.contacts||k===frames-1&&!p.parked||s.tick!==2*k)throw Error('Failed task '+task+' tick '+s.tick)
    const frame=soundFrame(s,{},view,{...initialMix(),level:87})
    frame.level*=Math.min(1,k/5,(frames-1-k)/7)
    return {image:c.toDataURL('image/jpeg',.962).split(',')[1],frame,summary:{task,tick:s.tick,contacts:s.contacts,clearance:p.clearance,parked:p.parked}}
   }
  })
  for(const [idx,[task,seconds]] of scenes.entries()){
   console.log('Recording',task)
   let min=Infinity
   for(let k=0;k<seconds*30;k++){
    const {image,frame,summary}=await page.evaluate(a=>take100(...a),[task,idx,k,seconds*30])
    min=Math.min(min,summary.clearance)
    if(k===seconds*30-1)trials.push({...summary,minimumSampled:min})
    sound.push(frame)
    if(!proc.stdin.write(Buffer.from(image,'base64')))await once(proc.stdin,'drain')
    if(errors.length)throw Error(errors[0])
   }
  }
 }finally{proc.stdin.end()}
 assert.equal((await end)[0],0)
 assert.deepEqual(errors,[])
}finally{await close()}
const render=audioRenderer()
const raw=sound.map(f=>Buffer.from(render(f,1600).buffer))
await writeFile(wav,Buffer.concat([wavHeader(sound.length*1600),...raw]))
const mux=spawn('ffmpeg',['-v','error','-y','-i',rawMovie,'-i',wav,'-c:v','copy','-af','volume=17dB,alimiter=limit=0.93:level=false:latency=true','-c:a','aac','-b:a','224k','-movflags','+faststart',name+'.mp4'],{stdio:['ignore','ignore','inherit'],windowsHide:true})
assert.equal((await once(mux,'exit'))[0],0)
await writeFile('evidence/film100.json',JSON.stringify({frames:sound.length,trials,errors},null,2))
console.log('Final',sound.length,'frames',trials.length,'completed')
