import {readFile,writeFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const dir='comparison70',out='evidence/TaniWorld-resume70.mp4'
const sha=b=>createHash('sha256').update(b).digest('hex')
const data=JSON.parse(await readFile(dir+'/data.json'))
const capture=await readFile('evidence/roll70-installed.json')
assert.equal(data.source,sha(capture))
const {results}=JSON.parse(capture)
const count=Math.max(...data.tracks.map(t=>t.timeline.length))
const total=count/30
function run(tool,args){
 const r=spawnSync(tool,args,{windowsHide:true,encoding:'utf8'})
 assert.equal(r.status,0,r.stderr.slice(-600))
 return r.stdout
}
const mint='BDE65F',grey='C9BAA6',white='FBF6F0',amber='7DC0FF'
let ass=['[Script Info]','ScriptType: v4.00+','PlayResX: 1972','PlayResY: 728','ScaledBorderAndShadow: yes','[V4+ Styles]',
'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
'Style: Line,Segoe UI,28,&H00FCF6EF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1',
'[Events]','Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'].join('\n')+'\n'
function line(x,y,msg,size=24,color=white,b=0,i=0,end=total){
 const stamp=t=>'0:00:0'+t.toFixed(2)
 ass+='Dialogue: 0,'+stamp(i)+','+stamp(end)+',Line,,0,0,0,,{\\pos('+x+','+y+')\\fs'+size+'\\c&H'+color+'&\\b'+b+'}'+msg+'\n'
}
line(20,12,'TaniWorld',38,mint,1)
line(219,18,'Central Boulevard     /     Q4 keyboard test',29,white,1)
line(1220,20,'0.70     /     Input replay     /     Simulation time with measured pause',24,grey)
line(20,61,'W + D      /      DRONE',23,grey,1)
line(992,61,'UP + RIGHT      /      FRONT',23,grey,1)
const frames=[]
for(const [j,t] of data.tracks.entries()){
 const file=await readFile(dir+'/road'+j+'.mjpg')
 assert.equal(t.sha256,sha(file))
 const decoded=new Map()
 let p=0
 for(const s of t.stamps){
  const next=file.indexOf(Buffer.from([255,217]),p)+2
  const jpeg=file.subarray(p,next)
  assert.equal(s.sha256,sha(jpeg))
  decoded.set(s.tick,{s,jpeg})
  p=next
 }
 assert.equal(p,file.length)
 const gas=results[j].gas,right=results[j].right
 const buf=[]
 for(let k=0;k<count;k++){
  const tick=t.timeline[k]??t.end
  const {s,jpeg}=decoded.get(tick)
  buf.push(jpeg)
  const pressed=new Set()
  for(const e of results[j].events.filter(e=>e.pose.tick<=tick)){
   if(e.event==='keydown')pressed.add(e.key)
   else pressed.delete(e.key)
  }
  const paused=tick===t.mid&&k<100+t.idle
  const state=paused?'Paused in turn':tick===t.end?'Clear of junction':pressed.has(gas)?'Accelerating':pressed.has(right)?'Steering right':'Coasting'
  const a=k/30,b=(k+1)/30,left=20+j*972
  line(left,658,state,32,paused?amber:mint,1,a,b)
  line(left+308,661,(3.6*s.v).toFixed(1)+' km/h',27,white,1,a,b)
  line(left+497,661,'Heading   '+(s.h*180/Math.PI).toFixed(1)+'°',26,white,0,a,b)
  line(left+752,661,'Contacts   '+s.contacts,26,grey,0,a,b)
 }
 await writeFile(dir+'/shot'+j+'.mjpg',Buffer.concat(buf))
 frames.push({matched:t.matched,checks:t.stamps.length,pauseFrames:t.idle,lastFrameHold:count-t.timeline.length})
}
await writeFile(dir+'/text.ass',ass)
const filter='[0:v]scale=960:540,setsar=1,pad=972:540:0:0:color=0x101920[a];[1:v]scale=960:540,setsar=1[b];[a][b]hstack=inputs=2,pad=1972:728:20:96:color=0x101920,ass='+dir+'/text.ass[out]'
run('ffmpeg',['-hide_banner','-loglevel','error','-y',...[0,1].flatMap(j=>['-f','mjpeg','-framerate','30','-i',dir+'/shot'+j+'.mjpg']),'-filter_complex',filter,'-map','[out]','-c:v','libx264','-preset','veryfast','-threads','4','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',out])
run('ffmpeg',['-v','error','-y','-ss','3.7','-i',out,'-frames:v','1','-vf','scale=1480:-2','-q:v','2','evidence/resume70.jpg'])
const info=JSON.parse(run('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,nb_read_frames,duration,width,height','-of','json',out])).streams[0]
assert.equal(Number(info.nb_read_frames),count)
const result={source:data.source,build:data.build,frames,info,sha256:sha(await readFile(out))}
await writeFile('evidence/resume70.json',JSON.stringify(result,null,2))
console.log(result)