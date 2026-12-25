// Four real C1 sensors from the actual night drive. Keep labels outside the JPEGs.
import {spawnSync} from 'node:child_process'
import {writeFile,mkdir} from 'node:fs/promises'
import {inspect} from './night-audit.mjs'
import assert from 'node:assert/strict'
const {samples,crossings,r}=await inspect(46,6,true)
const N=samples.length/4
assert.ok(['offRoute','reached'].includes(r.status))
assert.equal(crossings.length,1)
const root='film46'
await mkdir(root,{recursive:true})
const args=['-hide_banner','-v','error','-y']
let subs=String.raw`[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1176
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
label(0,N,224,16,'REFe    /    Central Boulevard to Canal Passage',31,'F3F6F5',1)
label(0,N,1021,19,'FP16 + CUDA graph     ·     10 Hz planner     ·     10 Hz cameras',26,'D4C1AF')
label(0,N,1704,19,'Sim time',26,'D4C1AF')
for(const [i,cam] of ['CAM_F0','CAM_B0','CAM_L0','CAM_R0'].entries()){
 const images=samples.filter(s=>s.cam===cam),dest=root+'/'+cam+'.mjpeg'
 assert.equal(images.length,N)
 await writeFile(dest,Buffer.concat(images.map(d=>d.image)))
 args.push('-framerate','10','-f','mjpeg','-i',dest)
 const x=(i%2)*960+18,y=74+Math.floor(i/2)*552
 label(0,N,x,y,['Front','Rear','Left','Right'][i],24,'CADF54',1)
 label(0,N,x+102,y,cam,22,'DBC3AE')
 if(i===0)for(let k=0;k<N;k++){
  const f=images[k].frame
  assert.equal(f.tick,6*k)
  const dist=f.ego.route.remaining
  label(k,k+1,1824,17,(k/10).toFixed(1)+' s',26,'CADF54',1)
  label(k,k+1,x+335,y,Math.round(f.ego.v*3.6)+' km/h',23)
  label(k,k+1,x+499,y,'Steer   '+f.ego.steer.toFixed(3),23)
  label(k,k+1,x+730,y,'Brake   '+Math.round(f.ego.braking*100)+'%',23)
  if(k<N-16 && f.tick<crossings[0].tick){
   label(k,k+1,x+1320,y,dist.toFixed(1)+' m to destination plane',23)
  }else label(k,k+1,x+1250,y,'Result    /    '+r.status+'    /    '+Math.abs(crossings[0].atGate).toFixed(2)+' m '+(crossings[0].atGate>0?'right':'left'),23,'80B6FF',1)
 }
}
label(0,N,330,626,'Snow   73%    /    22h18    /    Boulevard reflections',23)
label(0,N,1254,626,'Recorded run    ·    '+r.rtf.toFixed(2)+'× real time    ·    '+r.contacts+' contacts',23)
await writeFile(root+'/timing.ass',subs)
const f=[0,1,2,3].map(i=>'['+i+':v]format=yuv420p,pad=960:552:0:40:color=0x15252c[v'+i+']').join(';')+
 ';[v0][v1][v2][v3]xstack=inputs=4:layout=0_0|960_0|0_552|960_552,pad=1920:1176:0:72:color=0x0b141a,settb=1/1000,setpts=PTS+10,ass=film46/timing.ass,setpts=PTS-10[out]'
const ff=spawnSync('ffmpeg',[...args,'-filter_complex',f,'-map','[out]','-an','-c:v','libx264','-threads','3','-preset','fast','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart','evidence/TaniWorld-REFe-boulevard.mp4'],{stdio:'inherit',windowsHide:true})
if(ff.status!==0)throw Error('Film encode failed')
console.log('Frames',N)
