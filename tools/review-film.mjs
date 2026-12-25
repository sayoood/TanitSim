// Compare two independent drives by simulation clock. Charts are sampled on decision ticks.
import {spawnSync} from 'node:child_process'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const surfaces=process.argv.includes('--surfaces')
const root=surfaces?'film41':'film37'
await mkdir(root,{recursive:true})
const ids=surfaces?['original41','curve41']:['native37','review37']
const drives=await Promise.all(ids.map(n=>readFile('evidence/turn-2-11-24-'+n+'.json','utf8').then(JSON.parse)))
const review=surfaces?null:JSON.parse(await readFile('evidence/route-audit-37-review.json','utf8'))
const N=Math.max(...drives.map(d=>d.images/4))+28
const args=['-hide_banner','-v','error','-y']
let subs=String.raw`[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 886
ScaledBorderAndShadow: yes
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Label,Segoe UI,23,&H00EBF3F4,&H00EBF3F4,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`
function time(i){
 return '0:'+String(Math.floor(i/600)).padStart(2,'0')+':'+String(Math.floor(i/10)%60).padStart(2,'0')+'.'+i%10+'0'
}
function label(start,end,x,y,body,size=23,color='F4F4ED',bold=0){
 subs+='Dialogue: 0,'+time(start)+','+time(end)+',Label,,0,0,0,,{\\pos('+x+','+y+')\\fs'+size+'\\c&H'+color+'&\\b'+bold+'}'+body+'\n'
}


const teal='CBEB5B',paper='F4F4ED',grey='C6B9A6',amber='6EB9FF'
function rect(start,end,x,y,w,h,color){
 if(w<=0||h<=0)return
 label(start,end,x,y,'{\\p1}m 0 0 l '+w+' 0 '+w+' '+h+' 0 '+h+'{\\p0}',20,color)
}
label(0,N,28,15,'TaniWorld',38,teal,1)
label(0,N,246,20,'Orchard Circle   /   First exit to Cider Lane',30,paper,1)
label(0,N,1024,23,'Independent runs    ·    10 Hz front camera    ·    2.5 Hz planner',26,grey)
for(let i=0;i<N;i++)label(i,i+1,1789,18,(i/10).toFixed(1)+' s',30,teal,1)
for(const [i,d] of drives.entries()){
 const x=i*960+28,n=d.images/4,stop=Math.ceil(d.route.end.tick/6)
 const title=surfaces?(i?'Curve wear   /   TensorRT FP16':'Original   /   TensorRT FP16'):i?'FP16 + FP32 review':'Native FP32'
 label(0,N,x,81,title,30,teal,1)
 label(0,N,x+563,84,d.simSeconds.toFixed(2)+' s simulated  /  '+d.wallSeconds.toFixed(2)+' s wall',23,grey)
 for(const [offset,name] of [[0,'Speed at plan'],[220,'Plan ID'],[387,'Error at plan'],[625,'Reply time']])label(0,N,x+offset,669,name,22,grey)
 label(0,N,x,761,'Route error   /   '+Math.ceil(Math.max(...drives.map(r=>r.routeError)))+' m scale',22,grey)
 const top=Math.ceil(Math.max(...drives.map(r=>r.routeError)))
 for(let j=0;j<N;j++){
  const moving=j<stop,idx=Math.min(d.rows.length-1,Math.floor(j/4)),c=d.rows[idx]
  if(moving){
   label(j,j+1,x,696,(c.speed*3.6).toFixed(1)+' km/h',32,paper,1)
   label(j,j+1,x+220,696,String(c.index),32,paper,1)
   label(j,j+1,x+387,696,c.error.toFixed(2)+' m',32,c.error>1.8?amber:paper,1)
   label(j,j+1,x+625,696,Math.round(c.latencyMs)+' ms',32,paper,1)
   const status=surfaces?'CUDA graph':i?(review.rows[idx].review.triggered?'FP32 recheck':'FP16 graph'):'FP32'
   label(j,j+1,x+738,763,status,22,teal,1)
   const held=c.speed===0&&c.brake===0&&c.throttle>0&&c.throttle*4.3<=.13
   label(j,j+1,x+322,763,held?'Throttle '+(c.throttle*100).toFixed(2)+'%   /   Below resistance':c.instruction,22,held?amber:paper)
  }
  if(moving)rect(j,j+1,x+Math.round(891*j/N),791,3,68,paper)
 }
 const reason=d.contacts?(surfaces?((d.route.end.impact?.event||d.route.end.event||'Curb')+' contact'):'Splitter island contact'):d.status
 label(stop,N,x,695,reason+'    /    '+d.route.end.meters.toFixed(2)+' m    /    Last image held',29,amber,1)
 rect(0,N,x,857,894,2,'514331')
 for(let j=0;j<d.rows.length;j++){
  const c=d.rows[j],left=Math.round(891*(j*4)/N),right=Math.round(891*Math.min(n,j*4+4)/N)
  const h=Math.round(60*c.error/top)
  rect(0,N,x+left,857-h,Math.max(1,right-left-1),h,c.error>1.8?amber:teal)
 }
 const raw=await readFile('turn-'+d.id+'/front.mjpeg'),ends=[]
 for(let j=0;j<raw.length;j++)if(raw[j]===255&&raw[j+1]===217)ends.push(j+2)
 assert.equal(ends.length,n)
 const last=raw.subarray(ends.at(-2)),file=root+'/drive'+i+'.mjpeg'
 await writeFile(file,Buffer.concat([raw,...Array(N-n).fill(last)]))
 args.push('-framerate','10','-f','mjpeg','-i',file)
}
await writeFile(root+'/timing.ass',subs)
const filter='[0:v][1:v]hstack=inputs=2,format=yuv420p,pad=1920:886:0:128:color=0x0b141a,settb=1/1000,setpts=N*100+10,ass='+root+'/timing.ass,setpts=PTS-STARTPTS[out]'
const ff=spawnSync('ffmpeg',[...args,'-filter_complex',filter,'-map','[out]','-an','-c:v','libx264','-threads','4','-preset','fast','-crf','16','-pix_fmt','yuv420p','-movflags','+faststart',surfaces?'evidence/TaniWorld-Orchard-surfaces.mp4':'evidence/TaniWorld-REFe-precision.mp4'],{stdio:'inherit',windowsHide:true})
assert.equal(ff.status,0)
console.log('Frames',N)
