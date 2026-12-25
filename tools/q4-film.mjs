// Full-motion browser renders, sampled from the 60 Hz simulation. The title strip is outside the viewport.
import {spawn,spawnSync} from 'node:child_process'
import {once} from 'node:events'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import {launch} from './browser.mjs'
const fps=20,seconds=4
const scenes=[
 ['Exterior study','Orbit',0,7,0,{}],
 ['Central Boulevard','Chase',0,7,75,{season:'autumn'}],
 ['Orchard Circle','Road',2,12,710,{hour:15,azimuth:88}],
 ['Market junction','Cockpit',9,8,289,{season:'autumn',hour:12.3}],
 ['Boulevard at night','Rain',0,7,237,{hour:21.8,rain:.47,fog:.16,clouds:.86}],
 ['Orchard Circle','Chase',2,12,1100,{hour:15,azimuth:88}]
]
const errors=[]
const {page,close}=await launch(1600,964,'?test',async p=>{

 p.on('pageerror',e=>errors.push(String(e)))
 p.on('console',m=>{if(/shader error|VALIDATE_STATUS|INVALID_OPERATION|WebGL.*error/i.test(m.text()))errors.push(m.text().slice(-460))})
})
const info=[]
const ass=String.raw`[Script Info]
ScriptType: v4.00+
PlayResX: 1600
PlayResY: 978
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
 return tag('title',34,920,'Q4   /   A6 cabin')+tag('note',398,923,name+'   /   '+detail)+tag('tag',1210,922,i===0?'TaniWorld   /   Parked':'TaniWorld   /   Route pilot')
}).join('')
await writeFile('q453.ass',ass+captions)
const ff=spawn('ffmpeg',['-v','error','-y','-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0','-an','-vf','pad=1600:978:0:0:0x10191f,settb=1/1000,setpts=PTS+10,ass=q453.ass,setpts=PTS-10','-r','20','-c:v','libx264','-preset','veryfast','-threads','3','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart','evidence/TaniWorld-Q4-53.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
const done=once(ff,'exit')
try{
 await page.evaluate(async()=>{
  const {beginTrip}=await import('./src/navigator.js')
  const {step,pilot}=await import('./src/sim.js'),{wipe}=await import('./src/wipers.js')
  const {skies,droneDefault}=await import('./src/view.js')
  await (await import('./src/q4.js')).loadQ4()
  const v=lab.view,r=v.renderer,c=r.domElement,gl=r.getContext()
  v.update(beginTrip(0,7,'pilot',{egoModel:'q4'}),skies)
  if(!await v.driver.ready)throw Error('Cabin grain missing')
  let s,w
  window.driveShot=({spec,i})=>{
   const [,angle,a,b,t,weather]=spec
   if(!i){
    s=beginTrip(a,b,'pilot',{egoModel:'q4',orbitPreview:true})
    w={...skies,streetReflections:true,sideLighting:true,windscreen:true,crossLight:true,lensGlare:true,...weather}
   }
   if(s.ego.model!=='q4'||!v.driver.car.getObjectByName('A6 interior'))throw Error('Missing hybrid')
   const orbit=angle==='Orbit',e=s.ego
   while(s.tick<t+(orbit?0:i*3)){
    step(s,pilot(s));wipe(s,w)
   }
   v.update(s,w)
   const cabinIndex=angle==='Cockpit'?1:angle==='Passenger display'?2:0
   v.show(s,w,orbit||angle==='Chase'?'drone':'cabin',{...droneDefault,back:7.81,height:2.72,fov:48,cabinIndex})
   if(orbit){
    const cam=v.cam,j=i/79,a=.41+2.36*j*j*(3-2*j)
    cam.position.set(e.x+6.6*Math.sin(a),1.31+.47*j,e.z+6.6*Math.cos(a))
    cam.lookAt(e.x,.753,e.z);cam.fov=30;cam.updateProjectionMatrix();r.render(v.scene,cam)
   }
   return {jpg:c.toDataURL('image/jpeg',.965),tick:s.tick,meters:s.meters,contacts:s.contacts,steer:e.steer,speed:e.v,width:c.width,height:c.height,err:gl.getError()}
  }
 })
 for(const spec of scenes){
  let start,end,peakSteer=0
  for(let i=0;i<seconds*fps;i++){
   const {jpg,...stat}=await page.evaluate(opts=>driveShot(opts),{spec,i})
   assert.deepEqual(errors,[])
   assert.deepEqual([stat.err,stat.width,stat.height,stat.contacts],[0,1600,900,0])
   assert.equal(stat.tick,spec[4]+(spec[1]==='Orbit'?0:3*i))
   peakSteer=Math.max(peakSteer,Math.abs(stat.steer))
   if(!i)start=stat
   end=stat
   if(!ff.stdin.write(Buffer.from(jpg.split(',')[1],'base64')))await once(ff.stdin,'drain')
  }
  info.push({spec,start,end,peakSteer});console.log(spec[1],start.tick,end.tick,end.meters-start.meters,peakSteer)
 }
 await writeFile('evidence/q4-53-motion.json',JSON.stringify({info,errors,fps,seconds},null,2))
}finally{ff.stdin.end();await close()}
assert.equal((await done)[0],0)
const probe=spawnSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=nb_frames','-of','json','evidence/TaniWorld-Q4-53.mp4'],{encoding:'utf8',windowsHide:true})
assert.equal(probe.status,0)
assert.equal(Number(JSON.parse(probe.stdout).streams[0].nb_frames),fps*seconds*scenes.length)
