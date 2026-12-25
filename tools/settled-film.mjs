// Browser views only. The first shot demonstrates an accelerated control change.
// Render one real view every three fixed physics ticks. The footer is separate.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {launch} from './browser.mjs'
import {avenueReference} from './avenue-reference.mjs'
const fps=20,seconds=4
const night={hour:22.3,fog:.21,season:'winter',clouds:.55}
const snow={hour:11.4,season:'winter',clouds:.92,fog:.38,snow:.85}
const before=process.argv.includes('--before')
const label=before?'43':'44'
const scenes=[
 ['Snow setting','0 to 85%   /   accelerated',0,34,snow,'Front',true],
 ['Market crossing','Parked cars in daylight',0,139,snow,'Right'],
 ['Central Boulevard','Light on roofs and glass',0,366,{...night,snow:.73},'Right'],
 ['Approach','Windscreens and tyre tracks',0,91,snow,'Front']
]
const errors=[]
const {page,close}=await launch(1280,784,'?test',async p=>{
 if(before)await avenueReference(p,43)
 p.on('pageerror',e=>errors.push(String(e)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-460))})
})
const info=[]
const ass=String.raw`[Script Info]
ScriptType: v4.00+
PlayResX: 1280
PlayResY: 800
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: title,Segoe UI,28,&H00FCF6EF,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1
Style: note,Segoe UI,23,&H00DACDBB,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1
Style: tag,Segoe UI,24,&H00CCEA6A,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`
const stamp=i=>'0:00:'+String(i*seconds).padStart(2,'0')+'.00'
const captions=scenes.map(([name,detail,,,,camera],i)=>{
 const tag=(type,x,y,s)=>'Dialogue: 0,'+stamp(i)+','+stamp(i+1)+','+type+',,0,0,0,,{\\pos('+x+','+y+')}'+s+'\n'
 return tag('title',30,742,name)+tag('note',390,747,detail)+tag('tag',942,745,camera+'   /   Pilot   /   v'+label)
}).join('')
await writeFile('settled.ass',ass+captions)
const ff=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0','-an','-vf','pad=1280:800:0:0:0x10191f,settb=1/1000,setpts=PTS+10,ass=settled.ass,setpts=PTS-10','-c:v','libx264','-preset','veryfast','-threads','3','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart','evidence/TaniWorld-winter-'+label+'.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
const done=once(ff,'exit')
try{
 await page.evaluate(async()=>{
  const {step,createSim,pilot}=await import('./src/sim.js')
  const {skies}=await import('./src/view.js')
  const {impressions}=await import('./src/imprints.js')
  const v=lab.view,c=document.querySelector('#world'),gl=v.renderer.getContext()
  let s,w,camera,ramp,frame
  function move(){step(s,pilot(s));impressions(s,w.snow)}
  window.driveShot=pose=>{
   if(pose){
    const [,,start,tick,weather]=pose
    camera=pose[5];ramp=!!pose[6];frame=0
    s=createSim(start);w={...skies,...weather}
    if(ramp)w.snow=0
    while(s.tick<tick)move()
   }else{
    frame++
    if(ramp)w.snow=.85*Math.min(1,frame/64)
    for(let i=0;i<3;i++)move()
   }
   v.update(s,w)
   let jpg
   if(camera==='Right')jpg=v.sensor(s,w,{name:'Detail',width:1280,height:720,right:0,up:2.35,forward:.36,yaw:49,pitch:-11,roll:0,exposure:1,fov:66})
   else{v.show(s,w,'front');jpg=c.toDataURL('image/jpeg',.962)}
   return {jpg,snow:w.snow,width:c.width,height:c.height,err:gl.getError(),
    contacts:s.contacts,clamps:s.emergencyClamps,tick:s.tick,meters:s.meters}
  }
 })
 for(const scene of scenes){
  let start,end
  for(let i=0;i<seconds*fps;i++){
   const {jpg,...stat}=await page.evaluate(p=>driveShot(p),i===0?scene:null)
   assert.deepEqual(errors,[])
   assert.deepEqual([stat.err,stat.width,stat.height,stat.contacts],[0,1280,720,0])
   assert.equal(stat.tick,scene[3]+3*i)
   if(!i)start=stat
   end=stat
   if(!ff.stdin.write(Buffer.from(jpg.split(',')[1],'base64')))await once(ff.stdin,'drain')
  }
  info.push({scene,start,end});console.log(scene[0],start.tick,end.tick,end.meters-start.meters,end.clamps)
 }
 await writeFile('evidence/winter-motion-'+label+'.json',JSON.stringify({info,errors,fps,seconds},null,2))
}finally{ff.stdin.end();await close()}
assert.equal((await done)[0],0)

