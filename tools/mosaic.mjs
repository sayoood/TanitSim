import {launch} from './browser.mjs'
import {resolve} from 'node:path'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {writeFile} from 'node:fs/promises'
const {page,close}=await launch(1280,784,'?test')
try{
 for(const name of (process.argv.includes('--visibility')?['REFe-canal-calibrated-visibility']:process.argv.includes('--curb')?['REFe-circle-calibrated-curb','REFe-circle-calibrated-curb-next']:process.argv.includes('--resume-calibrated')?['REFe-circle-calibrated-next']:process.argv.includes('--calibrated')?['REFe-circle-calibrated']:process.argv.includes('--resume-support')?['REFe-circle-support-next']:process.argv.includes('--support')?['REFe-circle-support']:process.argv.includes('--refe-circle')?['REFe-circle']:process.argv.includes('--circle')?['TaniWorld-yield']:process.argv.includes('--overpass')?['TaniWorld-overpass']:process.argv.includes('--optical')?['TaniWorld-optical']:process.argv.includes('--sample')?['TaniWorld-sample']:process.argv.includes('--canal')?['REFe-canal','TaniWorld-sample']:['TaniWorld-sample','REFe-standing','REFe-reference'])){
  await page.setInputFiles('#upload',resolve('evidence/'+name+'.zip'))
  await page.waitForFunction(()=>!!lab.clip)
  const count=await page.evaluate(name=>{
   const {meta,files}=lab.clip
   const c=document.createElement('canvas'),g=c.getContext('2d')
   const n=meta.rig.length,cols=n/2,w=1920/cols,h=Math.round(w*512/960)
   c.width=1920;c.height=2*h+168
   const rows=meta.frames.filter(f=>f.paths.CAM_F0)
   window.grid=async index=>{
    const f=rows[index],elapsed=(f.time-rows[0].time)
    g.fillStyle='#0e151b';g.fillRect(0,0,c.width,c.height)
    const label=(text,x,y,size,color='#f5fbff')=>{g.fillStyle=color;g.font='600 '+size+'px Segoe UI';g.fillText(text,x,y)}
    label('TaniWorld',32,55,34,'#61efd1')
    label(meta.clock==='synchronized'?'REFe C1    /    960 × 512 FP32    /    '+(name.includes('-support')?'2 m tracker    /    ':name.includes('calibrated')?'Calibrated    /    ':'')+'Simulation time, slower than real time':n===4?'REFe P5C C1    /    Preview    /    480 × 256 inference':f.imaging?'Route pilot    /    Six optical cameras    /    960 × 512    /    Automatic exposure':'Route pilot    /    Six-camera capture    /    960 × 512 per sensor',244,53,27)
    label('T + '+elapsed.toFixed(2)+' s      Tick '+f.tick,1595,51,24)
    for(const [i,cam] of meta.rig.entries()){
     const x=i%cols*w,y=88+Math.floor(i/cols)*h
     const bmp=await createImageBitmap(new Blob([files[f.paths[cam.name]]],{type:'image/jpeg'}))
     g.drawImage(bmp,x,y,w-2,h-2);bmp.close()
     g.fillStyle='rgba(8,15,20,.82)';g.fillRect(x+16,y+17,150,44)
     label(cam.name,x+32,y+48,24)
     if(f.imaging){
      const a=f.imaging[cam.name]
      g.fillStyle='rgba(8,15,20,.82)';g.fillRect(x+w-195,y+17,174,44)
      label((a.ev>=0?'+':'')+a.ev.toFixed(2)+' EV',x+w-175,y+48,24,'#61efd1')
     }
    }
    const plan=f.result?.plan??f.prediction?.plan
    label((f.ego.v*3.6).toFixed(1)+' km/h',32,c.height-30,26,'#61efd1')
    label(f.nav.text,250,c.height-30,24)
    label('Throttle  '+(f.ego.throttle*100).toFixed(0)+'%       Brake  '+(f.ego.braking*100).toFixed(0)+'%',695,c.height-30,24)
    label(n===6?'Sensor clock    10 Hz':plan?'Plan #'+plan.index+'     '+plan.inference_ms.toFixed(0)+' ms inference':f.request==='pendingAtStop'?'Final sensor sample':'Awaiting plan',1370,c.height-30,24,'#c7d3dd')
    return c.toDataURL('image/jpeg',.946)
   }
   return rows.length
  },name)
  const ff=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate','10','-vcodec','mjpeg','-i','pipe:0','-c:v','libx264','-preset','veryfast','-crf','19','-pix_fmt','yuv420p','-movflags','+faststart','evidence/'+name+'.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
  const done=once(ff,'exit')
  for(let i=0;i<count;i++){
   const url=await page.evaluate(i=>window.grid(i),i)
   const frame=Buffer.from(url.split(',')[1],'base64')
   if(i===17)await writeFile('evidence/'+name+'.jpg',frame)
   if(!ff.stdin.write(frame))await once(ff.stdin,'drain')
  }
  ff.stdin.end();const [code]=await done;if(code)throw Error('ffmpeg '+code)
  await page.evaluate(()=>lab.exitReplay())
  console.log(name,count)
 }
}finally{await close()}
