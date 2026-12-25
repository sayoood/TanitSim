import {launch} from './browser.mjs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const errors=[]
const {page,close}=await launch(960,604,'?test&vehicle=q4',p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
})
let proc
try{
 await page.evaluate(async()=>{
  const {step,pilot}=await import('./src/sim.js'),{beginTrip}=await import('./src/navigator.js')
  const {skies,droneDefault}=await import('./src/view.js')
  const v=lab.view,s=beginTrip(9,8,'pilot',{suspension:1,cityScan:true,smoothTraffic:true,egoModel:'q4',workCrew:true})
  const canvas=document.createElement('canvas'),c=canvas.getContext('2d')
  canvas.width=1920;canvas.height=676
  const rad=180/Math.PI,points=[]
  function label(x,y,message,color='#dfe9eb',size=22){
   c.fillStyle=color;c.font='600 '+size+'px Segoe UI';c.fillText(message,x,y)
  }
  window.frame88=t=>{
   while(s.tick<t)step(s,pilot(s))
   const e=s.ego,r=e.ride
   if(s.contacts)throw Error('Contact')
   c.fillStyle='#0f181d';c.fillRect(0,0,1920,676)
   for(let i=0;i<2;i++){
    const pose=i?s:{...s,ego:{...e,ride:undefined},cfg:{...s.cfg,suspension:0}}
    v.update(pose,skies);v.show(pose,skies,'cabin',droneDefault)
    c.drawImage(v.renderer.domElement,i*960,64,960,540)
    label(26+i*960,40,i?'Comfort  /  Seven degrees of freedom':'Rigid  /  Reference',i?'#62f2ce':'#f3f5f6',25)
    label(803+i*960,40,(e.v*3.6).toFixed(1)+' km/h')
   }
   c.fillStyle='#0f181d';c.fillRect(958,0,4,676)
   label(26,649,'TaniWorld    /    Museum Turn   →   Palm Promenade','#6be8d5')
   label(702,649,'Clock    '+(t/60).toFixed(2)+' s')
   const pitch=r.pitch*rad,roll=r.roll*rad,lift=r.heave*1000
   label(986,649,'Pitch    '+pitch.toFixed(2)+'°')
   label(1218,649,'Roll    '+roll.toFixed(2)+'°')
   label(1432,649,'Heave    '+lift.toFixed(1)+' mm')
   label(1738,649,'Seat  +9 cm','#84b8cf')
   points.push([t,pitch,roll,lift,e.v,e.h])
   return canvas.toDataURL('image/jpeg',.952).split(',')[1]
  }
  window.stats88=()=>points
 })
 proc=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate','20','-i','-','-pix_fmt','yuv420p','-preset','fast','-crf','16','-movflags','+faststart','evidence/TaniWorld-motion88.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
 for(const sec of [0,16])for(let i=0;i<160;i++){
  const data=await page.evaluate(t=>frame88(t),60*sec+3*i)
  if(!proc.stdin.write(Buffer.from(data,'base64')))await once(proc.stdin,'drain')
 }
 const done=once(proc,'close');proc.stdin.end();assert.equal((await done)[0],0)
 assert.deepEqual(errors,[])
 const trace=await page.evaluate(()=>stats88())
 assert.equal(trace.length,320)
 const peak=[1,2,3].map(i=>Math.max(...trace.map(row=>Math.abs(row[i]))))
 console.log(peak)
 await writeFile('evidence/motion88.json',JSON.stringify({columns:['tick','pitch_deg','roll_deg','heave_mm','speed_ms','heading_rad'],peak,trace}))
}finally{proc?.stdin.end();await close()}
