// Synchronized comparison uses archived sensor frames, actor masks and commands only.
import {launch} from './browser.mjs'
import {resolve} from 'node:path'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const {page,close}=await launch(1280,784,'?test')
try{
 for(const name of ['close','yield']){
  await page.setInputFiles('#upload',resolve('evidence/TaniWorld-pass-'+name+'.zip'))
  await page.waitForFunction(()=>!!lab.clip)
  await page.evaluate(()=>{
   const pair=window.pair??=[]
   pair.push(lab.clip)
   lab.exitReplay()
  })
 }
 await page.evaluate(async()=>{
  const canvas=document.createElement('canvas'),g=canvas.getContext('2d')
  canvas.width=1920;canvas.height=1080
  const {readMaps}=await import('./src/raster-view.js')
  const runs=window.pair.map(run=>{
   const frames=run.meta.frames,events=frames.flatMap(f=>f.changes||[]).filter(p=>p.actor===5203)
   const stamps=frames.map((frame,j)=>({j,frame})).filter(t=>t.frame.paths.front)
   return {run,events,stamps}
  })
  const paper='#121d26',white='#eaf2f8',sub='#abc0cd',green='#39e1c0',yellow='#fcb36e'
  function text(s,x,y,size,color=white,bold=500,align='left'){
   g.font=bold+' '+size+'px Segoe UI';g.fillStyle=color;g.textAlign=align;g.fillText(s,x,y)
  }
  function rect(x,y,w,h,tone){g.fillStyle=tone;g.fillRect(x,y,w,h)}
  function segment(x,y,u,v,col,width=1){
   g.strokeStyle=col;g.lineWidth=width;g.beginPath();g.moveTo(x,y);g.lineTo(u,v);g.stroke()
  }
  window.frame=async idx=>{
   rect(0,0,1920,1080,'#091117')
   text('TaniWorld',38,55,33,green,750)
   text('Freight Pass     /     One approach, two responses',271,55,31,white,650)
   text('A6     •     Sensor replay     •     10 Hz',1330,53,24,sub,500,'left')
   text((idx/10).toFixed(1)+' s',1884,55,31,white,650,'right')
   for(const [k,{run,events,stamps}] of runs.entries()){
    const x=k*960,accent=k===1?green:yellow
    const {frame:f,j}=stamps[idx]
    const img=await createImageBitmap(run.imageBlob(j,'front'))
    g.drawImage(img,x,149);img.close()
    const c=run.meta.rig[0],p=await readMaps(run,j,c)
    const driver=f.cars.find(a=>a.id===5203)
    let minX=960,minY=512,maxX=0,maxY=0
    if(p.table.get(5204).count){
     const n=p.instance
     for(let q=0;q<n.length;q++)if(n[q]===5204){
      const u=q%960,v=Math.floor(q/960)
      minX=Math.min(minX,u);minY=Math.min(minY,v);maxX=Math.max(maxX,u);maxY=Math.max(maxY,v)
     }
     g.strokeStyle=accent;g.lineWidth=3
     g.strokeRect(x+minX-4,minY+145,maxX-minX+9,maxY-minY+9)
     const tx=Math.min(x+858,Math.max(x+11,x+minX-4))
     rect(tx,minY+111,90,34,'#0a1119ec')
     text('#5203',tx+10,minY+136,22,accent,700)
    }
    const ev=events.findLast(e=>e.tick<=f.tick)
    const state=({signal:'Signals left',commit:'Merging left',cancel:'Cancels merge',complete:'Merge complete'})[ev?.type]||'Approaching from behind'
    rect(x,89,960,60,paper)
    text(k?'Ego yields briefly':'Ego continues accelerating',x+34,129,27,accent,680)
    text(state,x+928,129,24,white,650,'right')
    rect(x,661,960,110,paper)
    function stat(label,val,u){
     text(label,x+u,697,20,sub,550)
     text(val,x+u,744,31,white,620)
    }
    stat('Ego speed',(f.ego.v*3.6).toFixed(1)+' km/h',35)
    stat('Ego brake',(f.ego.braking*100).toFixed(1)+'%',258)
    stat('Car 5203 speed',(driver.v*3.6).toFixed(1)+' km/h',461)
    stat('Ahead of ego',(driver.s-f.ego.s).toFixed(1)+' m',703)
    const U=t=>x+48+t/720*868,Y=d=>834+(d-1.85)*28
    rect(x+48,809,868,154,'#12212a')
    segment(x+48,886,x+916,886,'#7a909e',2)
    for(const ev of events){
     if(ev.tick>f.tick)break
     segment(U(ev.tick),808,U(ev.tick),964,accent,1)
    }
    g.beginPath()
    for(let i=0;i<=idx;i++){
     const fr=stamps[i].frame,d=fr.cars.find(a=>a.id===5203).d
     g.lineTo(U(fr.tick),Y(d))
    }
    g.lineWidth=5;g.strokeStyle=accent;g.stroke()
    g.beginPath();g.arc(U(f.tick),Y(driver.d),7,0,Math.PI*2);g.fillStyle=accent;g.fill()
    for(let sec=0;sec<=12;sec+=2)text(sec+' s',U(sec*60),997,19,sub,500,'center')
    text('Passing lane',x+66,863,20,white,500)
    text('Truck lane',x+66,916,20,white,500)
   }
   rect(958,89,4,682,'#0a1219')
   text('Front image     /     Box encloses visible pixels of car 5203. Graph shows its lane position. Vertical lines mark decisions.',39,1050,22,sub)
  }
  window.image=async i=>{await window.frame(i);return canvas.toDataURL('image/jpeg',.945)}
 })
 const ff=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-framerate','10','-vcodec','mjpeg','-i','-','-pix_fmt','yuv420p','-preset','veryfast','-crf','16','-movflags','+faststart','evidence/TaniWorld-pair.mp4'],{stdio:['pipe','inherit','inherit'],windowsHide:true})
 const done=once(ff,'exit')
 for(let i=0;i<=120;i++){
  const out=Buffer.from((await page.evaluate(i=>window.image(i),i)).split(',')[1],'base64')
  if(i===79)await writeFile('evidence/freight-pair.jpg',out)
  if(!ff.stdin.write(out))await once(ff.stdin,'drain')
 }
 ff.stdin.end();assert.equal((await done)[0],0)
}finally{await close()}
