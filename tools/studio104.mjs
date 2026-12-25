import {launch} from './browser.mjs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {mkdir,writeFile} from 'node:fs/promises'
import {audioRenderer,wavHeader} from '../src/audio-export.js'
import assert from 'node:assert/strict'
await mkdir('cuts104',{recursive:true})
const errors=[],poses=[],sound=[]
const {page,close}=await launch(1920,1144,'?test&vehicle=q4',p=>{
 p.on('pageerror',err=>errors.push(String(err)))
 p.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
})
try{
 const build=await page.evaluate(async()=>{
  const {step,pilot}=await import('./src/sim.js'),{beginTrip}=await import('./src/navigator.js')
  const {soundFrame,initialMix}=await import('./src/audio.js'),{skies}=await import('./src/view.js')
  const {build}=await import('./src/build.js')
  const s=beginTrip(2,12,'pilot',{egoModel:'q4',curbMode:'profile',refeMode:'feedback'})
  lab.setQuality('Ultra')
  const v=lab.view,c=document.querySelector('#world')
  window.capture104=i=>{
   while(s.tick<900+i*2)step(s,pilot(s))
   const w={...skies,hour:i<300?14.2:21.5}
   if(s.contacts||s.trip.status!=='driving')throw Error('Pilot '+s.tick)
   v.update(s,w);v.show(s,w,'front')
   const frame=soundFrame(s,w,'front',{...initialMix(),level:87})
   return {frame,pose:[s.tick,s.ego.x,s.ego.z,s.ego.h,w.hour,s.contacts,c.width,c.height],
    img:c.toDataURL('image/jpeg',.965).split(',')[1]}
  }
  return build
 })
 const proc=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-framerate','30','-i','-','-pix_fmt','yuv420p','-preset','veryfast','-crf','13','-movflags','+faststart','cuts104/orchard.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
 const end=once(proc,'exit')
 try{
  for(let i=0;i<600;i++){
   const {img,frame,pose}=await page.evaluate(i=>capture104(i),i)
   assert.equal(pose[0],900+2*i)
   if(i%150===0)console.log(i,pose)
   poses.push(pose);sound.push(frame)
   if(!proc.stdin.write(Buffer.from(img,'base64')))await once(proc.stdin,'drain')
   if(errors.length)throw Error(errors[0])
  }
 }finally{proc.stdin.end()}
 assert.equal((await end)[0],0)
 assert.deepEqual(errors,[])
 const render=audioRenderer()
 await writeFile('cuts104/orchard.wav',Buffer.concat([wavHeader(sound.length*1600),...sound.map(f=>Buffer.from(render(f,1600).buffer))]))
 await writeFile('evidence/studio104.json',JSON.stringify({build,errors,poses}))
}finally{await close()}
