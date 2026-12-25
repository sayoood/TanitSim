// The evidence film uses only the validated front JPEGs and recorded telemetry.
import {chromium} from 'playwright-core'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {unzipSync} from '../vendor/fflate.js'
import assert from 'node:assert/strict'
const base='evidence/Orchard-Loop-107',hash=b=>createHash('sha256').update(b).digest('hex')
const json=name=>JSON.parse(readFileSync(name+'.json'))
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu']})
const proc=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-framerate','10','-i','-','-c:v','libx264','-preset','veryfast','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',base+'.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
const done=once(proc,'exit'),chapters=[]
let frames=0
try{
 const page=await browser.newPage({viewport:{width:1920,height:1080}})
 await page.evaluate(()=>{
  const canvas=document.createElement('canvas'),g=canvas.getContext('2d',{alpha:false})
  canvas.width=1920;canvas.height=1080
  const txt=(s,x,y,px,c='#eef5f8',w=550,right=false)=>{
   g.fillStyle=c;g.textAlign=right?'right':'left';g.font=w+' '+px+'px Segoe UI'
   if(g.measureText(s).width+x>1902&&!right)throw Error('Overflow '+s)
   g.fillText(s,x,y)
  }
  const rect=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)}
  const mint='#63eed2',blue='#89cdff',amber='#ffb475',grey='#aabec3'
  window.frame107=async(rows,assisted,duration,t)=>{
   rect(0,0,1920,1080,'#0c1216')
   txt('TaniWorld    /    REFe C1     •     ORCHARD CIRCLE',54,55,25,mint,650)
   txt(assisted?'02    Route steering and low-speed assist':'01    REFe steering and speed control',52,123,49,'#fff',640)
   txt('THIRD EXIT     /     MILL ROAD',1866,54,23,grey,600,true)
   txt(t.toFixed(1)+' s   /   '+duration.toFixed(1)+' s',1866,119,38,'#fff',640,true)
   for(const [j,r] of rows.entries()){
    const x=54+j*924,c=j?mint:blue,flag=r.final?(r.status==='Destination crossed'?mint:amber):c
    rect(x,160,888,2,'#2d3e48')
    txt(j?'Night   /   21:30':'Daylight   /   14:12',x,204,30,c,640)
    txt(r.final?'Final observation held':r.applied?'Adding throttle':r.command,x+888,203,26,r.applied?amber:grey,550,true)
    const img=new Image()
    img.src='data:image/jpeg;base64,'+r.image
    await img.decode()
    g.drawImage(img,x,228,888,474)
    rect(x,702,888,76,'#17272e')
    txt(r.final?r.status:'Driving',x+20,751,30,flag,640)
    txt(r.final?'Ended at '+r.endTime.toFixed(2)+' s':'Command   /   '+r.nav.toUpperCase(),x+860,749,25,grey,570,true)
    for(const [k,[label,value]] of [['Speed',(3.6*r.v).toFixed(1)+' km/h'],['Route error',r.error.toFixed(2)+' m'],['To goal',r.remaining.toFixed(1)+' m'],['Contacts',String(r.contacts)]].entries()){
     txt(label,x+k*228,825,23,grey)
     txt(value,x+k*228,868,34,'#fff',600)
    }
    const prog=Math.min(1,Math.max(0,1-r.remaining/r.startRemaining))
    rect(x,897,888,4,'#293b45')
    rect(x,897,888*prog,4,flag)
    txt(assisted?r.count+' throttle adjustments':'No route steering or throttle assist',x,941,23,grey)
    txt('Median inference   '+r.median.toFixed(0)+' ms',x+888,941,23,grey,550,true)
   }
   txt(assisted?'The route sets steering and supplies an exit cue. REFe sets braking and base throttle. The preview controller can add throttle.':'The pilot hands over while moving. REFe receives four camera images, vehicle motion and a navigation command.',54,1000,25,'#eff5f5')
   txt('Q4 e-tron    /    Front camera shown    /    RTX 4060    /    Mixed TensorRT and FP32    /    Playback at simulation time    /    Build 0.107.0',54,1044,23,grey,450)
   return canvas.toDataURL('image/jpeg',.965).split(',')[1]
  }
 })
 for(const mode of ['raw','assisted']){
  const assisted=mode==='assisted',review=json('evidence/review107-'+mode)
  const pair=review.map(item=>{
   const name='evidence/drive107-installed-'+item.name+(assisted?'-continuous':'')
   const source=readFileSync(name+'.zip')
   assert.equal(hash(source),item.digest)
   const d=json(name),files=unzipSync(source,{filter:f=>f.name.endsWith('CAM_F0.jpg')})
   assert.equal(d.rows.length,item.count);assert.equal(d.temporal,assisted)
   assert.equal(d.lateral,assisted);assert.equal(d.branch,assisted)
   let n=0
   const counts=d.rows.map(r=>n+=Number(!!r.answer.temporal?.applied))
   assert.equal(n,item.adjustments??0)
   return {item,files,d,counts}
  })
  assert.equal(pair.length,2)
  assert.deepEqual(pair.map(a=>a.d.hour),[14.2,21.5])
  const total=Math.max(...pair.map(p=>p.d.rows.length)),duration=Math.max(...review.map(x=>x.seconds))
  chapters.push({mode,first:frames,frames:total+30,seconds:duration,files:review.map(r=>r.digest)})
  for(let i=0;i<total+30;i++){
   const rows=pair.map(({item,files,d,counts})=>{
    const j=Math.min(i,d.rows.length-1),r=d.rows[j],final=i>=d.rows.length
    const state=final?d.rows.at(-1).states.at(-1):j?d.rows[j-1].states.at(-1):d.initial
    const jpg=files[r.tick+'-CAM_F0.jpg']
    assert.equal(hash(jpg),r.sha.CAM_F0)
    const status=d.end.impact?.event??({reached:'Destination crossed',offRoute:'Off route',driving:'Test horizon',stalled:'Stalled'}[d.end.status]??d.end.status)
    return {...state,final,status,image:Buffer.from(jpg).toString('base64'),command:r.navigation.instruction,nav:r.navigation.command,
     count:counts[j],applied:!final&&!!r.answer.temporal?.applied,endTime:item.seconds,startRemaining:d.initial.remaining,median:item.median_ms}
   })
   const frame=await page.evaluate(a=>frame107(...a),[rows,assisted,duration,Math.min(i/10,duration)])
   if(!proc.stdin.write(Buffer.from(frame,'base64')))await once(proc.stdin,'drain')
   frames++
  }
 }
}finally{proc.stdin.end();await browser.close()}
assert.equal((await done)[0],0)
const result={frames,hz:10,chapters,sha256:hash(readFileSync(base+'.mp4'))}
writeFileSync(base+'.json',JSON.stringify(result,null,2))
console.log(result)
