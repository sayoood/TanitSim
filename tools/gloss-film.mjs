// Browser views only. Both columns replay the same recorded inputs under the specified weather.
// Render one real view every three fixed physics ticks. The footer is separate.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {launch} from './browser.mjs'
import {inspect} from './night-audit.mjs'
const fps=20,seconds=4
const night={hour:22.3,fog:.21,season:'winter',clouds:.55}
const snow={hour:11.4,season:'winter',clouds:.92,fog:.38,snow:.85}
const {plans,states}=await inspect(45,6)
const controls=plans.map(([tick,,steer,throttle,brake])=>({tick,steer,throttle,brake}))
const label='46'
const scenes=[
 ['Central Boulevard','Autumn   /   right camera',0,138,{season:'autumn'},'Right'],
 ['Street lights','Snow   /   right camera',0,342,{...night,snow:.73,clouds:.92,fog:.29},'Right'],
 ['Approach','Snow   /   front camera',0,96,snow,'Front'],
 ['At the crossing','Day   /   front camera',0,648,{season:'autumn'},'Front']
]
const errors=[]
const {page,close}=await launch(1280,784,'?test',async p=>{

 p.on('pageerror',e=>errors.push(String(e)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-460))})
})
const info=[]
const ass=String.raw`[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 628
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
 return tag('title',38,565,'Environment')+tag('note',280,569,name+'   /   '+detail)+tag('tag',998,568,'Boulevard reflections   /   v'+label)
}).join('')
await writeFile('gloss.ass',ass+captions)
const ff=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-framerate',String(fps*2),'-vcodec','mjpeg','-i','pipe:0','-an','-filter_complex','[0:v]split[a][b];[a]select=not(mod(n\\,2)),setpts=N/20/TB,scale=960:540[a1];[b]select=mod(n\\,2),setpts=N/20/TB,scale=960:540[b1];[a1][b1]hstack,pad=1920:628:0:0:0x10191f,settb=1/1000,setpts=PTS+10,ass=gloss.ass,setpts=PTS-10','-r','20','-c:v','libx264','-preset','veryfast','-threads','3','-crf','14','-pix_fmt','yuv420p','-movflags','+faststart','evidence/TaniWorld-glass-'+label+'.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
const done=once(ff,'exit')
try{
 await page.evaluate(async({controls,states})=>{
  const {beginTrip}=await import('./src/navigator.js')
  const {step,createSim,pilot}=await import('./src/sim.js')
  const {skies}=await import('./src/view.js')
  const {impressions}=await import('./src/imprints.js')
  const v=lab.view,c=document.querySelector('#world'),gl=v.renderer.getContext()
  let s,w,camera,frame
  function move(){step(s,controls[Math.floor(s.tick/6)]);impressions(s,w.snow)}
  window.driveShot=pose=>{
   if(pose){
    const [,,start,tick,weather]=pose
    camera=pose[5];frame=0
    s=beginTrip(0,7,'refe',{orbitPreview:true});w={...skies,...weather}

    while(s.tick<tick)move()
   }else{
    frame++

    for(let i=0;i<3;i++)move()
   }
   const [,x,z]=states[Math.floor(s.tick/3)]
   if(s.tick%3===0&&Math.hypot(s.ego.x-x,s.ego.z-z)>1e-7)throw Error('Pose mismatch')
   const shot=on=>{
    w.streetReflections=on
    v.update(s,w)
    if(camera==='Right')return v.sensor(s,w,{name:'Detail',width:1280,height:720,right:0,up:2.35,forward:.36,yaw:49,pitch:-11,roll:0,exposure:1,fov:66})
    v.show(s,w,'front')
    return c.toDataURL('image/jpeg',.962)
   }
   const jpg=[shot(false),shot(true)]
   return {jpg,snow:w.snow,width:c.width,height:c.height,err:gl.getError(),
    contacts:s.contacts,clamps:s.emergencyClamps,tick:s.tick,meters:s.meters}
  }
 },{controls,states})
 for(const scene of scenes){
  let start,end
  for(let i=0;i<seconds*fps;i++){
   const {jpg,...stat}=await page.evaluate(p=>driveShot(p),i===0?scene:null)
   assert.deepEqual(errors,[])
   assert.deepEqual([stat.err,stat.width,stat.height,stat.contacts],[0,1280,720,0])
   assert.equal(stat.tick,scene[3]+3*i)
   if(!i)start=stat
   end=stat
   for(const data of jpg)if(!ff.stdin.write(Buffer.from(data.split(',')[1],'base64')))await once(ff.stdin,'drain')
  }
  info.push({scene,start,end});console.log(scene[0],start.tick,end.tick,end.meters-start.meters,end.clamps)
 }
 await writeFile('evidence/glass-motion-'+label+'.json',JSON.stringify({info,errors,fps,seconds},null,2))
}finally{ff.stdin.end();await close()}
assert.equal((await done)[0],0)
