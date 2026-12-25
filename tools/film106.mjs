import {chromium} from 'playwright-core'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {readFileSync,writeFileSync} from 'node:fs'
import {unzipSync} from '../vendor/fflate.js'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',headless:true})
const name='evidence/Orchard-Assisted-106'
const proc=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-framerate','10','-i','-','-c:v','libx264','-preset','veryfast','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',name+'.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
const end=once(proc,'exit')
const results=[]
try{
 const page=await browser.newPage({viewport:{width:1920,height:1080}})
 await page.evaluate(()=>{
  const canvas=document.createElement('canvas'),g=canvas.getContext('2d',{alpha:false})
  canvas.width=1920;canvas.height=1080
  const txt=(s,x,y,size,c='#eff6fa',w=550)=>{g.fillStyle=c;g.font=w+' '+size+'px Segoe UI';g.fillText(s,x,y)}
  const block=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)}
  const mint='#67f0cd',gray='#a8bdc7',amber='#ffba79',sky='#81c8ff'
  window.draw106=async(rows,light,i,total)=>{
   block(0,0,1920,1080,'#091117')
   txt('TaniWorld    /    ASSISTED TEST',60,58,25,mint,650)
   txt('Orchard Circle   ·   Third exit to Mill Road',57,121,49,'#fff',640)
   txt(light+'    /    '+((Math.max(...rows.map(r=>r.tick))-1110)/60).toFixed(2)+' s',1560,64,32,'#fff',600)
   txt('Since handoff at tick 1110',1512,115,24,gray)
   for(let j=0;j<2;j++){
    const x=60+j*920,r=rows[j],tint=j?mint:sky
    block(x,163,880,2,'#29414e')
    txt(j?'Night   /   21:30':'Daylight   /   14:12',x,211,32,tint,640)
    const stateLabel=r.applied?'Throttle assist active':r.count+' assisted decisions'
    txt(stateLabel,x+552,210,25,r.applied?amber:gray,600)
    const img=new Image()
    img.src='data:image/jpeg;base64,'+r.image
    await img.decode()
    g.drawImage(img,x,235,880,469)
    const held=r.final&&i>=r.n,failed=held&&r.status!=='Destination crossed'
    block(x,704,880,80,'#12232c')
    txt(held?r.status:r.command,x+21,756,29,held?(failed?amber:mint):'#fff',650)
    txt('Tick '+r.tick,x+680,753,24,gray)
    if(held)txt('Last camera frame',x+348,753,23,gray)
    for(const [k,[label,value]] of [['Speed',(3.6*r.v).toFixed(1)+' km/h'],['Route error',r.error.toFixed(2)+' m'],['To goal',r.remaining.toFixed(1)+' m'],['Contacts',String(r.contacts)]].entries()){
     txt(label,x+k*226,839,23,gray)
     txt(value,x+k*226,887,34,'#fff',600)
    }
    block(x,921,880,4,'#283944')
    block(x,921,880*Math.min(1,Math.max(0,1-r.remaining/r.startRemaining)),4,failed?amber:tint)
   }
   txt('The route sets steering. REFe sets braking and base throttle. The preview controller can add throttle at low speed.',60,990,26,'#e1ebf1')
   txt('Four cameras   /   Front view shown   /   TensorRT mixed precision   /   10 decisions per simulated second   /   Simulation test only',60,1035,24,gray,450)
   return canvas.toDataURL('image/jpeg',.965).split(',')[1]
  }
 })
 {
  const pair=['day','night'].map(weather=>{
   const f='evidence/drive106-stage-'+weather+'-new-branch-continuous'
   const d=JSON.parse(readFileSync(f+'.json')),files=unzipSync(readFileSync(f+'.zip'),{filter:f=>f.name.endsWith('CAM_F0.jpg')})
   assert.ok(d.branch&&d.temporal&&d.lateral&&!d.restored)
   assert.equal(d.errors.length,0)
   let count=0
   const counts=d.rows.map(r=>count+=Number(r.answer.temporal.applied))
   return {d,files,counts}
  })
  const total=Math.max(...pair.map(p=>p.d.rows.length))
  results.push({frames:total+25,ends:pair.map(p=>p.d.end),adjustments:pair.map(p=>p.counts.at(-1)),continuous:true})
  for(let i=0;i<total+25;i++){
   const rows=pair.map(({d,files,counts})=>{
    const n=d.rows.length,j=Math.min(i,n-1),r=d.rows[j],final=i>=n
    const state=final?d.rows.at(-1).states.at(-1):j?d.rows[j-1].states.at(-1):d.initial
    const status=d.end.impact?.event??(d.end.status==='reached'?'Destination crossed':d.end.status==='driving'?'Test horizon':d.end.status==='offRoute'?'Off route':d.end.status)
    return {image:Buffer.from(files[r.tick+'-CAM_F0.jpg']).toString('base64'),command:r.navigation.instruction,n,final,startRemaining:d.initial.remaining,
            count:counts[j],applied:!final&&r.answer.temporal.applied,...state,status:final?status:'Driving'}
   })
   const frame=await page.evaluate(a=>draw106(...a),[rows,'Assisted',i,total])
   if(!proc.stdin.write(Buffer.from(frame,'base64')))await once(proc.stdin,'drain')
  }
 }
}finally{proc.stdin.end();await browser.close()}
assert.equal((await end)[0],0)
writeFileSync(name+'.json',JSON.stringify(results,null,2))
console.log(results.map(x=>x.frames))
