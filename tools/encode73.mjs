// Read the actual browser frames in order, validate them before encoding,
// then add synchronized measurement ribbons outside the camera images.
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
const dir='comparison73',out='evidence/TaniWorld-recover73.mp4'
const sha=b=>createHash('sha256').update(b).digest('hex')
const installed=process.argv.includes('--installed')
const label=installed?'installed':'stage'
const load=async id=>JSON.parse(await readFile('evidence/recover73-'+id+'.json'))
const stage=await load('stage'),old=await load('old'),live=await load(label)
assert.equal(old.build,'TaniWorld 0.72.0')
assert.equal(live.build,'TaniWorld 0.73.0')
assert.deepEqual(old.events,live.events)
assert.deepEqual(stage.rows,live.rows)
const checks=[],rows=[]
for(const [id,r] of [['old',old],[label,live]]){
 const stream=await readFile(dir+'/'+id+'.mjpg')
 let k=0
 for(const hash of r.digests){
  const next=stream.indexOf(Buffer.from([255,217]),k)+2
  assert.ok(next>k);assert.equal(sha(stream.subarray(k,next)),hash)
  k=next
 }
 assert.equal(k,stream.length)
 const stop=r.rows.find(a=>a.tick===8340),end=r.rows.at(-1),clip=r.rows.filter(a=>a.tick>=8340)
 assert.equal(r.digests.length,141);assert.equal(clip.length,141)
 assert.equal(stop.gear,1);assert.equal(stop.paused,false)
 assert.equal(stop.v,0);assert.equal(stop.seconds,139)
 for(const [i,f] of clip.entries()){
  assert.equal(f.tick,8340+2*i)
  assert.ok(!f.paused)
  if(f.tick>8506&&f.tick<=8566){assert.equal(f.gear,-1);assert.equal(f.throttle,1)}
  if([8416,8506,8566,8620].includes(f.tick)){
   assert.equal(sha(await readFile('evidence/recover73-'+id+'-'+f.tick+'.jpg')),r.digests[i])
  }
 }
 const contact=clip.find(a=>a.tick===8416),back=clip.find(a=>a.tick===8506),release=clip.find(a=>a.tick===8566)
 assert.equal(contact.hit.part,'front right')
 assert.ok(end.gear===1&&end.v===0&&end.guard===0)
 assert.equal(back.metres,contact.metres)
 const distance=release.metres-contact.metres
 if(id==='old')assert.equal(distance,0)
 else assert.ok(distance>2&&end.contacts===1&&release.v< -4)
 checks.push({build:r.build,stop,contact,back,release,end,distance,frames:clip.length})
 rows.push(clip)
}
assert.deepEqual(checks[0].stop,checks[1].stop)
for(const k of ['x','z','steer','gear','h','metres','hit'])assert.deepEqual(checks[0].contact[k],checks[1].contact[k])
const mint='BDE65F',grey='C9BAA6',white='FBF6F0',amber='7DC0FF'
let ass=['[Script Info]','ScriptType: v4.00+','PlayResX: 1972','PlayResY: 728','ScaledBorderAndShadow: yes','[V4+ Styles]',
'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
'Style: Line,Segoe UI,28,&H00FCF6EF,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,0,0,1,0,0,7,0,0,0,1',
'[Events]','Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'].join('\n')+'\n'
function line(x,y,msg,size=24,color=white,b=0,i=0,end=141/30){
 const stamp=t=>'0:00:0'+t.toFixed(2)
 ass+='Dialogue: 0,'+stamp(i)+','+stamp(end)+',Line,,0,0,0,,{\\pos('+x+','+y+')\\fs'+size+'\\c&H'+color+'&\\b'+b+'}'+msg+'\n'
}
line(20,12,'TaniWorld',38,mint,1)
line(219,18,'Central Boulevard     /     Q4 reverse after a tire stop',29,white,1)
line(20,61,'0.72     /     AUTOMATIC CENTERING',23,amber,1)
line(992,61,'0.73     /     HOLD THE ANGLE WHEN BACKING UP',23,mint,1)
for(let i=0;i<141;i++){
 const a=i/30,b=(i+1)/30,t=rows[1][i].tick
 line(1298,17,'02:'+(t/60-120).toFixed(2),30,grey,1,a,b)
 line(1550,17,t<8394?'W    Accelerate':t<8416?'W + D    Right turn':t<8476?'Release both keys':t<8506?'X    Select reverse':t<8566?'W    Back up':t<8600?'S    Brake':'X    Select drive',30,white,1,a,b)
 for(let j=0;j<2;j++){
  const s=rows[j][i],x=20+j*972
  line(x,661,(Math.abs(s.v)*3.6).toFixed(1)+' km/h',29,white,1,a,b)
  line(x+215,661,(s.gear===1?'D':'R')+'     Angle   '+(s.steer*180/Math.PI).toFixed(1)+'°',28,grey,0,a,b)
  line(x+545,661,t<8416?'Approach':t<8506?'Front tire contact':'Backed up   '+(s.metres-checks[j].contact.metres).toFixed(2)+' m',29,j===0?amber:mint,1,a,b)
 }
}
await writeFile(dir+'/text.ass',ass)
function run(tool,args){
 const r=spawnSync(tool,args,{windowsHide:true,encoding:'utf8'})
 assert.equal(r.status,0,r.stderr.slice(-600))
 return r.stdout
}
const filter='[0:v]scale=960:540,setsar=1,pad=972:540:0:0:color=0x101920[a];[1:v]scale=960:540,setsar=1[b];[a][b]hstack=inputs=2,pad=1972:728:20:96:color=0x101920,ass='+dir+'/text.ass[out]'
run('ffmpeg',['-hide_banner','-loglevel','error','-y',...['old',label].flatMap(k=>['-f','mjpeg','-framerate','30','-i',dir+'/'+k+'.mjpg']),'-filter_complex',filter,'-map','[out]','-c:v','libx264','-preset','veryfast','-threads','4','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',out])
run('ffmpeg',['-v','error','-y','-ss','4.5','-i',out,'-frames:v','1','-vf','scale=1480:-2','-q:v','2','evidence/recover73.jpg'])
const info=JSON.parse(run('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,nb_read_frames,duration,width,height','-of','json',out])).streams[0]
assert.equal(Number(info.nb_read_frames),141)
const sameImages=stage.digests.filter((v,i)=>live.digests[i]===v).length
let similarity
if(installed){
 run('ffmpeg',['-hide_banner','-loglevel','error',...['stage','installed'].flatMap(k=>['-f','mjpeg','-i',dir+'/'+k+'.mjpg']),'-lavfi','ssim=stats_file='+dir+'/similarity.log','-f','null','-'])
 const values=(await readFile(dir+'/similarity.log','utf8')).trim().split(/\r?\n/).map(x=>Number(x.split('All:')[1].split(' ')[0]))
 assert.ok(values.length===141&&values.every(x=>Number.isFinite(x)))
 similarity={source:'FFmpeg SSIM All, six decimal frame output',frames:values.length,min:Math.min(...values),mean:values.reduce((a,b)=>a+b)/values.length}
}
const report={installed,checks,sameImages,similarity,info,sha256:sha(await readFile(out))}
await writeFile('evidence/recovery-check73.json',JSON.stringify(report,null,2))
console.log(info,checks.map(c=>c.distance),sameImages)

