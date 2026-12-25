// Each frame comes from an actual saved camera packet. No optical flow or resynthesis.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {readFile,writeFile,stat} from 'node:fs/promises'
import {unpack} from '../src/data.js'
import assert from 'node:assert/strict'
const name=process.argv[2]||'TaniWorld-navigator'
if(!/^[a-zA-Z0-9-]+$/.test(name))throw Error('Use recording basename')
const root='evidence/'+name
let images=[],route
for(let n=1;n<256;n++){
 const f=root+'-'+n+'.zip'
 if(!await stat(f).catch(()=>null))break
 const {meta,files}=await unpack(new Blob([await readFile(f)]))
 if(route)assert.equal(route.to,meta.route.to)
 route=meta.route
 for(const state of meta.frames){
  const key=state.paths.front||state.paths.CAM_F0
  if(!key)continue
  assert.equal(state.tick,6*images.length)
  images.push({data:files[key],state})
 }
}
assert.ok(images.length>0)
const clock=n=>'0:'+String(Math.floor(n/600)).padStart(2,'0')+':'+String(Math.floor(n/10)%60).padStart(2,'0')+'.'+n%10+'0'
const header=`[Script Info]
ScriptType: v4.00+
PlayResX: 1280
PlayResY: 800
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: title,Segoe UI,32,&H00FCF6EF,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1
Style: note,Segoe UI,25,&H00DACDBB,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1
Style: cmd,Segoe UI,28,&H00C9EE6B,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`
const tag=(i,j,style,x,y,text)=>'Dialogue: 0,'+clock(i)+','+clock(j)+','+style+',,0,0,0,,{\\pos('+x+','+y+')}'+text+'\n'
const n=images.length
const profiles=new Set(images.map(f=>f.state.result?.plan?.profile).filter(Boolean))
assert.ok(profiles.size<=1)
const labels={reference:'Native FP32','trt-fp16':'TRT FP16','trt-graph':'TRT FP16 graph'}
const method=labels[[...profiles][0]]||'Bridge'
let ass=header+tag(0,n,'title',49,24,route.start+'    →    '+route.destination)+tag(0,n,'note',757,29,(route.driver==='refe'?'REFe C1   /   '+method:'Simulator pilot    /    Front')+'    ·    10 Hz sim time')
for(const [i,{state:f}] of images.entries()){
 ass+=tag(i,i+1,'cmd',49,742,f.nav.text)
 ass+=tag(i,i+1,'note',558,744,Math.round(f.nav.remaining)+' m left')
 ass+=tag(i,i+1,'note',794,744,Math.round(f.ego.v*3.6)+' km/h')
 ass+=tag(i,i+1,'note',1038,744,'T + '+f.time.toFixed(1)+' s')
}
await writeFile(name+'.ass',ass)
const ff=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe','-framerate','10','-vcodec','mjpeg','-i','pipe:0','-an','-vf','scale=1184:632:flags=lanczos,pad=1280:800:48:84:0x10191f,ass='+name+'.ass','-vcodec','libx264','-preset','veryfast','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',root+'.mp4'],{stdio:['pipe','ignore','inherit'],windowsHide:true})
const done=once(ff,'exit')
for(const f of images)if(!ff.stdin.write(f.data))await once(ff.stdin,'drain')
ff.stdin.end()
assert.equal((await done)[0],0)
console.log(name,n,route.end)
