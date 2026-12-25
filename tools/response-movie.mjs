// Paired measurements from the same world pose and weather. Offline playback at 30 Hz.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {writeFile} from 'node:fs/promises'
import {launch} from './browser.mjs'
const {page,close}=await launch(1280,784,'?test')
const calibrated=process.argv.includes('--calibrated')
const shots=calibrated?[
 [2,186,5,'Orchard Circle','CAM_F0',{},0],
 [12,620,4,'Mill Road','CAM_L0',{},1],
 [7,131,5,'Canal Passage','CAM_R0',{hour:13.21},2],
 [3,690,4,'A6 Expressway','CAM_B0',{hour:15.129},3],
 [9,40,5,'Museum Turn','CAM_F0',{hour:16.15,azimuth:51},0],
 [8,570,5,'Palm Promenade','CAM_F0',{hour:18.9,rain:.45,clouds:.49},0]
]:[
 [8,36,6,'Palm Promenade','Midday',{hour:11.83,azimuth:-120}],
 [7,85,5,'Canal Passage','Cyclist emerging',{hour:14.2}],
 [3,216,5,'A6 Expressway','Late afternoon',{hour:16.5,azimuth:117}],
 [10,1498,5,'North Gate','Wet morning',{hour:7.18,rain:.58,azimuth:135,clouds:.49}],
 [8,235,6,'Palm Promenade','Evening rain',{hour:19.2,rain:.54,clouds:.55,wind:4}]
]
const ff=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate','30','-vcodec','mjpeg','-i','pipe:0','-an','-vcodec','libx264','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',calibrated?'evidence/TaniWorld-calibrated.mp4':'evidence/TaniWorld-response.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
const done=once(ff,'exit')
const trace=[]
try{
 let index=0
 for(const shot of shots){
  await page.evaluate(async([zone,skip,seconds,name,condition,weather,idx])=>{
   const calibrated=idx!=null
   const {calibratedRig}=await import('./src/calibrated.js')
   const {c1Rig}=await import('./src/data.js')
   const {camera,lensPreset}=await import('./src/data.js')
   const {skies}=await import('./src/view.js')
   lab.reset(zone);lab.setMode(1);lab.configure(weather);lab.advance(skip)
   const w={...skies,...weather}
   const ideal=calibrated?c1Rig()[idx]:{...camera('front'),pitch:0,fov:71,fps:30}
   const optical=calibrated?calibratedRig()[idx]:{...ideal,...lensPreset}
   const composite=document.createElement('canvas'),g=composite.getContext('2d')
   composite.width=1920;composite.height=788
   const mint='#5de8cb',fg='#f8fbff',muted='#a3afbf'
   const text=(x,y,s,size=22,color=fg,font=600)=>{
    g.font=font+' '+size+'px Segoe UI';g.fillStyle=color;g.fillText(s,x,y)
   }
   window.pair=async frame=>{
    if(frame)lab.advance(2)
    const s=lab.state
    lab.view.update(s,w)
    let reading
    const capture=async (cam,x)=>{
     const bytes=await lab.view.sensor(s,w,cam,true,q=>reading=q)
     const bmp=await createImageBitmap(new Blob([bytes],{type:'image/jpeg'}))
     g.drawImage(bmp,x,170);bmp.close()
    }
    g.fillStyle='#0a1119';g.fillRect(0,0,1920,788)
    await capture(ideal,0)
    await capture(optical,960)
    const {gain,ev,targetEV}=await reading
    g.fillStyle='#222e36';g.fillRect(0,101,1920,1);g.fillRect(959,101,2,581)
    text(32,64,'TaniWorld',38,mint,700)
    text(263,62,calibrated?'REFe camera calibration':'Camera response',30)
    text(1112,61,name,28)
    text(1455,61,condition,26,muted)
    text(30,145,calibrated?'01    C1 pinhole':'01    Pinhole',25)
    text(694,145,calibrated?'71° horizontal':'Fixed gain    1.00×',23,muted)
    text(992,145,calibrated?'02    C1 calibrated':'02    Radial lens',25)
    text(1480,145,calibrated?'Brown–Conrady    /    5 coefficients':'Auto exposure    '+(ev>=0?'+':'')+ev.toFixed(2)+' EV     '+gain.toFixed(2)+'×',23,mint)
    text(30,745,calibrated?'Matched ego state     /     960 × 512 each     /     Fixed gain 1.00×':'Matched pose     /     960 × 512 each     /     71° ideal horizontal field of view',24,muted)
    text(990,745,(s.ego.v*3.6).toFixed(1)+' km/h',25,mint)
    text(1240,745,'Tick '+s.tick,24)
    text(1490,745,'Simulation time     '+s.time.toFixed(2)+' s',24,muted)
    return {image:composite.toDataURL('image/jpeg',.952),tick:s.tick,speed:s.ego.v,ev,targetEV,gain}
   }
  },shot)
  console.log(shot[3],index)
  for(let i=0;i<shot[2]*30;i++){
   const {image,...stats}=await page.evaluate(i=>window.pair(i),i)
   trace.push({index:index++,zone:shot[0],...stats})
   const frame=Buffer.from(image.split(',')[1],'base64')
   if(i===46)await writeFile((calibrated?'evidence/lens-':'comparison-')+shot[0]+'-'+shot[1]+'.jpg',frame)
   if(!ff.stdin.write(frame))await once(ff.stdin,'drain')
  }
 }
 ff.stdin.end()
 const [code]=await done;if(code)throw Error('ffmpeg '+code)
 await writeFile(calibrated?'evidence/calibrated-movie.json':'evidence/response-movie.json',JSON.stringify({shots,trace},null,2))
 console.log('Encoded',index,'pairs')
}finally{if(!ff.stdin.writableEnded)ff.stdin.end();await close()}
