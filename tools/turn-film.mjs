// Front-camera comparisons with planning cadence and stop reason. Use audited recordings.
import {spawnSync} from 'node:child_process'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const root='film36'
await mkdir(root,{recursive:true})
const scenes=[
 {title:'Orchard Circle   /   visual revisions',ids:['2-11-6','2-11-24','2-11-6-island35','2-11-24-island35']},
 {title:'Orchard Circle and Museum Turn',ids:['2-11-24-island35','2-11-24-route36','9-8-6','9-8-24']}
]
for(const [part,scene] of scenes.entries()){
 const rows=await Promise.all(scene.ids.map(id=>readFile('evidence/turn-'+id+'.json','utf8').then(JSON.parse)))
 const N=Math.max(...rows.map(r=>r.images/4))+22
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
label(0,N,215,16,scene.title,31,'F3F6F5',1)
label(0,N,977,19,'REFe    /    FP16 + CUDA graph     ·     10 Hz camera     ·     Sim time',26,'D4C1AF')
for(let i=0;i<N;i++)label(i,i+1,1805,14,(i/10).toFixed(1)+' s',32,'CADF54',1)
for(const [i,r] of rows.entries()){
 const ticks=Number(r.id.split('-')[2])
 const v=r.build.split(' ')[1].split('.')[1]
 const x=(i%2)*960+18,y=68+Math.floor(i/2)*542
 const n=r.images/4
 const a=r.route.end
 const name=r.id.startsWith('9')?'Museum Turn':'Orchard Circle'
 label(0,N,x,y,name+'    /    0.'+v+'    /    '+60/ticks+' Hz',23,'CADF54',1)
 for(let j=0;j<n;j++){
  const c=r.rows[Math.floor(j*6/ticks)]
  if(!c)continue
  label(j,j+1,x+360,y,'Command     '+c.command.toUpperCase(),22,c.command==='right'?'F4F4ED':'74A4FF',1)
  label(j,j+1,x+614,y,'Plan   '+c.index,21,'DBCFBF')
  if(c.predictedContact)label(j,j+1,x+762,y,'ISLAND RISK',22,'74A4FF',1)
 }
 const outcome=r.contacts?'Island contact':'Off route'
 label(n,N,x+352,y,outcome+'     ·     '+a.meters.toFixed(1)+' m     ·     Last image held',23,'74A4FF',1)
 const input='turn-'+r.id+'/front.mjpeg'
 const raw=await readFile(input)
 const ends=[]
 for(let j=0;j<raw.length;j++)if(raw[j]===255&&raw[j+1]===217)ends.push(j+2)
 assert.equal(ends.length,n)
 const last=raw.subarray(ends.at(-2))
 const dest=root+'/drive'+i+'.mjpeg'
 await writeFile(dest,Buffer.concat([raw,...Array(N-n).fill(last)]))
 args.push('-framerate','10','-f','mjpeg','-i',dest)
}
await writeFile(root+'/timing.ass',subs)
const f=[0,1,2,3].map(i=>'['+i+':v]format=yuv420p,pad=960:542:0:30:color=0x15252c[v'+i+']').join(';')+
 ';[v0][v1][v2][v3]xstack=inputs=4:layout=0_0|960_0|0_542|960_542,pad=1920:1152:0:68:color=0x0b141a,ass=film36/timing.ass[out]'
const ff=spawnSync('ffmpeg',[...args,'-filter_complex',f,'-map','[out]','-an','-c:v','libx264','-threads','4','-preset','fast','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',root+'/drive'+part+'.mp4'],{stdio:'inherit',windowsHide:true})
if(ff.status!==0)throw Error('Film encode failed')
console.log('Frames',N)


}
await writeFile(root+'/cuts.txt',"file 'drive0.mp4'\nfile 'drive1.mp4'\n")
const output=spawnSync('ffmpeg',['-v','error','-y','-f','concat','-safe','1','-i',root+'/cuts.txt','-c','copy','-movflags','+faststart','evidence/TaniWorld-REFe-turns.mp4'],{stdio:'inherit',windowsHide:true})
assert.equal(output.status,0)
