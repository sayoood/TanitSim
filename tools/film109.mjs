// Matched engineering evidence. JPEGs are taken from the verified archives.
// Render at simulation time with the prior end-state held when one drive ends.
import {chromium} from 'playwright-core'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {unzipSync} from '../vendor/fflate.js'
import {pixel,cameraTransform} from '../src/projection.js'
import {crosses,signal} from '../src/sim.js'
import {egoSize} from '../src/catalog.js'
import assert from 'node:assert/strict'
const [width,,length]=egoSize({model:'q4'})
const digest=b=>createHash('sha256').update(b).digest('hex')
const load=name=>JSON.parse(readFileSync('evidence/'+name+'.json'))
const choices={'exit-installed':['Exit','Orchard Circle','The third exit','Exit to Mill Road'],
 'approach-installed':['Signal','Market Crossing','Stopping at the signal','Approach from 13 m'],
 'entry-installed':['Entry','Orchard Circle','From a standing start','Full roundabout attempt'],
 'market-stage':['Market','Market Crossing','Where the lane estimate failed','From a standing start'],
 'avenue-installed':['Divider','Market Crossing','Following the double line','From a standing start']}
const key=process.argv.find(s=>Object.hasOwn(choices,s))
assert.ok(key)
const [title,place,heading,subtitle]=choices[key]
const path='evidence/TaniWorld-'+title+'-109'
const pair=load('review109-'+key).map(review=>{
 const raw=readFileSync('evidence/'+review.name+'.zip')
 assert.equal(digest(raw),review.hash)
 const zip=unzipSync(raw,{filter:f=>f.name==='manifest.json'||f.name.endsWith('CAM_F0.jpg')})
 const d=JSON.parse(new TextDecoder().decode(zip['manifest.json']))
 assert.equal(d.rows.length,review.count)
 const cam=d.rig[0],tf=cameraTransform({x:0,z:0,h:0},cam)
 let used=0,braked=0,lane=0
 const rows=d.rows.map((r,j)=>{
  const state=j?d.rows[j-1].states.at(-1):d.initial
  const jpg=zip[r.tick+'-CAM_F0.jpg']
  assert.equal(digest(jpg),r.sha.CAM_F0)
  const marking=r.probe.divider??r.probe.lane,line=[]
  const corrected=Math.abs(r.yaw-r.answer.steer)>1e-7
  if(corrected){
   lane++
   for(let x=marking.near;x<=marking.far;x+=.25)line.push(pixel(cam,tf(-marking.left_m-marking.slope*x,.01,1.324-x)))
  }
  if(r.pedals.applied)used++
  if(r.pedals.trace.state.active)braked++
  const control=r.pedals.trace.state.active?'Camera brake':r.pedals.applied?'Adding throttle':r.answer.brake>0?'REFe braking':'REFe throttle'
  const steering=corrected?(r.probe.divider?'Double line':'Lane assist'):'Plan steering'
  return {state,line,used,braked,lane,control,steering,light:r.probe.signal.color,
   intervention:r.pedals.applied||r.pedals.trace.state.active,nav:r.navigation.command,heads:r.probe.signal.heads,
   image:Buffer.from(jpg).toString('base64')}
 })
 assert.equal(used,review.added);assert.equal(braked,review.cameraBrake);assert.equal(lane,review.lane)
 return {rows,review,d}
})
assert.equal(pair.length,2)
assert.deepEqual(pair.map(a=>a.d.hour),[14.2,21.5])
const ticks=Math.max(...pair.map(a=>a.rows.length)),frames=ticks+30,market=pair[0].d.from===6
const outcome={reached:'Destination crossed',offRoute:'Off route',driving:'Time limit',blocked:'No progress for 45 s',impact:'Contact'}
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu']})
const ff=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-framerate','10','-i','-','-c:v','libx264','-preset','veryfast','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',path+'.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
const done=once(ff,'exit')
try{
 const page=await browser.newPage({viewport:{width:1920,height:1080}})
 await page.evaluate(({heading,place,subtitle,market,start})=>{
  const c=document.createElement('canvas'),g=c.getContext('2d',{alpha:false})
  c.width=1920;c.height=1080
  const white='#f6fafb',muted='#a9bbc4',mint='#62edd0',blue='#89cdff',amber='#ffba79',red='#ff8582'
  const fill=(x,y,w,h,style)=>{g.fillStyle=style;g.fillRect(x,y,w,h)}
  function write(txt,x,y,size,color=white,weight=550,right=false,cap=1800){
   g.font=weight+' '+size+'px Segoe UI'
   g.textAlign=right?'right':'left';g.fillStyle=color
   if(g.measureText(txt).width>cap)throw Error('Label overflow '+txt)
   g.fillText(txt,x,y)
  }
  window.draw109=async({panels,t,duration})=>{
   fill(0,0,1920,1080,'#0c1216')
   write('TaniWorld    /    REFe C1     •     '+place.toUpperCase(),54,52,25,mint,650)
   write(heading,52,121,50,white,650)
   write(subtitle.toUpperCase(),1866,52,24,muted,620,true)
   write(t.toFixed(1)+' s   /   '+duration.toFixed(1)+' s',1866,116,38,white,620,true)
   for(const [i,p] of panels.entries()){
    const x=54+924*i,color=i?mint:blue,flag=p.final?(p.status==='Destination crossed'?mint:amber):p.intervention?amber:color
    fill(x,159,888,2,'#30434c')
    write(i?'Night   /   21:30':'Daylight   /   14:12',x,204,30,color,630)
    write(p.final?'Last camera frame held':p.control,x+888,203,26,flag,600,true)
    const img=new Image()
    img.src='data:image/jpeg;base64,'+p.image
    await img.decode();g.drawImage(img,x,228,888,474)
    if(!p.final){
     g.save();g.beginPath();g.rect(x,228,888,474);g.clip()
     if(p.line.length){
      g.beginPath();for(const [u,v] of p.line)g.lineTo(x+u*888/960,228+v*474/512)
      g.lineWidth=7;g.strokeStyle='rgba(8,19,25,.5)';g.stroke()
      g.lineWidth=3.5;g.strokeStyle=color;g.stroke()
     }
     if(p.heads)for(const k of [0,2]){
      g.beginPath();g.arc(x+p.heads[k]*888/960,228+p.heads[k+1]*474/512,12,0,Math.PI*2)
      g.strokeStyle=p.light==='green'?mint:p.light==='red'?red:amber;g.lineWidth=2;g.stroke()
     }
     g.restore()
    }
    fill(x,702,888,76,'#17272e')
    write(p.final?p.status:p.steering,x+19,751,30,flag,630)
    write(p.final?'Ended at '+p.seconds.toFixed(2)+' s':market?'Camera   /   '+p.light.toUpperCase():'Command   /   '+p.nav.toUpperCase(),x+868,749,25,muted,580,true)
    const data=[['Speed',(p.state.v*3.6).toFixed(1)+' km/h'],['Route error',p.state.error.toFixed(2)+' m'],market?['Stop line',p.margin<0?'Passed':p.margin.toFixed(1)+' m']:['To goal',p.state.remaining.toFixed(1)+' m'],market?['Signal truth',p.phase.toUpperCase()]:['Contacts',String(p.state.contacts)]]
    for(const [j,[k,v]] of data.entries()){
     write(k,x+j*228,825,23,muted)
     write(v,x+j*228,869,34,k==='Signal truth'?v==='GREEN'?mint:v==='AMBER'?amber:red:white,620,false,210)
    }
    fill(x,899,888,4,'#293b45')
    fill(x,899,888*Math.min(1,t/p.seconds),4,flag)
    write(p.used+' throttle assists    /    '+p.braked+' brake assists    /    '+p.lane+' steering corrections',x,944,24,muted)
   }
   write(market?'Circles show the camera’s signal estimate. Signal truth comes from replay only. The line shows steering assistance.':'The line shows steering assistance. The controller checks the front image before adding throttle. REFe supplies the plan.',54,1000,25)
   write('Q4 e-tron    /    RTX 4060    /    Mixed TensorRT and FP32    /    Simulation time    /    '+(start?'Pilot handoff at '+(start/60).toFixed(1)+' s':'Model control from rest')+'    /    0.108.0',54,1044,23,muted,450)
   return c.toDataURL('image/jpeg',.965).split(',')[1]
  }
 },{heading,place,subtitle,market,start:pair[0].d.start})
 for(let i=0;i<frames;i++){
  const panels=pair.map(({rows,review,d})=>{
   const final=i>=rows.length,row=rows[Math.min(i,rows.length-1)]
   const state=final?d.rows.at(-1).states.at(-1):row.state
   const margin=state.z-92-12.69-(Math.abs(Math.cos(state.h))*length+Math.abs(Math.sin(state.h))*width)*.5
   return {...row,state,final,margin,phase:signal(crosses[2],state.tick/60),seconds:review.seconds,status:d.end.impact?.event??outcome[d.end.status]}
  })
  const frame=await page.evaluate(x=>draw109(x),{panels,duration:ticks/10,t:Math.min(i,ticks)/10})
  if(!ff.stdin.write(Buffer.from(frame,'base64')))await once(ff.stdin,'drain')
 }
}finally{ff.stdin.end();await browser.close()}
assert.equal((await done)[0],0)
const report={frames,hz:10,sha256:digest(readFileSync(path+'.mp4')),archives:pair.map(r=>r.review.hash)}
writeFileSync(path+'.json',JSON.stringify(report,null,2))
console.log(path,frames,report.sha256)
