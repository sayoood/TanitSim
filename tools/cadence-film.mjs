// Four recordings aligned by simulated tick. Frames after crossing are marked and held.
import {spawnSync} from 'node:child_process'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {unpack} from '../src/data.js'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const rows=JSON.parse(await readFile('evidence/cadence-34.json'))
const N=Math.max(...rows.map(r=>r.images))/4
const root='film34'
await mkdir(root,{recursive:true})
const args=['-hide_banner','-v','error','-y']
let subs=String.raw`[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1152
ScaledBorderAndShadow: yes
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Label,Segoe UI,23,&H00EBF3F4,&H00EBF3F4,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`
function time(i){
 return '0:00:'+String(Math.floor(i/10)).padStart(2,'0')+'.'+i%10+'0'
}
function label(start,end,x,y,body,size=23,color='F4F4ED',bold=0){
 subs+='Dialogue: 0,'+time(start)+','+time(end)+',Label,,0,0,0,,{\\pos('+x+','+y+')\\fs'+size+'\\c&H'+color+'&\\b'+bold+'}'+body+'\n'
}
label(0,N,20,11,'TaniWorld',38,'CADF54',1)
label(0,N,215,16,'REFe    /    Central Boulevard to Canal Passage',31,'F3F6F5',1)
label(0,N,977,19,'FP16 + CUDA graph     ·     10 Hz front camera     ·     Simulation time',26,'D4C1AF')
for(let i=0;i<N;i++)label(i,i+1,1805,14,(i/10).toFixed(1)+' s',32,'CADF54',1)
for(const [i,r] of rows.entries()){
 const frames=[],images=[]
 for(const file of r.files){
  const raw=await readFile(file.path)
  assert.equal(createHash('sha256').update(raw).digest('hex'),file.sha256)
  const {meta,files}=await unpack(new Blob([raw]))
  for(const f of meta.frames)if(f.paths.CAM_F0){
   assert.equal(f.tick,frames.length*6)
   frames.push(f)
   images.push(files[f.paths.CAM_F0])
  }
 }
 assert.equal(images.length*4,r.images)
 assert.equal(r.status,'reached')
 const x=(i%2)*960+18,y=68+Math.floor(i/2)*542
 label(0,N,x,y,r.rate+'    /    '+r.ticks/6*100+' ms',23,'CADF54',1)
 label(0,N,x+269,y,r.rtf.toFixed(2)+'x capture',23,'CBC2B2')
 for(let j=0;j<N;j++){
  const f=frames[Math.min(j,frames.length-1)]
  const k=Math.round(f.ego.v*3.6)
  if(j<frames.length){
   label(j,j+1,x+508,y,f.meters.toFixed(1)+' m',23)
   label(j,j+1,x+671,y,k+' km/h',23)
   if(f.ego.braking>.05)label(j,j+1,x+829,y,'BRAKE',22,'74A4FF',1)
  }else label(j,j+1,x+508,y,'Gate crossed     ·     Last frame held',23,'CADF54')
 }
 while(images.length<N)images.push(images.at(-1))
 const dest=root+'/drive'+i+'.mjpeg'
 await writeFile(dest,Buffer.concat(images))
 args.push('-framerate','10','-f','mjpeg','-i',dest)
}
await writeFile(root+'/timing.ass',subs)
const f=[0,1,2,3].map(i=>'['+i+':v]format=yuv420p,pad=960:542:0:30:color=0x15252c[v'+i+']').join(';')+
 ';[v0][v1][v2][v3]xstack=inputs=4:layout=0_0|960_0|0_542|960_542,pad=1920:1152:0:68:color=0x0b141a,ass=film34/timing.ass[out]'
const ff=spawnSync('ffmpeg',[...args,'-filter_complex',f,'-map','[out]','-an','-c:v','libx264','-threads','4','-preset','fast','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart','evidence/TaniWorld-REFe-rates.mp4'],{stdio:'inherit',windowsHide:true})
if(ff.status!==0)throw Error('Film encode failed')
console.log('Frames',N)
