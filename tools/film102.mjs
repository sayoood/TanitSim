// 30 fps presentation at simulated speed. Draw the actual view and log every audio control.
import {launch} from './browser.mjs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {writeFile,mkdtemp} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {audioRenderer,wavHeader} from '../src/audio-export.js'
import assert from 'node:assert/strict'
const name='evidence/Tanit-Hill-Start-102',errors=[]
const temp=await mkdtemp(join(tmpdir(),'tanit-film-'))
const rawMovie=join(temp,'capture.mp4'),wav=join(temp,'stereo.wav')
const scenes=[[11,17],[13,17]]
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
   window.take102=(task,idx,k,frames)=>{
    if(!k){
     lab.reset(21,{...lab.state.cfg,parkingTask:task,cityScan:false,rampPhysics:true,rampPaceKmh:9,rampStart:13,suspension:1})
     lab.setMode(1);window.curve=[];window.peak=0;window.jerk=0;window.maxGrade=0
    }else for(let j=0;j<2;j++){const a=lab.state.ego.acc;lab.advance(1);window.jerk=Math.max(window.jerk,Math.abs(lab.state.ego.acc-a)*60);window.peak=Math.max(window.peak,lab.state.ego.v)}
    const s=lab.state,e=s.ego,p=e.parking,trip=s.garage.job
    const view=task===11?(k<196?'cabin':k<305?'front':'drone'):(k<130?'drone':k<230?'front':'cabin')
    if(!k||window.lastView102!==view)lab.chooseView(view)
    window.lastView102=view
    lab.render()
    d.drawImage(document.getElementById('world'),0,0,1920,1080)
    const fill=(x,y,w,h,r,color)=>{d.fillStyle=color;d.beginPath();d.roundRect(x,y,w,h,r);d.fill()}
    const label=(t,x,y,size,color='#f2f8fe',weight=500)=>{
     d.font=weight+' '+size+'px Segoe UI';d.fillStyle=color;d.fillText(t,x,y)
    }
    const a='#62f3d2',tint='#c2d2d7',ink='rgba(8,19,25,.89)'
    fill(52,47,491,118,15,ink)
    label('TANIT GARAGE    /    HILL START',83,88,21,a,640)
    label(idx===0?'P1 to P2    ·    Ascent':'P3 to P2    ·    Descent',82,137,36,'#fff',640)
    fill(1324,47,544,68,15,ink)
    label('TaniWorld   /   Smooth pilot   •   60 Hz control',1350,90,23,'#fff',600)
    fill(52,882,1816,146,15,ink)
    const row=(x,t,v,col)=>{label(t,x,934,19,tint,600);label(v,x,986,32,col,630)}
    const grade=Math.tan(p.grade)*100
    if(Math.abs(grade)>Math.abs(window.maxGrade))window.maxGrade=grade
    row(86,'GRADE',(grade>.05?'+':'')+grade.toFixed(1)+'%')
    row(264,'SPEED',(Math.abs(e.v)*3.6).toFixed(1)+' km/h',a)
    row(479,'DISTANCE LEFT',p.distance.toFixed(2)+' m')
    row(735,'CLEARANCE',p.clearance.toFixed(2)+' m')
    row(973,'CONTACTS',String(s.contacts))
    label('SPEED     /     9 km/h LIMIT',1175,919,17,tint,600)
    d.textAlign='right';label(p.parked?'Arrived':'P2 landing',1829,919,18,a,650)
    d.textAlign='left'
    const track=y=>{d.fillStyle='#8097aa80';d.fillRect(1175,y,653,1.3)}
    track(939);track(1001)
    window.curve.push([1175+653*k/(frames-1),1001-e.v*62/2.5])
    d.strokeStyle=a;d.lineWidth=3.5;d.beginPath()
    for(const [x,y] of window.curve)d.lineTo(x,y)
    d.stroke()
    d.fillStyle=a;d.beginPath();d.arc(...window.curve.at(-1),5,0,Math.PI*2);d.fill()
    if(k>frames-88){
     d.save()
     d.globalAlpha=Math.min(1,(k-frames+88)/12)
     fill(611,367,698,255,24,'rgba(9,21,28,.94)')
     d.textAlign='center'
     label('P2    /    '+(p.parked?'LANDING REACHED':'FINAL APPROACH'),960,430,23,a,700)
     label(s.contacts+' contacts',960,506,55,'#fff',640)
     label('Peak speed   '+(window.peak*3.6).toFixed(2)+' km/h     •     Grade   '+(window.maxGrade>=0?'+':'')+window.maxGrade.toFixed(1)+'%',960,570,25,tint,500)
     d.restore()
    }
    if(window.jerk>3.001||window.peak>2.5||s.contacts||k===frames-1&&(!p.parked||e.v!==0)||s.tick!==2*k)throw Error('Failed task '+task+' tick '+s.tick)
    const frame=soundFrame(s,{},view,{...initialMix(),level:87})
    frame.level*=Math.min(1,k/5,(frames-1-k)/7)
    return {image:c.toDataURL('image/jpeg',.962).split(',')[1],frame,summary:{task,tick:s.tick,peak:window.peak,jerk:window.jerk,contacts:s.contacts,clearance:p.clearance,parked:p.parked}}
   }
  })
  for(const [idx,[task,seconds]] of scenes.entries()){
   console.log('Recording',task)
   let min=Infinity
   for(let k=0;k<seconds*30;k++){
    const {image,frame,summary}=await page.evaluate(a=>take102(...a),[task,idx,k,seconds*30])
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
await writeFile('evidence/film102.json',JSON.stringify({frames:sound.length,trials,errors},null,2))
console.log('Final',sound.length,'frames',trials.length,'completed')
