// The only pixels in the image area come from the simulated front camera.
// Render one real view every three fixed physics ticks. The footer is separate.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {launch} from './browser.mjs'
import {avenueReference} from './avenue-reference.mjs'
const fps=20,seconds=5
const night={hour:22.3,fog:.21,season:'winter',clouds:.55}
const snow={hour:11.4,season:'winter',clouds:.92,fog:.38,snow:.85}
const before=process.argv.includes('--before')
const label=before?'42':'43'
const scenes=[
 ['Central Boulevard','Autumn canopy',0,397,{hour:15.8,azimuth:63,season:'autumn',clouds:.32,fog:.13}],
 ['Centre-ville','Warm street lighting',0,92,night],
 ['Central Boulevard','Winter road and tracks',0,88,snow],
 ['Market approach','Afternoon traffic',0,567,{hour:14.8,azimuth:84,season:'autumn',clouds:.32,fog:.13}]
]
const errors=[]
const {page,close}=await launch(1280,784,'?test',async p=>{
 await avenueReference(p,before?42:43)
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
const captions=scenes.map(([name,detail],i)=>{
 const tag=(type,x,y,s)=>'Dialogue: 0,'+stamp(i)+','+stamp(i+1)+','+type+',,0,0,0,,{\\pos('+x+','+y+')}'+s+'\n'
 return tag('title',30,742,name)+tag('note',390,747,detail)+tag('tag',942,745,'Front   /   Pilot   /   v'+label)
}).join('')
await writeFile('avenue.ass',ass+captions)
const ff=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0','-an','-vf','pad=1280:800:0:0:0x10191f,settb=1/1000,setpts=PTS+10,ass=avenue.ass,setpts=PTS-10','-c:v','libx264','-preset','veryfast','-threads','3','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart','evidence/TaniWorld-avenue-'+label+'.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
const done=once(ff,'exit')
try{
 await page.evaluate(async()=>{
  const {step,createSim,pilot}=await import('./src/sim.js')
  const {skies}=await import('./src/view.js')
  const {impressions}=await import('./src/imprints.js')
  const v=lab.view,c=document.querySelector('#world'),gl=v.renderer.getContext()
  let s,w
  function move(){step(s,pilot(s));impressions(s,w.snow)}
  window.driveShot=pose=>{
   if(pose){
    const [,,start,tick,weather]=pose
    s=createSim(start);w={...skies,...weather}
    while(s.tick<tick)move()
   }else for(let i=0;i<3;i++)move()
   v.update(s,w);v.show(s,w,'front')
   return {jpg:c.toDataURL('image/jpeg',.962),width:c.width,height:c.height,err:gl.getError(),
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
 await writeFile('evidence/avenue-motion-'+label+'.json',JSON.stringify({info,errors,fps,seconds},null,2))
}finally{ff.stdin.end();await close()}
assert.equal((await done)[0],0)

